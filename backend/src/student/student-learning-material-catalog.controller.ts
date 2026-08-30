import { BadRequestException, Controller, Get, Inject, Query, Req, Res } from '@nestjs/common'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { throwLearningCoreHttpException } from '../common/learning-core-http'
import { CONTENT_CATALOG, LearningCoreError, type ContentCatalog } from '../learning-core/public/v1'

type NoStoreResponse = { setHeader(name: string, value: string): void }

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
    if (Object.keys(query ?? {}).length > 0 || this.hasBody(req)) {
      throw new BadRequestException({ code: 'invalid_command', message: '教材目录请求无效' })
    }
    const requesterRef = this.requesterRef(req)
    try {
      const result = await this.catalog.listAvailableForLearner({ requesterRef })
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
 * The source body/file route remains closed until #49 removes unsafe storage
 * exposure. This canonical route only reports authorized stable metadata.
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
        ...(query.chunkRef === undefined ? {} : { chunkRef: query.chunkRef }),
        revisionRef: query.revisionRef,
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  private hasBody(req: { headers?: Record<string, unknown> }) {
    const contentLength = req.headers?.['content-length']
    return req.headers?.['transfer-encoding'] !== undefined || (contentLength !== undefined && contentLength !== '0')
  }

  private sourcePreviewKeys(query: Record<string, unknown>) {
    const keys = Object.keys(query)
    return (keys.length === 2 || keys.length === 3)
      && keys.includes('documentRef') && keys.includes('revisionRef')
      && keys.every(key => key === 'documentRef' || key === 'revisionRef' || key === 'chunkRef')
  }

  private requesterRef(req: { user?: { id?: number; roles?: string[] } }) {
    const studentId = req.user?.id
    if (!req.user?.roles?.includes('student') || typeof studentId !== 'number' || !Number.isSafeInteger(studentId) || studentId < 1) {
      throwLearningCoreHttpException(new LearningCoreError('forbidden', '仅学生可读取教材来源'))
    }
    return `student:${studentId}`
  }
}
