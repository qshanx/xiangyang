import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { EventEmitter } from 'node:events'
import { StringDecoder } from 'node:string_decoder'
import { runInNewContext } from 'node:vm'

// Execute the actual runner. Only filesystem inputs and child process events are
// controlled; no production command, token, database, or recursive test run.
const source = readFileSync(resolve(__dirname, '../scripts/run-ci-tests.js'), 'utf8')
type Chunk = ['stdout' | 'stderr', Buffer | string]
async function run(chunks: Chunk[], status: number | null, baseline = '', strict = false, signal: string | null = null, spawnError = false) {
  const child = Object.assign(new EventEmitter(), { stdout: new EventEmitter(), stderr: new EventEmitter() })
  let out = ''; let err = ''; let args: string[] = []
  const processStub = {
    execPath: process.execPath, env: { LOCAL_CI_STRICT: strict ? '1' : '' }, exitCode: 0,
    stdout: { write: (value: any) => { out += value.toString() } },
    stderr: { write: (value: any) => { err += value.toString() } },
  }
  runInNewContext(source, {
    __dirname: '/fixture/backend/scripts', process: processStub,
    require(name: string) {
      if (name === 'node:fs') return { readdirSync: () => [], readFileSync: () => baseline }
      if (name === 'node:path') return { resolve }
      if (name === 'node:string_decoder') return { StringDecoder }
      if (name === 'node:child_process') return { spawn: (_: string, value: string[]) => { args = value; return child } }
      throw new Error(`Unexpected dependency: ${name}`)
    },
  })
  for (const [stream, value] of chunks) child[stream].emit('data', Buffer.isBuffer(value) ? value : Buffer.from(value))
  if (spawnError) child.emit('error', new Error('injected spawn error'))
  else child.emit('close', status, signal)
  await new Promise<void>(resolveRun => setImmediate(resolveRun))
  return { code: processStub.exitCode, out, err, args }
}

test('CI runner pins the TAP reporter and preserves the timeout', async () => {
  const result = await run([], 0)
  assert.equal(result.code, 0)
  assert.ok(result.args.includes('--test-reporter=tap'))
  assert.ok(result.args.includes('--test-timeout=120000'))
})
test('stderr partial line cannot hide a stdout failure', async () => {
  const result = await run([['stderr', 'diagnostic: '], ['stdout', 'not ok 1 - new failure\n']], 1)
  assert.equal(result.code, 1)
  assert.match(result.err, /new failure/)
})
test('stdout partial line cannot corrupt a stderr known failure', async () => {
  const result = await run([['stdout', 'diagnostic: '], ['stderr', 'not ok 1 - 已知失败\n']], 1, '已知失败')
  assert.equal(result.code, 0)
  assert.match(result.out, /基线通过：1 项/)
})
test('every UTF-8 split preserves a known Chinese test name', async () => {
  const line = Buffer.from('not ok 1 - 已知失败\n')
  for (let split = 1; split < line.length; split += 1) {
    const result = await run([['stdout', line.subarray(0, split)], ['stderr', 'diagnostic\n'], ['stdout', line.subarray(split)]], 1, '已知失败')
    assert.equal(result.code, 0, `split ${split}: ${result.err}`)
    assert.match(result.out, /基线通过：1 项/)
  }
})
test('final unterminated failure lines are flushed separately', async () => {
  const result = await run([['stdout', 'not ok 1 - known'], ['stderr', 'not ok 2 - unexpected']], 1, 'known')
  assert.equal(result.code, 1)
  assert.match(result.err, /unexpected/)
})
test('a nonzero exit without failure evidence is rejected', async () => {
  assert.equal((await run([['stderr', 'runtime failed\n']], 1)).code, 1)
})
test('an abnormal exit is not excused by a known failure', async () => {
  assert.equal((await run([['stdout', 'not ok 1 - known\n']], 2, 'known')).code, 1)
})
test('known failures are accepted only outside strict mode', async () => {
  const chunks: Chunk[] = [['stdout', 'not ok 1 - known\n']]
  assert.equal((await run(chunks, 1, 'known')).code, 0)
  assert.equal((await run(chunks, 1, 'known', true)).code, 1)
})
test('unexpected failures are not excused by a known baseline', async () => {
  assert.equal((await run([['stdout', 'not ok 1 - known\nnot ok 2 - new\n']], 1, 'known')).code, 1)
})
test('signal and unknown child status fail closed', async () => {
  assert.equal((await run([], null, '', false, 'SIGTERM')).code, 1)
  assert.equal((await run([], null)).code, 1)
})
test('spawn errors fail closed', async () => {
  const result = await run([], null, '', false, null, true)
  assert.equal(result.code, 1)
  assert.match(result.err, /injected spawn error/)
})
test('CRLF and backend absolute paths retain baseline compatibility', async () => {
  const result = await run([['stdout', 'not ok 1 - /fixture/backend/test/known.spec.ts\r\n']], 1, 'test/known.spec.ts')
  assert.equal(result.code, 0)
})
