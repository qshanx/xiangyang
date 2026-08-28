import { Controller, Get, Inject, Param, ParseIntPipe, Query, Req } from '@nestjs/common'
import {
  CONTENT_CATALOG,
  LearningCoreError,
  type ContentCatalog,
} from '../learning-core/public/v1'
import {
  learningCoreHttpContext,
  throwLearningCoreHttpException,
} from '../common/learning-core-http'
import { TeacherAssignableLearningScopeQueryDto } from './dto/teacher-assignable-learning-scope.dto'

@Controller('teacher')
export class TeacherAssignableLearningScopeController {
  constructor(
    @Inject(CONTENT_CATALOG) private readonly contentCatalog: ContentCatalog,
  ) {}

  @Get('classes/:classId/assignable-learning-scopes')
  async list(
    @Param('classId', ParseIntPipe) classId: number,
    @Query() query: TeacherAssignableLearningScopeQueryDto,
    @Req() req: any,
  ) {
    try {
      if (!req.user?.roles?.includes('teacher')) {
        throw new LearningCoreError('forbidden', '仅教师可读取可发布学习范围')
      }
      const page = await this.contentCatalog.listTeacherAssignableScopes({
        actor: { actorId: `teacher:${req.user.id}`, role: 'teacher' },
        classRef: `class:${classId}`,
        ...(query.cursor !== undefined ? { cursor: query.cursor } : {}),
        ...(query.limit !== undefined ? { limit: query.limit } : {}),
        ...(query.query !== undefined ? { query: query.query } : {}),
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
}
