import { Module } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import { PrismaReportStore } from './adapters/prisma-report-store'
import { ReportService } from './implementation/report-service'

@Module({
  providers: [
    { provide: PrismaReportStore, useFactory: (prisma: PrismaClient) => new PrismaReportStore(prisma), inject: ['PRISMA'] },
    { provide: ReportService, useFactory: (store: PrismaReportStore) => new ReportService(store), inject: [PrismaReportStore] },
  ],
  exports: [PrismaReportStore, ReportService],
})
export class LearningReportNestModule {}
