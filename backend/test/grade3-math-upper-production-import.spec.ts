import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { assertGrade3MathUpperProductionImport, assertGrade3MathUpperProductionPublish } from '../src/knowledge-admin/grade3-math-upper-production-import'
import { CoursesAdminController } from '../src/courses-admin/courses-admin.controller'
import { grade3MathUpperStudentLessonContent } from '../src/courses-admin/grade3-math-course-bootstrap.service'
import { KnowledgeAdminController } from '../src/knowledge-admin/knowledge-admin.controller'

const config = {
  knowledgeBaseId: 58,
  sourceTextbookSha256: 'a'.repeat(64),
  manifestSha256: 'b'.repeat(64),
  questionBankManifestSha256: 'c'.repeat(64),
  sourceBundleRef: 'curriculum-source-bundle:11111111-1111-4111-8111-111111111111',
  tokenSha256: '24ae0760ace9e72e621d86a4acaabeb9605e357da50c8ce942f9f4bbac8f2295',
  expiresAt: '2026-09-08T03:30:00.000Z',
} as const

test('production Grade 3 import accepts only the reviewed manifest and one-time token', () => {
  assert.doesNotThrow(() => assertGrade3MathUpperProductionImport({
    token: 'grade3-token', manifestSha256: config.manifestSha256, now: new Date('2026-09-07T03:00:00.000Z'),
  }, config))
})

test('production Grade 3 publish accepts only the reviewed question manifest and one-time token', () => {
  assert.doesNotThrow(() => assertGrade3MathUpperProductionPublish({
    token: 'grade3-token', questionBankManifestSha256: config.questionBankManifestSha256!, now: new Date('2026-09-07T03:00:00.000Z'),
  }, config))
  assert.throws(() => assertGrade3MathUpperProductionPublish({
    token: 'grade3-token', questionBankManifestSha256: 'd'.repeat(64), now: new Date('2026-09-07T03:00:00.000Z'),
  }, config))
})

test('production Grade 3 import rejects an altered manifest, token, or expired request', () => {
  assert.throws(() => assertGrade3MathUpperProductionImport({ token: 'grade3-token', manifestSha256: 'c'.repeat(64), now: new Date('2026-09-07T03:00:00.000Z') }, config))
  assert.throws(() => assertGrade3MathUpperProductionImport({ token: 'wrong', manifestSha256: config.manifestSha256, now: new Date('2026-09-07T03:00:00.000Z') }, config))
  assert.throws(() => assertGrade3MathUpperProductionImport({ token: 'grade3-token', manifestSha256: config.manifestSha256, now: new Date('2026-09-08T03:30:00.001Z') }, config))
})

test('expired Grade 3 production ingress remains unavailable and current imports require authentication', () => {
  assert.equal('importGrade3MathUpperProduction' in KnowledgeAdminController.prototype, false)
  assert.equal(Reflect.getMetadata('isPublic', KnowledgeAdminController.prototype.importVerifiedTextbookFromSourceBundle), undefined)
  assert.equal('publishGrade3MathUpperProduction' in CoursesAdminController.prototype, false)
  assert.equal(Reflect.getMetadata('isPublic', KnowledgeAdminController.prototype.importVerifiedTextbook), undefined)
  assert.equal(Reflect.getMetadata('isPublic', CoursesAdminController.prototype.bootstrapGrade3MathCourse), undefined)
})

test('grade 3 course starter content exposes the reviewed knowledge point to students', () => {
  const content = grade3MathUpperStudentLessonContent({
    title: '观察物体', knowledgePoint: { name: '从不同位置观察物体', description: '辨认从不同位置观察物体时看到的图形。' },
  })
  assert.match(content.introduction, /从不同位置观察物体/)
  assert.match(content.knowledgePoints[0].content, /教材 RAG/)
})
