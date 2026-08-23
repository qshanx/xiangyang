import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildFeedbackEvidenceBundle } from '../src/knowledge-admin/benchmark-feedback-evidence'

test('benchmark 样本同时保留用户反馈和原回答教材来源', () => {
  const result = buildFeedbackEvidenceBundle({
    id: 31,
    userId: 9,
    rating: 'NOT_HELPFUL',
    category: 'SOURCE_WRONG',
    detail: '链接不是对应章节',
    correction: '应引用 PDF 第 71 页',
    questionSnapshot: '什么是周长？',
    answerSnapshot: '周长是……[S1]',
    sourcesSnapshot: [{ citationLabel: 'S1', documentId: 480, pageStart: 70 }],
    subject: '数学',
    knowledgeBaseId: 65,
    reviewStatus: 'PENDING',
    createdAt: new Date('2026-07-24T08:00:00.000Z'),
  })

  assert.equal(result.feedbackId, 31)
  assert.deepEqual(result.evidenceSources, [
    {
      kind: 'USER_FEEDBACK',
      feedbackId: 31,
      userId: 9,
      category: 'SOURCE_WRONG',
      detail: '链接不是对应章节',
      correction: '应引用 PDF 第 71 页',
      submittedAt: new Date('2026-07-24T08:00:00.000Z'),
    },
    {
      kind: 'ANSWER_SOURCE_SNAPSHOT',
      sources: [{ citationLabel: 'S1', documentId: 480, pageStart: 70 }],
    },
  ])
})
