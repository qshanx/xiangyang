import 'dotenv/config'

import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream, createWriteStream, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs'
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

function dockerContainerName(value: string | undefined): string | undefined {
  if (!value) return undefined
  if (!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/.test(value)) {
    throw new Error('PG_BACKUP_DOCKER_CONTAINER 格式非法')
  }
  return value
}

function commandExit(command: string, args: string[], options: { env?: NodeJS.ProcessEnv, stdout?: 'ignore' | 'inherit' } = {}) {
  return new Promise<void>((resolveCommand, reject) => {
    const child = spawn(command, args, {
      stdio: ['ignore', options.stdout ?? 'inherit', 'inherit'],
      env: options.env,
    })
    child.once('error', reject)
    child.once('exit', code => code === 0
      ? resolveCommand()
      : reject(new Error(`${command} 退出码 ${code}`)))
  })
}

async function verifyDockerDump(container: string, outputPath: string) {
  const containerPath = `/tmp/xiangyang-release-backup-${process.pid}.dump`
  try {
    await commandExit('docker', ['cp', outputPath, `${container}:${containerPath}`])
    await commandExit('docker', [
      'exec',
      container,
      'pg_restore',
      '--list',
      containerPath,
    ], { stdout: 'ignore' })
  } finally {
    await commandExit('docker', ['exec', container, 'rm', '-f', containerPath])
      .catch(() => undefined)
  }
}

function dumpToFile(command: string, args: string[], outputPath: string, env: NodeJS.ProcessEnv) {
  return new Promise<void>((resolveDump, reject) => {
    const child = spawn(command, args, {
      stdio: ['ignore', 'pipe', 'inherit'],
      env,
    })
    const output = createWriteStream(outputPath, { flags: 'wx' })
    let childSucceeded = false
    let outputClosed = false
    const complete = () => {
      if (childSucceeded && outputClosed) resolveDump()
    }

    child.once('error', reject)
    output.once('error', reject)
    child.stdout?.pipe(output)
    child.once('exit', code => {
      if (code !== 0) {
        reject(new Error(`${command} 退出码 ${code}`))
        return
      }
      childSucceeded = true
      complete()
    })
    output.once('close', () => {
      outputClosed = true
      complete()
    })
  })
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
  const dockerContainer = dockerContainerName(process.env.PG_BACKUP_DOCKER_CONTAINER)
  const usesLocalDatabaseAddress = url.hostname === '127.0.0.1' || url.hostname === 'localhost'
  const databaseHost = dockerContainer && usesLocalDatabaseAddress ? '127.0.0.1' : url.hostname
  const databasePort = dockerContainer && usesLocalDatabaseAddress ? '5432' : (url.port || '5432')
  const pgDumpArgs = [
    '--format=custom',
    '--no-owner',
    '--no-privileges',
    `--host=${databaseHost}`,
    `--port=${databasePort}`,
    `--username=${decodeURIComponent(url.username)}`,
    `--dbname=${decodeURIComponent(url.pathname.slice(1))}`,
  ]
  const pgPasswordEnv = { ...process.env, PGPASSWORD: decodeURIComponent(url.password) }
  if (dockerContainer) {
    await dumpToFile('docker', [
      'exec',
      '--env', 'PGPASSWORD',
      dockerContainer,
      'pg_dump',
      ...pgDumpArgs,
    ], outputPath, pgPasswordEnv)
    await verifyDockerDump(dockerContainer, outputPath)
  } else {
    await commandExit('pg_dump', [...pgDumpArgs, `--file=${outputPath}`], { env: pgPasswordEnv })
    await commandExit('pg_restore', ['--list', outputPath])
  }

  const sizeBytes = statSync(outputPath).size
  if (sizeBytes < 1024) throw new Error(`备份文件异常小: ${sizeBytes} bytes`)
  const manifest = {
    schemaVersion: 1,
    backupType: 'POSTGRES_CUSTOM_FULL_DATABASE',
    backupClient: dockerContainer ? 'docker-postgres-client' : 'host-postgres-client',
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
