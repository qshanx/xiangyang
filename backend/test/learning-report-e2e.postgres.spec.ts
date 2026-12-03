import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaClient } from '@prisma/client'
import { randomUUID, createHash } from 'node:crypto'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Module } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { StudentService } from '../src/student/student.service'
import { StudentReportTool, reportStatusText } from '../src/student/student-report-tool'
import { StudentReportController } from '../src/student/student-report.controller'
import { ParentReportController } from '../src/parent/parent-report.controller'
import { ReportService } from '../src/learning-core/learning-report/implementation/report-service'
import { ReportLifecycle } from '../src/learning-core/learning-report/implementation/report-lifecycle'
import { PrismaReportStore } from '../src/learning-core/learning-report/adapters/prisma-report-store'
import { PrivateReportFiles } from '../src/learning-core/learning-report/adapters/private-report-files'
import { LEARNING_ACCESS } from '../src/learning-core/public/v1'
import { REPORT_COMMANDS, REPORT_VERSION_READER, REPORT_FILE_READER } from '../src/learning-core/learning-report/public/v1/report-ports'
import { LearningReportNestModule } from '../src/learning-core/learning-report/learning-report.nest-module'
import { LearningAccessHandler } from '../src/learning-core/access/implementation/learning-access-handler'
import { PrismaLearningAccessRelations } from '../src/learning-core/access/adapters/prisma/prisma-learning-access-relations'
import { LearningAssetOwner } from '../src/learning-core/learning-asset/learning-asset-owner'
import { PrismaLearningAssetStore } from '../src/learning-core/learning-asset/prisma-learning-asset-store'
import { PrivateLearningAssetBlobStore } from '../src/learning-core/learning-asset/private-learning-asset-blob-store'
import type { ReportContent } from '../src/learning-core/learning-report/public/v1/learning-report.interface'
import sharp = require('sharp')

const databaseUrl = process.env.LEARNING_REPORT_TEST_DATABASE_URL
const evidenceDirectory = process.env.REPORT_E2E_EVIDENCE_DIR
type Section = ReportContent['sections'][number]
const paragraph = (text: string): Section['items'][number]['blocks'][number] => ({ kind: 'paragraph', content: [{ kind: 'text', text }] })

