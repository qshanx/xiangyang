import { LessonFiveStepProgressHandler } from '../learning-core/five-step/implementation/lesson-five-step-progress-handler'
import { PrismaLessonFiveStepStore } from '../learning-core/five-step/adapters/prisma-lesson-five-step-store'

export const LESSON_FIVE_STEP_PROGRESS = 'LESSON_FIVE_STEP_PROGRESS'

export function createLessonFiveStepProgress(prisma: any): LessonFiveStepProgressHandler {
  return new LessonFiveStepProgressHandler(new PrismaLessonFiveStepStore(prisma))
}
