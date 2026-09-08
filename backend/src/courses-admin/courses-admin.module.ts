import { Module } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import { CoursesAdminController } from './courses-admin.controller'
import { CoursesAdminService } from './courses-admin.service'
import { CourseGenerationAiService } from './course-generation-ai.service'
import { CourseContentBindingService } from './course-content-binding.service'
import { Grade8MathCourseBootstrapService, StudentTextbookCourseBootstrapService } from './grade8-math-course-bootstrap.service'
import { VerifiedTextbookCourseBootstrapService } from './verified-textbook-course-bootstrap.service'
import { Grade3MathCourseBootstrapService } from './grade3-math-course-bootstrap.service'
import { CurriculumQuestionBankImportService } from './curriculum-question-bank-import.service'
import { LessonFixedQuestionBankService } from './lesson-fixed-question-bank.service'
import { PrismaQuestionAuthoringScopeGuard } from '../learning-core/content/adapters/prisma-question-authoring-scope-guard'
import { RagModule } from '../rag/rag.module'
import { CourseGenPromptsModule } from '../course-gen-prompts/course-gen-prompts.module'

@Module({ imports: [RagModule, CourseGenPromptsModule], controllers: [CoursesAdminController], providers: [CoursesAdminService, CourseGenerationAiService, CourseContentBindingService, Grade8MathCourseBootstrapService, StudentTextbookCourseBootstrapService, VerifiedTextbookCourseBootstrapService, Grade3MathCourseBootstrapService, CurriculumQuestionBankImportService, LessonFixedQuestionBankService, { provide: PrismaQuestionAuthoringScopeGuard, useFactory: (prisma: PrismaClient) => new PrismaQuestionAuthoringScopeGuard(prisma), inject: ['PRISMA'] }], exports: [CoursesAdminService, CourseGenerationAiService, CourseContentBindingService, LessonFixedQuestionBankService] })
export class CoursesAdminModule {}
