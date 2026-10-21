import * as assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { CurriculumSourceBundleService, grade3MathUpperLessonPlanRecords } from '../src/knowledge-admin/curriculum-source-bundle.service'

test('purchased curriculum bundle scanner records each non-directory member with its own hash', async () => {
  const root = await mkdtemp(join(tmpdir(), 'curriculum-source-bundle-'))
  const archivePath = join(root, 'source.zip')
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const zip = new (require('adm-zip'))()
  zip.addFile('资料/教材.pdf', Buffer.from('textbook'))
  zip.addFile('资料/题库.docx', Buffer.from('questions'))
  zip.writeZip(archivePath)
  const result = await (new CurriculumSourceBundleService({}) as any).scan(archivePath)
  assert.equal(result.files.length, 2)
  assert.equal(result.totalSizeBytes, Buffer.byteLength('textbook') + Buffer.byteLength('questions'))
  assert.match(result.archiveSha256, /^[a-f0-9]{64}$/)
  assert.match(result.contentFingerprint, /^[a-f0-9]{64}$/)
  assert.deepEqual(result.files.map((item: any) => item.path).sort(), ['资料/教材.pdf', '资料/题库.docx'])
})

test('purchased curriculum bundle scanner preserves UTF-8 paths when a ZIP omits the language-encoding flag', async () => {
  const root = await mkdtemp(join(tmpdir(), 'curriculum-source-bundle-'))
  const archivePath = join(root, 'source.zip')
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const zip = new (require('adm-zip'))()
  zip.addFile('资料/高清教材.pdf', Buffer.from('textbook'))
  zip.writeZip(archivePath)
  const bytes = await readFile(archivePath)
  for (let offset = 0; offset < bytes.length - 4; offset += 1) {
    const signature = bytes.readUInt32LE(offset)
    if (signature === 0x04034b50) bytes.writeUInt16LE(0, offset + 6)
    if (signature === 0x02014b50) bytes.writeUInt16LE(0, offset + 8)
  }
  await writeFile(archivePath, bytes)

  const result = await (new CurriculumSourceBundleService({}) as any).scan(archivePath)
  assert.deepEqual(result.files.map((item: any) => item.path), ['资料/高清教材.pdf'])
})

