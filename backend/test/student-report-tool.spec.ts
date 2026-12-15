import { reportSourceFingerprint } from '../src/learning-core/learning-report/implementation/report-source-reader'
import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { decideReportIntent, StudentReportTool, shanghaiDayBounds } from '../src/student/student-report-tool'
const reportId = 'b6359d28-65ab-40f7-9b03-f536c5e30c59'
for (const [question, decision] of [
  ['生成 Word 学习报告', { action: 'generate', instruction: '整理学习内容', subjects: ['数学'] }],
  ['修改刚才报告的数学部分', { action: 'revise', reportId, baseVersion: 1, instruction: '补充数学', includeNewMessages: false }],
  ['Word 报告是什么意思', { action: 'chat' }],
  ['修改刚才报告', { action: 'clarify', question: '需要修改哪份报告？' }],
] as const) test(`structured intent: ${question}`, async () => {
  assert.deepEqual(await decideReportIntent(async () => JSON.stringify(decision), { instruction: question, reports: [], history: [], subjects: ['数学'] }), decision)
})
test('invalid model decisions cannot choose actor or arbitrary file paths', async () => {
  await assert.rejects(decideReportIntent(async () => JSON.stringify({ action: 'generate', instruction: 'test', subjects: [], userId: 99 }), { instruction: '', reports: [], history: [], subjects: [] }))
})
test('Shanghai calendar days become inclusive UTC instants', () => {
  assert.deepEqual(shanghaiDayBounds('2026-09-29', '2026-09-29'), { from: '2026-09-28T16:00:00.000Z', to: '2026-09-29T15:59:59.999Z' })
  assert.throws(() => shanghaiDayBounds('2026-02-30', null))
})
function fixture(decision: unknown, owned = true, version = 1) {
  const calls: any[] = []
  const message = { id: 5, sequence: 9, content: '生成报告' }
  const history: Array<{ role: string; content: string }> = []
  const prisma: any = {
    chatSession: { findFirst: async () => owned ? { id: 10, userId: 7, selectedModelId: 42, subject: '数学' } : null },
    aiModel: { findFirst: async () => ({ id: 42 }) },
    chatMessage: { findFirst: async () => message, findMany: async () => history },
    learningReport: { findMany: async () => message.sequence === 1 ? [] : [{ id: reportId, publishedVersion: version }], findFirst: async () => owned ? { id: reportId, publishedVersion: version } : null },
    learningReportVersion: { findFirst: async () => ({ scope: { sessionId: 10, cutoffSequence: 6, subjects: ['数学'], from: null, to: null } }) },
  }
  const tool = new StudentReportTool(prisma, { request: async (input: any) => { calls.push(input); return { id: 'job' } } } as any,
    { completeWithModelMessages: async (model: number) => { assert.equal(model, 42); return JSON.stringify(decision) } } as any)
  return { tool, calls, message, history }
}

test('自带数据制表且明确不要写学习报告时，分类错误也不创建任务或追问报告', async () => {
  const data = '下面是两组实验读数，单位为厘米。甲组 12.30、12.45、12.60，乙组 10.20、10.50、10.80。请按组别、第一次、第二次、第三次、最小值、最大值、平均值制成七列表格，保留两位小数。再用甲减乙，依次给出三次差值和差值的平均数，用两条有序发现和一个公式复核。'
  const generate = { action: 'generate', instruction: '生成学习报告', subjects: [] }
  for (const decision of [generate, { action: 'clarify', question: '修改哪份？' },
    { action: 'revise', reportId, baseVersion: 1, instruction: '补充实验', includeNewMessages: false }]) {
    const f = fixture(decision)
    f.message.content = data + '不要写学习报告。'
    assert.equal(await f.tool.route(10, 7, 5), null)
    assert.equal(f.calls.length, 0)
  }
  for (const suffix of ['不要写学习报告。请另做一份周报。', '不要写学习报告的附录，只生成正文。']) {
    const f = fixture(generate)
    f.message.content = data + suffix
    await f.tool.route(10, 7, 5)
    assert.equal(f.calls.length, 1)
  }
})

