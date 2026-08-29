import { Module } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import {
  createPrismaWrongQuestionBookStore,
  PrismaWrongQuestionBookReader,
} from './adapters/prisma-wrong-question-book-reader'
import {
  createPrismaWrongQuestionLifecycleStore,
  PrismaWrongQuestionLifecycleProcessor,
} from './adapters/prisma-wrong-question-lifecycle-processor'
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
      provide: PrismaWrongQuestionLifecycleProcessor,
      useFactory: (prisma: PrismaClient) => new PrismaWrongQuestionLifecycleProcessor(
        createPrismaWrongQuestionLifecycleStore(prisma),
      ),
      inject: ['PRISMA'],
    },
    {
      provide: WrongQuestionBookHandler,
      useFactory: (reader: PrismaWrongQuestionBookReader, lifecycle: PrismaWrongQuestionLifecycleProcessor) => new WrongQuestionBookHandler(reader, lifecycle),
      inject: [PrismaWrongQuestionBookReader, PrismaWrongQuestionLifecycleProcessor],
    },
    {
      provide: WRONG_QUESTION_BOOK,
      useExisting: WrongQuestionBookHandler,
    },
  ],
  exports: [WRONG_QUESTION_BOOK],
})
export class WrongQuestionBookNestModule {}
