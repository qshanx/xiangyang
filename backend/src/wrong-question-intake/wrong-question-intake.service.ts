import { Injectable } from '@nestjs/common'
import { readFile, unlink } from 'node:fs/promises'
import { StudentWrongQuestionAiAnalysisService } from '../student/student-wrong-question-ai-analysis.service'
import type { WrongQuestionIntake, WrongQuestionRecognition } from './wrong-question-intake.interface'

@Injectable()
export class WrongQuestionIntakeService implements WrongQuestionIntake {
  constructor(private readonly coach: StudentWrongQuestionAiAnalysisService) {}
  async recognize(input: { learnerRef: string; image: { path: string; mimeType: 'image/jpeg' | 'image/png' | 'image/webp'; fileName: string } }): Promise<WrongQuestionRecognition> {
    try {
      return {
        recognized: await this.coach.recognizeUploadedQuestionImage({ mimeType: input.image.mimeType, data: await readFile(input.image.path) }),
        warnings: [],
        mode: 'vision_ai',
      }
    } finally { await unlink(input.image.path).catch(() => undefined) }
  }
}