test('本轮自带数据的制表题不触发历史报告生成、修改或澄清，明确索取报告时保留原流程', async () => {
  const table = 'A组 3、1、8，B组 6、5、2，请用表格对比平均数。'
  const generate = { action: 'generate', instruction: '整理学习内容', subjects: [] }
  const revise = { action: 'revise', reportId, baseVersion: 1, instruction: '补充数学', includeNewMessages: false }
  const clarify = { action: 'clarify', question: '需要修改哪份报告？' }
  for (const decision of [generate, revise, clarify]) {
    for (const prefix of [
      '请把两组数据放进表格。', '请在表格前面加二级标题“测量记录”。', '这是刚才我自己测的数据。',
      '在表格末尾增加一列平均数。', '第二节课测量的数据，请加上平均值。', '这是第二节加速度实验的数据。',
    ]) {
      const f = fixture(decision)
      f.history.push({ role: 'assistant', content: '学习报告已生成，可下载 Word。' })
      f.message.content = prefix + table
      assert.equal(await f.tool.route(10, 7, 5), null, prefix)
      assert.equal(f.calls.length, 0)
    }
  }
  for (const suffix of ['请顺便整理成 Word。', '请做成一份周报。']) {
    const f = fixture(generate)
    f.message.content = table + suffix
    await f.tool.route(10, 7, 5)
    assert.equal(f.calls.length, 1)
    assert.equal(f.calls[0].reportId, null)
  }
  for (const instruction of ['把上面那份的数学部分再详细一点。', '把数据放进刚才的第二节。', '请在刚才的第二节增加以下对比表格。']) {
    const revision = fixture(revise)
    revision.message.content = instruction + table
    await revision.tool.route(10, 7, 5)
    assert.equal(revision.calls.length, 1)
    assert.equal(revision.calls[0].reportId, reportId)
  }
  const first = fixture(generate)
  first.message.sequence = 1
  first.message.content = '请生成学习报告'
  assert.deepEqual(await first.tool.route(10, 7, 5), { content: '当前对话还没有学习记录，先完成学习后再整理报告。' })
  assert.equal(first.calls.length, 0)
})

for (const instruction of [
  '在第二节增加一个对比表格：A组3、1、8，B组6、5、2。',
  '请把以下数据做成表格补到末尾：A组3、1、8，B组6、5、2。',
]) test(`已有报告的定向制表保留修订与澄清：${instruction}`, async () => {
  const revision = fixture({ action: 'revise', reportId, baseVersion: 1, instruction, includeNewMessages: false })
  revision.message.content = instruction
  revision.history.push({ role: 'assistant', content: '已生成学习报告。' })
  const result = await revision.tool.route(10, 7, 5)
  assert.equal(revision.calls.length, 1)
  assert.equal(result?.job?.id, 'job')
  const [command] = revision.calls
  assert.equal(command.reportId, reportId)
  assert.equal(command.baseVersion, 1)
  assert.equal(command.instruction, instruction)
  assert.equal(command.requestKey, 'report-message:5')
  assert.equal(command.scope.cutoffSequence, 6)

  const ambiguous = fixture({ action: 'clarify', question: '需要修改哪份报告？' })
  ambiguous.message.content = instruction
  assert.deepEqual(await ambiguous.tool.route(10, 7, 5), { content: '需要修改哪份报告？' })
  assert.equal(ambiguous.calls.length, 0)

  for (const decision of [{ action: 'chat' }, { action: 'generate', instruction, subjects: [] }]) {
    const ordinary = fixture(decision)
    ordinary.message.content = instruction
    assert.equal(await ordinary.tool.route(10, 7, 5), null)
    assert.equal(ordinary.calls.length, 0)
  }
  const noReport = fixture({ action: 'clarify', question: '需要修改哪份报告？' })
  noReport.message.sequence = 1
  noReport.message.content = instruction
  assert.equal(await noReport.tool.route(10, 7, 5), null)
  assert.equal(noReport.calls.length, 0)
})

test('generation binds actor/session/cutoff and a stable request key to the stored message', async () => {
  const { tool, calls } = fixture({ action: 'generate', instruction: '数学', subjects: ['数学'] })
  await tool.route(10, 7, 5)
  assert.deepEqual(calls[0].actor, { userId: 7, role: 'student' })
  assert.equal(calls[0].scope.sessionId, 10); assert.equal(calls[0].scope.cutoffSequence, 8)
  assert.equal(calls[0].requestKey, 'report-message:5')
})
test('other students cannot route a tool', async () => {
  const { tool, calls } = fixture({ action: 'chat' }, false)
  await assert.rejects(tool.route(10, 7, 5), /forbidden/); assert.equal(calls.length, 0)
})
test('revision must match an owned current version and preserve original scope', async () => {
  const decision = { action: 'revise', reportId, baseVersion: 1, instruction: '补充', includeNewMessages: false }
  const ok = fixture(decision); await ok.tool.route(10, 7, 5)
  assert.equal(ok.calls[0].scope.cutoffSequence, 6)
  const stale = fixture(decision, true, 2)
  await assert.rejects(stale.tool.route(10, 7, 5), /version_conflict/)
  assert.equal(stale.calls.length, 0)
})

