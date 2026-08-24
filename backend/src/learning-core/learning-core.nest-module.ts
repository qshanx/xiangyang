import { Global, Module } from '@nestjs/common'
import { StudentModule } from '../student/student.module'
import { StudentService } from '../student/student.service'
import { StudentV2Module } from '../student-v2/student-v2.module'
import { StudentV2Service } from '../student-v2/student-v2.service'
import { LegacyTutorLearningUnit } from './adapters/legacy/legacy-tutor-learning-unit'
import { LEARNING_UNIT } from './public/v1'

@Global()
@Module({
  imports: [StudentModule, StudentV2Module],
  providers: [{
    provide: LEARNING_UNIT,
    useFactory: (v1Tutor: StudentService, v2Tutor: StudentV2Service) => (
      new LegacyTutorLearningUnit(v1Tutor, v2Tutor)
    ),
    inject: [StudentService, StudentV2Service],
  }],
  exports: [LEARNING_UNIT],
})
export class LearningCoreNestModule {}
