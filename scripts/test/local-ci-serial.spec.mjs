import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawn } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'

const runner = fileURLToPath(new URL('../local-ci-serial.mjs', import.meta.url))
const start = (root, script, cwd = root) => {
  const child = spawn(process.execPath, [runner, process.execPath, '-e', script], {
    cwd, env: { ...process.env, TMPDIR: root }, stdio: ['ignore', 'pipe', 'pipe'],
  })
  let output = ''
  child.stdout.on('data', data => { output += data })
  child.stderr.on('data', data => { output += data })
  return { child, done: new Promise(resolve => child.once('exit', code => resolve({ code, output }))) }
}
async function until(check) {
  for (let i = 0; i < 100; i++) { if (check()) return; await delay(50) }
  throw Error('timed out waiting for fixture')
}
test('different work directories serialize and release the shared lock', async () => {
  const root = mkdtempSync(join(tmpdir(), 'ci-serial-test-'))
  try {
    mkdirSync(join(root, 'other'))
    const log = join(root, 'events')
    const script = name => `const fs=require('fs'); fs.appendFileSync(${JSON.stringify(log)},'${name}-start\\n'); setTimeout(()=>fs.appendFileSync(${JSON.stringify(log)},'${name}-end\\n'),400)`
    const first = start(root, script('first'))
    await until(() => existsSync(log))
    const second = start(root, script('second'), join(root, 'other'))
    for (const result of await Promise.all([first.done, second.done])) assert.equal(result.code, 0, result.output)
    assert.equal(readFileSync(log, 'utf8'), 'first-start\nfirst-end\nsecond-start\nsecond-end\n')
    assert.equal(existsSync(join(root, `xiangyang-ci-${process.getuid()}.lock`)), false)
  } finally { rmSync(root, { recursive: true, force: true }) }
})
test('cancellation reaps the worker before admitting the next run', async () => {
  const root = mkdtempSync(join(tmpdir(), 'ci-serial-cancel-'))
  try {
    const marker = join(root, 'pid')
    const first = start(root, `require('fs').writeFileSync(${JSON.stringify(marker)}, String(process.pid)); setInterval(()=>{},1000)`)
    await until(() => existsSync(marker))
    const pid = Number(readFileSync(marker, 'utf8'))
    first.child.kill('SIGTERM')
    assert.notEqual((await first.done).code, 0)
    assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' })
    assert.equal((await start(root, 'process.exit(0)').done).code, 0)
  } finally { rmSync(root, { recursive: true, force: true }) }
})
test('a stale lock is retained instead of starting another heavy run', async () => {
  const root = mkdtempSync(join(tmpdir(), 'ci-serial-stale-'))
  try {
    const ended = start(root, 'process.exit(0)')
    await ended.done
    const lock = join(root, `xiangyang-ci-${process.getuid()}.lock`)
    mkdirSync(lock)
    writeFileSync(join(lock, 'owner.json'), JSON.stringify({ pid: ended.child.pid }))
    const result = await start(root, 'process.exit(0)').done
    assert.equal(result.code, 1)
    assert.match(result.output, /锁拥有者已退出/)
    assert.equal(existsSync(lock), true)
  } finally { rmSync(root, { recursive: true, force: true }) }
})