// Only external model output and HTTP authentication identity are controlled doubles.
// Service, generator, DB, leases, DOCX, private files and access relations are real.
test('report vertical slice: 32 messages → StudentService → recovered worker → DOCX → guardian HTTP, revision and revocation', { skip: !databaseUrl, timeout: 120000 }, async () => {
  const target = new URL(databaseUrl!); assert.equal(target.hostname, '127.0.0.1'); assert.equal(target.pathname, '/learning_report_test')
  const db = new PrismaClient({ datasources: { db: { url: databaseUrl } } }), directory = await mkdtemp(join(tmpdir(), 'report-e2e-'))
  let app: any
  let fixtureLearnerId: number | undefined
  try {
    const users = await Promise.all(['贯通测试学生', '授权家长', '未授权家长'].map(name => db.user.create({ data: { username: `e2e-${randomUUID()}`, name, password: 'test-only' } })))
    const [student, parent, stranger] = users
    fixtureLearnerId = student.id
    for (const roleName of ['student', 'parent']) {
      const role = await db.role.upsert({ where: { name: roleName }, create: { name: roleName, displayName: roleName }, update: {} })
      await db.userRole.createMany({ data: (roleName === 'student' ? [student] : users).map(user => ({ userId: user.id, roleId: role.id })) })
    }
    await db.parentChild.create({ data: { parentId: parent.id, childId: student.id } })
    const model = await db.aiModel.create({ data: { name: '受控报告模型桩', provider: 'ollama', modelCode: 'test-only', encryptedApiKey: '', maxTokensLimit: 16000, allowStudentSelect: 1, isActive: 1, connectionStatus: 1 } })
    const session = await db.chatSession.create({ data: { userId: student.id, selectedModelId: model.id, selectedKbIds: '[]', subject: '数学' } })
    const assetId = randomUUID(), assetDirectory = join(directory, 'assets'); await mkdir(assetDirectory)
    const png = await sharp(Buffer.from('<svg width="480" height="120"><rect width="480" height="120" fill="#eef6f2"/><path d="M20 90 L140 20 L260 90 Z" stroke="#187450" stroke-width="4" fill="none"/><text x="290" y="65" font-size="30">1/2 + 1/2</text></svg>')).png().toBuffer()
    await writeFile(join(assetDirectory, 'question-image'), png)
    await db.learningAsset.create({ data: { publicRef: assetId, ownerId: student.id, originalName: '原题图.png', detectedType: 'image', detectedMime: 'image/png', sizeBytes: png.length, sha256: createHash('sha256').update(png).digest('hex'), privateObjectKey: 'question-image', status: 'claimed', expiresAt: new Date(Date.now() + 86400000) } })
    const materials = Array.from({ length: 32 }, (_, n) => ({ sessionId: session.id, sequence: n + 1, role: n % 2 ? 'assistant' : 'user', content: n === 0 ? '最早数学错题：1/2 + 1/2 我算成了 1/4。' : n === 2 ? '最早英语错题：I avoid to do homework. 我不确定 avoid 的用法。' : `${n % 4 < 2 ? '数学' : '英语'}第 ${n + 1} 条：${n % 2 ? '已经阅读讲解，尚无独立作答记录。' : '请继续讲解，尚未独立完成练习。'}` + '保留完整学习材料，不代表独立掌握。'.repeat(40) }))
    await db.chatMessage.createMany({ data: materials })
    const first = await db.chatMessage.findFirstOrThrow({ where: { sessionId: session.id, sequence: 1 } })
    await db.chatMessage.update({ where: { id: first.id }, data: { attachments: [{ assetRef: assetId }] } })
    const sourceRows = await db.chatMessage.findMany({ where: { sessionId: session.id }, orderBy: { sequence: 'asc' } })
    let intentCalls = 0, segmentCalls = 0, ordinaryCoachCalls = 0, revision = false
    const observedSources: number[][] = [], previousVersions: (ReportContent | null)[] = []
    const llm: any = { answerWithModelStream: async (question: string, _chunks: unknown, modelId: number) => {
      assert.equal(question, '还没好吗')
      assert.equal(modelId, model.id)
      ordinaryCoachCalls++
      return { stream: (async function* () { yield '你想继续讨论哪一步？' })() }
    }, completeWithModelMessages: async (modelId: number, messages: any[]) => {
      assert.equal(modelId, model.id)
      const payload = JSON.parse(messages[1].content)
      if (payload.reports) {
        if (payload.instruction === '还没好吗') return JSON.stringify({ action: 'clarify', question: '请问你在等什么？' })
        intentCalls++
        return JSON.stringify(revision ? { action: 'revise', reportId: payload.reports[0].id, baseVersion: payload.reports[0].publishedVersion, instruction: payload.instruction, includeNewMessages: false } : { action: 'generate', instruction: payload.instruction, subjects: ['英语', '数学'] })
      }
      if (payload.materials.messages) {
        segmentCalls++; const rows = payload.materials.messages; observedSources.push(rows.map((m: any) => m.id))
        assert.ok(rows.every((m: any) => m.sequence <= 32)); assert.ok(!JSON.stringify(rows).includes('截止点后秘密'))
        return JSON.stringify({ coveredMessageIds: rows.map((m: any) => m.id), notes: rows.map((m: any) => ({ messageIds: [m.id], summary: m.content, basis: 'observed', subject: m.content.includes('英语') ? '英语' : '数学' })), limitations: [] })
      }
      if ('previous' in payload) {
        previousVersions.push(payload.previous)
        const section = (id: string, kind: Section['kind'], title: string, text: string, subject: string | null = null): Section => ({ id, kind, title, subject, items: [{ id: `${id}-item`, title, basis: 'suggested', evidenceRefs: [], questionIds: [], answerFor: [], blocks: [paragraph(text)] }] })
        const sections = [section('goals', 'goals', '学习目标', '回顾英语搭配与分数加法。')]
        for (const [key, subject, error, explanation, question] of [
          ['math', '数学', materials[0].content, payload.previous ? '数学修改版：同分母相加只加分子，分母不变。先画图，再用等式解释。' : '同分母相加只加分子，分母不变。', '计算 1/2 + 1/2。'],
          ['english', '英语', materials[2].content, 'avoid 后接动名词 doing。', 'Complete: I avoid ___ (do) homework.'],
        ]) {
          sections.push(section(`${key}-diagnosis`, 'diagnosis', `${subject}学情诊断`, '已经阅读讲解，尚无独立作答记录。', subject))
          const mistakes = section(`${key}-mistakes`, 'mistakes', `${subject}错题归纳`, error, subject)
          mistakes.items[0].basis = 'observed'; mistakes.items[0].evidenceRefs = [`chat-message:${sourceRows[key === 'math' ? 0 : 2].id}`]
          sections.push(mistakes, section(`${key}-explanation`, 'explanation', `${subject}知识讲解`, explanation, subject))
          const practice = section(`${key}-practice`, 'practice', `${subject}变式训练（待做）`, question, subject); practice.items[0].questionIds = [key]
          if (key === 'math') practice.items[0].blocks.push({ kind: 'paragraph', content: [{ kind: 'math', latex: '\\frac{1}{2}+\\frac{1}{2}=x' }] }, { kind: 'image', assetId, alt: '原题配图，仅保留图像' })
          sections.push(practice)
        }
        const plan = section('plan', 'plan', '三天巩固计划（建议）', '以下安排尚未完成，不计入已学成果。')
        plan.items[0].blocks.push({ kind: 'table', headers: ['日期', '英语任务', '数学任务', '自测标准'], rows: [1, 2, 3].map(n => [[{ kind: 'text', text: `第 ${n} 天` }], [{ kind: 'text', text: '独立改写 avoid 句型，完成后再对答案。' }], [{ kind: 'text', text: '计算同分母分数加法并说明理由。' }], [{ kind: 'text', text: '不看讲解独立作答，不以阅读代替掌握。' }]]) })
        const answers = section('answers', 'answers', '参考答案', '数学：1。'); answers.items[0].answerFor = ['math']
        answers.items.push({ ...answers.items[0], id: 'english-answer', title: '英语答案', answerFor: ['english'], blocks: [paragraph('英语：doing。')] })
        sections.push(plan, answers, section('self-check', 'self_check', '自测标准', '独立完成后再核对；当前不生成正确率。'))
        const content: ReportContent = { schemaVersion: 1, title: payload.previous ? '英语数学学习报告（数学详解版）' : '英语数学学习报告', learnerName: payload.context.learnerName, scope: payload.context.scope, sections, limitations: [] }
        return '```json\n' + JSON.stringify({ coveredMessageIds: payload.materials.notes.flatMap((n: any) => n.coveredMessageIds), content }) + '\n```'
      }
      return JSON.stringify(payload.materials.independentAnswers ? { results: ['math', 'english'].map(questionId => ({ questionId, consistent: true, verified: true })) } : { answers: [{ questionId: 'math', answer: '1' }, { questionId: 'english', answer: 'doing' }] })
    } }
    const assets = new LearningAssetOwner(new PrismaLearningAssetStore(db), new PrivateLearningAssetBlobStore(assetDirectory), {} as any)
    const store = new PrismaReportStore(db), reports = new ReportService(store), files = new PrivateReportFiles(join(directory, 'reports'))
    const tool = new StudentReportTool(db, reports, llm)
    const service = new StudentService(db, {} as any, llm, {} as any, {} as any, { selectForAnswer: () => [] } as any, undefined, undefined, undefined, undefined, undefined, undefined, tool)
    const turn = (text: string, key: string) => service.sendMessage(session.id, student.id, { content: text, learningMode: 'socratic_guidance' }, student.name!, { idempotencyKey: key } as any)
    const initial = await turn('把刚才英语数学学习内容整理成 Word 报告', 'e2e-generate'), attachment: any = (initial.attachments as any[])[0]
    assert.equal(attachment.type, 'learning_report')
    const replay = await turn('把刚才英语数学学习内容整理成 Word 报告', 'e2e-generate')
    assert.deepEqual(replay.attachments, initial.attachments); assert.equal(intentCalls, 1)
    assert.equal((await reports.job({ userId: student.id, role: 'student' }, attachment.jobId)).status, 'collecting')
    let progressModelCalls = 0
    const complete = llm.completeWithModelMessages
    llm.completeWithModelMessages = async (...args: unknown[]) => { progressModelCalls++; return complete(...args) }
    const progressTurn = async (key: string) => {
      for await (const event of service.streamMessage(session.id, student.id, student.name!, { content: '还没好吗', learningMode: 'socratic_guidance' }, { idempotencyKey: key } as any)) {
        if (event.type === 'completed') {
          assert.ok(event.assistantMessage)
          return { ...event, assistantMessage: event.assistantMessage }
        }
      }
      throw new Error('missing completed report progress reply')
    }
    const collectingProgress = await progressTurn('e2e-progress')
    assert.equal(collectingProgress.content, reportStatusText('collecting'))
    // Move the same live job through its owner while the student keeps asking about it.
    const deadLease = await store.claim(); assert.equal(deadLease!.id, attachment.jobId)
    await store.rendering(deadLease!)
    const renderingProgress = await progressTurn('e2e-progress-again')
    assert.equal(renderingProgress.content, reportStatusText('rendering'))
    const replayedProgress = await progressTurn('e2e-progress-again')
    assert.equal(replayedProgress.assistantMessage.id, renderingProgress.assistantMessage.id)
    assert.equal(replayedProgress.content, renderingProgress.content)
    const otherSession = await db.chatSession.create({ data: { userId: student.id, selectedModelId: model.id, selectedKbIds: '[]', subject: '数学' } })
    await db.chatMessage.create({ data: { sessionId: otherSession.id, sequence: 1, role: 'assistant', contentType: 'learning_report', content: reportStatusText('collecting'), attachments: [attachment] } })
    const otherQuestion = await db.chatMessage.create({ data: { sessionId: otherSession.id, sequence: 2, role: 'user', content: '这份报告还没好吗？' } })
    assert.equal(await tool.route(otherSession.id, student.id, otherQuestion.id), null)
    await assert.rejects(tool.route(session.id, stranger.id, otherQuestion.id), /report_source_forbidden/)
    assert.equal(progressModelCalls, 0)
    const progressReadback = await db.chatMessage.findMany({ where: { id: { in: [collectingProgress.assistantMessage.id, renderingProgress.assistantMessage.id] } }, orderBy: { sequence: 'asc' }, select: { sequence: true, content: true, contentType: true, attachments: true } })
    assert.deepEqual(progressReadback.map(message => [message.content, message.contentType, message.attachments]), [[reportStatusText('collecting'), 'report_progress', null], [reportStatusText('rendering'), 'report_progress', null]])
    const reportCards = await db.chatMessage.count({ where: { sessionId: session.id, role: 'assistant', contentType: 'learning_report' } })
    assert.equal(reportCards, 1)
    assert.equal(await db.learningReportJob.count({ where: { learnerId: student.id } }), 1)
    await db.chatMessage.createMany({ data: [{ sessionId: session.id, sequence: 39, role: 'user', content: '截止点后秘密：此内容不能进入旧报告。' }, { sessionId: session.id, sequence: 40, role: 'assistant', content: '此内容不属于生成范围。' }] })
    const ordinaryProgress = await progressTurn('e2e-progress-after-chat')
    llm.completeWithModelMessages = complete
    assert.equal(ordinaryProgress.content, '你想继续讨论哪一步？')
    assert.equal(progressModelCalls, 0)
    assert.equal(ordinaryCoachCalls, 1)
    assert.equal(await db.learningReportJob.count({ where: { learnerId: student.id } }), 1)
    if (evidenceDirectory) {
      await mkdir(evidenceDirectory, { recursive: true })
      const transcript = await db.chatMessage.findMany({ where: { sessionId: session.id, sequence: { gte: 33 } }, orderBy: { sequence: 'asc' } })
      await writeFile(join(evidenceDirectory, 'consecutive-progress.json'), JSON.stringify({ request: '还没好吗', sessionId: session.id, ownerJobId: attachment.jobId, reportId: attachment.reportId, progressReadback, transcript, sameKeyAssistantId: replayedProgress.assistantMessage.id, reportCards, progressModelCalls: 0, ordinaryAfterInterveningChat: { reply: ordinaryProgress.content, reportModelCalls: progressModelCalls, ordinaryCoachCalls } }, null, 2))
    }
    // Process death after claim: a fresh lifecycle reclaims the expired DB lease.
    await db.learningReportJob.update({ where: { id: deadLease!.id }, data: { leaseUntil: new Date(0) } })
    const worker = new (ReportLifecycle as any)(db, store, files, llm, assets)
    await worker.tick()
    assert.equal((await reports.job({ userId: student.id, role: 'student' }, attachment.jobId)).status, 'completed')
    const v1 = await store.published(student.id, attachment.reportId, 1)
    assert.equal(v1.content.scope.cutoffSequence, 32); assert.deepEqual(v1.sourceMessageIds, sourceRows.map(m => m.id))
    assert.ok(segmentCalls > 1); assert.deepEqual(new Set(observedSources.flat()), new Set(sourceRows.map(m => m.id)))
    assert.match(JSON.stringify(v1.content), /最早数学错题/); assert.match(JSON.stringify(v1.content), /最早英语错题/); assert.doesNotMatch(JSON.stringify(v1.content), /截止点后秘密/)
    assert.ok(v1.content.sections.filter(s => ['practice', 'plan'].includes(s.kind)).every(s => s.items.every(i => i.basis === 'suggested')))
    const bytes1 = await files.readReportFile(v1.fileKey), zip = new (require('adm-zip'))(bytes1), xml = zip.readAsText('word/document.xml')
    for (const text of ['最早数学错题', '最早英语错题', '参考答案', 'doing', '以下安排尚未完成']) assert.ok(xml.includes(text), text)
    for (const pattern of [/w:pageBreakBefore/, /m:oMath>/, /w:tbl>/]) assert.match(xml, pattern)
    assert.ok(zip.getEntries().some((e: any) => e.entryName.startsWith('word/media/') && e.getData().equals(png)))
    const access = new LearningAccessHandler(new PrismaLearningAccessRelations(db as any), { record: async () => 'test-audit' } as any, {} as any)
    const publicBindings = Reflect.getMetadata('providers', LearningReportNestModule).filter((provider: any) => [REPORT_COMMANDS, REPORT_VERSION_READER, REPORT_FILE_READER].includes(provider.provide))
    assert.equal(publicBindings.length, 3, 'use the production composition root public-token bindings')
    @Module({ controllers: [ParentReportController, StudentReportController], providers: [...publicBindings, { provide: LEARNING_ACCESS, useValue: access }, { provide: PrismaReportStore, useValue: store }, { provide: ReportService, useValue: reports }, { provide: PrivateReportFiles, useValue: files }, { provide: LearningAssetOwner, useValue: assets }] })
    class TestModule {}
    app = await NestFactory.create(TestModule, { logger: false })
    app.use((req: any, _res: any, next: any) => { req.user = { id: Number(req.headers['x-test-user']), activeRole: req.headers['x-test-role'] || 'parent' }; next() })
    await app.listen(0, '127.0.0.1'); const base = await app.getUrl(), path = `/parent/children/${student.id}/learning-reports`
    const get = (tail: string, actor = parent.id, options: any = {}) => fetch(base + path + tail, { ...options, headers: { 'x-test-user': String(actor), 'Content-Type': 'application/json' } })
    const body = async (tail: string, actor = parent.id) => { const response = await get(tail, actor); assert.equal(response.status, 200); return response.json() as Promise<any> }
    const markRead = (version: number) => get(`/${attachment.reportId}/read`, parent.id, { method: 'POST', body: JSON.stringify({ version }) })
    const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date()), listPath = `?from=${day}&to=${day}`
    for (const actor of [parent.id, student.id]) assert.deepEqual((await body(`/${attachment.reportId}`, actor)).content, v1.content)
    assert.equal((await markRead(1)).status, 201)
    const openVersion = await body(`/${attachment.reportId}/versions/1`)
    revision = true
    const modified = await turn('数学部分再详细一点，保持原来学习范围', 'e2e-revise'), modifiedAttachment: any = (modified.attachments as any[])[0]
    assert.equal(modifiedAttachment.reportId, attachment.reportId); assert.equal(modifiedAttachment.version, 2)
    assert.equal((await body(`/${attachment.reportId}`)).version, 1)
    // Inject disk failure after production generation/rendering; v1 stays published.
    const write = files.writeReportFile.bind(files); files.writeReportFile = async () => { throw new Error('controlled_disk_failure') }
    await worker.tick(); files.writeReportFile = write
    assert.equal((await reports.job({ userId: student.id, role: 'student' }, modifiedAttachment.jobId)).status, 'failed')
    assert.equal((await body(`/${attachment.reportId}`)).version, 1)
    // Retry must reuse the frozen private image bytes, even if the source blob changes.
    await writeFile(join(assetDirectory, 'question-image'), Buffer.from('changed source blob'))
    for (let n = 0; n < 2; n++) {
      const retry = await fetch(`${base}/student/learning-report-jobs/${modifiedAttachment.jobId}/retry`, { method: 'POST', headers: { 'x-test-user': String(student.id), 'x-test-role': 'student', 'Idempotency-Key': 'e2e-retry', 'Content-Type': 'application/json' }, body: '{}' })
      assert.equal(retry.status, 201); assert.equal((await retry.json() as any).id, modifiedAttachment.jobId)
    }
    await Promise.all([worker.tick(), new (ReportLifecycle as any)(db, store, files, llm, assets).tick()])
    const v2 = await store.published(student.id, attachment.reportId, null); assert.equal(v2.version, 2)
    await writeFile(join(assetDirectory, 'question-image'), png)
    assert.equal(previousVersions[0], null); assert.deepEqual(previousVersions[1], v1.content)
    assert.deepEqual(v2.content.scope, v1.content.scope); assert.match(JSON.stringify(v2.content), /数学修改版/)
    assert.deepEqual(await body(`/${attachment.reportId}/versions/1`), openVersion)
    let list = await body(listPath); assert.equal(list.items.length, 1); assert.equal(list.items[0].latestVersion, 2); assert.equal(list.items[0].readVersion, 1)
    await markRead(1); list = await body(listPath); assert.equal(list.items[0].readVersion, 1)
    await markRead(2); await markRead(1); list = await body(listPath); assert.equal(list.items[0].readVersion, 2)
    const fileHashes: Record<string, string> = {}
    for (const version of [1, 2]) {
      const guardian = await get(`/${attachment.reportId}/versions/${version}/file`)
      const studentDownload = await fetch(`${base}/student/learning-reports/${attachment.reportId}/versions/${version}/file`, { headers: { 'x-test-user': String(student.id), 'x-test-role': 'student' } })
      assert.equal(guardian.status, 200); assert.equal(studentDownload.status, 200); assert.equal(guardian.headers.get('cache-control'), 'private, no-store')
      const bytes = Buffer.from(await guardian.arrayBuffer()); assert.deepEqual(bytes, Buffer.from(await studentDownload.arrayBuffer()))
      const published = await store.published(student.id, attachment.reportId, version)
      fileHashes[`v${version}`] = createHash('sha256').update(bytes).digest('hex'); assert.equal(fileHashes[`v${version}`], published.contentHash)
      if (evidenceDirectory) { await mkdir(evidenceDirectory, { recursive: true }); await writeFile(join(evidenceDirectory, `学习报告-v${version}.docx`), bytes); await writeFile(join(evidenceDirectory, `report-v${version}.json`), JSON.stringify(published, null, 2)) }
    }
    assert.deepEqual(Buffer.from(await (await get(`/${attachment.reportId}/versions/1/images/${assetId}`)).arrayBuffer()), png)
    // Concurrent revisions use the same accepted base and create exactly one next job.
    const requestMessage = await db.chatMessage.create({ data: { sessionId: session.id, sequence: 45, role: 'user', content: '并发修改请求' } })
    const requests = await Promise.allSettled(['concurrent-a', 'concurrent-b'].map(requestKey => reports.request({ actor: { userId: student.id, role: 'student' }, scope: v2.content.scope, requestMessageId: requestMessage.id, requestKey, instruction: '补充数学', reportId: attachment.reportId, baseVersion: 2 })))
    assert.equal(requests.filter(r => r.status === 'fulfilled').length, 1)
    assert.match((requests.find(r => r.status === 'rejected') as PromiseRejectedResult).reason.message, /report_busy|report_version_conflict/)
    await worker.tick(); assert.equal((await body(`/${attachment.reportId}`)).version, 3)
    await assert.rejects(store.publish(deadLease!, v1.content, { fileKey: v1.fileKey, contentHash: v1.contentHash }), /report_lease_lost/)
    assert.equal((await body(`/${attachment.reportId}`)).version, 3)
    assert.equal(await db.learningReport.count({ where: { learnerId: student.id } }), 1)
    assert.equal(await db.learningReportVersion.count({ where: { reportId: attachment.reportId, publishedAt: { not: null } } }), 3)
    assert.equal(await db.learningReportJob.count({ where: { learnerId: student.id } }), 3)
    assert.deepEqual(await db.chatMessage.findMany({ where: { id: { in: sourceRows.map(m => m.id) } }, orderBy: { sequence: 'asc' } }), sourceRows)
    assert.equal((await get(`/${attachment.reportId}`, stranger.id)).status, 403)
    await db.parentChild.delete({ where: { parentId_childId: { parentId: parent.id, childId: student.id } } })
    for (const tail of [`/${attachment.reportId}`, `/${attachment.reportId}/versions/1`, `/${attachment.reportId}/versions/1/file`, `/${attachment.reportId}/versions/1/images/${assetId}`]) assert.equal((await get(tail)).status, 403)
    assert.equal((await get(`/${attachment.reportId}`, student.id)).status, 200, 'shared_self remains independently authorized')
    if (evidenceDirectory) await writeFile(join(evidenceDirectory, 'summary.json'), JSON.stringify({ messages: 32, segmentCalls, intentCalls, fileHashes, publishedVersions: 3, checks: ['same-key replay', 'expired lease recovery', 'source cutoff', 'early bilingual mistakes', 'suggested practice/plan', 'DOCX OOXML/image', 'guardian/self HTTP', 'student/guardian byte equality', 'same-report revision', 'file failure/retry', 'retained old version', 'monotonic read version', 'concurrent revisions', 'old lease fencing', 'revocation'], boundary: 'Real DB, service/generator/worker/DOCX/HTTP/access relations. Controlled model output and HTTP identity; not external-model, login or full-browser acceptance.' }, null, 2))
  } finally {
    try {
      // Later lease tests share this disposable database and claim any active job.
      if (fixtureLearnerId !== undefined) {
        await db.learningReportJob.deleteMany({ where: { learnerId: fixtureLearnerId, status: { in: ['collecting', 'rendering'] } } })
      }
    } finally {
      await app?.close()
      await db.$disconnect()
      await rm(directory, { recursive: true, force: true })
    }
  }
})