test('report progress reads the scoped saved job and leaves unrelated conversation alone', async () => {
  const jobId = '6368e90a-7e86-47a9-bda2-5030ae38cca2'
  const queries: any[] = []
  let question = '请问，刚才的 Word 学习报告生成进度如何？'
  let attachedReportSession = 10
  let modelCalls = 0
  const prisma: any = {
    chatSession: { findFirst: async ({ where }: any) => where.id === 10 && where.userId === 7 ? { id: 10, selectedModelId: 42 } : null },
    chatMessage: {
      findFirst: async ({ where }: any) => {
        if (where.role === 'user') return { id: 5, sequence: 9, content: question }
        assert.equal(where.sessionId, 10)
        if (where.sequence === 8) {
          assert.deepEqual(where.contentType, { in: ['learning_report', 'report_progress'] })
          return null // An ordinary answer was immediately before this question.
        }
        assert.equal(where.contentType, 'learning_report')
        assert.deepEqual(where.sequence, { lt: 9 })
        return { attachments: [{ type: 'learning_report', jobId, reportId, version: 2 }] }
      },
      findMany: async () => [],
    },
    aiModel: { findFirst: async () => ({ id: 42 }) },
    learningReport: {
      findMany: async () => [],
      findFirst: async ({ where }: any) => {
        assert.deepEqual(where, { id: reportId, learnerId: 7, sessionId: 10, publishedVersion: { lt: 2 } })
        return where.sessionId === attachedReportSession ? { id: reportId } : null
      },
    },
  }
  const tool = new StudentReportTool(prisma, {
    job: async (actor: unknown, id: string) => { queries.push({ actor, id }); return { id, reportId, requestedVersion: 2, status: 'failed', errorCode: 'test_only' } },
  } as any, { completeWithModelMessages: async () => { modelCalls++; return JSON.stringify({ action: 'chat' }) } } as any)
  assert.deepEqual(await tool.route(10, 7, 5), { content: '这次报告未生成成功，可以重试。', contentType: 'report_progress' })
  assert.deepEqual(queries, [{ actor: { userId: 7, role: 'student' }, id: jobId }])
  assert.equal(modelCalls, 0)
  for (const ordinary of ['还没好吗？', 'Word 报告是什么意思？', '报告好了吗，顺便再讲一道题']) {
    question = ordinary
    assert.equal(await tool.route(10, 7, 5), null)
  }
  assert.equal(modelCalls, 2); assert.equal(queries.length, 1)
  question = '报告好了没？'
  attachedReportSession = 11
  assert.equal(await tool.route(10, 7, 5), null)
  assert.equal(queries.length, 1)
  await assert.rejects(tool.route(10, 8, 5), /report_source_forbidden/)
  assert.equal(queries.length, 1)
})

import { PrismaClient } from '@prisma/client'
import { randomUUID, createHash } from 'node:crypto'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { StudentService } from '../src/student/student.service'
import { reportHttpError, StudentReportController } from '../src/student/student-report.controller'
import { ReportService } from '../src/learning-core/learning-report/implementation/report-service'
import { PrismaReportStore } from '../src/learning-core/learning-report/adapters/prisma-report-store'
import { PrivateReportFiles } from '../src/learning-core/learning-report/adapters/private-report-files'
import { ReportLifecycle } from '../src/learning-core/learning-report/implementation/report-lifecycle'
import { LearningAssetOwner } from '../src/learning-core/learning-asset/learning-asset-owner'
import { PrismaLearningAssetStore } from '../src/learning-core/learning-asset/prisma-learning-asset-store'
import { PrivateLearningAssetBlobStore } from '../src/learning-core/learning-asset/private-learning-asset-blob-store'
import sharp = require('sharp')
import type { ReportContent } from '../src/learning-core/learning-report/public/v1/learning-report.interface'

