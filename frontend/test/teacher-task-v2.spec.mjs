import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { decodeTeacherTaskRecovery, decodeTeacherTaskWorklist } from '../src/modules/teacher-task-v2.ts'

const iso = '2026-08-29T08:00:00.000Z'
const count = values => ({ denominator: 2, values, unknown: 0, completeness: 'complete' })
const targets = {
  correctionPending: count({ matching: 0, notMatching: 2 }),
  pending: count({ matching: 1, notMatching: 1 }), followUpInProgress: count({ matching: 1, notMatching: 1 }),
  needsReinforcement: count({ matching: 0, notMatching: 2 }), incompleteFollowUp: count({ matching: 0, notMatching: 2 }),
  temporarilyUnavailable: count({ matching: 0, notMatching: 2 }), feedbackPending: count({ matching: 0, notMatching: 2 }),
}
const card = {
  publicationRef: 'teacher-task-publication:9', classRef: 'class:4', title: '本周分数练习', taskType: 'practice',
  guidance: { reason: '巩固基础', estimatedMinutes: 20, completionCriteria: '完成练习', nextStep: '查看回收' }, scheduledFor: iso, dueAt: null,
  stateVersion: 1, createdAt: iso, publisher: { displayName: '王老师' }, targetSummary: { kind: 'learners', learnerCount: 2, provenance: 'fixed_target' },
  knowledgePointSummary: { total: 0, items: [], truncated: false }, publicationStatus: 'active', bucket: 'active',
  execution: count({ pending: 1, completed: 1, skipped: 0 }), closure: count({ unsubmitted: 1, correctionPending: 0, completed: 1, skipped: 0 }), followUp: count({ awaitingCompletion: 1, awaitingAssessment: 0, awaitingTeachback: 0, awaitingRetest: 0, finished: 1 }),
  effect: count({ notMeasurable: 0, pending: 0, inProgress: 1, needsReinforcement: 0, verifiedEffective: 1, incompleteFollowUp: 0, notApplicable: 0, temporarilyUnavailable: 0 }),
  feedbackPending: count({ matching: 0, notMatching: 2 }), completeness: 'complete', updatedAt: iso,
  allowedActions: { readRecovery: true, cancel: false, reissue: false, sendFeedback: false, addPrivateNote: false },
}

test('教师 V2 任务清单只接收授权班级的 canonical 投影', () => {
  const items = decodeTeacherTaskWorklist({
    view: 'teacher_task_worklist', contractVersion: 2, classRef: 'class:4', asOf: iso, viewRevision: 'a'.repeat(64),
    summary: { batches: { active: 1, needsAction: 0, ended: 0 }, targetDenominator: 2, targets, completeness: 'complete', updatedAt: iso },
    publications: [card], nextCursor: null,
  }, 4, 'active')
  assert.deepEqual(items, [{
    publicationRef: 'teacher-task-publication:9', title: '本周分数练习', bucket: 'active', publicationStatus: 'active',
    targetSummary: { kind: 'learners', learnerCount: 2, provenance: 'fixed_target' },
    knowledgePoints: { displayNames: [], total: 0, truncated: false },
    execution: { completeness: 'complete', hasExactCounts: true, counts: [{ key: 'pending', count: 1 }, { key: 'completed', count: 1 }, { key: 'skipped', count: 0 }] },
    closure: { completeness: 'complete', hasExactCounts: true, counts: [{ key: 'unsubmitted', count: 1 }, { key: 'correctionPending', count: 0 }, { key: 'completed', count: 1 }, { key: 'skipped', count: 0 }] },
    followUp: { completeness: 'complete', hasExactCounts: true, counts: [{ key: 'awaitingCompletion', count: 1 }, { key: 'awaitingAssessment', count: 0 }, { key: 'awaitingTeachback', count: 0 }, { key: 'awaitingRetest', count: 0 }, { key: 'finished', count: 1 }] },
    effect: { completeness: 'complete', hasExactCounts: true, counts: [{ key: 'notMeasurable', count: 0 }, { key: 'pending', count: 0 }, { key: 'inProgress', count: 1 }, { key: 'needsReinforcement', count: 0 }, { key: 'verifiedEffective', count: 1 }, { key: 'incompleteFollowUp', count: 0 }, { key: 'notApplicable', count: 0 }, { key: 'temporarilyUnavailable', count: 0 }] },
    completeness: 'complete', updatedAt: iso, canReadRecovery: true,
  }])
  assert.throws(() => decodeTeacherTaskWorklist({ view: 'teacher_task_worklist' }, 4, 'active'))
  assert.throws(() => decodeTeacherTaskWorklist({
    view: 'teacher_task_worklist', contractVersion: 2, classRef: 'class:4', asOf: iso, viewRevision: 'a'.repeat(64),
    summary: { batches: { active: 1, needsAction: 0, ended: 0 }, targetDenominator: 2, targets, completeness: 'complete', updatedAt: iso },
    publications: [{ ...card, execution: count({ pending: 2, completed: 1, skipped: 0 }) }], nextCursor: null,
  }, 4, 'active'))
})

test('教师任务回收不保留学生标识或私密文本', () => {
  const items = decodeTeacherTaskRecovery({
    view: 'teacher_task_recovery', publicationRef: 'teacher-task-publication:9', targets: [{
      targetRef: 'teacher-task-target:11', learnerRef: 'student:8', execution: 'completed', followUpStep: 'finished', effect: 'verified_effective',
      feedback: [{ feedbackRef: 'teacher-task-feedback:5', teacherRef: 'teacher:2', taskRef: 'daily-task:12', message: '已完成', correlationId: 'c1', stateVersion: 1, createdAt: iso }],
      privateNotes: [{ noteRef: 'teacher-task-private-note:abc123', learnerRef: 'student:8', message: '仅教师可见', createdAt: iso, supersedesNoteRef: null }],
    }],
  }, 9)
  assert.deepEqual(items, [{ execution: 'completed', followUpStep: 'finished', effect: 'verified_effective' }])
})

test('页面只接入 canonical V2 worklist 与 recovery 路由', async () => {
  const api = await readFile(new URL('../src/api/teacher-task-v2.ts', import.meta.url), 'utf8')
  const routes = await readFile(new URL('../src/router/index.ts', import.meta.url), 'utf8')
  assert.match(api, /learning-tasks\/worklist/)
  assert.match(api, /contract: 'v2'/)
  assert.match(api, /learning-task-publications\/\$\{publicationId\}\/recovery/)
  assert.match(routes, /name: 'TeacherTaskRecovery'/)
})
