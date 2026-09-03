import { readCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import type { TutorConversationKnowledgeBaseAccess } from '../../implementation/tutor-conversation-knowledge-base-access'

type Store = {
  knowledgeBase: { findMany(args: unknown): Promise<Array<{ id: number }>> }
}

/** Private Prisma implementation of the legacy V1 creation-time KB policy. */
export class PrismaTutorConversationKnowledgeBaseAccess implements TutorConversationKnowledgeBaseAccess {
  constructor(private readonly store: Store) {}

  async filterActiveAccessible(input: Parameters<TutorConversationKnowledgeBaseAccess['filterActiveAccessible']>[0]) {
    const learnerId = readCanonicalNumericLearningRef(input.actorRef, 'student')
    const requested = uniqueRefs(input.knowledgeBaseRefs)
    if (learnerId === null || requested.length === 0) return []
    const requestedIds = requested.map(ref => readCanonicalNumericLearningRef(ref, 'knowledge-base')!)
    const active = await this.store.knowledgeBase.findMany({
      where: { id: { in: requestedIds }, isActive: 1 },
      select: { id: true },
    })
    const activeIds = new Set(active.map(item => item.id))
    return requested.filter(ref => activeIds.has(readCanonicalNumericLearningRef(ref, 'knowledge-base')!))
  }
}

function uniqueRefs(refs: Array<`knowledge-base:${number}`>) {
  return [...new Set(refs.filter(ref => readCanonicalNumericLearningRef(ref, 'knowledge-base') !== null))]
}
