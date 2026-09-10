import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { ReviewedWholePaperPublicationRecoveryNestPump } from '../src/learning-core/adapters/nest/reviewed-whole-paper-publication-recovery-pump'

test('publication recovery scheduler starts immediately, is single-flight, and cleans its private timer', async () => {
  const runtime = globalThis as typeof globalThis & { setInterval: any, clearInterval: any }
  const setInterval = runtime.setInterval
  const clearInterval = runtime.clearInterval
  const callbacks: Array<() => void> = []
  let unrefCalls = 0
  let cleared = 0
  let release: () => void = () => undefined
  const pending = new Promise<void>(resolve => { release = resolve })
  let calls = 0
  const recovery = { recover: async () => { calls += 1; await pending } }
  try {
    runtime.setInterval = (callback: () => void, delay: number) => {
      assert.equal(delay, 5_000)
      callbacks.push(callback)
      return { unref: () => { unrefCalls += 1 } }
    }
    runtime.clearInterval = () => { cleared += 1 }
    const scheduler = new ReviewedWholePaperPublicationRecoveryNestPump(recovery as any)
    scheduler.onModuleInit()
    await Promise.resolve()
    callbacks[0]!()
    callbacks[0]!()
    assert.equal(calls, 1)
    assert.equal(unrefCalls, 1)
    release()
    await Promise.resolve()
    await Promise.resolve()
    callbacks[0]!()
    await Promise.resolve()
    assert.equal(calls, 2)
    scheduler.onModuleDestroy()
    assert.equal(cleared, 1)
  } finally {
    runtime.setInterval = setInterval
    runtime.clearInterval = clearInterval
  }
})
