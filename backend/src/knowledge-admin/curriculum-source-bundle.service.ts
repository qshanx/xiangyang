import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common'
import { createHash, randomUUID } from 'node:crypto'
import { access, copyFile, mkdir, rename, unlink } from 'node:fs/promises'
import { createReadStream } from 'node:fs'
import { basename, extname, join } from 'node:path'

// yauzl is already used by the legacy ZIP importer. This ingress only reads an
// archive manifest and retains the immutable archive; it never extracts the
// teaching files into the searchable document store.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const yauzl = require('yauzl')

type SourceArchive = Pick<Express.Multer.File, 'path' | 'originalname' | 'size'>

type SourceFileRecord = { path: string; sha256: string; sizeBytes: number }

const MAX_FILES = 5_000
const MAX_UNCOMPRESSED_BYTES = 3 * 1024 * 1024 * 1024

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

@Injectable()
export class CurriculumSourceBundleService {
  constructor(@Inject('PRISMA') private readonly prisma: any) {}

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

  private publicBundle(row: { bundleRef: string; fileCount: number; totalSizeBytes: bigint; archiveSha256: string }, reused: boolean) {
    return { bundleRef: row.bundleRef, fileCount: row.fileCount, totalSizeBytes: String(row.totalSizeBytes), archiveSha256: row.archiveSha256, reused }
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
