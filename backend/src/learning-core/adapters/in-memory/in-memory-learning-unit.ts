import type {
  AskLearningCommand,
  LearningOutcome,
  LearningSourceCitation,
  LearningStreamEvent,
  LearningUnit,
} from '../../public/v1'
import { validateAskCommand } from '../../implementation/validate-ask-command'

type InMemoryAnswer = {
  content: string
  sources?: LearningSourceCitation[]
}

export class InMemoryLearningUnit implements LearningUnit {
  constructor(private readonly answer: InMemoryAnswer) {}

  async execute(command: AskLearningCommand): Promise<LearningOutcome> {
    validateAskCommand(command)
    return {
      unitId: command.conversationRef,
      correlationId: command.context.correlationId,
      stateVersion: 1,
      state: 'learning',
      answer: {
        content: this.answer.content,
        sources: this.answer.sources || [],
      },
      evidenceRefs: [],
      nextAction: 'continue',
    }
  }

  async *stream(command: AskLearningCommand): AsyncIterable<LearningStreamEvent> {
    const outcome = await this.execute(command)
    yield { type: 'text_delta', text: outcome.answer.content }
    yield { type: 'completed', outcome }
  }
}
