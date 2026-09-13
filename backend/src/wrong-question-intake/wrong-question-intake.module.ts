import { Module } from '@nestjs/common'
import { StudentModule } from '../student/student.module'
import { WrongQuestionIntakeService } from './wrong-question-intake.service'
import { WRONG_QUESTION_INTAKE } from './wrong-question-intake.interface'

@Module({ imports: [StudentModule], providers: [WrongQuestionIntakeService, { provide: WRONG_QUESTION_INTAKE, useExisting: WrongQuestionIntakeService }], exports: [WRONG_QUESTION_INTAKE] })
export class WrongQuestionIntakeModule {}
