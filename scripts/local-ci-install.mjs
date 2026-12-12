import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join, relative, sep } from 'node:path'
const dir = process.argv[2]
if (process.argv.length > 4 || (process.argv[3] && process.argv[3] !== '--verify')) throw Error('Unsupported install option')
if (!['backend', 'frontend', 'ocr-service'].includes(dir)) throw Error('Unsupported package')
const hash = values => createHash('sha256').update(values.join('\0')).digest('hex')
const key = hash([process.version, process.platform, process.arch, execFileSync('npm', ['--version'], { encoding: 'utf8' }), ...['package.json', 'package-lock.json'].map(f => readFileSync(join(dir, f), 'utf8'))])
const stamp = `.runtime/local-ci/deps-${dir.replaceAll('/', '-')}.json`
const modules = join(dir, 'node_modules')
const installedLock = join(modules, '.package-lock.json')
function installedEntries() {
  const entries = new Set()
  for (const entry of readdirSync(modules, { recursive: true, withFileTypes: true })) {
    if (entry.isDirectory()) continue
    const path = relative(modules, join(entry.parentPath, entry.name))
    // Prisma Client is generated and checked separately from npm's install.
    if (!path.startsWith(`.prisma${sep}`)) entries.add(path)
  }
  return entries
}
function installIsComplete(previous) {
  if (previous?.key !== key || !existsSync(installedLock)
    || previous.installed !== hash([readFileSync(installedLock, 'utf8')])
    || !Array.isArray(previous.entries) || previous.entries.length === 0) return false
  const present = installedEntries()
  return previous.entries.every(path => present.has(path))
}
let previous
try { previous = JSON.parse(readFileSync(stamp, 'utf8')) } catch {}
if (installIsComplete(previous)) {
  console.log(`复用 ${dir} 锁定依赖`)
} else {
  if (process.argv[3] === '--verify') throw Error(`${dir} 锁定依赖需要更新；请停止 staging 后运行 --build backend`)
  rmSync(stamp, { force: true })
  execFileSync('npm', ['--prefix', dir, 'ci', '--include=dev', '--no-audit', '--no-fund'], { stdio: 'inherit' })
  mkdirSync('.runtime/local-ci', { recursive: true })
  writeFileSync(stamp, JSON.stringify({
    key, installed: hash([readFileSync(installedLock, 'utf8')]), entries: [...installedEntries()],
  }))
}
