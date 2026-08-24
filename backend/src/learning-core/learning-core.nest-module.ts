import { Global, Module } from '@nestjs/common'
import { StudentModule } from '../student/student.module'
import { StudentService } from '../student/student.service'
import { StudentV2Module } from '../student-v2/student-v2.module'
import { StudentV2Service } from '../student-v2/student-v2.service'
import { LegacyTutorLearningUnit } from './adapters/legacy/legacy-tutor-learning-unit'
import { LEARNING_UNIT } from './public/v1'
import { LearningEvidenceNestModule } from './evidence/learning-evidence.nest-module'
import { LEARNING_EVIDENCE } from './evidence/public/v1'
import { PrismaLearningEvidenceAdapter } from './evidence/adapters/prisma-learning-evidence'

@Global()
@Module({
  imports: [StudentModule, StudentV2Module, LearningEvidenceNestModule],
  providers: [{
    provide: LEARNING_UNIT,
    useFactory: (
      v1Tutor: StudentService,
      v2Tutor: StudentV2Service,
      evidence: PrismaLearningEvidenceAdapter,
    ) => (
      new LegacyTutorLearningUnit(
        v1Tutor,
        v2Tutor,
        evidence,
        transaction => evidence.inTransaction(transaction),
      )
    ),
    inject: [StudentService, StudentV2Service, LEARNING_EVIDENCE],
  }],
  exports: [LEARNING_UNIT],
})
export class LearningCoreNestModule {}
