import { Module } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import { LearningAccessNestModule } from '../access/learning-access.nest-module'
import { LEARNING_ACCESS, type LearningAccess } from '../access/public/v1'
import { PrismaCollaborationReminderStore } from './adapters/prisma-collaboration-reminder-store'
import { CollaborationReminderHandler } from './implementation/collaboration-reminder-handler'
import { COLLABORATION_REMINDER } from './public/v1'

@Module({
  imports: [LearningAccessNestModule],
  providers: [
    { provide: PrismaCollaborationReminderStore, useFactory: (prisma: PrismaClient) => new PrismaCollaborationReminderStore(prisma), inject: ['PRISMA'] },
    { provide: CollaborationReminderHandler, useFactory: (access: LearningAccess, store: PrismaCollaborationReminderStore) => new CollaborationReminderHandler(access, store), inject: [LEARNING_ACCESS, PrismaCollaborationReminderStore] },
    { provide: COLLABORATION_REMINDER, useExisting: CollaborationReminderHandler },
  ],
  exports: [COLLABORATION_REMINDER],
})
export class CollaborationReminderNestModule {}
