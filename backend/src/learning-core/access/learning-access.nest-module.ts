import { Module } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import { PrismaLearningAccessAudit } from './adapters/prisma/prisma-learning-access-audit'
import { PrismaLearningAccessRelations } from './adapters/prisma/prisma-learning-access-relations'
import type { LearningAccessAudit } from './implementation/learning-access-audit'
import { LearningAccessHandler } from './implementation/learning-access-handler'
import type { LearningAccessRelations } from './implementation/learning-access-relations'
import { LEARNING_ACCESS } from './public/v1'

const LEARNING_ACCESS_RELATIONS = Symbol('LEARNING_ACCESS_RELATIONS')
const LEARNING_ACCESS_AUDIT = Symbol('LEARNING_ACCESS_AUDIT')

@Module({
  providers: [
    {
      provide: LEARNING_ACCESS_RELATIONS,
      useFactory: (prisma: PrismaClient) => new PrismaLearningAccessRelations(prisma as any),
      inject: ['PRISMA'],
    },
    {
      provide: LEARNING_ACCESS_AUDIT,
      useFactory: (prisma: PrismaClient) => new PrismaLearningAccessAudit(prisma as any),
      inject: ['PRISMA'],
    },
    {
      provide: LEARNING_ACCESS,
      useFactory: (
        relations: LearningAccessRelations,
        audit: LearningAccessAudit,
      ) => new LearningAccessHandler(relations, audit),
      inject: [LEARNING_ACCESS_RELATIONS, LEARNING_ACCESS_AUDIT],
    },
  ],
  exports: [LEARNING_ACCESS],
})
export class LearningAccessNestModule {}
