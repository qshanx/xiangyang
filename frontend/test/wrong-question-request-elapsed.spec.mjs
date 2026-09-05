import assert from 'node:assert/strict'
import test from 'node:test'
import { effectScope, ref } from 'vue'
import { useRequestElapsed } from '../src/composables/useRequestElapsed.ts'

test('等待计时按实际时钟累积，结束后保留耗时，新请求重置且卸载停止计时', t => {
  let now = 100, tick, clears = 0
  t.mock.method(performance, 'now', () => now)
  t.mock.method(globalThis, 'setInterval', fn => { tick = fn; return 1 })
  t.mock.method(globalThis, 'clearInterval', () => { clears++ })
  const scope = effectScope(), pending = ref(false)
  const { elapsedSeconds } = scope.run(() => useRequestElapsed(pending))
  assert.equal(elapsedSeconds.value, null)
  pending.value = true
  assert.equal(elapsedSeconds.value, '0.0')
  now = 2100; tick()
  assert.equal(elapsedSeconds.value, '2.0')
  now = 2650; pending.value = false
  assert.equal(elapsedSeconds.value, '2.5')
  assert.equal(clears, 1)
  now = 4100; pending.value = true
  assert.equal(elapsedSeconds.value, '0.0')
  scope.stop()
  assert.equal(clears, 2)
})