const databaseUrl = process.env.LEARNING_REPORT_TEST_DATABASE_URL
test('isolated PostgreSQL: formal turn replay, worker recovery, real DOCX, failure retry, ownership', { skip: !databaseUrl, timeout: 90000 }, async () => {
  const target = new URL(databaseUrl!); assert.equal(target.hostname, '127.0.0.1'); assert.equal(target.pathname, '/learning_report_test')
  const db = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  const directory = await mkdtemp(join(tmpdir(), 'report-task4-'))
  try {
    const student = await db.user.create({ data: { username: `task4-${randomUUID()}`, name: '报告学生', password: 'test-only' } })
    const other = await db.user.create({ data: { username: `task4-${randomUUID()}`, name: '另一学生', password: 'test-only' } })
    const role = await db.role.upsert({ where: { name: 'student' }, create: { name: 'student', displayName: '学生' }, update: {} })
    await db.userRole.createMany({ data: [student.id, other.id].map(userId => ({ userId, roleId: role.id })) })
    const assetDirectory = join(directory, 'assets'); await mkdir(assetDirectory)
    const png = await sharp({ create: { width: 20, height: 12, channels: 3, background: '#009966' } }).png().toBuffer()
    const assetRef = randomUUID(), foreignRef = randomUUID()
    for (const [ref, ownerId] of [[assetRef, student.id], [foreignRef, other.id]] as const) {
      const privateObjectKey = `asset-${ref}`; await writeFile(join(assetDirectory, privateObjectKey), png)
      await db.learningAsset.create({ data: { publicRef: ref, ownerId, originalName: '题图.png', detectedType: 'image', detectedMime: 'image/png', sizeBytes: png.length,
        sha256: createHash('sha256').update(png).digest('hex'), privateObjectKey, status: 'claimed', expiresAt: new Date(Date.now() + 86400000) } })
    }
    const blobs = new PrivateLearningAssetBlobStore(assetDirectory)
    const owner = new LearningAssetOwner(new PrismaLearningAssetStore(db), blobs, {} as any)
    const model = await db.aiModel.create({ data: { name: '报告专项模型', provider: 'ollama', modelCode: 'test-only', encryptedApiKey: '', maxTokensLimit: 16000, allowStudentSelect: 1, isActive: 1, connectionStatus: 1 } })
    const session = await db.chatSession.create({ data: { userId: student.id, selectedModelId: model.id, selectedKbIds: '[]', subject: '数学' } })
    await db.chatMessage.createMany({ data: [{ sessionId: session.id, sequence: 1, role: 'user', content: '1/2+1/2 我算成 1/4。', attachments: [{ assetRef }, { assetRef: foreignRef }] }, { sessionId: session.id, sequence: 2, role: 'assistant', content: '同分母相加分母不变，结果是 1。' }] })
    let decisions = 0, failGeneration = false
    const llm: any = { completeWithModelMessages: async (modelId: number, messages: any[]) => {
      assert.equal(modelId, model.id)
      const payload = JSON.parse(messages[1].content)
      if (payload.reports) { decisions++; return JSON.stringify({ action: 'generate', instruction: '整理报告', subjects: ['数学'] }) }
      if (failGeneration) throw new Error('synthetic model failure')
      if (payload.materials.messages) { assert.deepEqual(payload.materials.assetIds, [assetRef]); assert.ok(payload.materials.limitations.some((text: string) => text.startsWith('attachment_unavailable'))); return JSON.stringify({ coveredMessageIds: payload.materials.messages.map((m: any) => m.id), notes: payload.materials.messages.map((m: any) => ({ messageIds: [m.id], summary: m.content, basis: 'observed', subject: '数学' })), limitations: [] }) }
      if ('previous' in payload) {
        const kinds = ['goals', 'diagnosis', 'mistakes', 'explanation', 'practice', 'plan', 'answers', 'self_check'] as const
        const content: ReportContent = { schemaVersion: 1, title: '分式学习报告', learnerName: payload.context.learnerName, scope: payload.context.scope,
          sections: kinds.map(kind => ({ id: kind, kind, title: kind, subject: ['diagnosis', 'mistakes', 'explanation', 'practice'].includes(kind) ? '数学' : null,
            items: [{ id: `${kind}-item`, title: kind, basis: 'suggested', evidenceRefs: [], questionIds: kind === 'practice' ? ['q1'] : [], answerFor: kind === 'answers' ? ['q1'] : [], blocks: [{ kind: 'paragraph', content: [{ kind: 'text', text: kind === 'practice' ? '1/2+1/2 = ?' : kind === 'answers' ? '1' : '同分母相加。' }] }] }] })), limitations: [] }
        content.sections[0].items[0].blocks.push({ kind: 'image', assetId: assetRef, alt: '原始题图' })
        return JSON.stringify({ coveredMessageIds: payload.materials.notes.flatMap((n: any) => n.coveredMessageIds), content })
      }
      return JSON.stringify(payload.materials.independentAnswers ? { results: [{ questionId: 'q1', consistent: true, verified: true }] } : { answers: [{ questionId: 'q1', answer: '1' }] })
    } }
    const store = new PrismaReportStore(db), reports = new ReportService(store), files = new PrivateReportFiles(directory)
    const tool = new StudentReportTool(db, reports, llm)
    const service = new StudentService(db, {} as any, llm, {} as any, {} as any, { selectForAnswer: () => [] } as any,
      undefined, undefined, undefined, undefined, undefined, undefined, tool)
    const context: any = { idempotencyKey: 'report-turn-task4' }
    const events: any[] = []
    for await (const event of service.streamMessage(session.id, student.id, '报告学生', { content: '把刚才内容生成 Word 报告', learningMode: 'socratic_guidance' }, context)) events.push(event)
    const completed = events.at(-1); const attachment = completed.assistantMessage.attachments[0]
    assert.equal(completed.type, 'completed'); assert.equal(attachment.type, 'learning_report')
    assert.equal((await reports.job({ userId: student.id, role: 'student' }, attachment.jobId)).status, 'collecting')
    const replay = await service.sendMessage(session.id, student.id, { content: '把刚才内容生成 Word 报告', learningMode: 'socratic_guidance' }, '报告学生', context)
    assert.deepEqual(replay.attachments, [attachment]); assert.equal(decisions, 1)
    assert.equal(await db.learningReportJob.count({ where: { learnerId: student.id } }), 1)
    assert.equal(await db.chatMessage.count({ where: { sessionId: session.id } }), 4)
    // A crash after job creation but before card persistence is repaired against the same reserved assistant row.
    await db.chatMessage.update({ where: { id: completed.assistantMessage.id }, data: { content: '', contentType: 'process_failed', attachments: [] } })
    const lifecycle = new (ReportLifecycle as any)(db, store, files, llm, owner)
    await lifecycle.tick()
    const publishedJob = await reports.job({ userId: student.id, role: 'student' }, attachment.jobId)
    assert.equal(publishedJob.status, 'completed')
    const restored = await db.chatMessage.findUniqueOrThrow({ where: { id: completed.assistantMessage.id } })
    assert.equal(restored.contentType, 'learning_report'); assert.deepEqual(restored.attachments, [attachment]); assert.match(restored.content, /已生成/)
    const version = await store.published(student.id, attachment.reportId, 1)
    assert.equal(version.content.scope.cutoffSequence, 2); assert.equal(version.sourceMessageIds.length, 2)
    const controller = new StudentReportController(reports, store, files)
    const headers: any = {}; let downloaded: Buffer | undefined
    const response: any = { setHeader: (key: string, value: unknown) => { headers[key] = value }, send: (bytes: Buffer) => { downloaded = bytes } }
    await controller.download(attachment.reportId, 1, { user: { id: student.id } }, response)
    const zip = new (require('adm-zip'))(downloaded!)
    const media = zip.getEntries().filter((entry: any) => /^word\/media\/.*\.png$/.test(entry.entryName))
    assert.equal(media.length, 1); assert.deepEqual(media[0].getData(), png)
    let blobReads = 0; const originalRead = blobs.read.bind(blobs)
    blobs.read = async key => { blobReads++; return originalRead(key) }
    await assert.rejects(owner.withOwnerTransaction(scope => (owner as any).readReportImage(scope, { actor: { role: 'student', actorId: `student:${student.id}` }, assetRef: foreignRef })), /learning_asset_not_found/)
    assert.equal(blobReads, 0)
    assert.equal(downloaded!.subarray(0, 2).toString(), 'PK'); assert.equal(headers['Cache-Control'], 'private, no-store')
    downloaded = undefined
    await assert.rejects(controller.download(attachment.reportId, 1, { user: { id: other.id } }, response), (error: any) => error.getStatus() === 404)
    assert.equal(downloaded, undefined)
    await assert.rejects(controller.retry(attachment.jobId, { user: { id: other.id } }, randomUUID(), {}, response), (error: any) => error.getStatus() === 404)
    // The revision keeps v1 visible while a real worker attempt fails, then retries the same v2.
    const user = await db.chatMessage.create({ data: { sessionId: session.id, sequence: 5, role: 'user', content: '数学再详细一点' } })
    await db.chatMessage.create({ data: { sessionId: session.id, sequence: 6, role: 'assistant', content: '', contentType: 'process_pending' } })
    const revision = await reports.request({ actor: { userId: student.id, role: 'student' }, scope: version.content.scope, requestMessageId: user.id, requestKey: `report-message:${user.id}`, instruction: '补充数学', reportId: attachment.reportId, baseVersion: 1 })
    failGeneration = true; await lifecycle.tick()
    assert.equal((await reports.job({ userId: student.id, role: 'student' }, revision.id)).status, 'failed')
    assert.equal((await store.published(student.id, attachment.reportId, null)).version, 1)
    const retry = await controller.retry(revision.id, { user: { id: student.id } }, 'retry-task4', {}, response)
    assert.equal(retry.id, revision.id)
    failGeneration = false; await lifecycle.tick()
    assert.equal((await store.published(student.id, attachment.reportId, null)).version, 2)
    assert.equal((await store.published(student.id, attachment.reportId, 1)).fileKey, version.fileKey)
    assert.equal(await db.learningReportJob.count({ where: { learnerId: student.id } }), 2)
  } finally { await db.$disconnect(); await rm(directory, { recursive: true, force: true }) }
})

