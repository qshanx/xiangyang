import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common'
import { createHash, randomUUID } from 'node:crypto'
import { access, copyFile, mkdir, readFile, readdir, rename, rm, stat, unlink, writeFile } from 'node:fs/promises'
import { createReadStream, createWriteStream, type Dirent } from 'node:fs'
import { basename, extname, join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { Transform } from 'node:stream'
import { KnowledgeAdminService } from './knowledge-admin.service'
import { DocumentImportService } from './document-import.service'

// yauzl is already used by the legacy ZIP importer. This ingress only reads an
// archive manifest and retains the immutable archive; it never extracts the
// teaching files into the searchable document store.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const yauzl = require('yauzl')

type SourceArchive = Pick<Express.Multer.File, 'path' | 'originalname' | 'size'>

type SourceFileRecord = { path: string; sha256: string; sizeBytes: number }
type LessonPlanRecord = SourceFileRecord & { chapterNo: number }

const MAX_FILES = 5_000
const MAX_UNCOMPRESSED_BYTES = 3 * 1024 * 1024 * 1024
const MAX_ARCHIVE_BYTES = 2 * 1024 * 1024 * 1024
const MAX_CHUNK_BYTES = 8 * 1024 * 1024
const MAX_CHUNKS = 4096

type ChunkUploadState = {
  schemaVersion: 1
  knowledgeBaseId: number
  actorId: number
  archiveFileName: string
  totalChunks: number
  totalSizeBytes: number
  chunks: Array<{ index: number; sizeBytes: number; sha256: string }>
}

function hashFile(path: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256')
    const stream = createReadStream(path)
    stream.on('data', chunk => hash.update(chunk))
    stream.on('error', reject)
    stream.on('end', () => resolve(hash.digest('hex')))
  })
}

