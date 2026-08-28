import * as assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import { PrismaClient } from '@prisma/client'

const databaseUrl = process.env.ISSUE108_DATABASE_URL

let savepointSequence = 0
async function expectPgReject(tx: any, operation: () => Promise<unknown>) {
  const savepoint = `issue108_expected_failure_${++savepointSequence}`
  await tx.$executeRawUnsafe(`SAVEPOINT ${savepoint}`)
  let failure: unknown
  try { await operation() } catch (error) { failure = error }
  assert.ok(failure, 'PostgreSQL should reject this invalid binding state')
  await tx.$executeRawUnsafe(`ROLLBACK TO SAVEPOINT ${savepoint}`)
}

function hash(value: string) { return createHash('sha256').update(value).digest('hex') }

test('PostgreSQL #108 binding migration enforces ready ranges, same-source scope and durable audit receipts', { skip: !databaseUrl }, async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  const rollback = new Error('issue108 fixture rollback')
  const suffix = `${process.pid}-${Date.now()}`
  try {
    const indexes = await prisma.$queryRawUnsafe<Array<{ indexname: string }>>(
      `SELECT indexname FROM pg_indexes WHERE tablename = 'course_content_scope_bindings' ORDER BY indexname`,
    )
    assert.ok(indexes.some(row => row.indexname === 'course_content_scope_bindings_one_active_scope'))
    assert.ok(indexes.some(row => row.indexname === 'course_content_scope_bindings_scope_fingerprint_generation_key'))
    const triggers = await prisma.$queryRawUnsafe<Array<{ tgname: string }>>(
      `SELECT tgname FROM pg_trigger WHERE tgname IN ('course_content_scope_binding_validate_guard', 'knowledge_point_lesson_reassignment_validate_guard') AND NOT tgisinternal ORDER BY tgname`,
    )
    assert.deepEqual(triggers.map(row => row.tgname), ['course_content_scope_binding_validate_guard', 'knowledge_point_lesson_reassignment_validate_guard'])

    await assert.rejects(prisma.$transaction(async tx => {
      const user = await tx.user.create({ data: { username: `issue108-user-${suffix}`, password: 'x', name: 'Issue108' } })
      const grade = await tx.grade.create({ data: { code: `g${suffix}`, name: 'Issue108' } })
      const subject = await tx.subject.create({ data: { code: `s${suffix}`, name: 'Issue108' } })
      const course = await tx.course.create({ data: { name: `issue108-course-${suffix}`, gradeId: grade.id, subjectId: subject.id } })
      const lesson = await tx.chapter.create({ data: { courseId: course.id, title: 'lesson', type: 'lesson' } })
      const unit = await tx.chapter.create({ data: { courseId: course.id, title: 'unit', type: 'unit' } })
      const point = await tx.knowledgePoint.create({ data: { chapterId: lesson.id, name: 'point' } })
      const archivedCourse = await tx.course.create({ data: { name: `issue108-archived-${suffix}`, gradeId: grade.id, subjectId: subject.id, status: 2 } })
      const archivedLesson = await tx.chapter.create({ data: { courseId: archivedCourse.id, title: 'archived lesson', type: 'lesson' } })
      const kb = await tx.knowledgeBase.create({ data: { name: `issue108-kb-${suffix}`, createdById: user.id } })
      const root = await tx.knowledgeDocument.create({ data: { knowledgeBaseId: kb.id, fileName: 'a.pdf', fileType: 'application/pdf', fileSizeBytes: 1, filePath: 'a.pdf', fileHash: hash('a'), uploadedById: user.id } })
      const otherRoot = await tx.knowledgeDocument.create({ data: { knowledgeBaseId: kb.id, fileName: 'b.pdf', fileType: 'application/pdf', fileSizeBytes: 1, filePath: 'b.pdf', fileHash: hash('b'), uploadedById: user.id } })
      const versionData = (documentId: number, generation: number, key: string) => ({
        versionRef: `document-version:${documentId}:${generation}:${suffix}`, documentId, generation, idempotencyKey: key,
        canonicalInputFingerprint: hash(`input-${key}`), attemptTokenHash: hash(`attempt-${key}`), stateVersion: 1,
        documentKind: 'textbook', retrievalMode: 'lexical', versionPolicyFingerprint: hash('policy'), status: 'building',
        sourceFileNameSnapshot: 'x.pdf', sourceFileType: 'application/pdf', sourceFileSizeBytes: 1, sourceFileHash: hash(key), createdById: user.id,
      })
      const ready = await tx.knowledgeDocumentVersion.create({ data: versionData(root.id, 1, `ready-${suffix}`) })
      const building = await tx.knowledgeDocumentVersion.create({ data: versionData(root.id, 2, `building-${suffix}`) })
      const other = await tx.knowledgeDocumentVersion.create({ data: versionData(otherRoot.id, 1, `other-${suffix}`) })
      const outline = await tx.documentOutlineVersion.create({ data: { outlineRef: `outline:${suffix}`, documentVersionId: ready.id, chapterNo: 1, chapterLabel: '1', chapterTitle: 'one', sortOrder: 1, confidence: 'high', contentHash: hash('outline') } })
      const otherOutline = await tx.documentOutlineVersion.create({ data: { outlineRef: `outline-other:${suffix}`, documentVersionId: other.id, chapterNo: 1, chapterLabel: '1', chapterTitle: 'other', sortOrder: 1, confidence: 'high', contentHash: hash('other-outline') } })
      const section = await tx.documentSectionVersion.create({ data: { sectionRef: `section:${suffix}`, documentVersionId: ready.id, outlineVersionId: outline.id, sectionNo: '1', sectionTitle: 'one', sortOrder: 1, contentHash: hash('section') } })
      await tx.knowledgeDocumentVersion.update({ where: { id: ready.id }, data: { status: 'ready', readyAt: new Date() } })
      await tx.knowledgeDocumentVersion.update({ where: { id: other.id }, data: { status: 'ready', readyAt: new Date() } })

      const bindingData = { documentVersionId: ready.id, outlineVersionId: outline.id, sectionVersionId: section.id, status: 'active', stateVersion: 1, createdById: user.id }
      const binding = await tx.courseContentScopeBinding.create({ data: { ...bindingData, bindingRef: `binding:${suffix}`, lessonId: lesson.id, scopeFingerprint: hash('scope'), generation: 1 } })
      await tx.courseContentScopeBindingIdempotency.create({ data: { actorId: user.id, idempotencyKey: `create:${suffix}`, fingerprintVersion: 'v1', commandFingerprint: hash('command'), bindingId: binding.id } })

      await expectPgReject(tx, () => tx.courseContentScopeBinding.create({ data: { ...bindingData, bindingRef: `unit:${suffix}`, lessonId: unit.id, scopeFingerprint: hash('unit'), generation: 1 } }))
      await expectPgReject(tx, () => tx.courseContentScopeBinding.create({ data: { ...bindingData, bindingRef: `building:${suffix}`, lessonId: lesson.id, documentVersionId: building.id, outlineVersionId: null, sectionVersionId: null, scopeFingerprint: hash('building'), generation: 1 } }))
      await expectPgReject(tx, () => tx.courseContentScopeBinding.create({ data: { ...bindingData, bindingRef: `cross-root:${suffix}`, lessonId: lesson.id, outlineVersionId: otherOutline.id, sectionVersionId: null, scopeFingerprint: hash('cross-root'), generation: 1 } }))
      await expectPgReject(tx, () => tx.courseContentScopeBinding.create({ data: { ...bindingData, bindingRef: `duplicate-generation:${suffix}`, lessonId: lesson.id, scopeFingerprint: hash('scope'), generation: 1 } }))
      await expectPgReject(tx, () => tx.courseContentScopeBinding.create({ data: { ...bindingData, bindingRef: `duplicate-active:${suffix}`, lessonId: lesson.id, scopeFingerprint: hash('scope'), generation: 2 } }))
      await expectPgReject(tx, () => tx.courseContentScopeBindingIdempotency.create({ data: { actorId: user.id, idempotencyKey: `create:${suffix}`, fingerprintVersion: 'v1', commandFingerprint: hash('another-command'), bindingId: binding.id } }))
      await expectPgReject(tx, () => tx.knowledgePointLessonReassignment.create({ data: { knowledgePointId: point.id, oldChapterId: lesson.id, newLessonId: unit.id, expectedUpdatedAt: point.updatedAt, reason: 'invalid target', actorId: user.id, idempotencyKey: `reassign:${suffix}`, commandFingerprint: hash('reassign') } }))
      await expectPgReject(tx, () => tx.$executeRawUnsafe(
        `INSERT INTO course_content_scope_bindings (binding_ref, lesson_id, document_version_id, scope_fingerprint, generation, status, state_version, created_by_id)
         VALUES ($1, $2, $3, $4, $5, 'active', 1, $6)`,
        `archived-binding:${suffix}`, archivedLesson.id, ready.id, hash('archived-binding'), 1, user.id,
      ))
      await expectPgReject(tx, () => tx.$executeRawUnsafe(
        `INSERT INTO knowledge_point_lesson_reassignments (knowledge_point_id, old_chapter_id, new_lesson_id, expected_updated_at, reason, actor_id, idempotency_key, command_fingerprint)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        point.id, lesson.id, archivedLesson.id, point.updatedAt, 'archived target', user.id, `archived-reassign:${suffix}`, hash('archived-reassign'),
      ))
      await expectPgReject(tx, () => tx.knowledgeDocumentVersion.delete({ where: { id: ready.id } }))
      await expectPgReject(tx, () => tx.documentOutlineVersion.delete({ where: { id: outline.id } }))
      throw rollback
    }), rollback)
  } finally {
    await prisma.$disconnect()
  }
})

test('PostgreSQL #108 concurrent active binding inserts converge to one scope row', { skip: !databaseUrl }, async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  const concurrentPrisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  const suffix = `${process.pid}-${Date.now()}`
  try {
    // This fixture intentionally stays in the dedicated #108 database: a ready
    // version is immutable by design and must not be deleted to tidy a test.
    const user = await prisma.user.create({ data: { username: `i108-c-user-${suffix}`, password: 'x', name: 'Issue108' } })
    const grade = await prisma.grade.create({ data: { code: `cg${process.pid}${Date.now()}`.slice(0, 20), name: 'Issue108' } })
    const subject = await prisma.subject.create({ data: { code: `cs${process.pid}${Date.now()}`.slice(0, 20), name: 'Issue108' } })
    const course = await prisma.course.create({ data: { name: `i108-c-course-${suffix}`, gradeId: grade.id, subjectId: subject.id } })
    const lesson = await prisma.chapter.create({ data: { courseId: course.id, title: 'lesson', type: 'lesson' } })
    const kb = await prisma.knowledgeBase.create({ data: { name: `i108-c-kb-${suffix}`, createdById: user.id } })
    const root = await prisma.knowledgeDocument.create({ data: { knowledgeBaseId: kb.id, fileName: 'c.pdf', fileType: 'application/pdf', fileSizeBytes: 1, filePath: 'c.pdf', fileHash: hash(`c-${suffix}`), uploadedById: user.id } })
    const version = await prisma.knowledgeDocumentVersion.create({ data: {
      versionRef: `document-version:concurrent:${suffix}`, documentId: root.id, generation: 1, idempotencyKey: `concurrent-${suffix}`,
      canonicalInputFingerprint: hash(`input-${suffix}`), attemptTokenHash: hash(`attempt-${suffix}`), stateVersion: 1,
      documentKind: 'textbook', retrievalMode: 'lexical', versionPolicyFingerprint: hash('policy'), status: 'building',
      sourceFileNameSnapshot: 'c.pdf', sourceFileType: 'application/pdf', sourceFileSizeBytes: 1, sourceFileHash: hash(`c-${suffix}`), createdById: user.id,
    } })
    await prisma.knowledgeDocumentVersion.update({ where: { id: version.id }, data: { status: 'ready', readyAt: new Date() } })

    const fingerprint = hash(`concurrent-scope-${suffix}`)
    const create = (client: PrismaClient, generation: number) => client.$transaction(async tx => {
      await tx.$executeRawUnsafe('SELECT pg_sleep(0.15)')
      return tx.courseContentScopeBinding.create({ data: {
        bindingRef: `binding:concurrent:${generation}:${suffix}`, lessonId: lesson.id, documentVersionId: version.id,
        scopeFingerprint: fingerprint, generation, status: 'active', stateVersion: 1, createdById: user.id,
      } })
    })
    const outcomes = await Promise.allSettled([create(prisma, 1), create(concurrentPrisma, 2)])
    assert.equal(outcomes.filter(item => item.status === 'fulfilled').length, 1, outcomes.map(item => item.status === 'rejected' ? String(item.reason) : 'fulfilled').join('\n'))
    assert.equal(outcomes.filter(item => item.status === 'rejected').length, 1)
    assert.equal(await prisma.courseContentScopeBinding.count({ where: { scopeFingerprint: fingerprint, status: 'active' } }), 1)
  } finally {
    await prisma.$disconnect()
    await concurrentPrisma.$disconnect()
  }
})
