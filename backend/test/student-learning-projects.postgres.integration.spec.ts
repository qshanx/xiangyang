import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaClient } from '@prisma/client'
import { randomUUID } from 'node:crypto'
import { PrismaContentAccessAdapter } from '../src/learning-core/content/adapters/prisma-content-access'
import { PrismaLearnerMaterialReadiness } from '../src/rag/learner-material-readiness'
import { PrismaContentCatalog } from '../src/learning-core/content/adapters/prisma-content-catalog'
import { PrismaLearningProjects } from '../src/learning-core/implementation/learning-projects'
import { TutorConversationHandler } from '../src/learning-core/implementation/tutor-conversation-handler'
import { PrismaTutorConversationKnowledgeBaseAccess } from '../src/learning-core/adapters/prisma/prisma-tutor-conversation-knowledge-base-access'

const url = process.env.LEARNING_PROJECT_TEST_DATABASE_URL
test('private learning projects retain conversation snapshots and retries across reloads', { skip: !url }, async () => {
  const target = new URL(url!)
  assert.ok(['127.0.0.1', 'localhost'].includes(target.hostname) && target.pathname === '/learning_projects_test', 'only a dedicated local test database is allowed')
  const prisma = new PrismaClient({ datasources: { db: { url } } })
  const suffix = randomUUID().slice(0, 8)
  try {
    const user = await prisma.user.create({ data: { username: `project-${suffix}`, password: 'test-only', name: '项目测试学生' } })
    const other = await prisma.user.create({ data: { username: `other-${suffix}`, password: 'test-only', name: '另一学生' } })
    const subject = await prisma.subject.create({ data: { code: `m-${suffix}`, name: '数学' } })
    const book = await prisma.knowledgeBase.create({ data: { name: '测试数学教材', subjectId: subject.id, createdById: user.id, parseStatus: 2, embeddingStatus: 2, totalChunks: 1,
      documents: { create: { fileName: 'synthetic.pdf', fileType: 'pdf', filePath: 'test-only', fileHash: 'a'.repeat(64),
        fileSizeBytes: 1, uploadedById: user.id, qualityStatus: 1, chunkStatus: 2,
        chunks: { create: { chunkIndex: 0, content: '合成复习材料', contentHash: 'b'.repeat(64), metadata: { pageStart: 1, pageEnd: 1 } } },
      } } } })
    const readiness = new PrismaLearnerMaterialReadiness(prisma, {
      getTarget: () => ({ model: 'synthetic', dimension: 2 }), isLexicalMode: () => true,
    })
    const catalog = new PrismaContentCatalog(prisma as any, new PrismaContentAccessAdapter(prisma as any),
      undefined, undefined, undefined, undefined, undefined, undefined, readiness)
    const projects = new PrismaLearningProjects(prisma, catalog)
    const handler = new TutorConversationHandler(prisma as any, undefined, undefined, new PrismaTutorConversationKnowledgeBaseAccess(prisma as any), projects, catalog)
    const project = await projects.create(user.id, '期末复习', suffix)
    assert.equal((await projects.create(user.id, '期末复习', suffix)).id, project.id)
    assert.deepEqual(await projects.list(other.id), [])
    await assert.rejects(projects.resolve(other.id, project.id, project.version), /项目不存在/)
    const configured = await projects.update(user.id, project.id, { ...project, kbIds: [book.id], requirements: '先给提示' })
    const actor = { actorId: `student:${user.id}`, role: 'student' as const }
    const context = { requestId: suffix, correlationId: suffix, idempotencyKey: suffix, occurredAt: new Date().toISOString() }
    const command = { type: 'create_tutor_conversation' as const, actor, context, subject: '客户端错误学科', grade: '', learningProjectId: project.id, learningProjectVersion: configured.version }
    const concurrent = await Promise.all(Array.from({ length: 5 }, () => handler.create(command)))
    const conversation = concurrent[0]
    assert.ok(concurrent.every(result => result.conversationRef === conversation.conversationRef), 'concurrent retries must return the same conversation')
    assert.equal(conversation.subject, '数学')
    assert.equal(conversation.learningRequirements, '先给提示')
    assert.equal((await handler.create(command)).conversationRef, conversation.conversationRef, 'retry must not duplicate a conversation')
    await projects.update(user.id, project.id, { ...configured, kbIds: [], requirements: '请详细解释' })
    assert.equal((await handler.create(command)).learningRequirements, '先给提示', 'a replay retains the original snapshot even after project edits')
    await assert.rejects(handler.create({ ...command, title: '不同的创建内容' }), /请求内容已改变/)
    const reloaded = await handler.list({ view: 'tutor_conversations', actor, context })
    assert.equal(reloaded.conversations.length, 1)
    assert.equal(reloaded.conversations[0].learningRequirements, '先给提示')
    assert.equal(reloaded.conversations[0].selectedKbIds, `[${book.id}]`)
    await assert.rejects(handler.create({ ...command, context: { ...context, idempotencyKey: `${suffix}-stale` } }), /已更新/)
    const general = await handler.create({ type: 'create_tutor_conversation', actor, context: { ...context, idempotencyKey: `${suffix}-general` }, subject: '数学', grade: '', knowledgeBaseRefs: [] })
    assert.equal(general.subject, '')
    assert.equal(general.selectedKbIds, '[]')
    assert.equal(general.learningProjectId, null)
    const conflictingContext = { ...context, idempotencyKey: `${suffix}-conflicting` }
    const conflicts = await Promise.allSettled(['第一次提交', '另一个提交'].map(title => handler.create({
      type: 'create_tutor_conversation', actor, context: conflictingContext, title, subject: '', grade: '', knowledgeBaseRefs: [],
    })))
    assert.equal(conflicts.filter(result => result.status === 'fulfilled').length, 1)
    const rejected = conflicts.find(result => result.status === 'rejected') as PromiseRejectedResult
    assert.equal(rejected.reason.code, 'invalid_command', 'conflicting content must not be accepted as an idempotent replay')
    await prisma.knowledgeBase.update({ where: { id: book.id }, data: { isActive: 0 } })
    await assert.rejects(projects.update(user.id, project.id, { ...configured, version: configured.version + 1 }), /不可用/)
  } finally { await prisma.$disconnect() }
})
