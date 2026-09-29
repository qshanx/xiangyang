import type { WrongQuestionBookLegacyItem, WrongQuestionBookSummary } from '../implementation/wrong-question-book-legacy'
import type { WrongQuestionBookReader } from '../implementation/wrong-question-book-reader'

export class InMemoryWrongQuestionBookReader implements WrongQuestionBookReader {
  constructor(private readonly itemsByActor: Record<string, WrongQuestionBookLegacyItem[]>) {}

  async list(actorRef: string): Promise<WrongQuestionBookLegacyItem[]> {
    return (this.itemsByActor[actorRef] ?? []).map(item => ({
      ...item,
      knowledgePoints: [...item.knowledgePoints],
      options: item.options.map(option => ({ ...option })),
    }))
  }

  async summary(actorRef: string): Promise<WrongQuestionBookSummary> {
    const items = this.itemsByActor[actorRef] ?? []
    const pending = items.filter(item => item.wrongCount > 0)
    const next = pending.find(item => item.coachingStarted === true) ?? pending[0]
    return {
      pendingCount: pending.length,
      resolvedCount: items.length - pending.length,
      nextWrongRef: next ? next.wrongQuestionRef : null,
      nextWrongCoachingStarted: next?.coachingStarted === true,
    }
  }
}
