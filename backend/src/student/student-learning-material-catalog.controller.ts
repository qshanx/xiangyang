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
    const studentId = req.user?.id
    if (!req.user?.roles?.includes('student') || typeof studentId !== 'number' || !Number.isSafeInteger(studentId) || studentId < 1) {
      throwLearningCoreHttpException(new LearningCoreError('forbidden', '仅学生可读取教材目录'))
    }
    try {
      const result = await this.catalog.listAvailableForLearner({ requesterRef: `student:${studentId}` })
      response.setHeader('Cache-Control', 'private, no-store')
      return result
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  private hasBody(req: { headers?: Record<string, unknown> }) {
    const contentLength = req.headers?.['content-length']
    return req.headers?.['transfer-encoding'] !== undefined || (contentLength !== undefined && contentLength !== '0')
  }
}
