import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { spawn } from 'node:child_process'
import { runInNewContext } from 'node:vm'
import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'

// Execute the production runner unchanged, replacing only test discovery and
// the test child. Child fixtures have no database, project dependencies or AI.
const runnerPath = resolve(__dirname, '../scripts/run-ci-tests.js')
const source = readFileSync(runnerPath, 'utf8')
type Action = { pipe: 'stdout' | 'stderr'; text?: string; bytes?: number[] }
type Scenario = { actions?: Action[]; code?: number; signal?: string; spawnError?: boolean }

async function run(scenario: Scenario, baseline = '', strict = false) {
  const output = { stdout: '', stderr: '', exitCode: 0, args: [] as string[] }
  const targetProcess = {
    execPath: process.execPath,
    env: { LOCAL_CI_STRICT: strict ? '1' : '0' },
    get exitCode() { return output.exitCode },
    set exitCode(code: number) { output.exitCode = code },
    stdout: { write: (chunk: unknown) => { output.stdout += String(chunk) } },
    stderr: { write: (chunk: unknown) => { output.stderr += String(chunk) } },
  }
  const controlledSpawn = (_executable: string, args: string[]) => {
    output.args = args
    if (scenario.spawnError) {
      const child = Object.assign(new EventEmitter(), { stdout: new PassThrough(), stderr: new PassThrough() })
      queueMicrotask(() => child.emit('error', new Error('fixture spawn failed')))
      return child
    }
    const fixture = `
      const scenario = JSON.parse(process.argv[1]);
      (async () => {
        for (const action of scenario.actions || []) {
          const chunk = action.bytes ? Buffer.from(action.bytes) : action.text;
          await new Promise(resolve => process[action.pipe].write(chunk, resolve));
          await new Promise(resolve => setTimeout(resolve, 20));
        }
        if (scenario.signal) process.kill(process.pid, scenario.signal);
        else process.exitCode = scenario.code || 0;
      })().catch(() => { process.exitCode = 97; });
    `
    return spawn(process.execPath, ['-e', fixture, JSON.stringify(scenario)], { stdio: ['ignore', 'pipe', 'pipe'] })
  }
  await runInNewContext(source, {
    __dirname: resolve(__dirname, '../scripts'),
    process: targetProcess,
    require: (name: string) => {
      if (name === 'node:fs') return { readdirSync: () => ['fixture.spec.ts'], readFileSync: () => baseline }
      if (name === 'node:child_process') return { spawn: controlledSpawn }
      if (name === 'node:path') return { resolve }
      throw new Error(`Unexpected runner dependency: ${name}`)
    },
  }, { filename: runnerPath, timeout: 1_000 })
  return output
}
const stdout = (text: string): Action => ({ pipe: 'stdout', text })
const failure = (name: string): Action => stdout(`not ok 1 - ${name}\n`)

const cases: Array<{
  name: string
  scenario: Scenario
  baseline?: string
  strict?: boolean
  expected: number
  expectedUnexpectedFailure?: string
}> = [
  { name: 'green child remains green', scenario: { actions: [stdout('ok 1 - fixture\n')] }, expected: 0 },
  { name: 'new failure blocks', scenario: { actions: [failure('new_failure')], code: 1 }, expected: 1 },
  { name: 'known failure may use non-strict baseline', scenario: { actions: [failure('known_failure')], code: 1 }, baseline: 'known_failure', expected: 0 },
  { name: 'strict mode never exempts a known failure', scenario: { actions: [failure('known_failure')], code: 1 }, baseline: 'known_failure', strict: true, expected: 1 },
  { name: 'unexplained exit 1 fails closed', scenario: { code: 1 }, expected: 1 },
  { name: 'infrastructure exit is not a baseline failure', scenario: { actions: [failure('known_failure')], code: 2 }, baseline: 'known_failure', expected: 1 },
  { name: 'stderr fragment cannot hide a stdout failure', scenario: { actions: [{ pipe: 'stderr', text: 'diagnostic:' }, failure('new_failure')], code: 1 }, expected: 1, expectedUnexpectedFailure: 'new_failure' },
  { name: 'stdout fragment cannot hide a stderr failure', scenario: { actions: [stdout('diagnostic:'), { pipe: 'stderr', text: 'not ok 1 - new_failure\n' }], code: 1 }, expected: 1, expectedUnexpectedFailure: 'new_failure' },
  { name: 'unterminated final line is parsed', scenario: { actions: [stdout('not ok 1 - new_failure')], code: 1 }, expected: 1, expectedUnexpectedFailure: 'new_failure' },
  { name: 'new failures cannot hide alongside known failures', scenario: { actions: [failure('known_failure'), stdout('not ok 2 - new_failure\n')], code: 1 }, baseline: 'known_failure', expected: 1 },
  { name: 'spawn error blocks', scenario: { spawnError: true }, expected: 1 },
  { name: 'signal termination blocks', scenario: { signal: 'SIGTERM' }, expected: 1 },
]
for (const fixture of cases) {
  test(`CI runner: ${fixture.name}`, { timeout: 10_000 }, async () => {
    const result = await run(fixture.scenario, fixture.baseline, fixture.strict)
    assert.equal(result.exitCode, fixture.expected, result.stdout + result.stderr)
    if (fixture.expectedUnexpectedFailure) {
      assert.ok(result.stderr.includes(`- ${fixture.expectedUnexpectedFailure}`), result.stdout + result.stderr)
    }
  })
}

test('CI runner: UTF-8 failure names survive byte-by-byte chunks and CRLF', { timeout: 10_000 }, async () => {
  const name = '中文已知失败'
  const actions = [...Buffer.from(`not ok 1 - ${name}\r\n`)].map(byte => ({ pipe: 'stdout' as const, bytes: [byte] }))
  const result = await run({ actions, code: 1 }, name)
  assert.equal(result.exitCode, 0, result.stdout + result.stderr)
  assert.ok(result.stdout.includes(name))
  assert.ok(!result.stdout.includes('\uFFFD'))
})

test('CI runner: explicitly requests machine-readable TAP', async () => {
  const result = await run({})
  assert.ok(result.args.includes('--test-reporter=tap'))
})
