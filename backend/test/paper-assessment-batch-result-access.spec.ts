import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { PaperAssessmentBatchResultAccess } from '../src/learning-core/implementation/paper-assessment-batch-result-access'

const actor = { actorId: 'teacher:7', role: 'teacher' as const }
const context = { requestId: 'request-1', correlationId: 'correlation-1', occurredAt: '2026-08-30T00:00:00.000Z' }
const scope = 'course-content-binding:66666666-6666-4666-8666-666666666666' as const

test('PaperAssessmentBatchResultAccess returns only the current readable batch learners under the exact class and scope', async () => {
  let classQuery: any
  let learnerQuery: any
  let scopeQuery: any
  const access = new PaperAssessmentBatchResultAccess(
    {
      listAuthorizedClasses: async query => {
        classQuery = query
        return { classes: [{ classRef: 'class:8', displayName: '甲班', learnerCount: 2, accessScope: { role: 'head_teacher', coverage: 'class_summary' } }], auditRef: 'audit:1' }
      },
      listAuthorizedLearners: async query => {
        learnerQuery = query
        return {
          learners: [
            { learnerRef: 'student:10', displayName: '甲', assignments: [{ classRef: 'class:8', className: '甲班' }] },
            { learnerRef: 'student:12', displayName: '丙', assignments: [{ classRef: 'class:9', className: '乙班' }] },
          ],
          auditRef: 'audit:2',
        }
      },
    } as any,
    { listTeacherAssignableScopes: async query => {
      scopeQuery = query
      return { items: [{ lessonRef: 'lesson:9', bindingRef: scope, bindingVersion: 4 }], nextCursor: undefined }
    } } as any,
  )

  const result = await access.authorizeCurrent({
    actor, classRef: 'class:8', unitRef: 'lesson:9', teachingScopeRef: scope,
    learnerRefs: ['student:10', 'student:11', 'student:12'], context,
  })

  assert.deepEqual(result.readableLearnerRefs, ['student:10'])
  assert.match(result.decisionVersion, /^[a-f0-9]{64}$/)
  assert.deepEqual(classQuery, { actor, capability: 'teacher_class_context.read', context })
  assert.deepEqual(learnerQuery, { actor, capability: 'teacher_task.assign', context })
  assert.deepEqual(scopeQuery, { actor, classRef: 'class:8', limit: 100, context })
})

test('PaperAssessmentBatchResultAccess fails closed when the current class or teaching scope is gone', async () => {
  const classRevoked = new PaperAssessmentBatchResultAccess(
    {
      listAuthorizedClasses: async () => ({ classes: [], auditRef: 'audit:1' }),
      listAuthorizedLearners: async () => ({ learners: [], auditRef: 'audit:2' }),
    } as any,
    { listTeacherAssignableScopes: async () => ({ items: [{ lessonRef: 'lesson:9', bindingRef: scope, bindingVersion: 4 }] }) } as any,
  )
  await assert.rejects(classRevoked.authorizeCurrent({ actor, classRef: 'class:8', unitRef: 'lesson:9', teachingScopeRef: scope, learnerRefs: ['student:10'], context }), (error: any) => error?.code === 'access_revoked')

  const scopeRevoked = new PaperAssessmentBatchResultAccess(
    {
      listAuthorizedClasses: async () => ({ classes: [{ classRef: 'class:8', displayName: '甲班', learnerCount: 1, accessScope: { role: 'head_teacher', coverage: 'class_summary' } }], auditRef: 'audit:1' }),
      listAuthorizedLearners: async () => ({ learners: [], auditRef: 'audit:2' }),
    } as any,
    { listTeacherAssignableScopes: async () => ({ items: [] }) } as any,
  )
  await assert.rejects(scopeRevoked.authorizeCurrent({ actor, classRef: 'class:8', unitRef: 'lesson:9', teachingScopeRef: scope, learnerRefs: ['student:10'], context }), (error: any) => error?.code === 'access_revoked')
})

test('PaperAssessmentBatchResultAccess accepts an empty pre-item scope fence without reading the roster', async () => {
  let learnerReads = 0
  const access = new PaperAssessmentBatchResultAccess(
    {
      listAuthorizedClasses: async () => ({ classes: [{ classRef: 'class:8', displayName: '甲班', learnerCount: 1, accessScope: { role: 'head_teacher', coverage: 'class_summary' } }], auditRef: 'audit:1' }),
      listAuthorizedLearners: async () => { learnerReads += 1; return { learners: [], auditRef: 'audit:2' } },
    } as any,
    { listTeacherAssignableScopes: async () => ({ items: [{ lessonRef: 'lesson:9', bindingRef: scope, bindingVersion: 4 }] }) } as any,
  )
  const result = await access.authorizeCurrent({ actor, classRef: 'class:8', unitRef: 'lesson:9', teachingScopeRef: scope, learnerRefs: [], context })
  assert.deepEqual(result.readableLearnerRefs, [])
  assert.equal(learnerReads, 0)
})
