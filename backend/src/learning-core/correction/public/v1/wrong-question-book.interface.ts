export type WrongQuestionBookItem = {
  wrongQuestionRef: string
  questionRef: string
  subject?: string
  title: string
  questionType?: string
  sourceCourseName?: string
  sourceLessonTitle?: string
  knowledgePoints: string[]
  options: Array<{ label: string; content: string }>
  learnerAnswer: string
  correctAnswer: string
  analysis?: string
  errorReason: string
  wrongCount: number
  resolved: boolean
  createdAt: string
}

export type WrongQuestionBookQuery = {
  actorRef: string
}

export type WrongQuestionBookResult = {
  items: WrongQuestionBookItem[]
}

export interface WrongQuestionBook {
  list(query: WrongQuestionBookQuery): Promise<WrongQuestionBookResult>
}
