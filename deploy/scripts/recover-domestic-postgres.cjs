#!/usr/bin/env node

const { createHash } = require('node:crypto')
const { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync, chmodSync } = require('node:fs')
const { basename, join, resolve } = require('node:path')
const { spawnSync } = require('node:child_process')

const [backupRootArg, dataRootArg, secretRootArg, markerPathArg] = process.argv.slice(2)
const databaseUrl = process.env.DATABASE_URL
const containerName = 'xiangyang-postgres-recovery-20260901'

if (!backupRootArg || !dataRootArg || !secretRootArg || !markerPathArg || !databaseUrl) {
  throw new Error('usage: recover-domestic-postgres.cjs <backup-root> <data-root> <secret-root> <marker-path>')
}

const backupRoot = resolve(backupRootArg)
const dataRoot = resolve(dataRootArg)
const secretRoot = resolve(secretRootArg)
const markerPath = resolve(markerPathArg)

function assertSafeRoot(target) {
  if (existsSync(target) && lstatSync(target).isSymbolicLink()) {
    throw new Error(`拒绝使用符号链接恢复路径: ${target}`)
  }
}

function walk(directory) {
  const entries = []
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const target = join(directory, entry.name)
    if (entry.isDirectory()) entries.push(...walk(target))
    else if (entry.isFile()) entries.push(target)
  }
  return entries
}

function sha256(filePath) {
  return createHash('sha256').update(readFileSync(filePath)).digest('hex')
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    encoding: 'utf8',
    env: options.env || process.env,
    stdio: options.inherit ? 'inherit' : ['ignore', 'pipe', 'pipe'],
  })
  if (result.error) throw result.error
  if (result.status !== 0) {
    if (!options.inherit && result.stderr) process.stderr.write(result.stderr)
    throw new Error(`${command} 退出码 ${result.status}`)
  }
  return result.stdout || ''
}

function newestVerifiedBackup() {
  const candidates = walk(backupRoot)
    .filter((filePath) => basename(filePath) === 'database.dump')
    .sort((left, right) => statSync(right).mtimeMs - statSync(left).mtimeMs)

  for (const dumpPath of candidates) {
    const manifestPath = `${dumpPath}.manifest.json`
    if (!existsSync(manifestPath)) continue
    try {
      const stats = statSync(dumpPath)
      const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
      if (stats.size < 1024 || manifest.sizeBytes !== stats.size || manifest.sha256 !== sha256(dumpPath)) continue
      run('pg_restore', ['--list', dumpPath])
      return { dumpPath, sizeBytes: stats.size, sha256: manifest.sha256 }
    } catch {
      continue
    }
  }
  throw new Error('没有找到 manifest、大小、SHA256 与 pg_restore 均验证通过的数据库恢复点')
}

function main() {
  assertSafeRoot(backupRoot)
  assertSafeRoot(dataRoot)
  assertSafeRoot(secretRoot)
  assertSafeRoot(markerPath)
  if (!existsSync(backupRoot)) throw new Error(`数据库备份目录不存在: ${backupRoot}`)
  if (existsSync(markerPath)) throw new Error(`数据库恢复已执行，拒绝重复恢复: ${markerPath}`)
  if (existsSync(dataRoot) && readdirSync(dataRoot).length > 0) {
    throw new Error(`数据库数据目录非空，拒绝覆盖: ${dataRoot}`)
  }

  const url = new URL(databaseUrl)
  if (!['localhost', '127.0.0.1'].includes(url.hostname) || (url.port && url.port !== '5432')) {
    throw new Error('只允许恢复到本机 localhost:5432 的生产数据库')
  }
  const database = decodeURIComponent(url.pathname.slice(1))
  const username = decodeURIComponent(url.username)
  const password = decodeURIComponent(url.password)
  if (!/^[A-Za-z0-9_.-]+$/.test(database) || !/^[A-Za-z0-9_.-]+$/.test(username) || !password) {
    throw new Error('DATABASE_URL 的数据库名、用户名或密码不符合恢复要求')
  }

  const backup = newestVerifiedBackup()
  mkdirSync(dataRoot, { recursive: true, mode: 0o700 })
  mkdirSync(secretRoot, { recursive: true, mode: 0o700 })
  chmodSync(dataRoot, 0o700)
  chmodSync(secretRoot, 0o700)
  const passwordPath = join(secretRoot, 'postgres-password')
  writeFileSync(passwordPath, `${password}\n`, { encoding: 'utf8', mode: 0o600, flag: 'wx' })

  const existingContainer = spawnSync('docker', ['container', 'inspect', containerName], { stdio: 'ignore' })
  if (existingContainer.status === 0) throw new Error(`恢复容器已存在，拒绝覆盖: ${containerName}`)
  const image = spawnSync('docker', ['image', 'inspect', 'postgres:16'], { stdio: 'ignore' })
  if (image.status !== 0) run('docker', ['pull', 'postgres:16'], { inherit: true })
  run('docker', [
    'run', '--detach', '--name', containerName, '--restart', 'unless-stopped',
    '--publish', '127.0.0.1:5432:5432',
    '--env', `POSTGRES_DB=${database}`,
    '--env', `POSTGRES_USER=${username}`,
    '--env', 'POSTGRES_PASSWORD_FILE=/run/secrets/postgres-password',
    '--volume', `${dataRoot}:/var/lib/postgresql/data`,
    '--volume', `${passwordPath}:/run/secrets/postgres-password:ro`,
    'postgres:16',
  ])

  let ready = false
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const probe = spawnSync('pg_isready', ['--host=127.0.0.1', '--port=5432', `--username=${username}`, `--dbname=${database}`], { stdio: 'ignore' })
    if (probe.status === 0) {
      ready = true
      break
    }
    run('sleep', ['1'])
  }
  if (!ready) throw new Error('恢复后的 PostgreSQL 未能在 60 秒内就绪')

  run('pg_restore', [
    '--host=127.0.0.1', '--port=5432', `--username=${username}`, `--dbname=${database}`,
    '--no-owner', '--no-privileges', '--clean', '--if-exists', '--single-transaction', '--exit-on-error',
    backup.dumpPath,
  ], { inherit: true, env: { ...process.env, PGPASSWORD: password } })

  writeFileSync(markerPath, `${JSON.stringify({
    schemaVersion: 1,
    restoredAt: new Date().toISOString(),
    backupPath: backup.dumpPath,
    backupSizeBytes: backup.sizeBytes,
    backupSha256: backup.sha256,
    containerName,
  }, null, 2)}\n`, { encoding: 'utf8', mode: 0o600, flag: 'wx' })
  process.stdout.write(`✅ 数据库已从最新有效恢复点恢复: ${backup.dumpPath}\n`)
}

main()
