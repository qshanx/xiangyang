import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { assertGrade3MathUpperProductionImport, assertGrade3MathUpperProductionPublish } from '../src/knowledge-admin/grade3-math-upper-production-import'
import { CoursesAdminController } from '../src/courses-admin/courses-admin.controller'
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

test('production Grade 3 import is the only public knowledge-admin ingress', () => {
  assert.equal(Reflect.getMetadata('isPublic', KnowledgeAdminController.prototype.importGrade3MathUpperProduction), true)
  assert.equal(Reflect.getMetadata('isPublic', KnowledgeAdminController.prototype.importVerifiedTextbookFromSourceBundle), undefined)
})

test('production Grade 3 publication has a single token-bound course ingress', () => {
  assert.equal(Reflect.getMetadata('isPublic', CoursesAdminController.prototype.publishGrade3MathUpperProduction), true)
  assert.equal(Reflect.getMetadata('isPublic', CoursesAdminController.prototype.bootstrapGrade3MathCourse), undefined)
})
