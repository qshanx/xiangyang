import type { WrongQuestionBookItem } from '../public/v1'
import type { WrongQuestionBookReader } from '../implementation/wrong-question-book-reader'

export class InMemoryWrongQuestionBookReader implements WrongQuestionBookReader {
  constructor(private readonly itemsByActor: Record<string, WrongQuestionBookItem[]>) {}

  async list(actorRef: string): Promise<WrongQuestionBookItem[]> {
    return (this.itemsByActor[actorRef] ?? []).map(item => ({
      ...item,
      knowledgePoints: [...item.knowledgePoints],
      options: item.options.map(option => ({ ...option })),
    }))
  }
}
