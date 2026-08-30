export type WrongQuestionLifecycleView = {
  wrongQuestionRef: string
  questionRef: string
  contentRefs: string[]
  knowledgePointRefs: string[]
  status: 'pending' | 'resolved'
  stateVersion: number
  sourceVersion: string
  errorOccurrenceCount: number
  lastOccurredAt: string
  title: string
  subject?: string
  /** Safe prompt projection used only by the student's correction workspace. */
  question: {
    type: string
    stem: string
    options: Array<{ label: string; content: string }>
  }
  action: 'submit_correction' | 'none'
}

export type WrongQuestionLifecycleQuery = { actorRef: string; wrongQuestionRef: string }

export interface WrongQuestionBook {
  readLifecycle(query: WrongQuestionLifecycleQuery): Promise<WrongQuestionLifecycleView>
}
