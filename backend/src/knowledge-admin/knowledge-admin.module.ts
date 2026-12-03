import { Module } from '@nestjs/common'
import { MulterModule } from '@nestjs/platform-express'
import { KnowledgeAdminController } from './knowledge-admin.controller'
import { KnowledgeAdminService } from './knowledge-admin.service'
import { DocumentImportService } from './document-import.service'
import { DocumentParserModule } from '../document-parser/document-parser.module'
import { RagModule } from '../rag/rag.module'
import { OcrModule } from '../ocr/ocr.module'
import { DocumentVersionReaderService } from './document-version-reader.service'
import { DocumentVersioningService } from './document-versioning.service'
import { DOCUMENT_VERSION_CURSOR_CODEC, DocumentVersionCursorCodec } from './document-version-cursor'
import { DOCUMENT_VERSION_SOURCE_STORAGE } from './document-versioning.ports'
import { LocalDocumentVersionSourceStorage } from './local-document-version-source-storage'
import { DOCUMENT_VERSION_ARTIFACT_COMPILER, createDocumentVersionArtifactCompiler } from './document-version-artifact-compiler'
import { BlockifyModule } from '../blockify/blockify.module'
import { BlockifyService } from '../blockify/blockify.service'
import { OutlineModule } from '../outline/outline.module'
import { OutlineService } from '../outline/outline.service'
import { DocumentParserService } from '../document-parser/document-parser.service'
import { OcrService } from '../ocr/ocr.service'
import { DocumentVersionWriteCutover } from './document-version-write-cutover.service'
import { LearningCoreNestModule } from '../learning-core/learning-core.nest-module'
import { RagRebuildOperatorController } from './rag-rebuild-operator.controller'
import { CoachTextbookUsageController, CoachTextbookUsageService } from './coach-textbook-usage'
import { RagRebuildOperatorService } from './rag-rebuild-operator.service'
import { KnowledgeDocumentProcessingService } from './knowledge-document-processing.service'
import { DocumentVersionQualityReviewService } from './document-version-quality-review.service'
import { DocumentVersionPilotService } from './document-version-pilot.service'
import { VerifiedTextbookImportService } from './verified-textbook-import.service'
import { CurriculumSourceBundleService } from './curriculum-source-bundle.service'
import { CoursesAdminModule } from '../courses-admin/courses-admin.module'
import { Grade9TeacherReviewableCourseSyncService } from './grade9-teacher-reviewable-course-sync.service'

@Module({
  imports: [MulterModule.register({ dest: './uploads' }), DocumentParserModule, RagModule, OcrModule, BlockifyModule, OutlineModule, LearningCoreNestModule, CoursesAdminModule],
  controllers: [KnowledgeAdminController, RagRebuildOperatorController, CoachTextbookUsageController],
  providers: [
    KnowledgeAdminService,
    CoachTextbookUsageService,
    RagRebuildOperatorService,
    DocumentImportService,
    KnowledgeDocumentProcessingService,
    DocumentVersionQualityReviewService,
    DocumentVersionPilotService,
    VerifiedTextbookImportService,
    Grade9TeacherReviewableCourseSyncService,
    CurriculumSourceBundleService,
    DocumentVersionReaderService,
    DocumentVersioningService,
    DocumentVersionWriteCutover,
    { provide: DOCUMENT_VERSION_SOURCE_STORAGE, useFactory: () => new LocalDocumentVersionSourceStorage() },
    {
      provide: DOCUMENT_VERSION_ARTIFACT_COMPILER,
      inject: [DocumentParserService, OcrService, BlockifyService, OutlineService],
      useFactory: (parser: DocumentParserService, ocr: OcrService, blockify: BlockifyService, outline: OutlineService) => createDocumentVersionArtifactCompiler(parser, ocr, blockify, outline),
    },
    { provide: DOCUMENT_VERSION_CURSOR_CODEC, useFactory: () => new DocumentVersionCursorCodec() },
  ],
  exports: [KnowledgeAdminService],
})
export class KnowledgeAdminModule {}
