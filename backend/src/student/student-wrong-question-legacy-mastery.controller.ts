import { Body, Controller, Inject, NotFoundException, Param, ParseIntPipe, Post, Req } from '@nestjs/common'
import {
  STUDENT_WRONG_QUESTION_LEGACY_MASTERY,
  type StudentWrongQuestionLegacyMasteryWriter,
} from './student-wrong-question-legacy-mastery'
import { ActiveRole } from '../auth/decorators/active-role.decorator'

@ActiveRole('student')
@Controller('student/wrong-questions')
export class StudentWrongQuestionLegacyMasteryController {
  constructor(
    @Inject(STUDENT_WRONG_QUESTION_LEGACY_MASTERY)
    private readonly legacyMastery: StudentWrongQuestionLegacyMasteryWriter,
  ) {}

  @Post(':id/master')
  async setMastered(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { isMastered: boolean },
    @Req() req: any,
  ) {
    const outcome = await this.legacyMastery.set({
      userId: req.user.id,
      wrongQuestionId: id,
      isMastered: body.isMastered,
    })
    if (!outcome) throw new NotFoundException('错题记录不存在')

    return {
      id: outcome.wrongQuestionId,
      isMastered: outcome.isMastered,
      wrongCount: outcome.wrongCount,
    }
  }
}
