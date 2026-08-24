import type { CommandContext } from '../public/v1'
import type {
  LearningEvidence,
  LearningEvidenceFact,
  LearningEvidenceReceipt,
  LearningEvidenceRecordContext,
} from '../evidence/public/v1'

export type LearningUnitEvidenceContext = CommandContext & {
  conversationRef: string
  record?: (
    transaction: unknown,
    facts: LearningEvidenceFact[],
    context: LearningEvidenceRecordContext,
  ) => Promise<LearningEvidenceReceipt>
  query?: LearningEvidence['query']
}

export type BindLearningEvidenceTransaction = (transaction: unknown) => LearningEvidence
