import { Module } from '@nestjs/common'
import { CoursesAdminController } from './courses-admin.controller'
import { CoursesAdminService } from './courses-admin.service'
import { CourseGenerationAiService } from './course-generation-ai.service'
import { CourseContentBindingService } from './course-content-binding.service'
import { Grade8MathCourseBootstrapService } from './grade8-math-course-bootstrap.service'
import { VerifiedTextbookCourseBootstrapService } from './verified-textbook-course-bootstrap.service'
import { RagModule } from '../rag/rag.module'
import { CourseGenPromptsModule } from '../course-gen-prompts/course-gen-prompts.module'

@Module({ imports: [RagModule, CourseGenPromptsModule], controllers: [CoursesAdminController], providers: [CoursesAdminService, CourseGenerationAiService, CourseContentBindingService, Grade8MathCourseBootstrapService, VerifiedTextbookCourseBootstrapService], exports: [CoursesAdminService, CourseGenerationAiService, CourseContentBindingService] })
export class CoursesAdminModule {}
