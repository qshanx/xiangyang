import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { QuestionAuthoringOwner } from '../src/learning-core/content/implementation/question-authoring-owner'

const scope = {
  actor: { actorId: 'teacher:7' as const, role: 'teacher' as const },
  classRef: 'class:2',
  bindingRef: 'course-content-binding:11111111-1111-4111-8111-111111111111',
  courseRef: 'course:3',
  context: {
    idempotencyKey: 'written-response-1', requestId: 'request-1', correlationId: 'correlation-1',
    occurredAt: '2026-09-02T00:00:00.000Z',
  },
}

const noOtherDraftWrites = {
    importMarkdown: async () => assert.fail('unexpected importMarkdown'),
  reviseDraft: async () => assert.fail('not used'),
  publishDraft: async () => assert.fail('not used'),
  bindPublished: async () => assert.fail('not used'),
  copyAsDraft: async () => assert.fail('not used'),
  retirePublished: async () => assert.fail('not used'),
  listQuestions: async () => assert.fail('not used'),
  readQuestion: async () => assert.fail('not used'),
}

test('teacher can create a written-response draft with an importable scoring rubric', async () => {
  const writes: any[] = []
  const owner = new QuestionAuthoringOwner(
    { review: async () => assert.fail('not used') } as any,
    { authorizeContentScope: async () => assert.fail('writer owns the transaction-scoped authorization'), authorizePlacementScope: async () => assert.fail('not used') },
    {
      createDraft: async input => {
        writes.push(input)
        return { bankRef: 'question-bank:3', questionRef: 'question:9', authoringState: 'draft' as const, contentVersion: 1, placementVersion: 0 }
      },
      ...noOtherDraftWrites,
    },
  )

  await owner.createDraft({
    ...scope,
    draft: {
      type: 'written_response',
      title: '在直角三角形中，已知两条直角边，说明如何求斜边。',
      content: {
        scoringRubric: [
          { criterion: '写出勾股定理', points: 2 },
          { criterion: '代入已知边长并计算', points: 2 },
          { criterion: '写出斜边结论和单位', points: 1 },
        ],
      },
      correctAnswer: '设斜边为 c，则 c²=a²+b²，再取正平方根。',
      analysis: '先识别直角边和斜边，再依据勾股定理计算。',
      difficulty: 2,
      sourceLabel: '八年级数学教材导入',
    },
  })

  assert.equal(writes.length, 1)
  assert.equal(writes[0].draft.type, 'written_response')
  assert.deepEqual(writes[0].draft.content, {
    scoringRubric: [
      { criterion: '写出勾股定理', points: 2 },
      { criterion: '代入已知边长并计算', points: 2 },
      { criterion: '写出斜边结论和单位', points: 1 },
    ],
  })
})

test('teacher cannot create a written-response draft without scoring criteria', async () => {
  const owner = new QuestionAuthoringOwner(
    { review: async () => assert.fail('not used') } as any,
    { authorizeContentScope: async () => assert.fail('not used'), authorizePlacementScope: async () => assert.fail('not used') },
    { createDraft: async () => assert.fail('invalid draft must not be persisted'), ...noOtherDraftWrites },
  )

  await assert.rejects(() => owner.createDraft({
    ...scope,
    draft: {
      type: 'written_response',
      title: '说明解题过程',
      content: {},
      correctAnswer: '参考答案',
      analysis: '解析',
      difficulty: 2,
    },
  } as any), (error: any) => error?.code === 'invalid_command')
})
