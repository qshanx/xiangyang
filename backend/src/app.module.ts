import { HomeCoachModule } from './home-coach/home-coach.module'
import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { CommonModule } from './common/common.module'
import { DatabaseModule } from './database/database.module'
import { AuthModule } from './auth/auth.module'
import { UsersModule } from './users/users.module'
import { RolesModule } from './roles/roles.module'
import { PermissionsModule } from './permissions/permissions.module'
import { GradesModule } from './grades/grades.module'
import { SubjectsModule } from './subjects/subjects.module'
import { TextbooksModule } from './textbooks/textbooks.module'
import { ProjectsModule } from './projects/projects.module'
import { ClassesModule } from './classes/classes.module'
import { CoursesAdminModule } from './courses-admin/courses-admin.module'
import { AiModelsModule } from './ai-models/ai-models.module'
import { StudentModule } from './student/student.module'
import { KnowledgeAdminModule } from './knowledge-admin/knowledge-admin.module'
import { PromptAdminModule } from './prompt-admin/prompt-admin.module'
import { KbInstructionsModule } from './kb-instructions/kb-instructions.module'
import { RagModule } from './rag/rag.module'
import { CourseGenPromptsModule } from './course-gen-prompts/course-gen-prompts.module'
import { AdapterRegistryModule } from './ai-models/adapters/adapter-registry.module'
import { OutlineModule } from './outline/outline.module'
import { BlockifyModule } from './blockify/blockify.module'
import { StudentV2Module } from './student-v2/student-v2.module'
import { OcrModule } from './ocr/ocr.module'
import { AppController } from './app.controller'
import { LearningRuntimeNestModule } from './learning-runtime/learning-runtime.nest-module'
import { FamilyLearningModule } from './family-learning/family-learning.module'
import { ParentLearningProjectionNestModule } from './parent/parent-learning-projection.nest-module'
import { TeacherLearningProjectionNestModule } from './teacher/teacher-learning-projection.nest-module'
import { VocabularyLearningModule } from './vocabulary/vocabulary-learning.module'
import { McpModule } from './mcp/mcp.module'
import { TestCenterModule } from './test-center/test-center.module'
import { ProductAnalyticsModule } from './product-analytics/product-analytics.module'
import { SchoolOrganizationModule } from './school-organization/school-organization.module'

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' }),
    CommonModule, DatabaseModule,
    AuthModule, UsersModule, RolesModule, PermissionsModule, FamilyLearningModule,
    GradesModule, SubjectsModule, TextbooksModule, ClassesModule, ProjectsModule, CoursesAdminModule, AiModelsModule, StudentModule, KnowledgeAdminModule, PromptAdminModule, KbInstructionsModule, RagModule, CourseGenPromptsModule, AdapterRegistryModule, OutlineModule, BlockifyModule, OcrModule, StudentV2Module, LearningRuntimeNestModule,
    ParentLearningProjectionNestModule,
    TeacherLearningProjectionNestModule,
    VocabularyLearningModule, McpModule, HomeCoachModule, TestCenterModule, ProductAnalyticsModule,
    SchoolOrganizationModule,
  ],
  controllers: [AppController],
})
export class AppModule {}