test('source bundle chunks are reassembled before the existing immutable retain path runs', async () => {
  const root = await mkdtemp(join(tmpdir(), 'curriculum-source-chunks-'))
  const firstPath = join(root, 'first.part')
  const secondPath = join(root, 'second.part')
  await writeFile(firstPath, 'hello ')
  await writeFile(secondPath, 'world')
  const service = new CurriculumSourceBundleService({}) as any
  service.chunkRoot = root
  let retained: any
  service.retain = async (input: any) => {
    retained = { ...input.archive, content: (await readFile(input.archive.path, 'utf8')) }
    return { bundleRef: 'curriculum-source-bundle:11111111-1111-4111-8111-111111111111', fileCount: 1, totalSizeBytes: '11', archiveSha256: 'a'.repeat(64), reused: false }
  }
  try {
    const first = await service.retainChunk({
      knowledgeBaseId: 58, actorId: 1, archiveFileName: 'grade3.zip', totalChunks: 2, chunkIndex: 0, totalSizeBytes: 11,
      chunk: { path: firstPath, originalname: 'grade3.zip', size: 6 },
    })
    assert.equal(first.complete, false)
    const second = await service.retainChunk({
      knowledgeBaseId: 58, actorId: 1, uploadRef: first.uploadRef, archiveFileName: 'grade3.zip', totalChunks: 2, chunkIndex: 1, totalSizeBytes: 11,
      chunk: { path: secondPath, originalname: 'grade3.zip', size: 5 },
    })
    assert.equal(second.complete, true)
    assert.equal(retained.content, 'hello world')
    await assert.rejects(stat(join(root, first.uploadRef)))
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('verified textbook source is extracted only when the reviewed manifest hash matches the immutable bundle member', async () => {
  const root = await mkdtemp(join(tmpdir(), 'curriculum-textbook-source-'))
  const incomingRoot = join(root, 'incoming')
  const previousIncomingRoot = process.env.DOCUMENT_VERSION_SOURCE_INCOMING_ROOT
  const archivePath = join(root, 'source.zip')
  const manifestPath = join(root, 'manifest.json')
  const content = Buffer.from('reviewed textbook bytes')
  const sha256 = require('node:crypto').createHash('sha256').update(content).digest('hex')
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const zip = new (require('adm-zip'))()
  zip.addFile('三年级上册数学资料包/高清教材.pdf', content)
  zip.writeZip(archivePath)
  await writeFile(manifestPath, JSON.stringify({ source: { sha256 } }))
  const fingerprint = 'e'.repeat(64)
  const service = new CurriculumSourceBundleService({
    knowledgeBase: { findUnique: async ({ where }: any) => where.id === 58
      ? { id: 58, gradeId: 3, subjectId: 2, textbookId: 7 }
      : { id: where.id, gradeId: 3, subjectId: 2, textbookId: 7 } },
    curriculumSourceBundle: {
      findFirst: async () => ({ archivePath, archiveSha256: 'a'.repeat(64), contentFingerprint: fingerprint, manifest: { files: [{ path: '三年级上册数学资料包/高清教材.pdf', sha256, sizeBytes: content.length }] } }),
    },
  }) as any
  try {
    process.env.DOCUMENT_VERSION_SOURCE_INCOMING_ROOT = incomingRoot
    const source = await service.extractVerifiedTextbookSource({ knowledgeBaseId: 58, sourceKnowledgeBaseId: 51, bundleRef: 'curriculum-source-bundle:11111111-1111-4111-8111-111111111111', manifestPath })
    assert.equal(source.originalname, '高清教材.pdf')
    assert.match(source.path, new RegExp(`^${incomingRoot.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/curriculum_textbook_sources/`))
    assert.deepEqual(await readFile(source.path), content)
  } finally {
    if (previousIncomingRoot === undefined) delete process.env.DOCUMENT_VERSION_SOURCE_INCOMING_ROOT
    else process.env.DOCUMENT_VERSION_SOURCE_INCOMING_ROOT = previousIncomingRoot
    await rm(root, { recursive: true, force: true })
    await rm(join(process.cwd(), 'uploads', 'curriculum_textbook_sources', fingerprint), { recursive: true, force: true })
  }
})

test('a source bundle cannot cross knowledge bases when either textbook catalogue identity is missing', async () => {
  const root = await mkdtemp(join(tmpdir(), 'curriculum-textbook-source-missing-identity-'))
  const manifestPath = join(root, 'manifest.json')
  await writeFile(manifestPath, JSON.stringify({ source: { sha256: 'a'.repeat(64) } }))
  const service = new CurriculumSourceBundleService({
    knowledgeBase: { findUnique: async ({ where }: any) => where.id === 63
      ? { id: 63, gradeId: 6, subjectId: 2, textbookId: 7 }
      : { id: 51, gradeId: 6, subjectId: 2, textbookId: null } },
    curriculumSourceBundle: { findFirst: async () => { throw new Error('missing catalogue identity must reject before archive lookup') } },
  }) as any
  try {
    await assert.rejects(
      service.extractVerifiedTextbookSource({
        knowledgeBaseId: 63, sourceKnowledgeBaseId: 51,
        bundleRef: 'curriculum-source-bundle:11111111-1111-4111-8111-111111111111', manifestPath,
      }),
      /同年级、学科一致且教材目录不冲突/,
    )
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('a source bundle from another knowledge base is reusable only for the identical textbook directory', async () => {
  const root = await mkdtemp(join(tmpdir(), 'curriculum-textbook-source-identity-'))
  const manifestPath = join(root, 'manifest.json')
  await writeFile(manifestPath, JSON.stringify({ source: { sha256: 'a'.repeat(64) } }))
  const service = new CurriculumSourceBundleService({
    knowledgeBase: {
      findUnique: async ({ where }: any) => where.id === 63
        ? { id: 63, gradeId: 6, subjectId: 2, textbookId: 7 }
        : { id: 51, gradeId: 6, subjectId: 2, textbookId: 8 },
    },
    curriculumSourceBundle: { findFirst: async () => { throw new Error('identity mismatch must reject before archive lookup') } },
  }) as any
  try {
    await assert.rejects(
      service.extractVerifiedTextbookSource({
        knowledgeBaseId: 63,
        sourceKnowledgeBaseId: 51,
        bundleRef: 'curriculum-source-bundle:11111111-1111-4111-8111-111111111111',
        manifestPath,
      }),
      /同年级、学科一致且教材目录不冲突/,
    )
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('curriculum question manifest rejects a missing answer analysis before it can write a question', async () => {
  const service = new (require('../src/courses-admin/curriculum-question-bank-import.service').CurriculumQuestionBankImportService)({}) as any
  assert.throws(() => service.manifest({
    schemaVersion: 1,
    sourceBundleRef: 'curriculum-source-bundle:11111111-1111-4111-8111-111111111111',
    questions: [{
      externalId: 'unit-1-q-1', chapterNo: 1, sectionNo: '1.1', type: 'fill_blank', title: '题干', options: [], correctAnswer: '答案', analysis: '', difficulty: 1, provenance: 'original',
      source: { relativePath: '资料/练习.pdf', sha256: 'a'.repeat(64), pageStart: 1, pageEnd: 1, paperName: '课时练习', originalQuestionNo: '1', originalOrder: 1 },
    }],
  }))
})

test('lesson plan selection imports only chapter-matched teaching DOCX files', () => {
  const files = grade3MathUpperLessonPlanRecords({ files: [
    { path: '核心素养教案/一单元 观察物体/教案.docx', sha256: 'a'.repeat(64), sizeBytes: 32 },
    { path: '核心素养教案/六单元 分数的初步认识/教学设计.docx', sha256: 'b'.repeat(64), sizeBytes: 33 },
    { path: '同步练习/一单元 观察物体/练习.docx', sha256: 'c'.repeat(64), sizeBytes: 34 },
    { path: '核心素养教案/第一单元.pdf', sha256: 'd'.repeat(64), sizeBytes: 35 },
  ] })
  assert.deepEqual(files.map(file => [file.chapterNo, file.path]), [
    [1, '核心素养教案/一单元 观察物体/教案.docx'],
    [8, '核心素养教案/六单元 分数的初步认识/教学设计.docx'],
  ])
})

test('lesson plan importer extracts only manifest-verified DOCX source members into durable storage', async () => {
  const root = await mkdtemp(join(tmpdir(), 'curriculum-source-bundle-'))
  const archivePath = join(root, 'source.zip')
  const content = Buffer.from('lesson-plan')
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const zip = new (require('adm-zip'))()
  zip.addFile('核心素养教案/一单元 观察物体/教案.docx', content)
  zip.addFile('同步练习/一单元 观察物体/练习.docx', Buffer.from('exercise'))
  zip.writeZip(archivePath)
  const service = new CurriculumSourceBundleService({}) as any
  const fingerprint = 'f'.repeat(64)
  const [file] = await service.extractLessonPlans(archivePath, fingerprint, [{
    path: '核心素养教案/一单元 观察物体/教案.docx',
    sha256: require('node:crypto').createHash('sha256').update(content).digest('hex'),
    sizeBytes: content.length,
    chapterNo: 1,
  }])
  assert.equal(file.originalname, '【第1章】教案.docx')
  assert.deepEqual(await readFile(file.path), content)
  await rm(join(process.cwd(), 'uploads', 'curriculum_lesson_plans', fingerprint), { recursive: true, force: true })
})
