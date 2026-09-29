import { LearningAssetNestModule } from '../learning-asset/learning-asset.nest-module'
import { resolve } from 'node:path'
import { RagModule } from '../../rag/rag.module'
import { ReportLifecycle } from './implementation/report-lifecycle'
import { Module } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import { PrismaReportStore } from './adapters/prisma-report-store'
import { ReportService } from './implementation/report-service'
import { ReportGenerator, REPORT_GENERATOR_FACTORY, ReportCompletion, ReportGenerationContext } from './implementation/report-generator'
import { renderReportDocx, REPORT_DOCX_WRITER } from './adapters/report-docx-writer'
import { PrivateReportFiles } from './adapters/private-report-files'
import { REPORT_COMMANDS, REPORT_VERSION_READER, REPORT_FILE_READER } from './public/v1/report-ports'

@Module({
  imports: [RagModule, LearningAssetNestModule],
  providers: [
    ReportLifecycle,
    { provide: REPORT_GENERATOR_FACTORY, useValue: (complete: ReportCompletion, context: ReportGenerationContext) => new ReportGenerator(complete, context) },
    { provide: REPORT_DOCX_WRITER, useValue: renderReportDocx },
    { provide: PrivateReportFiles, useFactory: () => new PrivateReportFiles(process.env.LEARNING_REPORT_PRIVATE_DIR || resolve(process.cwd(), 'private-data/learning-reports')) },
    { provide: PrismaReportStore, useFactory: (prisma: PrismaClient) => new PrismaReportStore(prisma), inject: ['PRISMA'] },
    { provide: ReportService, useFactory: (store: PrismaReportStore) => new ReportService(store), inject: [PrismaReportStore] },
    { provide: REPORT_COMMANDS, useExisting: ReportService },
    { provide: REPORT_VERSION_READER, useExisting: PrismaReportStore },
    { provide: REPORT_FILE_READER, useExisting: PrivateReportFiles },
  ],
  exports: [PrismaReportStore, ReportService, REPORT_GENERATOR_FACTORY, REPORT_DOCX_WRITER, PrivateReportFiles, REPORT_COMMANDS, REPORT_VERSION_READER, REPORT_FILE_READER],
})
export class LearningReportNestModule {}
