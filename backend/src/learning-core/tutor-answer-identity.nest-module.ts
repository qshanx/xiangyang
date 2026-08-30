import { Module } from '@nestjs/common'
import { PrismaTutorAnswerIdentityOwner } from './adapters/prisma-tutor-answer-identity-owner'
import { TutorAnswerIdentityOwner } from './implementation/tutor-answer-identity-owner'
import {
  TUTOR_ANSWER_IDENTITY_TRANSACTION_PARTICIPANT,
  TutorAnswerIdentityTransactionParticipant,
} from './implementation/tutor-answer-identity-transaction-participant'

@Module({
  providers: [
    {
      provide: PrismaTutorAnswerIdentityOwner,
      useFactory: (prisma: unknown) => new PrismaTutorAnswerIdentityOwner(prisma as never),
      inject: ['PRISMA'],
    },
    {
      provide: TutorAnswerIdentityOwner,
      useFactory: (store: PrismaTutorAnswerIdentityOwner) => new TutorAnswerIdentityOwner(store),
      inject: [PrismaTutorAnswerIdentityOwner],
    },
    {
      provide: TUTOR_ANSWER_IDENTITY_TRANSACTION_PARTICIPANT,
      useFactory: () => new TutorAnswerIdentityTransactionParticipant(),
    },
  ],
  exports: [TutorAnswerIdentityOwner, TUTOR_ANSWER_IDENTITY_TRANSACTION_PARTICIPANT],
})
export class TutorAnswerIdentityNestModule {}
