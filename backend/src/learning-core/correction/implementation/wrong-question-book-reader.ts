import type { WrongQuestionBookItem } from '../public/v1'

export interface WrongQuestionBookReader {
  list(actorRef: string): Promise<WrongQuestionBookItem[]>
}
