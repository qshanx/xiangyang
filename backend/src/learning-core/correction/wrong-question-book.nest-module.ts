import { Module } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import {
  createPrismaWrongQuestionBookStore,
  PrismaWrongQuestionBookReader,
} from './adapters/prisma-wrong-question-book-reader'
import { WrongQuestionBookHandler } from './implementation/wrong-question-book-handler'
import { WRONG_QUESTION_BOOK } from './public/v1'

@Module({
  providers: [
    {
      provide: PrismaWrongQuestionBookReader,
      useFactory: (prisma: PrismaClient) => new PrismaWrongQuestionBookReader(
        createPrismaWrongQuestionBookStore(prisma),
      ),
      inject: ['PRISMA'],
    },
    {
      provide: WrongQuestionBookHandler,
      useFactory: (reader: PrismaWrongQuestionBookReader) => new WrongQuestionBookHandler(reader),
      inject: [PrismaWrongQuestionBookReader],
    },
    {
      provide: WRONG_QUESTION_BOOK,
      useExisting: WrongQuestionBookHandler,
    },
  ],
  exports: [WRONG_QUESTION_BOOK],
})
export class WrongQuestionBookNestModule {}
