import { Module } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import { InProcessLearningEvents } from './adapters/in-process/in-process-learning-events'
import { LearningEventOutboxPump } from './adapters/nest/learning-event-outbox-pump'
import { PrismaLearningEventOutbox } from './adapters/prisma/prisma-learning-event-outbox'
import { LearningEventOutboxDispatcher } from './implementation/learning-event-outbox-dispatcher'
import { LEARNING_EVENTS } from './public/v1'

@Module({
  providers: [
    InProcessLearningEvents,
    {
      provide: LEARNING_EVENTS,
      useExisting: InProcessLearningEvents,
    },
    {
      provide: PrismaLearningEventOutbox,
      useFactory: (prisma: PrismaClient) => new PrismaLearningEventOutbox(prisma as any),
      inject: ['PRISMA'],
    },
    {
      provide: LearningEventOutboxDispatcher,
      useFactory: (
        outbox: PrismaLearningEventOutbox,
        events: InProcessLearningEvents,
      ) => new LearningEventOutboxDispatcher(outbox, events),
      inject: [PrismaLearningEventOutbox, InProcessLearningEvents],
    },
    {
      provide: LearningEventOutboxPump,
      useFactory: (dispatcher: LearningEventOutboxDispatcher) => (
        new LearningEventOutboxPump(dispatcher)
      ),
      inject: [LearningEventOutboxDispatcher],
    },
  ],
  exports: [LEARNING_EVENTS],
})
export class LearningEventsNestModule {}