function safeArchivePath(value: unknown): string {
  if (typeof value !== 'string' || !value || value.includes('\0')) throw new BadRequestException('原始资料压缩包存在无效路径')
  const normalized = value.normalize('NFC').replace(/\\/g, '/')
  if (normalized.startsWith('/') || /^[A-Za-z]:\//.test(normalized)) throw new BadRequestException('原始资料压缩包路径不能为绝对路径')
  const parts = normalized.split('/')
  if (parts.some(part => !part || part === '.' || part === '..')) throw new BadRequestException('原始资料压缩包路径不能包含上级目录')
  return parts.join('/')
}

function archiveEntryName(value: unknown): string {
  if (Buffer.isBuffer(value)) {
    const decoded = value.toString('utf8')
    if (decoded.includes('\uFFFD')) throw new BadRequestException('原始资料压缩包文件名编码无效')
    return decoded
  }
  return String(value || '')
}

function stableFingerprint(files: SourceFileRecord[]): string {
  const canonical = [...files]
    .sort((left, right) => left.path.localeCompare(right.path, 'zh-Hans-CN'))
    .map(file => `${file.path}\u0000${file.sha256}\u0000${file.sizeBytes}`)
    .join('\n')
  return createHash('sha256').update(canonical).digest('hex')
}

function chunkUploadRef(value: unknown): string | undefined {
  return typeof value === 'string' && /^curriculum-source-upload:[0-9a-f-]{36}$/.test(value) ? value : undefined
}

function chunkInteger(value: unknown, field: string, minimum: number, maximum: number): number {
  const parsed = typeof value === 'number' ? value : Number(value)
  if (!Number.isSafeInteger(parsed) || parsed < minimum || parsed > maximum) throw new BadRequestException(`资料包分片字段不合法：${field}`)
  return parsed
}

function chunkArchiveName(value: unknown): string {
  if (typeof value !== 'string' || !value.trim() || value.length > 255 || value.includes('/') || value.includes('\\')) {
    throw new BadRequestException('资料包分片文件名不合法')
  }
  const normalized = value.trim().normalize('NFC')
  if (extname(normalized).toLowerCase() !== '.zip') throw new BadRequestException('资料包分片仅接受 ZIP 文件')
  return normalized
}

/** The approved lesson-plan folders use these chapter names; unmatched files
 * remain immutable source material and are never made searchable by this flow. */
export function grade3MathUpperLessonPlanChapterNo(path: string): number | undefined {
  const maps: Array<[RegExp, number]> = [
    [/一单元\s*观察物体/, 1], [/二单元\s*混合运算/, 2], [/三单元\s*毫米、分米与千米/, 3],
    [/曹冲称象的故事/, 4], [/四单元\s*多位数乘一位数/, 5], [/数字编码/, 6],
    [/五单元\s*线与角/, 7], [/六单元\s*分数的初步认识/, 8], [/七单元\s*复习与关联/, 9],
  ]
  return maps.find(([pattern]) => pattern.test(path))?.[1]
}

export function grade3MathUpperLessonPlanRecords(value: unknown): LessonPlanRecord[] {
  if (!value || typeof value !== 'object' || !Array.isArray((value as any).files)) return []
  return (value as any).files.flatMap((file: any) => {
    const path = typeof file?.path === 'string' ? file.path : ''
    const chapterNo = grade3MathUpperLessonPlanChapterNo(path)
    if (!chapterNo || extname(path).toLowerCase() !== '.docx' || !/(教案|教学设计)/.test(path)) return []
    if (!/^[a-f0-9]{64}$/.test(file?.sha256) || !Number.isSafeInteger(file?.sizeBytes) || file.sizeBytes < 1) return []
    return [{ path, sha256: file.sha256, sizeBytes: file.sizeBytes, chapterNo }]
  }).sort((left: LessonPlanRecord, right: LessonPlanRecord) => left.chapterNo - right.chapterNo || left.path.localeCompare(right.path, 'zh-Hans-CN'))
}

async function copyZipMember(stream: NodeJS.ReadableStream, destination: string, expected: SourceFileRecord) {
  const hash = createHash('sha256')
  let received = 0
  const verifier = new Transform({
    transform(chunk, _encoding, callback) {
      received += chunk.length
      hash.update(chunk)
      callback(null, chunk)
    },
  })
  await pipeline(stream as any, verifier, createWriteStream(destination, { flags: 'wx' }))
  if (received !== expected.sizeBytes || hash.digest('hex') !== expected.sha256) {
    await unlink(destination).catch(() => undefined)
    throw new BadRequestException('原始资料教案成员校验失败')
  }
}

@Injectable()
export class CurriculumSourceBundleService {
  private chunkRoot = join(process.cwd(), 'uploads', 'curriculum_source_bundle_chunks')

  constructor(
    @Inject('PRISMA') private readonly prisma: any,
    private readonly knowledgeAdmin?: KnowledgeAdminService,
    private readonly documentImport?: DocumentImportService,
  ) {}

  /**
   * Receives a bounded HTTPS multipart chunk. Only after every byte is present
   * do we reassemble it and pass the archive through the normal immutable
   * source-bundle scanner. The scanner remains the sole persistence path.
   */
  async retainChunk(input: {
    knowledgeBaseId: number
    actorId: number
    uploadRef?: unknown
    archiveFileName: unknown
    totalChunks: unknown
    chunkIndex: unknown
    totalSizeBytes: unknown
    chunk: SourceArchive
  }) {
    if (!Number.isSafeInteger(input.knowledgeBaseId) || input.knowledgeBaseId < 1 || !Number.isSafeInteger(input.actorId) || input.actorId < 1) {
      throw new BadRequestException('资料包分片参数不合法')
    }
    const archiveFileName = chunkArchiveName(input.archiveFileName)
    const totalChunks = chunkInteger(input.totalChunks, 'totalChunks', 1, MAX_CHUNKS)
    const chunkIndex = chunkInteger(input.chunkIndex, 'chunkIndex', 0, totalChunks - 1)
    const totalSizeBytes = chunkInteger(input.totalSizeBytes, 'totalSizeBytes', 1, MAX_ARCHIVE_BYTES)
    if (!input.chunk || !Number.isSafeInteger(input.chunk.size) || input.chunk.size < 1 || input.chunk.size > MAX_CHUNK_BYTES) {
      throw new BadRequestException('资料包分片大小不合法')
    }
    if (totalChunks * MAX_CHUNK_BYTES < totalSizeBytes) throw new BadRequestException('资料包分片数量不合法')

    const requestedUploadRef = chunkUploadRef(input.uploadRef)
    if (!requestedUploadRef) {
      await this.removeRestartedChunkUploads({
        knowledgeBaseId: input.knowledgeBaseId, actorId: input.actorId, archiveFileName, totalChunks, totalSizeBytes,
      })
    }
    const uploadRef = requestedUploadRef || `curriculum-source-upload:${randomUUID()}`
    const uploadDir = join(this.chunkRoot, uploadRef)
    const statePath = join(uploadDir, 'state.json')
    await mkdir(uploadDir, { recursive: true })
    try {
      const state = await this.readChunkState(statePath, {
        knowledgeBaseId: input.knowledgeBaseId, actorId: input.actorId, archiveFileName, totalChunks, totalSizeBytes,
      })
      const chunkPath = join(uploadDir, `chunk-${String(chunkIndex).padStart(6, '0')}`)
      const digest = await hashFile(input.chunk.path)
      const existing = state.chunks.find(chunk => chunk.index === chunkIndex)
      if (existing) {
        if (existing.sizeBytes !== input.chunk.size || existing.sha256 !== digest) throw new ConflictException('资料包分片内容与已有上传不一致')
        await unlink(input.chunk.path).catch(() => undefined)
      } else {
        await rename(input.chunk.path, chunkPath)
        state.chunks.push({ index: chunkIndex, sizeBytes: input.chunk.size, sha256: digest })
        state.chunks.sort((left, right) => left.index - right.index)
        await writeFile(statePath, JSON.stringify(state), 'utf8')
      }
      if (state.chunks.length !== totalChunks) return { uploadRef, complete: false, receivedChunks: state.chunks.length, totalChunks }
      const aggregateBytes = state.chunks.reduce((total, chunk) => total + chunk.sizeBytes, 0)
      if (aggregateBytes !== totalSizeBytes || state.chunks.some((chunk, index) => chunk.index !== index)) {
        throw new BadRequestException('资料包分片不完整或总大小不一致')
      }
      const archivePath = join(uploadDir, 'archive.zip')
      await unlink(archivePath).catch(() => undefined)
      for (const chunk of state.chunks) {
        await pipeline(createReadStream(join(uploadDir, `chunk-${String(chunk.index).padStart(6, '0')}`)), createWriteStream(archivePath, { flags: chunk.index === 0 ? 'wx' : 'a' }))
      }
      if ((await stat(archivePath)).size !== totalSizeBytes) throw new BadRequestException('资料包合并后的大小不一致')
      const bundle = await this.retain({ knowledgeBaseId: input.knowledgeBaseId, actorId: input.actorId, archive: { path: archivePath, originalname: archiveFileName, size: totalSizeBytes } })
      await rm(uploadDir, { recursive: true, force: true })
      return { uploadRef, complete: true, bundle }
    } catch (error) {
      await unlink(input.chunk.path).catch(() => undefined)
      throw error
    }
  }

  private async readChunkState(
    statePath: string,
    expected: Omit<ChunkUploadState, 'schemaVersion' | 'chunks'>,
  ): Promise<ChunkUploadState> {
    let existing: ChunkUploadState | undefined
    try {
      existing = JSON.parse(await readFile(statePath, 'utf8')) as ChunkUploadState
    } catch (error: any) {
      if (error?.code !== 'ENOENT') throw new ConflictException('资料包分片状态无法读取')
    }
    if (!existing) return { schemaVersion: 1, ...expected, chunks: [] }
    if (existing.schemaVersion !== 1
      || existing.knowledgeBaseId !== expected.knowledgeBaseId
      || existing.actorId !== expected.actorId
      || existing.archiveFileName !== expected.archiveFileName
      || existing.totalChunks !== expected.totalChunks
      || existing.totalSizeBytes !== expected.totalSizeBytes
      || !Array.isArray(existing.chunks)) {
      throw new ConflictException('资料包分片上传参数与已有任务不一致')
    }
    return existing
  }

  /** A request without uploadRef starts a new browser upload. Clear only
   * incomplete sessions for that same actor and exact archive bytes so a
   * cancelled attempt with a different browser chunk size cannot accumulate
   * inaccessible temporary fragments. */
  private async removeRestartedChunkUploads(expected: Omit<ChunkUploadState, 'schemaVersion' | 'chunks'>) {
    const entries: Dirent[] = await readdir(this.chunkRoot, { withFileTypes: true }).catch(() => [] as Dirent[])
    await Promise.all(entries.filter(entry => entry.isDirectory()).map(async entry => {
      const directory = join(this.chunkRoot, entry.name)
      try {
        const state = JSON.parse(await readFile(join(directory, 'state.json'), 'utf8')) as ChunkUploadState
        if (state.schemaVersion === 1
          && state.knowledgeBaseId === expected.knowledgeBaseId
          && state.actorId === expected.actorId
          && state.archiveFileName === expected.archiveFileName
          && state.totalSizeBytes === expected.totalSizeBytes
          && Array.isArray(state.chunks)
          && state.chunks.length < state.totalChunks) {
          await rm(directory, { recursive: true, force: true })
        }
      } catch {
        // Ignore unrelated or concurrently removed temporary directories.
      }
    }))
  }

  async retain(input: { knowledgeBaseId: number; actorId: number; archive: SourceArchive }) {
    if (!Number.isSafeInteger(input.knowledgeBaseId) || input.knowledgeBaseId < 1 || !Number.isSafeInteger(input.actorId) || input.actorId < 1) {
      throw new BadRequestException('资料归档参数不合法')
    }
    if (extname(input.archive.originalname).toLowerCase() !== '.zip') throw new BadRequestException('原始资料必须以 ZIP 压缩包上传')
    const source = await this.scan(input.archive.path)
    const [knowledgeBase, existing, sameArchive] = await Promise.all([
      this.prisma.knowledgeBase.findUnique({ where: { id: input.knowledgeBaseId }, select: { id: true } }),
      this.prisma.curriculumSourceBundle.findUnique({
        where: { knowledgeBaseId_contentFingerprint: { knowledgeBaseId: input.knowledgeBaseId, contentFingerprint: source.contentFingerprint } },
        select: { bundleRef: true, fileCount: true, totalSizeBytes: true, archiveSha256: true },
      }),
      this.prisma.curriculumSourceBundle.findFirst({
        where: { knowledgeBaseId: input.knowledgeBaseId, archiveSha256: source.archiveSha256 },
        select: { id: true, bundleRef: true, fileCount: true, totalSizeBytes: true, archiveSha256: true },
      }),
    ])
    if (!knowledgeBase) throw new NotFoundException('知识库不存在')
    if (existing) {
      await unlink(input.archive.path).catch(() => undefined)
      return this.publicBundle(existing, true)
    }
    if (sameArchive) {
      const repaired = await this.prisma.curriculumSourceBundle.update({
        where: { id: sameArchive.id },
        data: {
          contentFingerprint: source.contentFingerprint,
          fileCount: source.files.length,
          totalSizeBytes: BigInt(source.totalSizeBytes),
          manifest: { schemaVersion: 1, files: source.files },
        },
        select: { bundleRef: true, fileCount: true, totalSizeBytes: true, archiveSha256: true },
      })
      await unlink(input.archive.path).catch(() => undefined)
      return this.publicBundle(repaired, true)
    }

    const destinationDir = join(process.cwd(), 'uploads', 'curriculum_source_bundles')
    await mkdir(destinationDir, { recursive: true })
    const archivePath = join(destinationDir, `${source.contentFingerprint}.zip`)
    const archiveAlreadyPresent = await access(archivePath).then(() => true).catch(() => false)
    if (!archiveAlreadyPresent) {
      try {
        await rename(input.archive.path, archivePath)
      } catch {
        await copyFile(input.archive.path, archivePath)
        await unlink(input.archive.path).catch(() => undefined)
      }
    } else {
      await unlink(input.archive.path).catch(() => undefined)
    }

    try {
      const created = await this.prisma.curriculumSourceBundle.create({
        data: {
          bundleRef: `curriculum-source-bundle:${randomUUID()}`,
          knowledgeBaseId: input.knowledgeBaseId,
          archiveFileName: basename(input.archive.originalname).normalize('NFC'),
          archivePath,
          archiveSha256: source.archiveSha256,
          contentFingerprint: source.contentFingerprint,
          fileCount: source.files.length,
          totalSizeBytes: BigInt(source.totalSizeBytes),
          manifest: { schemaVersion: 1, files: source.files },
          createdById: input.actorId,
        },
        select: { bundleRef: true, fileCount: true, totalSizeBytes: true, archiveSha256: true },
      })
      return this.publicBundle(created, false)
    } catch (error: any) {
      if (error?.code === 'P2002') {
        const duplicate = await this.prisma.curriculumSourceBundle.findUnique({
          where: { knowledgeBaseId_contentFingerprint: { knowledgeBaseId: input.knowledgeBaseId, contentFingerprint: source.contentFingerprint } },
          select: { bundleRef: true, fileCount: true, totalSizeBytes: true, archiveSha256: true },
        })
        if (duplicate) return this.publicBundle(duplicate, true)
        throw new ConflictException('相同原始资料包正在归档，请重试')
      }
      if (!archiveAlreadyPresent) await unlink(archivePath).catch(() => undefined)
      throw error
    }
  }

  async list(knowledgeBaseId: number) {
    if (!Number.isSafeInteger(knowledgeBaseId) || knowledgeBaseId < 1) throw new BadRequestException('知识库编号不合法')
    const rows = await this.prisma.curriculumSourceBundle.findMany({
      where: { knowledgeBaseId }, orderBy: { createdAt: 'desc' },
      select: { bundleRef: true, archiveFileName: true, archiveSha256: true, contentFingerprint: true, fileCount: true, totalSizeBytes: true, createdAt: true },
    })
    return rows.map((row: any) => ({
      bundleRef: row.bundleRef,
      archiveFileName: row.archiveFileName,
      archiveSha256: row.archiveSha256,
      contentFingerprint: row.contentFingerprint,
      fileCount: row.fileCount,
      totalSizeBytes: String(row.totalSizeBytes),
      createdAt: row.createdAt,
    }))
  }

  /** Finds the immutable Grade 3 source bundle and preserves its original uploader for audit attribution. */
  async findGrade3MathUpperProductionBundle(input: { knowledgeBaseId: number; sourceTextbookSha256: string }) {
    if (!Number.isSafeInteger(input.knowledgeBaseId) || input.knowledgeBaseId < 1 || !/^[a-f0-9]{64}$/.test(input.sourceTextbookSha256)) {
      throw new BadRequestException('生产教材资料包参数不合法')
    }
    const bundles = await this.prisma.curriculumSourceBundle.findMany({
      where: { knowledgeBaseId: input.knowledgeBaseId },
      select: { bundleRef: true, createdById: true, manifest: true },
    })
    const matches = bundles.filter((bundle: any) => Array.isArray(bundle.manifest?.files)
      && bundle.manifest.files.some((file: any) => basename(file?.path || '') === '高清教材.pdf' && file?.sha256 === input.sourceTextbookSha256))
    if (matches.length !== 1 || !Number.isSafeInteger(matches[0]?.createdById) || matches[0].createdById < 1) {
      throw new NotFoundException('已归档的三年级教材资料包不存在')
    }
    return matches[0]
  }

  /**
   * Extracts only the hash-pinned textbook PDF from an immutable source bundle.
   * A target KB may reuse a bundle from another KB only when their textbook
   * identity is identical; this avoids a repeat multi-hundred-MB upload while
   * preserving both the source hash and archive provenance in the new version.
   */
  async extractVerifiedTextbookSource(input: { knowledgeBaseId: number; bundleRef: string; manifestPath: string; sourceKnowledgeBaseId?: number }) {
    if (!Number.isSafeInteger(input.knowledgeBaseId) || input.knowledgeBaseId < 1 || !/^curriculum-source-bundle:[0-9a-f-]{36}$/.test(input.bundleRef)) {
      throw new BadRequestException('教材资料包引用不合法')
    }
    const sourceKnowledgeBaseId = input.sourceKnowledgeBaseId === undefined ? input.knowledgeBaseId : input.sourceKnowledgeBaseId
    if (!Number.isSafeInteger(sourceKnowledgeBaseId) || sourceKnowledgeBaseId < 1) throw new BadRequestException('原始资料知识库标识不合法')
    let expectedHash = ''
    try {
      expectedHash = JSON.parse(await readFile(input.manifestPath, 'utf8'))?.source?.sha256 || ''
    } catch {
      throw new BadRequestException('教材识别清单不是有效 JSON')
    }
    if (!/^[a-f0-9]{64}$/.test(expectedHash)) throw new BadRequestException('教材识别清单缺少有效原文件哈希')
    const [targetKnowledgeBase, sourceKnowledgeBase] = await Promise.all([
      this.prisma.knowledgeBase.findUnique({ where: { id: input.knowledgeBaseId }, select: { id: true, gradeId: true, subjectId: true, textbookId: true } }),
      this.prisma.knowledgeBase.findUnique({ where: { id: sourceKnowledgeBaseId }, select: { id: true, gradeId: true, subjectId: true, textbookId: true } }),
    ])
    if (!targetKnowledgeBase || !sourceKnowledgeBase) throw new NotFoundException('目标或原始资料知识库不存在')
    // A reviewed manifest hash is supplied with the incoming sidecar and
    // therefore cannot establish catalogue identity by itself.  Reusing an
    // archive across KBs needs an explicit server-side textbook identity.
    // Missing backfill data is a migration prerequisite, never a reason to
    // treat every same-grade/same-subject edition as interchangeable.
    const sameTextbook = targetKnowledgeBase.gradeId !== null && targetKnowledgeBase.subjectId !== null
      && targetKnowledgeBase.gradeId === sourceKnowledgeBase.gradeId
      && targetKnowledgeBase.subjectId === sourceKnowledgeBase.subjectId
      && targetKnowledgeBase.textbookId !== null
      && sourceKnowledgeBase.textbookId !== null
      && targetKnowledgeBase.textbookId === sourceKnowledgeBase.textbookId
    if (!sameTextbook) throw new ConflictException('只能复用同年级、学科一致且教材目录不冲突的原始资料包')
    const bundle = await this.prisma.curriculumSourceBundle.findFirst({
      where: { knowledgeBaseId: sourceKnowledgeBaseId, bundleRef: input.bundleRef },
      select: { archivePath: true, archiveSha256: true, contentFingerprint: true, manifest: true },
    })
    if (!bundle || !bundle.manifest || typeof bundle.manifest !== 'object' || !Array.isArray((bundle.manifest as any).files)) {
      throw new NotFoundException('原始资料包不存在或不属于当前知识库')
    }
    const records = (bundle.manifest as any).files.filter((file: any) => extname(String(file?.path || '')).toLowerCase() === '.pdf'
      && file?.sha256 === expectedHash && Number.isSafeInteger(file?.sizeBytes) && file.sizeBytes > 0) as SourceFileRecord[]
    if (records.length !== 1) throw new BadRequestException('资料包中没有唯一匹配教材识别清单的 PDF 原件')
    const record = records[0]
    const incomingRoot = process.env.DOCUMENT_VERSION_SOURCE_INCOMING_ROOT || join(process.cwd(), 'uploads')
    const destinationDir = join(incomingRoot, 'curriculum_textbook_sources', bundle.contentFingerprint)
    await mkdir(destinationDir, { recursive: true })
    const destination = join(destinationDir, `${record.sha256}.pdf`)
    const existing = await access(destination).then(() => true).catch(() => false)
    if (existing) {
      if (await hashFile(destination) !== record.sha256 || (await stat(destination)).size !== record.sizeBytes) {
        await unlink(destination).catch(() => undefined)
        throw new BadRequestException('已提取教材源文件校验失败')
      }
    } else {
      await this.extractSourceMember(bundle.archivePath, record, destination)
    }
    return {
      path: destination,
      originalname: basename(record.path),
      size: record.sizeBytes,
      sourceBundleProvenance: {
        sourceKnowledgeBaseId,
        bundleRef: input.bundleRef,
        archiveSha256: bundle.archiveSha256,
        contentFingerprint: bundle.contentFingerprint,
        sourceMemberPath: record.path,
        sourceMemberSha256: record.sha256,
      },
    } as SourceArchive & { sourceBundleProvenance: Record<string, unknown> }
  }

  /**
   * Imports only the chapter-matched DOCX lesson plans from an immutable
   * retained archive. The archive never gets extracted by path name.
   */
  async importGrade3MathUpperLessonPlans(input: { knowledgeBaseId: number; bundleRef: string; actorId: number }) {
    if (!this.knowledgeAdmin || !this.documentImport) throw new ConflictException('教案导入 capability 未装配')
    if (!Number.isSafeInteger(input.knowledgeBaseId) || input.knowledgeBaseId < 1 || !Number.isSafeInteger(input.actorId) || input.actorId < 1) {
      throw new BadRequestException('教案导入参数不合法')
    }
    if (!/^curriculum-source-bundle:[0-9a-f-]{36}$/.test(input.bundleRef)) throw new BadRequestException('原始资料包引用不合法')

    const bundle = await this.prisma.curriculumSourceBundle.findFirst({
      where: { knowledgeBaseId: input.knowledgeBaseId, bundleRef: input.bundleRef },
      select: { id: true, archivePath: true, contentFingerprint: true, manifest: true },
    })
    if (!bundle) throw new NotFoundException('原始资料包不存在或不属于当前知识库')
    const records = grade3MathUpperLessonPlanRecords(bundle.manifest)
    if (records.length === 0) throw new BadRequestException('资料包中没有可按三年级上册章节归类的 DOCX 教案')

    const files = await this.extractLessonPlans(bundle.archivePath, bundle.contentFingerprint, records)
    const accepted = await this.knowledgeAdmin.uploadDocuments(input.knowledgeBaseId, files, input.actorId)
    const documents = Array.isArray(accepted?.docs) ? accepted.docs : []
    const chapters = new Map<number, number>()
    let processed = 0
    let failed = 0
    for (const document of documents) {
      const chapterNo = Number(String(document.fileName || '').match(/^【第(\d+)章】/)?.[1])
      try {
        const result = await this.documentImport.run(document.id, 'automatic')
        if (result.chunkStatus === 2) {
          processed += 1
          if (Number.isInteger(chapterNo)) chapters.set(chapterNo, (chapters.get(chapterNo) || 0) + 1)
        } else {
          failed += 1
        }
      } catch {
        failed += 1
      }
    }
    return {
      accepted: documents.length,
      duplicates: Array.isArray(accepted?.duplicates) ? accepted.duplicates.length : 0,
      processed,
      failed,
      chapters: Object.fromEntries([...chapters.entries()].sort((left, right) => left[0] - right[0])),
    }
  }

  private publicBundle(row: { bundleRef: string; fileCount: number; totalSizeBytes: bigint; archiveSha256: string }, reused: boolean) {
    return { bundleRef: row.bundleRef, fileCount: row.fileCount, totalSizeBytes: String(row.totalSizeBytes), archiveSha256: row.archiveSha256, reused }
  }

  private async extractLessonPlans(archivePath: string, contentFingerprint: string, records: LessonPlanRecord[]): Promise<Express.Multer.File[]> {
    const destinationDir = join(process.cwd(), 'uploads', 'curriculum_lesson_plans', contentFingerprint)
    await mkdir(destinationDir, { recursive: true })
    const recordsByPath = new Map(records.map(record => [record.path, record]))
    const files: Express.Multer.File[] = []
    await new Promise<void>((resolve, reject) => {
      yauzl.open(archivePath, { lazyEntries: true, decodeStrings: false, validateEntrySizes: true }, (openError: Error | null, zip: any) => {
        if (openError || !zip) return reject(new BadRequestException('原始资料压缩包无法读取'))
        let done = false
        const closeWith = (error?: Error) => {
          if (done) return
          done = true
          zip.close()
          error ? reject(error) : resolve()
        }
        zip.on('error', () => closeWith(new BadRequestException('原始资料压缩包读取失败')))
        zip.on('entry', (entry: any) => {
          if (done) return
          let record: LessonPlanRecord | undefined
          try {
            record = recordsByPath.get(safeArchivePath(archiveEntryName(entry.fileName)))
          } catch (error: any) {
            return closeWith(error instanceof Error ? error : new BadRequestException('原始资料压缩包不合法'))
          }
          if (!record) return zip.readEntry()
          const storagePath = join(destinationDir, `${record.sha256}.docx`)
          const continueWith = async () => {
            try {
              const existing = await access(storagePath).then(() => true).catch(() => false)
              if (existing) {
                if (await hashFile(storagePath) !== record!.sha256) throw new BadRequestException('教案持久化文件校验失败')
              } else {
                await new Promise<void>((streamResolve, streamReject) => {
                  zip.openReadStream(entry, (streamError: Error | null, stream: NodeJS.ReadableStream) => {
                    if (streamError || !stream) return streamReject(new BadRequestException('原始资料教案成员无法读取'))
                    copyZipMember(stream, storagePath, record!).then(streamResolve, streamReject)
                  })
                })
              }
              files.push({ path: storagePath, originalname: `【第${record!.chapterNo}章】${basename(record!.path)}`, size: record!.sizeBytes } as Express.Multer.File)
              zip.readEntry()
            } catch (error: any) {
              closeWith(error instanceof Error ? error : new BadRequestException('教案提取失败'))
            }
          }
          void continueWith()
        })
        zip.on('end', () => {
          if (files.length !== records.length) return closeWith(new BadRequestException('原始资料包缺少待导入教案'))
          closeWith()
        })
        zip.readEntry()
      })
    })
    return files
  }

  private async extractSourceMember(archivePath: string, record: SourceFileRecord, destination: string) {
    const requestedPath = safeArchivePath(record.path)
    await new Promise<void>((resolve, reject) => {
      yauzl.open(archivePath, { lazyEntries: true, decodeStrings: false, validateEntrySizes: true }, (openError: Error | null, zip: any) => {
        if (openError || !zip) return reject(new BadRequestException('原始资料压缩包无法读取'))
        let done = false
        const closeWith = (error?: Error) => {
          if (done) return
          done = true
          zip.close()
          error ? reject(error) : resolve()
        }
        zip.on('error', () => closeWith(new BadRequestException('原始资料压缩包读取失败')))
        zip.on('entry', (entry: any) => {
          if (done) return
          let entryPath = ''
          try { entryPath = safeArchivePath(archiveEntryName(entry.fileName)) } catch { return zip.readEntry() }
          if (entryPath !== requestedPath) return zip.readEntry()
          zip.openReadStream(entry, (streamError: Error | null, stream: NodeJS.ReadableStream) => {
            if (streamError || !stream) return closeWith(new BadRequestException('教材源文件无法读取'))
            copyZipMember(stream, destination, record).then(() => closeWith(), error => closeWith(error instanceof Error ? error : new BadRequestException('教材源文件提取失败')))
          })
        })
        zip.on('end', () => closeWith(new BadRequestException('原始资料包缺少高清教材.pdf')))
        zip.readEntry()
      })
    })
  }

  private scan(path: string): Promise<{ archiveSha256: string; contentFingerprint: string; totalSizeBytes: number; files: SourceFileRecord[] }> {
    return new Promise((resolve, reject) => {
      yauzl.open(path, { lazyEntries: true, decodeStrings: false, validateEntrySizes: true }, (openError: Error | null, zip: any) => {
        if (openError || !zip) return reject(new BadRequestException('原始资料压缩包无法读取'))
        const files: SourceFileRecord[] = []
        let totalSizeBytes = 0
        let done = false
        const closeWith = (error?: Error) => {
          if (done) return
          done = true
          zip.close()
          if (error) reject(error)
          else hashFile(path).then(archiveSha256 => resolve({ archiveSha256, contentFingerprint: stableFingerprint(files), totalSizeBytes, files })).catch(reject)
        }
        zip.on('error', () => closeWith(new BadRequestException('原始资料压缩包读取失败')))
        zip.on('entry', (entry: any) => {
          if (done) return
          try {
            const entryName = archiveEntryName(entry.fileName)
            if (entryName.endsWith('/')) return zip.readEntry()
            const mode = (entry.externalFileAttributes >>> 16) & 0o170000
            if (mode === 0o120000) throw new BadRequestException('原始资料压缩包不能包含链接文件')
            const relativePath = safeArchivePath(entryName)
            if (!Number.isSafeInteger(entry.uncompressedSize) || entry.uncompressedSize < 0) throw new BadRequestException('原始资料压缩包文件大小不合法')
            totalSizeBytes += entry.uncompressedSize
            if (files.length + 1 > MAX_FILES || totalSizeBytes > MAX_UNCOMPRESSED_BYTES) throw new BadRequestException('原始资料压缩包超出安全大小限制')
            zip.openReadStream(entry, (streamError: Error | null, stream: NodeJS.ReadableStream) => {
              if (streamError || !stream) return closeWith(new BadRequestException('原始资料压缩包成员无法读取'))
              const hash = createHash('sha256')
              let received = 0
              stream.on('data', chunk => { received += chunk.length; hash.update(chunk) })
              stream.on('error', () => closeWith(new BadRequestException('原始资料压缩包成员读取失败')))
              stream.on('end', () => {
                if (done) return
                if (received !== entry.uncompressedSize) return closeWith(new BadRequestException('原始资料压缩包成员大小校验失败'))
                files.push({ path: relativePath, sha256: hash.digest('hex'), sizeBytes: received })
                zip.readEntry()
              })
            })
          } catch (error: any) {
            closeWith(error instanceof Error ? error : new BadRequestException('原始资料压缩包不合法'))
          }
        })
        zip.on('end', () => closeWith())
        zip.readEntry()
      })
    })
  }
}
