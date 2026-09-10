import * as assert from 'node:assert/strict'

/** Match expected object fields while retaining exact array lengths and order. */
export function assertObjectSubset(actual: unknown, expected: unknown): void {
  if (!expected || typeof expected !== 'object') {
    assert.deepStrictEqual(actual, expected)
    return
  }
  assert.ok(actual !== null && typeof actual === 'object', 'expected an object')
  if (Array.isArray(expected)) {
    assert.ok(Array.isArray(actual), 'expected an array')
    assert.strictEqual(actual.length, expected.length)
  }
  for (const key of Object.keys(expected)) {
    assert.ok(key in actual, `missing expected field: ${key}`)
    assertObjectSubset((actual as Record<string, unknown>)[key], (expected as Record<string, unknown>)[key])
  }
}
