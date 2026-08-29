import type { WrongQuestionBookLegacyItem } from '../implementation/wrong-question-book-legacy'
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
}
