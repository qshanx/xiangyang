import { Controller, Get, Header, Inject, Param, Query, Req } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { throwLearningCoreHttpException } from '../common/learning-core-http'
import { CONTENT_CATALOG, LearningCoreError, type ContentCatalog } from '../learning-core/public/v1'
import { PrismaLearnerCourseJourneyReader } from '../learning-core/journey/adapters/prisma-learner-course-journey-reader'
import { LearnerCourseJourneyNotFound } from '../learning-core/journey/implementation/learner-course-journey-reader'

/** Course access and textbook bindings are independent of knowledge-point authoring. */
@ActiveRole('student')
@Controller('student/learning-lessons')
export class StudentCourseCoachController {
  constructor(
    @Inject('PRISMA') private readonly prisma: PrismaClient,
    @Inject(CONTENT_CATALOG) private readonly catalog: ContentCatalog,
  ) {}

  @Get(':lessonRef/coach-context')
  @Header('Cache-Control', 'private, no-store')
  async context(@Param('lessonRef') lessonRef: string, @Req() req: any, @Query() query?: Record<string, unknown>) {
    try {
      if (req.user?.activeRole !== 'student' || !Number.isSafeInteger(req.user.id) || req.user.id < 1) throw new LearningCoreError('forbidden', '仅学生可读取本人课程教材')
      if (!/^lesson:[1-9]\d*$/.test(lessonRef) || Object.keys(query || {}).length || req.headers?.['transfer-encoding'] !== undefined || (req.headers?.['content-length'] !== undefined && req.headers['content-length'] !== '0')) throw new LearningCoreError('invalid_command', '课程教材请求无效')
      const actorRef = `student:${req.user.id}`
      const source = await new PrismaLearnerCourseJourneyReader(this.prisma).readGoalSource({ actorRef, lessonRef })
      const available = await this.catalog.listAvailableForLearner({ requesterRef: actorRef })
      const bound = new Set(source.contentRefs)
      return { lessonRef, materials: available.materials.filter(material => bound.has(material.contentRef)) }
    } catch (error) {
      if (error instanceof LearnerCourseJourneyNotFound) throwLearningCoreHttpException(new LearningCoreError('not_found', '课时不存在或无权访问'))
      throwLearningCoreHttpException(error)
    }
  }
}
