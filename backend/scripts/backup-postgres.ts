import 'dotenv/config'

import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

function argument(name: string): string | undefined {
  const prefix = `--${name}=`
  return process.argv.find(value => value.startsWith(prefix))?.slice(prefix.length)
}

async function sha256File(filePath: string): Promise<string> {
  const hash = createHash('sha256')
  await new Promise<void>((resolveHash, reject) => {
    const stream = createReadStream(filePath)
    stream.on('data', chunk => hash.update(chunk))
    stream.on('end', resolveHash)
    stream.on('error', reject)
  })
  return hash.digest('hex')
}

async function main() {
  const output = argument('output')
  const databaseUrl = process.env.DATABASE_URL
  if (!output) throw new Error('必须传入 --output=备份文件路径')
  if (!databaseUrl) throw new Error('DATABASE_URL 未配置')

  const outputPath = resolve(output)
  if (existsSync(outputPath)) throw new Error(`拒绝覆盖已有备份: ${outputPath}`)
  mkdirSync(dirname(outputPath), { recursive: true })

  const url = new URL(databaseUrl)
  const args = [
    '--format=custom',
    '--no-owner',
    '--no-privileges',
    `--host=${url.hostname}`,
    `--port=${url.port || '5432'}`,
    `--username=${decodeURIComponent(url.username)}`,
    `--dbname=${decodeURIComponent(url.pathname.slice(1))}`,
    `--file=${outputPath}`,
  ]
  await new Promise<void>((resolveDump, reject) => {
    const child = spawn('pg_dump', args, {
      stdio: ['ignore', 'inherit', 'inherit'],
      env: { ...process.env, PGPASSWORD: decodeURIComponent(url.password) },
    })
    child.once('error', reject)
    child.once('exit', code => code === 0
      ? resolveDump()
      : reject(new Error(`pg_dump 退出码 ${code}`)))
  })

  const sizeBytes = statSync(outputPath).size
  if (sizeBytes < 1024) throw new Error(`备份文件异常小: ${sizeBytes} bytes`)
  const manifest = {
    schemaVersion: 1,
    backupType: 'POSTGRES_CUSTOM_FULL_DATABASE',
    createdAt: new Date().toISOString(),
    outputPath,
    sizeBytes,
    sha256: await sha256File(outputPath),
  }
  const manifestPath = `${outputPath}.manifest.json`
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`)
  process.stdout.write(`${JSON.stringify({ ...manifest, manifestPath }, null, 2)}\n`)
}

main().catch(error => {
  process.stderr.write(`${error.stack || error.message}\n`)
  process.exitCode = 1
})
