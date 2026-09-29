import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
const dir = process.argv[2]
if (!['backend', 'frontend', 'ocr-service', 'services/pi-report'].includes(dir)) throw Error('Unsupported package')
const hash = values => createHash('sha256').update(values.join('\0')).digest('hex')
const key = hash([process.version, process.platform, process.arch, execFileSync('npm', ['--version'], { encoding: 'utf8' }), ...['package.json', 'package-lock.json'].map(f => readFileSync(join(dir, f), 'utf8'))])
const stamp = `.runtime/local-ci/deps-${dir.replaceAll('/', '-')}.json`
const installedLock = join(dir, 'node_modules/.package-lock.json')
let previous
try { previous = JSON.parse(readFileSync(stamp, 'utf8')) } catch {}
if (previous?.key === key && existsSync(installedLock) && previous.installed === hash([readFileSync(installedLock, 'utf8')])) {
  console.log(`复用 ${dir} 锁定依赖`)
} else {
  execFileSync('npm', ['--prefix', dir, 'ci', '--include=dev', '--no-audit', '--no-fund'], { stdio: 'inherit' })
  mkdirSync('.runtime/local-ci', { recursive: true })
  writeFileSync(stamp, JSON.stringify({ key, installed: hash([readFileSync(installedLock, 'utf8')]) }))
}