test('download edge rejects missing identity before accessing storage and sanitizes internal failures', async () => {
  let reads = 0
  const controller = new StudentReportController({} as any, { published: async () => { reads++; return {} } } as any, {} as any)
  await assert.rejects(controller.download(reportId, 1, { user: {} }, {} as any), (error: any) => error.getStatus() === 403)
  assert.equal(reads, 0)
  assert.throws(() => reportHttpError(new Error('ENOENT /private/sensitive.docx')), (error: any) => error.getResponse().code === 'report_unavailable')
})

for (const restriction of ['isActive', 'allowStudentSelect', 'connectionStatus']) {
  for (const phase of ['intent', 'worker']) test(`${phase} never calls an old session model with ${restriction}=0`, async () => {
    const calls: number[] = [], lookups: any[] = [], changes: any[] = []
    const source = { id: 1, role: 'user', sequence: 1, content: '分数', contentType: null, createdAt: new Date(), attachments: null }
    const models = [{ id: 42, isActive: 1, allowStudentSelect: 1, connectionStatus: 1, [restriction]: 0 }, { id: 43, isActive: 1, allowStudentSelect: 1, connectionStatus: 1 }]
    const prisma: any = {
      chatSession: { findFirst: async () => ({ id: 10, userId: 7, selectedModelId: 42, subject: '数学', user: { name: '学生' } }), updateMany: async (input: any) => { changes.push(input); return { count: 1 } } },
      aiModel: { findFirst: async ({ where }: any) => { lookups.push(where); return models.find(row => Object.entries(where).every(([key, value]) => (row as any)[key] === value)) || null } },
      chatMessage: { findFirst: async () => ({ id: 5, sequence: 2, content: 'Word 报告是什么意思？' }), findMany: async () => [source] },
      learningReport: { findMany: async () => [] },
    }
    const llm: any = { completeWithModelMessages: async (modelId: number) => { calls.push(modelId); if (phase === 'worker') throw new Error('stop_after_model_selection'); return '{"action":"chat"}' } }
    if (phase === 'intent') assert.equal(await new StudentReportTool(prisma, {} as any, llm).route(10, 7, 5), null)
    else {
      const lifecycle = new (ReportLifecycle as any)(prisma, {}, {}, llm, {})
      await assert.rejects(lifecycle.generate({ learnerId: 7, baseVersion: 0, sourceMessageIds: [source.id], sourceFingerprint: reportSourceFingerprint([source]), input: { scope: { sessionId: 10, cutoffSequence: 1, subjects: [], from: null, to: null }, instruction: '报告' } }), /stop_after_model_selection/)
    }
    assert.deepEqual(calls, [43]); assert.ok(lookups.every(where => where.isActive === 1 && where.allowStudentSelect === 1 && where.connectionStatus === 1))
    assert.equal(changes[0].data.selectedModelId, 43)
  })
}

test('no eligible student model means no intent completion call', async () => {
  let calls = 0
  const prisma: any = {
    chatSession: { findFirst: async () => ({ id: 10, userId: 7, selectedModelId: 42 }) },
    chatMessage: { findFirst: async () => ({ id: 5, sequence: 9, content: '生成学习报告' }) },
    aiModel: { findFirst: async () => null },
  }
  const tool = new StudentReportTool(prisma, {} as any, { completeWithModelMessages: async () => { calls++; return '{"action":"chat"}' } } as any)
  assert.equal(await tool.route(10, 7, 5), null); assert.equal(calls, 0)
})
