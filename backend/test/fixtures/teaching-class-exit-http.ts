import 'reflect-metadata'
import { Global, Module, ValidationPipe } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import type { NestExpressApplication } from '@nestjs/platform-express'
import type { PrismaClient } from '@prisma/client'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import type { Express } from 'express'
import { TransformInterceptor } from '../../src/common/interceptors/transform.interceptor'
import { LearningAccessNestModule } from '../../src/learning-core/access/learning-access.nest-module'
import { LEARNING_EVIDENCE } from '../../src/learning-core/evidence/public/v1'
import { LearningEvidenceNestModule } from '../../src/learning-core/evidence/learning-evidence.nest-module'
import { PrismaLearningEvidenceAdapter } from '../../src/learning-core/evidence/adapters/prisma-learning-evidence'
import { LearningCalendarPolicyNestModule } from '../../src/learning-core/plan/learning-calendar-policy.nest-module'
import { LEARNING_CALENDAR_POLICY, type LearningCalendarPolicy } from '../../src/learning-core/plan/public/v1'
import {
  CLASS_TEACHING_REVIEW, CONTENT_CATALOG, FIVE_STEP_SUMMARY, INTERVENTION, LEARNING_ACCESS,
  LEARNING_PROJECTION, LEARNING_UNIT, TEACHER_TASK_QUESTIONS, type LearningAccess,
} from '../../src/learning-core/public/v1'
import type { ContentCatalog, ResolvedTeacherTaskScope } from '../../src/learning-core/content/public/v1'
import { InterventionHandler } from '../../src/learning-core/implementation/intervention-handler'
import { createPrismaTaskCompletionStore, PrismaTaskCompletionProcessor } from '../../src/learning-core/adapters/prisma/prisma-task-completion-processor'
import { PrismaLearningRoundTaskSourceResolver } from '../../src/learning-core/intervention/adapters/prisma/prisma-learning-round-task-source-resolver'
import { PrismaLearningRoundStore } from '../../src/learning-core/round/adapters/prisma-learning-round-store'
import { LearningRoundHandler } from '../../src/learning-core/round/implementation/learning-round-handler'
import { createPrismaTeacherTaskStore } from '../../src/learning-core/teacher-task/adapters/prisma-teacher-task-store'
import { PrismaTeacherTaskV2Processor } from '../../src/learning-core/teacher-task/adapters/prisma-teacher-task-v2-processor'
import { TeacherTaskAssignmentHandler } from '../../src/learning-core/teacher-task/implementation/teacher-task-assignment-handler'
import { TeachingClassTaskLifecycle } from '../../src/learning-core/teacher-task/implementation/teaching-class-task-lifecycle'
import { TEACHING_CLASS_TASK_LIFECYCLE } from '../../src/learning-core/teacher-task/public/v1/teaching-class-task-lifecycle'
import { StudentLearningRoundController } from '../../src/student/student-learning-round.controller'
import { StudentTeachingClassMembershipController } from '../../src/teacher/student-teaching-class-membership.controller'
import { TeacherClassSetupController } from '../../src/teacher/teacher-class-setup.controller'
import { TeacherClassSetupService } from '../../src/teacher/teacher-class-setup.service'
import { TeacherLearningProjectionController } from '../../src/teacher/teacher-learning-projection.controller'
import { TeacherTaskV2Controller } from '../../src/teacher/teacher-task-v2.controller'
import { StudentTeachingClassTasksController, TeacherTeachingClassTasksController } from '../../src/teacher/teaching-class-task-lifecycle.controller'

export const syntheticBinding = 'course-content-binding:557a90fb-309c-4a7f-8d5f-a45b926c0506'
export const syntheticPoint = 'knowledge-point:3'
const syntheticDocumentVersion = 'document-version:1'

