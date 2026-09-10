import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { ReviewedWholePaperIntake } from '../src/learning-core/implementation/reviewed-whole-paper-intake'

const command = {
  actor: { actorId: 'teacher:1', role: 'teacher' as const },
  attemptRef: 'reviewed-whole-paper:11111111-1111-1111-1111-111111111111',
  learnerRef: 'student:2', classRef: 'class:3', courseRef: 'course:4', lessonRef: 'lesson:5',
  bindingRef: 'course-content-binding:22222222-2222-2222-2222-222222222222',
  assetRef: '33333333-3333-3333-3333-333333333333', assetContentHash: 'a'.repeat(64),
  context: { requestId: 'request-1', correlationId: 'correlation-1', occurredAt: '2026-08-30T00:00:00.000Z' },
}

const scope = {
  bindingRef: command.bindingRef, bindingVersion: 7, contentRef: 'knowledge-base:1', contentTitle: '内容',
  courseRef: command.courseRef, courseTitle: '课程', lessonRef: command.lessonRef, lessonTitle: '课时',
  documentRef: 'document:1', documentVersionRef: 'document-version:1:1', documentVersionGeneration: 1,
  documentTitle: '教材', subject: '数学', grade: null, textbook: null, knowledgePoints: [],
}

function fixture(overrides: { admissionReplayed?: boolean, createError?: Error, scope?: typeof scope } = {}) {
  const calls: string[] = []
  const content = {
    resolveTeacherPaperScope: async () => ({ classRef: command.classRef, learnerRef: command.learnerRef, lessonRef: command.lessonRef, teachingScopeRef: command.bindingRef, teachingScopeVersion: 7 }),
    listTeacherAssignableScopes: async () => ({ items: [overrides.scope || scope] }),
  }
  const assets = {
    admitReviewedWholePaperIntake: async () => { calls.push('admit'); return { assetRef: command.assetRef, replayed: overrides.admissionReplayed || false } },
    revokeReviewedWholePaperIntake: async () => { calls.push('revoke') },
  }
  const attempts = {
    createAttempt: async () => {
      calls.push('create')
      if (overrides.createError) throw overrides.createError
      return { attempt: { attemptRef: command.attemptRef }, replayed: false }
    },
  }
  return { intake: new ReviewedWholePaperIntake(content as any, assets as any, attempts as any), calls }
}

test('整卷 intake 先重验授权 content scope，再绑定 asset 与 attempt', async () => {
  const { intake, calls } = fixture()
  assert.deepEqual(await intake.admit(command), { attemptRef: command.attemptRef, assetRef: command.assetRef, replayed: false })
  assert.deepEqual(calls, ['admit', 'create'])
})

test('课程或 binding 不在当前授权目录时，在 asset admission 前失败关闭', async () => {
  const { intake, calls } = fixture({ scope: { ...scope, courseRef: 'course:9' } })
  await assert.rejects(() => intake.admit(command), /范围已失效/)
  assert.deepEqual(calls, [])
})

test('仅本次新建 admission 在 attempt 创建失败时补偿撤销', async () => {
  const created = fixture({ createError: new Error('store_unavailable') })
  await assert.rejects(() => created.intake.admit(command), /store_unavailable/)
  assert.deepEqual(created.calls, ['admit', 'create', 'revoke'])

  const replay = fixture({ admissionReplayed: true, createError: new Error('store_unavailable') })
  await assert.rejects(() => replay.intake.admit(command), /store_unavailable/)
  assert.deepEqual(replay.calls, ['admit', 'create'])
})
