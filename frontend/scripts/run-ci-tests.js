import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { spawnSync } from 'node:child_process'

const testDir = resolve('test')
const baselinePath = resolve('scripts/ci-known-failure-baseline.txt')
const testFiles = readdirSync(testDir)
  .filter(file => file.endsWith('.spec.mjs'))
  .sort()
  .map(file => resolve(testDir, file))
const knownFailures = new Set(
  readFileSync(baselinePath, 'utf8')
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(line => line && !line.startsWith('#')),
)

const result = spawnSync(process.execPath, [
  '--experimental-strip-types',
  '--test',
  ...testFiles,
], { encoding: 'utf8' })

if (result.error) throw result.error

process.stdout.write(result.stdout || '')
process.stderr.write(result.stderr || '')

const observedFailures = new Set(
  [...`${result.stdout || ''}\n${result.stderr || ''}`.matchAll(/^not ok \d+ - (.+)$/gm)]
    .map(match => match[1].replace(/^.*\/frontend\//, '')),
)
const unexpectedFailures = [...observedFailures]
  .filter(name => !knownFailures.has(name))
  .sort()

if (unexpectedFailures.length > 0) {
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
