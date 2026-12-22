import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { spawnSync } from 'node:child_process'

const testDir = resolve('test')
const baselinePath = resolve('scripts/ci-known-failure-baseline.txt')
const selectedFiles = process.env.LOCAL_CI_TEST_FILES ? JSON.parse(process.env.LOCAL_CI_TEST_FILES) : null
if (selectedFiles && (!Array.isArray(selectedFiles) || !selectedFiles.length || selectedFiles.some(file => !/^test\/[^/]+\.spec\.mjs$/.test(file)))) throw Error('无效或空模块测试集合')
const testFiles = (selectedFiles ? selectedFiles.map(file => file.replace(/^test\//, '')) : readdirSync(testDir))
  .filter(file => file.endsWith('.spec.mjs') && !/^mobile[-.]/i.test(file))
  .filter(file => !selectedFiles || !file.includes('.browser.integration.'))
  .sort()
  .map(file => resolve(testDir, file))
if (!testFiles.length) throw Error('没有可运行的电脑端测试')
const knownFailures = new Set(
  readFileSync(baselinePath, 'utf8')
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(line => line && !line.startsWith('#')),
)

const result = spawnSync(process.execPath, [
  '--experimental-strip-types',
  '--test',
  ...(testFiles.some(file => file.includes('.browser.')) ? ['--import', './test/desktop-viewport.mjs'] : []),
  // Browser-backed component tests own Vite/Chrome; keep their resources serial.
  '--test-concurrency=1',
  ...testFiles,
], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 })

if (result.error) throw result.error
if (result.signal || result.status === null) {
  process.stderr.write(`CI test process terminated: ${result.signal || 'unknown status'}\n`)
  process.exit(1)
}

process.stdout.write(result.stdout || '')
process.stderr.write(result.stderr || '')

const observedFailures = new Set(
  [...`${result.stdout || ''}\n${result.stderr || ''}`.matchAll(/^not ok \d+ - (.+)$/gm)]
    .map(match => match[1].replace(/^.*\/frontend\//, '')),
)
const unexpectedFailures = [...observedFailures]
  .filter(name => !knownFailures.has(name))
  .sort()

if (process.env.LOCAL_CI_STRICT === '1' && result.status !== 0) {
  process.stderr.write('\n本地 CI 严格模式：任何失败均阻断推送，不使用历史失败豁免。\n')
  process.exitCode = 1
} else if (unexpectedFailures.length > 0) {
  process.stderr.write(
    `\nCI 被新增失败阻断（${unexpectedFailures.length} 项）：\n` +
    unexpectedFailures.map(name => `- ${name}`).join('\n') +
    '\n',
  )
  process.exitCode = 1
} else if (result.status && result.status !== 0) {
  process.stdout.write(`\nCI 基线通过：${observedFailures.size} 项均为 origin/main 已知历史失败。\n`)
  process.exitCode = 0
} else {
  process.exitCode = 0
}
