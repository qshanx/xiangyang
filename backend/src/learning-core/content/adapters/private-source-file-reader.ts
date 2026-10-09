import { createHash } from 'node:crypto'
import { constants } from 'node:fs'
import { lstat, open, realpath } from 'node:fs/promises'
import { basename, isAbsolute, relative, resolve, sep } from 'node:path'

type RequestedRange =
  | { kind: 'full' }
  | { kind: 'absolute'; start: number; endInclusive?: number }
  | { kind: 'suffix'; length: number }

type OpenedSourceFile = {
  mediaType: string
  fileType: 'pdf' | 'doc' | 'docx' | 'txt' | 'md' | 'xls' | 'xlsx' | 'csv'
  sizeBytes: number
  rangeStart: number
  rangeEndInclusive: number | null
  contentLength: number
  partial: boolean
  bytes: AsyncIterable<Uint8Array>
}

type SourceFileType = OpenedSourceFile['fileType']

/**
 * ContentCatalog-private descriptor reader. It accepts only a persisted locator
 * after the catalog has authorized the document; no HTTP value reaches it.
 */
export class PrivateSourceFileReader {
  constructor(private readonly configuredRoot = process.env.LEARNING_SOURCE_FILE_ROOT ?? process.env.DOCUMENT_VERSION_SOURCE_ROOT ?? '') {}

  async open(input: {
    locator: string
    expectedHash: string
    expectedSize: number
    expectedFileType: SourceFileType
    range: RequestedRange
    beforeFirstByte: () => Promise<void>
  }): Promise<OpenedSourceFile> {
    if (!/^[a-f0-9]{64}$/.test(input.expectedHash) || !Number.isSafeInteger(input.expectedSize) || input.expectedSize < 0) {
      throw new SourceFileReaderError('version_changed')
    }
    let handle: Awaited<ReturnType<typeof open>> | undefined
    try {
      const root = await this.root()
      const target = await this.target(root, input.locator)
      handle = await open(target, constants.O_RDONLY | constants.O_NOFOLLOW)
      const stat = await handle.stat()
      const snapshot = sourceDescriptorSnapshot(stat)
      if (!snapshot || snapshot.size !== input.expectedSize) throw new SourceFileReaderError('version_changed')
      const inspected = await this.hashAndInspect(handle, snapshot.size, input.expectedFileType)
      if (inspected.hash !== input.expectedHash) throw new SourceFileReaderError('version_changed')
      const finalStat = await handle.stat()
      if (!sameSourceDescriptorSnapshot(snapshot, finalStat)) throw new SourceFileReaderError('version_changed')
      const range = normalizeRange(input.range, snapshot.size)
      const body = new DescriptorByteBody(handle, range.start, range.endInclusive, input.beforeFirstByte)
      handle = undefined
      return { ...inspected, sizeBytes: snapshot.size, ...range, bytes: body }
    } catch (error) {
      await handle?.close().catch(() => undefined)
      if (error instanceof SourceFileReaderError) throw error
      throw new SourceFileReaderError('unavailable')
    }
  }

  private async root(): Promise<string> {
    if (!this.configuredRoot) throw new SourceFileReaderError('unavailable')
    const root = await realpath(this.configuredRoot).catch(() => { throw new SourceFileReaderError('unavailable') })
    const stat = await lstat(root).catch(() => { throw new SourceFileReaderError('unavailable') })
    if (!stat.isDirectory() || stat.isSymbolicLink() || basename(root).toLocaleLowerCase() === 'uploads') {
      throw new SourceFileReaderError('unavailable')
    }
    return root
  }

  private async target(root: string, locator: string): Promise<string> {
    if (typeof locator !== 'string' || !locator || locator.includes('\0')) throw new SourceFileReaderError('unavailable')
    const candidate = isAbsolute(locator) ? resolve(locator) : this.resolveRelative(root, locator)
    if (!inside(root, candidate)) throw new SourceFileReaderError('unavailable')
    const actual = await realpath(candidate).catch(() => { throw new SourceFileReaderError('unavailable') })
    if (!inside(root, actual)) throw new SourceFileReaderError('unavailable')
    const stat = await lstat(actual).catch(() => { throw new SourceFileReaderError('unavailable') })
    if (!stat.isFile() || stat.isSymbolicLink()) throw new SourceFileReaderError('unavailable')
    return actual
  }

  private resolveRelative(root: string, locator: string): string {
    if (locator.includes('\\') || locator.split('/').some(part => !part || part === '.' || part === '..')) throw new SourceFileReaderError('unavailable')
    const candidate = resolve(root, locator)
    if (!inside(root, candidate)) throw new SourceFileReaderError('unavailable')
    return candidate
  }

  private async hashAndInspect(handle: Awaited<ReturnType<typeof open>>, sizeBytes: number, expectedFileType: SourceFileType) {
    const hash = createHash('sha256')
    const first = Buffer.alloc(Math.min(8, sizeBytes))
    const buffer = Buffer.allocUnsafe(64 * 1024)
    let offset = 0
    let hasNul = false
    while (offset < sizeBytes) {
      const length = Math.min(buffer.length, sizeBytes - offset)
      const { bytesRead } = await handle.read(buffer, 0, length, offset)
      if (bytesRead !== length) throw new SourceFileReaderError('unavailable')
      if (offset < first.length) buffer.copy(first, offset, 0, Math.min(bytesRead, first.length - offset))
      hasNul ||= buffer.subarray(0, bytesRead).includes(0)
      hash.update(buffer.subarray(0, bytesRead))
      offset += bytesRead
    }
    const signature = first.toString('hex').toLowerCase()
    const pdf = first.subarray(0, 5).toString('ascii') === '%PDF-'
    const ole = signature.startsWith('d0cf11e0')
    const zip = first.subarray(0, 2).toString('ascii') === 'PK'
    const text = !hasNul
    const valid = expectedFileType === 'pdf' ? pdf
      : expectedFileType === 'doc' || expectedFileType === 'xls' ? ole
        : expectedFileType === 'docx' || expectedFileType === 'xlsx' ? zip
          : text
    if (!valid) throw new SourceFileReaderError('unavailable')
    return { hash: hash.digest('hex'), mediaType: mediaType(expectedFileType), fileType: expectedFileType }
  }
}