/** Real JWT, Access, task publication/evidence, round, and both lifecycle owners. Only teaching content is synthetic. */
export async function startTeachingClassExitHttp(prisma: PrismaClient, dist?: string) {
  process.env.JWT_SECRET = 'isolated-teaching-class-exit-fixture'
  process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET = randomUUID()
  const { AuthModule } = await import('../../src/auth/auth.module')
  const resolutions = new Map<string, ResolvedTeacherTaskScope>()
  const catalog = {
    listTeacherAssignableScopes: async () => ({
      items: [{ bindingRef: syntheticBinding, documentVersionRef: syntheticDocumentVersion, knowledgePoints: [{ knowledgePointRef: syntheticPoint }] }],
      nextCursor: null,
    }),
    resolveTeacherTaskScope: async ({ classRef, targets }: Parameters<ContentCatalog['resolveTeacherTaskScope']>[0]) => {
      const now = new Date()
      const result: ResolvedTeacherTaskScope = {
        classRef, resolutionRef: 'teacher-task-scope-resolution:' + randomUUID(),
        kind: targets.length ? 'knowledge_targets' : 'content_only',
        contentSnapshot: { documentRef: 'document:1', documentVersionRef: syntheticDocumentVersion, displayTitleSnapshot: '合成复习材料' },
        targets: targets.map(target => ({
          ...target, knowledgePointDisplayNameSnapshot: '合成知识点', lessonRef: 'lesson:2', lessonDisplayNameSnapshot: '合成课时', bindingVersion: 1,
        })),
        contentHash: 'a'.repeat(64), resolvedAt: now.toISOString(), expiresAt: new Date(now.valueOf() + 60_000).toISOString(),
      }
      resolutions.set(result.resolutionRef, result)
      return result
    },
    claimTeacherTaskScopeResolution: async ({ resolutionRef }: Parameters<ContentCatalog['claimTeacherTaskScopeResolution']>[0]) => {
      const result = resolutions.get(resolutionRef)
      if (!result) throw new Error('Synthetic publication scope is missing')
      return result
    },
  } as unknown as ContentCatalog

  @Global()
  @Module({ providers: [{ provide: 'PRISMA', useValue: prisma }], exports: ['PRISMA'] })
  class FixtureDatabase {}

  @Module({
    imports: [FixtureDatabase, AuthModule, LearningAccessNestModule, LearningEvidenceNestModule, LearningCalendarPolicyNestModule],
    controllers: [
      TeacherClassSetupController, StudentTeachingClassMembershipController, TeacherLearningProjectionController,
      TeacherTaskV2Controller, StudentLearningRoundController, TeacherTeachingClassTasksController, StudentTeachingClassTasksController,
    ],
    providers: [
      TeacherClassSetupService,
      { provide: TEACHING_CLASS_TASK_LIFECYCLE, useClass: TeachingClassTaskLifecycle },
      { provide: CONTENT_CATALOG, useValue: catalog },
      ...[LEARNING_PROJECTION, CLASS_TEACHING_REVIEW, TEACHER_TASK_QUESTIONS, FIVE_STEP_SUMMARY].map(provide => ({ provide, useValue: {} })),
      {
        provide: INTERVENTION,
        useFactory: (evidence: PrismaLearningEvidenceAdapter, access: LearningAccess, calendar: LearningCalendarPolicy) => {
          const complete = new PrismaTaskCompletionProcessor(createPrismaTaskCompletionStore(prisma), evidence, tx => evidence.inTransaction(tx))
          const assign = new TeacherTaskAssignmentHandler(access, createPrismaTeacherTaskStore(prisma, evidence), undefined, calendar, catalog)
          return new InterventionHandler(complete, access, undefined, undefined, assign, undefined,
            new PrismaTeacherTaskV2Processor(prisma, undefined, undefined, access))
        },
        inject: [LEARNING_EVIDENCE, LEARNING_ACCESS, LEARNING_CALENDAR_POLICY],
      },
      {
        provide: LEARNING_UNIT,
        useFactory: (evidence: PrismaLearningEvidenceAdapter, calendar: LearningCalendarPolicy) => {
          const complete = new PrismaTaskCompletionProcessor(createPrismaTaskCompletionStore(prisma), evidence, tx => evidence.inTransaction(tx))
          return new LearningRoundHandler({
            store: new PrismaLearningRoundStore(prisma as never),
            taskSource: new PrismaLearningRoundTaskSourceResolver(prisma as never, undefined, complete),
            lessonSource: {} as never, content: {} as never, catalog: {} as never,
            calendar, isEnabled: () => true,
          })
        },
        inject: [LEARNING_EVIDENCE, LEARNING_CALENDAR_POLICY],
      },
    ],
  })
  class FixtureModule {}

  const app = await NestFactory.create<NestExpressApplication>(FixtureModule, { logger: ["error"], abortOnError: false })
  app.setGlobalPrefix('api')
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true, transformOptions: { enableImplicitConversion: true } }))
  app.useGlobalInterceptors(new TransformInterceptor())
  if (dist) {
    app.useStaticAssets(dist)
    const http: Express = app.getHttpAdapter().getInstance()
    http.get(/^\/(?!api(?:\/|$)).*/, (_request, response) => response.sendFile(join(dist, 'index.html')))
  }
  await app.listen(0, '127.0.0.1')
  return { app, origin: await app.getUrl(), intervention: app.get<InterventionHandler>(INTERVENTION) }
}
