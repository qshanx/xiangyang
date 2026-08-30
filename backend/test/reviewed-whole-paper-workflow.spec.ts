import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { ReviewedWholePaperWorkflow } from '../src/learning-core/implementation/reviewed-whole-paper-workflow'

const actor = { actorId: 'teacher:7', role: 'teacher' as const }
const scope = {
  learnerRef: 'student:8' as const, classRef: 'class:3' as const, courseRef: 'course:5' as const,
  bindingRef: 'course-content-binding:11111111-1111-1111-1111-111111111111' as const, lessonRef: 'lesson:9' as const,
}

test('整卷 prepare 先证明范围，再经 LearningAsset 单次 OCR 形成页块，原件随后撤销', async () => {
  const calls: Array<{ name: string, value: any }> = []
  const workflow = new ReviewedWholePaperWorkflow(
    {
      resolveUploadScope: async input => { calls.push({ name: 'scope', value: input }); return scope },
      admit: async input => { calls.push({ name: 'admit', value: input }); return { attemptRef: input.attemptRef, assetRef: input.assetRef, replayed: false } },
    } as any,
    {
      beginRecognition: async input => { calls.push({ name: 'begin', value: input }); return { attemptVersion: 2, ocrGeneration: 1 } },
      completeRecognition: async input => { calls.push({ name: 'complete', value: input }); return { attempt: { attemptRef: input.attemptRef, state: 'review_required', attemptVersion: 3 } } },
      failRecognition: async input => { calls.push({ name: 'failed', value: input }); return { attemptRef: input.attemptRef, state: 'recognition_failed' } },
    } as any,
    {
      stageReviewedWholePaperIntake: async input => { calls.push({ name: 'stage', value: input }); return { assetRef: '22222222-2222-2222-2222-222222222222', expiresAt: '2026-09-01T00:00:00.000Z', replayed: false } },
      claimReviewedWholePaperIntakeForOcr: async input => { calls.push({ name: 'claim', value: input }); return { token: Symbol('ocr') } },
      revokeReviewedWholePaperIntake: async input => { calls.push({ name: 'revoke', value: input }) },
    } as any,
    { receive: async path => { calls.push({ name: 'receive', value: path }); return { receipt: 'ingress-receipt-x.json' } }, discard: async () => undefined },
    { recognize: async () => ({ status: 'completed', pageCount: 1, pages: [{ pageNumber: 1, text: '题面' }] }) },
  )
  const result = await workflow.prepare({
    actor, learnerRef: 'student:8', classRef: 'class:3', courseRef: 'course:5', bindingRef: scope.bindingRef,
    filePath: '/private/ingress/paper.png', fileName: 'paper.png', mimeType: 'image/png', contentHash: 'a'.repeat(64),
    context: { idempotencyKey: 'paper-key', requestId: 'request', correlationId: 'correlation', occurredAt: '2026-08-30T00:00:00.000Z' },
  })
  assert.deepEqual(result, { attemptRef: (calls.find(item => item.name === 'begin')!.value.attemptRef), state: 'review_required', attemptVersion: 3 })
  assert.deepEqual(calls.map(item => item.name), ['scope', 'receive', 'stage', 'admit', 'begin', 'claim', 'complete', 'revoke'])
  assert.equal(calls.find(item => item.name === 'admit')!.value.lessonRef, 'lesson:9')
  assert.equal(calls.find(item => item.name === 'complete')!.value.pages[0].text, '题面')
  assert.equal(JSON.stringify(calls).match(/correctAnswer|storageKey|questionRef/), null)
})
