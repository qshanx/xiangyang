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
import { createPrismaWrongQuestionNotebookOwner, createPrismaWrongQuestionCoachingOwner, createPrismaPhotoCollectionOwner } from './adapters/prisma/uploaded-wrong-question-state'
import { createPrismaCoachCardWrongQuestionOwner } from './adapters/prisma/coach-card-wrong-questions'
import { WRONG_QUESTION_BOOK, WRONG_QUESTION_NOTEBOOK_OWNER, WRONG_QUESTION_COACHING_OWNER, PHOTO_COLLECTION_OWNER, COACH_CARD_WRONG_QUESTION_OWNER } from './public/v1'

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
    { provide: WRONG_QUESTION_NOTEBOOK_OWNER, useFactory: createPrismaWrongQuestionNotebookOwner, inject: ['PRISMA'] },
    { provide: WRONG_QUESTION_COACHING_OWNER, useFactory: createPrismaWrongQuestionCoachingOwner, inject: ['PRISMA'] },
    { provide: PHOTO_COLLECTION_OWNER, useFactory: createPrismaPhotoCollectionOwner, inject: ['PRISMA'] },
    { provide: COACH_CARD_WRONG_QUESTION_OWNER, useFactory: createPrismaCoachCardWrongQuestionOwner },
  ],
  exports: [WRONG_QUESTION_BOOK, WRONG_QUESTION_NOTEBOOK_OWNER, WRONG_QUESTION_COACHING_OWNER, PHOTO_COLLECTION_OWNER, COACH_CARD_WRONG_QUESTION_OWNER],
})
export class WrongQuestionBookNestModule {}