function mediaType(fileType: SourceFileType): string {
  if (fileType === 'pdf') return 'application/pdf'
  if (fileType === 'doc') return 'application/msword'
  if (fileType === 'docx') return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  if (fileType === 'xls') return 'application/vnd.ms-excel'
  if (fileType === 'xlsx') return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  if (fileType === 'md') return 'text/markdown; charset=utf-8'
  if (fileType === 'csv') return 'text/csv; charset=utf-8'
  return 'text/plain; charset=utf-8'
}

type SourceDescriptorSnapshot = {
  dev: number
  ino: number
  size: number
  mtimeMs: number
  ctimeMs: number
}

export function sourceDescriptorSnapshot(stat: { isFile(): boolean; dev: number; ino: number; size: number; mtimeMs: number; ctimeMs: number }): SourceDescriptorSnapshot | null {
  if (!stat.isFile() || !Number.isSafeInteger(stat.dev) || !Number.isSafeInteger(stat.ino)
    || !Number.isSafeInteger(stat.size) || stat.size < 0
    || !Number.isFinite(stat.mtimeMs) || !Number.isFinite(stat.ctimeMs)) return null
  return { dev: stat.dev, ino: stat.ino, size: stat.size, mtimeMs: stat.mtimeMs, ctimeMs: stat.ctimeMs }
}

export function sameSourceDescriptorSnapshot(snapshot: SourceDescriptorSnapshot, stat: { isFile(): boolean; dev: number; ino: number; size: number; mtimeMs: number; ctimeMs: number }) {
  const current = sourceDescriptorSnapshot(stat)
  return current !== null
    && current.dev === snapshot.dev && current.ino === snapshot.ino && current.size === snapshot.size
    && current.mtimeMs === snapshot.mtimeMs && current.ctimeMs === snapshot.ctimeMs
}

class DescriptorByteBody implements AsyncIterable<Uint8Array>, AsyncIterator<Uint8Array> {
  private consumed = false
  private started = false
  private offset: number
  private closed = false

  constructor(
    private readonly handle: Awaited<ReturnType<typeof open>>,
    start: number,
    private readonly endInclusive: number | null,
    private readonly beforeFirstByte: () => Promise<void>,
  ) { this.offset = start }

  [Symbol.asyncIterator](): AsyncIterator<Uint8Array> {
    if (this.consumed) throw new Error('source_byte_body_already_consumed')
    this.consumed = true
    return this
  }

  async next(): Promise<IteratorResult<Uint8Array>> {
    try {
      if (!this.started) {
        this.started = true
        await this.beforeFirstByte()
      }
      if (this.endInclusive === null || this.offset > this.endInclusive) {
        await this.close()
        return { done: true, value: undefined }
      }
      const length = Math.min(64 * 1024, this.endInclusive - this.offset + 1)
      const buffer = Buffer.allocUnsafe(length)
      const { bytesRead } = await this.handle.read(buffer, 0, length, this.offset)
      if (bytesRead < 1) throw new SourceFileReaderError('unavailable')
      this.offset += bytesRead
      return { done: false, value: buffer.subarray(0, bytesRead) }
    } catch (error) {
      await this.close()
      throw error
    }
  }

  async return(): Promise<IteratorResult<Uint8Array>> {
    await this.close()
    return { done: true, value: undefined }
  }

  private async close() {
    if (this.closed) return
    this.closed = true
    await this.handle.close().catch(() => undefined)
  }
}

function normalizeRange(range: RequestedRange, sizeBytes: number) {
  if (range.kind === 'full') return { rangeStart: 0, rangeEndInclusive: sizeBytes === 0 ? null : sizeBytes - 1, contentLength: sizeBytes, partial: false, start: 0, endInclusive: sizeBytes === 0 ? null : sizeBytes - 1 }
  if (sizeBytes === 0) throw new SourceFileReaderError('invalid_range', sizeBytes)
  if (range.kind === 'suffix') {
    if (!Number.isSafeInteger(range.length) || range.length < 1) throw new SourceFileReaderError('invalid_range', sizeBytes)
    const start = Math.max(0, sizeBytes - range.length)
    return { rangeStart: start, rangeEndInclusive: sizeBytes - 1, contentLength: sizeBytes - start, partial: true, start, endInclusive: sizeBytes - 1 }
  }
  if (!Number.isSafeInteger(range.start) || range.start < 0 || (range.endInclusive !== undefined && (!Number.isSafeInteger(range.endInclusive) || range.endInclusive < range.start)) || range.start >= sizeBytes) {
    throw new SourceFileReaderError('invalid_range', sizeBytes)
  }
  const endInclusive = Math.min(range.endInclusive ?? sizeBytes - 1, sizeBytes - 1)
  return { rangeStart: range.start, rangeEndInclusive: endInclusive, contentLength: endInclusive - range.start + 1, partial: true, start: range.start, endInclusive }
}

function inside(root: string, target: string) {
  const value = relative(root, target)
  return value === '' || (!value.startsWith(`..${sep}`) && value !== '..' && !value.startsWith(sep))
}

export class SourceFileReaderError extends Error {
  constructor(readonly kind: 'version_changed' | 'invalid_range' | 'unavailable', readonly sizeBytes?: number) { super(kind) }
}
