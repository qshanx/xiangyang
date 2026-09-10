import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { ReviewedWholePaperPublicationRecoveryPump } from '../src/learning-core/implementation/reviewed-whole-paper-publication-recovery-pump'
import type { ReviewedWholePaperStore } from '../src/learning-core/implementation/reviewed-whole-paper-store'

const first = {
  attemptRef: 'reviewed-whole-paper:11111111-1111-1111-1111-111111111111',
  privacyOwnerRef: 'teacher:1' as const, expectedAttemptVersion: 4,
  receiptRef: '11111111-1111-1111-1111-111111111111',
}
const second = {
  attemptRef: 'reviewed-whole-paper:22222222-2222-2222-2222-222222222222',
  privacyOwnerRef: 'teacher:2' as const, expectedAttemptVersion: 7,
  receiptRef: '22222222-2222-2222-2222-222222222222',
}

test('publication recovery 只重放既有 receipt，单条失败不阻断后续', async () => {
  const calls: unknown[] = []
  const store = {
    listPendingPublicationRecoveries: async (input: unknown) => {
      assert.deepEqual(input, { limit: 2 })
      return [first, second]
    },
    finalizePublication: async (input: { receiptRef: string }) => {
      calls.push(input)
      if (input.receiptRef === first.receiptRef) throw new Error('unavailable')
      return { receiptRef: second.receiptRef, evidenceRef: 'learning-evidence:1', state: 'published' as const, replayed: false }
    },
  } as unknown as ReviewedWholePaperStore
  const pump = new ReviewedWholePaperPublicationRecoveryPump(store, () => '2026-08-30T10:00:00.000Z')

  assert.deepEqual(await pump.recover(2), { scanned: 2, recovered: 1, failed: 1 })
  assert.deepEqual(calls, [
    {
      ...first, finalizedByRef: 'system:reviewed_whole_paper_publication',
      occurredAt: '2026-08-30T10:00:00.000Z',
      requestId: `reviewed-whole-paper-recovery:${first.receiptRef}`,
      correlationId: `reviewed-whole-paper-recovery:${first.attemptRef}`,
    },
    {
      ...second, finalizedByRef: 'system:reviewed_whole_paper_publication',
      occurredAt: '2026-08-30T10:00:00.000Z',
      requestId: `reviewed-whole-paper-recovery:${second.receiptRef}`,
      correlationId: `reviewed-whole-paper-recovery:${second.attemptRef}`,
    },
  ])
})
