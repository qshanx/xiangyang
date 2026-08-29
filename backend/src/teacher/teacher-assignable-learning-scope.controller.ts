import { Controller, Get, Header, Inject, Param, ParseIntPipe, Query, Req } from '@nestjs/common'
import {
  CONTENT_CATALOG,
  LearningCoreError,
  type ContentCatalog,
} from '../learning-core/public/v1'
import {
  learningCoreHttpContext,
  throwLearningCoreHttpException,
} from '../common/learning-core-http'
import { ActiveRole } from '../auth/decorators/active-role.decorator'

@ActiveRole('teacher')
@Controller('teacher')
export class TeacherAssignableLearningScopeController {
  constructor(
    @Inject(CONTENT_CATALOG) private readonly contentCatalog: ContentCatalog,
  ) {}

  @Get('classes/:classId/assignable-learning-scopes')
  @Header('Cache-Control', 'private, no-store')
  async list(
    @Param('classId', ParseIntPipe) classId: number,
    @Query() query: unknown,
    @Req() req: any,
  ) {
    try {
      this.teacher(req)
      const input = this.query(query)
      const page = await this.contentCatalog.listTeacherAssignableScopes({
        actor: { actorId: `teacher:${req.user.id}`, role: 'teacher' },
        classRef: `class:${classId}`,
        ...(input.cursor !== undefined ? { cursor: input.cursor } : {}),
        ...(input.limit !== undefined ? { limit: input.limit } : {}),
        ...(input.query !== undefined ? { query: input.query } : {}),
        context: learningCoreHttpContext(req),
      })
      return {
        items: page.items.map(scope => ({
          bindingRef: scope.bindingRef,
          bindingVersion: scope.bindingVersion,
          contentRef: scope.contentRef,
          contentTitle: scope.contentTitle,
          courseRef: scope.courseRef,
          courseTitle: scope.courseTitle,
          lessonRef: scope.lessonRef,
          lessonTitle: scope.lessonTitle,
          documentRef: scope.documentRef,
          documentVersionRef: scope.documentVersionRef,
          documentVersionGeneration: scope.documentVersionGeneration,
          documentTitle: scope.documentTitle,
          ...(scope.outlineVersionRef !== undefined ? { outlineVersionRef: scope.outlineVersionRef } : {}),
          ...(scope.outlineTitle !== undefined ? { outlineTitle: scope.outlineTitle } : {}),
          ...(scope.sectionVersionRef !== undefined ? { sectionVersionRef: scope.sectionVersionRef } : {}),
          ...(scope.sectionTitle !== undefined ? { sectionTitle: scope.sectionTitle } : {}),
          subject: scope.subject,
          grade: scope.grade,
          textbook: scope.textbook,
          knowledgePoints: scope.knowledgePoints.map(knowledgePoint => ({
            knowledgePointRef: knowledgePoint.knowledgePointRef,
            displayName: knowledgePoint.displayName,
          })),
        })),
        ...(page.nextCursor !== undefined ? { nextCursor: page.nextCursor } : {}),
      }
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  private teacher(req: any) {
    if (!req.user?.roles?.includes('teacher') || req.user?.activeRole !== 'teacher') {
      throw new LearningCoreError('forbidden', '仅当前教师身份可读取可发布学习范围')
    }
  }

  private query(value: unknown): { cursor?: string; limit?: number; query?: string } {
    if (!value || typeof value !== 'object' || Array.isArray(value)) this.invalidQuery()
    const input = value as Record<string, unknown>
    const keys = Object.keys(input)
    if (keys.some(key => key !== 'cursor' && key !== 'limit' && key !== 'query')) this.invalidQuery()
    if (input.cursor !== undefined && typeof input.cursor !== 'string') this.invalidQuery()
    if (input.query !== undefined && typeof input.query !== 'string') this.invalidQuery()
    const limit = input.limit === undefined ? undefined : this.limit(input.limit)
    return {
      ...(input.cursor !== undefined ? { cursor: input.cursor as string } : {}),
      ...(limit !== undefined ? { limit } : {}),
      ...(input.query !== undefined ? { query: input.query as string } : {}),
    }
  }

  private limit(value: unknown): number {
    const parsed = typeof value === 'number'
      ? value
      : typeof value === 'string' && /^[1-9]\d*$/.test(value) ? Number(value) : NaN
    if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > 100) this.invalidQuery()
    return parsed
  }

  private invalidQuery(): never {
    throw new LearningCoreError('invalid_command', '可发布学习范围查询无效')
  }
}
