import { BadRequestException, Controller, Get, Head, Inject, Query, Req, Res } from '@nestjs/common'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { throwLearningCoreHttpException } from '../common/learning-core-http'
import { CONTENT_CATALOG, LearningCoreError, type ContentCatalog } from '../learning-core/public/v1'

type NoStoreResponse = { setHeader(name: string, value: string): void }
type SourceFileResponse = NoStoreResponse & {
  status(code: number): SourceFileResponse
  write(chunk: Uint8Array): boolean
  end(): void
  destroy(error?: Error): void
}

/** Canonical student catalogue; legacy knowledge-base routes remain compatibility adapters. */
@ActiveRole('student')
@Controller('student/learning-materials')
export class StudentLearningMaterialCatalogController {
  constructor(@Inject(CONTENT_CATALOG) private readonly catalog: ContentCatalog) {}

  @Get()
  async list(
    @Query() query: Record<string, unknown>,
    @Req() req: { user?: { id?: number; roles?: string[] }; headers?: Record<string, unknown> },
    @Res({ passthrough: true }) response: NoStoreResponse,
  ) {
    const contentRef = Object.keys(query ?? {}).length ? this.contentRef(query) : undefined
    if (this.hasBody(req)) this.invalidCommand()
    const requesterRef = this.requesterRef(req)
    try {
      const result = await this.catalog.listAvailableForLearner({
        requesterRef, includePreparing: true, ...(contentRef ? { contentRef } : {}),
      })
      response.setHeader('Cache-Control', 'private, no-store')
      return result
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('outline')
  async outline(
    @Query() query: Record<string, unknown>,
    @Req() req: { user?: { id?: number; roles?: string[] }; headers?: Record<string, unknown> },
    @Res({ passthrough: true }) response: NoStoreResponse,
  ) {
    const contentRef = this.contentRef(query)
    if (this.hasBody(req)) this.invalidCommand()
    const requesterRef = this.requesterRef(req)
    response.setHeader('Cache-Control', 'private, no-store')
    try {
      const result = await this.catalog.readOutline({ requesterRef, contentRef })
      if (!result.length) throw new LearningCoreError('not_found', '教材目录不存在或无权访问')
      return result
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  private hasBody(req: { headers?: Record<string, unknown> }) {
    const contentLength = req.headers?.['content-length']
    return req.headers?.['transfer-encoding'] !== undefined || (contentLength !== undefined && contentLength !== '0')
  }
  private requesterRef(req: { user?: { id?: number; roles?: string[] } }) {
    const studentId = req.user?.id
    if (!req.user?.roles?.includes('student') || typeof studentId !== 'number' || !Number.isSafeInteger(studentId) || studentId < 1) {
      throwLearningCoreHttpException(new LearningCoreError('forbidden', '仅学生可读取教材目录'))
    }
    return `student:${studentId}`
  }
  private contentRef(query: Record<string, unknown>) {
    if (!query || Object.keys(query).length !== 1 || typeof query.contentRef !== 'string' || !/^knowledge-base:[1-9]\d*$/.test(query.contentRef)) this.invalidCommand()
    return query.contentRef
  }
  private invalidCommand(): never { throw new BadRequestException({ code: 'invalid_command', message: '教材目录请求无效' }) }
}

/**
 * Canonical source reads keep authorization, revision checks, and storage
 * lookup inside ContentCatalog. Legacy routes remain compatibility-only.
 */
@ActiveRole('student')
@Controller('student/learning-sources')
export class StudentLearningSourceAvailabilityController {
  constructor(@Inject(CONTENT_CATALOG) private readonly catalog: ContentCatalog) {}

  @Get('availability')
  async read(
    @Query() query: Record<string, unknown>,
    @Req() req: { user?: { id?: number; roles?: string[] }; headers?: Record<string, unknown> },
    @Res({ passthrough: true }) response: NoStoreResponse,
  ) {
    if (this.hasBody(req) || !query || Object.keys(query).length !== 1 || typeof query.documentRef !== 'string' || !/^document:[1-9]\d*$/.test(query.documentRef)) {
      throw new BadRequestException({ code: 'invalid_command', message: '教材来源请求无效' })
    }
    const requesterRef = this.requesterRef(req)
    response.setHeader('Cache-Control', 'private, no-store')
    try {
      return await this.catalog.readSourceAvailability({ requesterRef, documentRef: query.documentRef })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('preview')
  async preview(
    @Query() query: Record<string, unknown>,
    @Req() req: { user?: { id?: number; roles?: string[] }; headers?: Record<string, unknown> },
    @Res({ passthrough: true }) response: NoStoreResponse,
  ) {
    if (this.hasBody(req) || !query || !this.sourcePreviewKeys(query)
      || typeof query.documentRef !== 'string' || !/^document:[1-9]\d*$/.test(query.documentRef)
      || (query.documentVersionId !== undefined && (typeof query.documentVersionId !== 'string' || !/^[1-9]\d*$/.test(query.documentVersionId)))
      || (query.chunkRef !== undefined && (typeof query.chunkRef !== 'string' || !/^chunk:[1-9]\d*$/.test(query.chunkRef)))
      || typeof query.revisionRef !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(query.revisionRef)) {
      throw new BadRequestException({ code: 'invalid_command', message: '教材来源请求无效' })
    }
    const requesterRef = this.requesterRef(req)
    response.setHeader('Cache-Control', 'private, no-store')
    try {
      return await this.catalog.readSourcePreview({
        requesterRef,
        documentRef: query.documentRef,
        ...(query.documentVersionId === undefined ? {} : { documentVersionId: Number(query.documentVersionId) }),
        ...(query.chunkRef === undefined ? {} : { chunkRef: query.chunkRef }),
        revisionRef: query.revisionRef,
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('file')
  async file(
    @Query() query: Record<string, unknown>,
    @Req() req: { user?: { id?: number; roles?: string[] }; headers?: Record<string, unknown> },
    @Res() response: SourceFileResponse,
  ) {
    return this.sendFile('GET', query, req, response)
  }

  @Head('file')
  async fileHead(
    @Query() query: Record<string, unknown>,
    @Req() req: { user?: { id?: number; roles?: string[] }; headers?: Record<string, unknown> },
    @Res() response: SourceFileResponse,
  ) {
    return this.sendFile('HEAD', query, req, response)
  }

  private async sendFile(
    method: 'GET' | 'HEAD',
    query: Record<string, unknown>,
    req: { user?: { id?: number; roles?: string[] }; headers?: Record<string, unknown> },
    response: SourceFileResponse,
  ) {
    if (this.hasBody(req) || !this.sourceFileKeys(query)
      || typeof query.documentRef !== 'string' || !/^document:[1-9]\d*$/.test(query.documentRef)
      || (query.documentVersionId !== undefined && (typeof query.documentVersionId !== 'string' || !/^[1-9]\d*$/.test(query.documentVersionId)))
      || typeof query.revisionRef !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(query.revisionRef)) {
      throw new BadRequestException({ code: 'invalid_command', message: '教材来源请求无效' })
    }
    const requesterRef = this.requesterRef(req)
    let bytesStarted = false
    try {
      const etag = `"sha256-${query.revisionRef.slice('sha256:'.length)}"`
      const requestedRange = this.range(req.headers?.range)
      const range = requestedRange.kind === 'full' || this.ifRangeMatches(req.headers?.['if-range'], etag)
        ? requestedRange
        : { kind: 'full' } as const
      const file = await this.catalog.openSourceFile({
        requesterRef, documentRef: query.documentRef,
        ...(query.documentVersionId === undefined ? {} : { documentVersionId: Number(query.documentVersionId) }),
        revisionRef: query.revisionRef, range,
      })
      const iterator = file.bytes[Symbol.asyncIterator]()
      // The catalog's final authorization and revision check occurs here, before
      // any response headers or bytes can be sent.
      const first = await iterator.next()
      const notModified = requestedRange.kind === 'full' && this.ifNoneMatchMatches(req.headers?.['if-none-match'], etag)
      response.status(notModified ? 304 : file.partial ? 206 : 200)
      response.setHeader('Accept-Ranges', 'bytes')
      response.setHeader('Content-Type', file.mediaType)
      response.setHeader('Content-Length', String(file.contentLength))
      response.setHeader('ETag', etag)
      response.setHeader('Cache-Control', 'private, no-store')
      response.setHeader('X-Content-Type-Options', 'nosniff')
      response.setHeader('Referrer-Policy', 'no-referrer')
      response.setHeader('Content-Disposition', this.disposition(file.fileType, file.documentName))
      if (file.partial) response.setHeader('Content-Range', `bytes ${file.rangeStart}-${file.rangeEndInclusive}/${file.sizeBytes}`)
      if (method === 'HEAD' || notModified) {
        await iterator.return?.()
        return response.end()
      }
      if (!first?.done) {
        response.write(first.value)
        bytesStarted = true
      }
      for (let next = await iterator.next(); !next.done; next = await iterator.next()) {
        response.write(next.value)
        bytesStarted = true
      }
      response.end()
    } catch (error) {
      if (bytesStarted) {
        response.destroy(error instanceof Error ? error : new Error('source_file_stream_failed'))
        return
      }
      if (error instanceof LearningCoreError && error.code === 'invalid_range') {
        if (typeof error.details?.sizeBytes === 'number') response.setHeader('Content-Range', `bytes */${error.details.sizeBytes}`)
      }
      throwLearningCoreHttpException(error)
    }
  }

  private hasBody(req: { headers?: Record<string, unknown> }) {
    const contentLength = req.headers?.['content-length']
    return req.headers?.['transfer-encoding'] !== undefined || (contentLength !== undefined && contentLength !== '0')
  }

  private sourcePreviewKeys(query: Record<string, unknown>) {
    const keys = Object.keys(query)
    return (keys.length === 2 || keys.length === 3 || keys.length === 4)
      && keys.includes('documentRef') && keys.includes('revisionRef')
      && keys.every(key => key === 'documentRef' || key === 'revisionRef' || key === 'chunkRef' || key === 'documentVersionId')
  }

  private sourceFileKeys(query: Record<string, unknown>) {
    const keys = Object.keys(query)
    return (keys.length === 2 || keys.length === 3) && keys.includes('documentRef') && keys.includes('revisionRef')
      && keys.every(key => key === 'documentRef' || key === 'revisionRef' || key === 'documentVersionId')
  }

  private range(value: unknown) {
    if (value === undefined) return { kind: 'full' } as const
    if (Array.isArray(value) || typeof value !== 'string') this.invalidRange()
    const absolute = /^bytes=(\d+)-(\d*)$/.exec(value)
    if (absolute) {
      const start = this.safeByteNumber(absolute[1])
      const endInclusive = absolute[2] === '' ? undefined : this.safeByteNumber(absolute[2])
      if (endInclusive !== undefined && endInclusive < start) this.invalidRange()
      return endInclusive === undefined ? { kind: 'absolute', start } as const : { kind: 'absolute', start, endInclusive } as const
    }
    const suffix = /^bytes=-(\d+)$/.exec(value)
    if (suffix) {
      const length = this.safeByteNumber(suffix[1])
      if (length < 1) this.invalidRange()
      return { kind: 'suffix', length } as const
    }
    this.invalidRange()
  }

  private safeByteNumber(value: string) {
    if (!/^(?:0|[1-9]\d*)$/.test(value)) this.invalidRange()
    const number = Number(value)
    if (!Number.isSafeInteger(number)) this.invalidRange()
    return number
  }

  private invalidRange(): never { throw new LearningCoreError('invalid_range', '教材来源范围无效') }

  private ifRangeMatches(value: unknown, etag: string) {
    return value === undefined || (typeof value === 'string' && value.trim() === etag)
  }

  private ifNoneMatchMatches(value: unknown, etag: string) {
    if (typeof value !== 'string') return false
    return value.split(',').some(candidate => {
      const normalized = candidate.trim()
      return normalized === '*' || normalized.replace(/^W\//, '') === etag
    })
  }

  private disposition(fileType: string, documentName: string) {
    const safeName = documentName.replace(/[\u0000-\u001F\u007F]/g, '_')
    const kind = fileType === 'pdf' || fileType === 'txt' || fileType === 'md' || fileType === 'csv' ? 'inline' : 'attachment'
    return `${kind}; filename*=UTF-8''${encodeURIComponent(safeName)}`
  }

  private requesterRef(req: { user?: { id?: number; roles?: string[] } }) {
    const studentId = req.user?.id
    if (!req.user?.roles?.includes('student') || typeof studentId !== 'number' || !Number.isSafeInteger(studentId) || studentId < 1) {
      throwLearningCoreHttpException(new LearningCoreError('forbidden', '仅学生可读取教材来源'))
    }
    return `student:${studentId}`
  }
}
