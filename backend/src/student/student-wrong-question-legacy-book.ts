import type { PrismaClient } from '@prisma/client'
import { createPrismaWrongQuestionBookStore, PrismaWrongQuestionBookReader } from '../learning-core/correction/adapters/prisma-wrong-question-book-reader'
import type { WrongQuestionReflection } from '../learning-core/correction/implementation/wrong-question-reflection'
import { WrongQuestionBookHandler } from '../learning-core/correction/implementation/wrong-question-book-handler'
import type { WrongQuestionBookLegacyItem, WrongQuestionBookSummary } from '../learning-core/correction/implementation/wrong-question-book-legacy'

/** Only the authenticated student compatibility route consumes answer-bearing rows. */
export const STUDENT_WRONG_QUESTION_LEGACY_BOOK = Symbol('STUDENT_WRONG_QUESTION_LEGACY_BOOK')
export type StudentWrongQuestionLegacyItem = WrongQuestionBookLegacyItem
export interface StudentWrongQuestionLegacyBook {
  listLegacy(actorRef: string): Promise<{ items: StudentWrongQuestionLegacyItem[] }>
  summaryLegacy(actorRef: string): Promise<WrongQuestionBookSummary>
  reflectionLegacy?(actorRef: string, range: unknown): Promise<WrongQuestionReflection>
}
export function createStudentWrongQuestionLegacyBook(prisma: PrismaClient): StudentWrongQuestionLegacyBook {
  const handler = new WrongQuestionBookHandler(new PrismaWrongQuestionBookReader(createPrismaWrongQuestionBookStore(prisma)))
  return {
    listLegacy: actorRef => handler.listLegacy(actorRef),
    summaryLegacy: actorRef => handler.summaryLegacy(actorRef),
    reflectionLegacy: (actorRef, range) => handler.reflectionLegacy(actorRef, range),
  }
}
