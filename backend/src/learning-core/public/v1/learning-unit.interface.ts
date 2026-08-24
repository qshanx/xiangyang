export type ActorContext = {
  actorId: string
  role: 'student' | 'parent' | 'teacher' | 'admin'
}

export type CommandContext = {
  requestId: string
  idempotencyKey: string
  correlationId: string
  causationId?: string
  occurredAt: string
}

export type LearningSourceCitation = {
  citationLabel: string
  knowledgeBaseRef?: string
  knowledgeBaseName?: string
  documentRef: string
  chunkRef?: string
  documentName?: string
  fileType?: string
  fileHash?: string
  chapter?: string
  section?: string
  sectionCode?: string
  pageStart?: number
  pageEnd?: number
  snippet: string
}

export type AskLearningCommand = {
  type: 'ask'
  actor: ActorContext
  context: CommandContext
  conversationRef: string
  content: string
  modelRef?: string
  studentName?: string
  knowledgeBaseRefs?: string[]
  attachments?: LearningAttachment[]
}

export type LearningAttachment = {
  type: 'image' | 'pdf' | 'word' | 'excel' | 'csv' | 'txt'
  url: string
  fileName: string
  mimeType: string
  size?: number
}

export type LearningOutcome = {
  unitId: string
  correlationId: string
  stateVersion: number
  state: 'learning'
  answer: {
    content: string
    sources: LearningSourceCitation[]
  }
  messages?: {
    learner: LearningMessage
    tutor: LearningMessage
  }
  retrieval?: LearningRetrievalSummary
  evidenceRefs: string[]
  nextAction: 'continue'
}

export type LearningMessage = {
  messageRef: string
  conversationRef: string
  role: 'user' | 'assistant'
  content: string
  sequence: number
  occurredAt: string
}

export type LearningRetrievalSummary = {
  performed: true
  knowledgeBaseRef: string
  totalFound: number
  mode: 'section_location' | 'outline' | 'semantic'
}

export type LearningStreamEvent =
  | { type: 'text_delta'; text: string }
  | { type: 'completed'; outcome: LearningOutcome }
  | { type: 'failed'; code: string; message: string }

export interface LearningUnit {
  execute(command: AskLearningCommand): Promise<LearningOutcome>
  stream(command: AskLearningCommand): AsyncIterable<LearningStreamEvent>
}
