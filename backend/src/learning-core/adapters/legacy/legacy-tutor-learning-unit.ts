import {
  LearningCoreError,
  type AskLearningCommand,
  type AskStreamOptions,
  type LearningOutcome,
  type LearningSourceCitation,
  type LearningStreamEvent,
  type LearningAttachment,
  type ContentScope,
  type LearningMessage,
} from '../../public/v1'
import { validateAskCommand } from '../../implementation/validate-ask-command'
import { attachLegacyV1Response } from '../http/v1-legacy-response'
import type { LearningEvidence } from '../../evidence/public/v1'
import type {
  BindLearningEvidenceTransaction,
  LearningUnitEvidenceContext,
} from '../../compatibility/learning-unit-evidence-context'
import { normalizeLearningCoreError } from '../../implementation/normalize-learning-core-error'
import { ChatCompletionError } from '../../ports/chat-completion.port'
import { readCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import { requireCanonicalNumericLearningRef } from '../../implementation/require-command-learning-ref'
import { validateDependencyRef, validateDependencyRefs } from '../../implementation/validate-learning-ref-result'
import type { CoachAgentUi, CoachAgentUiUpdate, CoachUiSubmission } from '../../public/v1/coach-agent-ui'

type AgentRequest = { componentVersion?: string; agentUiVersion?: 1 | 2; agentSubmission?: CoachUiSubmission }

type LegacySource = {
  citationLabel: string
  knowledgeBaseId?: number
  knowledgeBaseName?: string
  documentId: number
  chunkId?: number
  documentVersionId?: number
  documentVersionRef?: string
  documentName?: string
  fileName?: string
  fileType?: string
  fileHash?: string
  chapter?: string
  section?: string
  sectionCode?: string
  pageStart?: number
  pageEnd?: number
  snippet: string
}

type LegacyV1Tutor = {
  sendMessage(
    sessionId: number,
    userId: number,
    dto: AgentRequest & { content: string; attachments?: LearningAttachment[]; kbIds?: number[]; contentScope?: ContentScope; taskRef?: string; learningMode?: 'socratic_guidance'; learningTarget?: string },
    studentName?: string,
    evidenceContext?: LearningUnitEvidenceContext,
  ): Promise<LegacyV1Response>
  getMessages(sessionId: number, userId: number): Promise<Array<{ sequence: number }>>
  streamMessage(
    sessionId: number,
    userId: number,
    studentName: string | undefined,
    dto: AgentRequest & { content: string; attachments?: LearningAttachment[]; kbIds?: number[]; contentScope?: ContentScope; learningMode?: 'socratic_guidance'; learningTarget?: string },
    evidenceContext?: LearningUnitEvidenceContext,
    signal?: AbortSignal,
    onProgress?: AskStreamOptions['onProgress'],
    onTiming?: AskStreamOptions['onTiming'],
  ): AsyncIterable<
    | { type: 'text_delta'; text: string }
    | { type: 'agent_ui'; agentUi: CoachAgentUi; agentUiUpdates?: CoachAgentUiUpdate[] }
    | {
        type: 'completed'
        agentUi?: CoachAgentUi
        agentUiUpdates?: CoachAgentUiUpdate[]
        content: string
        sources: LegacySource[]
        stateVersion: number
        evidenceRefs?: string[]
        evidenceCorrelationId?: string
        userMessage?: LegacyV2Message
        assistantMessage?: LegacyV2Message & { sources?: LegacySource[]; attachments?: unknown }
      }
  >
}

type LegacyV2Tutor = {
  sendMessage(
    sessionId: number,
    userId: number,
    dto: { content: string; modelId?: number; contentScope?: ContentScope },
    evidenceContext?: LearningUnitEvidenceContext,
  ): Promise<{
    userMessage: LegacyV2Message
    assistantMessage: LegacyV2Message & { sources?: LegacySource[] }
    queryDetail: null | {
      queryPerformed: true
      knowledgeBaseId: number
      totalFound: number
      retrievalMode: 'section_location' | 'outline' | 'semantic'
    }
    evidenceRefs?: string[]
    evidenceCorrelationId?: string
  }>
}

type LegacyV2Message = {
  pdfReadPage?: number
  agentUi?: CoachAgentUi
  id: number
  sessionId: number
  role: string
  content: string
  sequence: number
  createdAt: Date | string
  answerRef?: string
}

type LegacyV1Response = {
  content: string
  sources?: LegacySource[]
  evidenceRefs?: string[]
  evidenceCorrelationId?: string
  stateVersion?: number
  userMessage?: LegacyV2Message
  assistantMessage?: LegacyV2Message & { sources?: LegacySource[]; answerRef?: string }
  [key: string]: unknown
}

export class LegacyTutorLearningUnit {
  constructor(
    private readonly v1Tutor: LegacyV1Tutor,
    private readonly v2Tutor: LegacyV2Tutor,
    private readonly learningEvidence?: LearningEvidence,
    private readonly bindLearningEvidenceTransaction?: BindLearningEvidenceTransaction,
  ) {}

  async execute(command: AskLearningCommand): Promise<LearningOutcome> {
    try {
      return await this.executeCommand(command)
    } catch (error: unknown) {
      throw normalizeLearningCoreError(error)
    }
  }

  private async executeCommand(command: AskLearningCommand): Promise<LearningOutcome> {
    validateAskCommand(command)
    const userId = requireCanonicalNumericLearningRef(command.actor.actorId, 'student')
    const [adapter, sessionId] = this.readConversationRef(command.conversationRef)

    if (adapter === 'student-v1') {
      const answer = await this.v1Tutor.sendMessage(
        sessionId,
        userId,
        {
          content: command.content,
          ...(command.componentVersion ? { componentVersion: command.componentVersion } : {}),
          ...(command.agentUiVersion ? { agentUiVersion: command.agentUiVersion } : {}),
          ...(command.agentSubmission ? { agentSubmission: command.agentSubmission } : {}),
          ...(command.attachments ? { attachments: command.attachments } : {}),
          ...(command.knowledgeBaseRefs
            ? {
                kbIds: command.knowledgeBaseRefs.map(ref => (
                  requireCanonicalNumericLearningRef(ref, 'knowledge-base')
                )),
              }
            : {}),
          ...(command.contentScope ? { contentScope: command.contentScope } : {}),
          ...(command.taskRef ? { taskRef: command.taskRef } : {}),
          ...(command.learningMode ? { learningMode: command.learningMode } : {}),
          ...(command.learningTarget ? { learningTarget: command.learningTarget } : {}),
        },
        command.studentName,
        this.toEvidenceContext(command),
      )
      const messages = await this.v1Tutor.getMessages(sessionId, userId)
      const outcome = this.toOutcome(
        command,
        answer.content,
        answer.sources || [],
        answer.stateVersion || messages.at(-1)?.sequence || 0,
      )
      const normalized = {
        ...outcome,
        correlationId: answer.evidenceCorrelationId || outcome.correlationId,
        evidenceRefs: this.validatedEvidenceRefs(answer.evidenceRefs || []),
        ...(answer.userMessage && answer.assistantMessage
          ? {
              messages: {
                learner: this.toMessage(answer.userMessage, 'student-v1'),
                tutor: this.toMessage(answer.assistantMessage, 'student-v1'),
              },
            }
          : {}),
      }
      attachLegacyV1Response(normalized, this.withLegacyAnswerRef(answer, normalized.messages?.tutor.answerRef))
      return normalized
    }

    const result = await this.v2Tutor.sendMessage(
      sessionId,
      userId,
      {
        content: command.content,
        ...(command.modelRef
          ? { modelId: requireCanonicalNumericLearningRef(command.modelRef, 'model') }
          : {}),
        ...(command.contentScope ? { contentScope: command.contentScope } : {}),
      },
      this.toEvidenceContext(command),
    )
    const outcome = this.toOutcome(
      command,
      result.assistantMessage.content,
      result.assistantMessage.sources || [],
      result.assistantMessage.sequence,
    )
    if (result.queryDetail) {
      validateDependencyRef(
        `knowledge-base:${result.queryDetail.knowledgeBaseId}`,
        'knowledge-base',
        '学习问答返回了无效的知识库引用',
      )
    }
    return {
      ...outcome,
      correlationId: result.evidenceCorrelationId || outcome.correlationId,
      evidenceRefs: this.validatedEvidenceRefs(result.evidenceRefs || []),
      messages: {
        learner: this.toMessage(result.userMessage, 'student-v2'),
        tutor: this.toMessage(result.assistantMessage, 'student-v2'),
      },
      ...(result.queryDetail
        ? {
            retrieval: {
              performed: true as const,
              knowledgeBaseRef: `knowledge-base:${result.queryDetail.knowledgeBaseId}`,
              totalFound: result.queryDetail.totalFound,
              mode: result.queryDetail.retrievalMode,
            },
          }
        : {}),
    }
  }

  async *stream(command: AskLearningCommand, options?: AskStreamOptions): AsyncIterable<LearningStreamEvent> {
    try {
      options?.signal?.throwIfAborted()
      validateAskCommand(command)
      const userId = requireCanonicalNumericLearningRef(command.actor.actorId, 'student')
      const [adapter, sessionId] = this.readConversationRef(command.conversationRef)
      if (adapter === 'student-v2') {
        const outcome = await this.execute(command)
        yield { type: 'text_delta', text: outcome.answer.content }
        yield { type: 'completed', outcome }
        return
      }

      for await (const event of this.v1Tutor.streamMessage(
        sessionId,
        userId,
        command.studentName,
        {
          content: command.content,
          ...(command.componentVersion ? { componentVersion: command.componentVersion } : {}),
          ...(command.agentUiVersion ? { agentUiVersion: command.agentUiVersion } : {}),
          ...(command.agentSubmission ? { agentSubmission: command.agentSubmission } : {}),
          ...(command.attachments ? { attachments: command.attachments } : {}),
          ...(command.knowledgeBaseRefs
            ? {
                kbIds: command.knowledgeBaseRefs.map(ref => (
                  requireCanonicalNumericLearningRef(ref, 'knowledge-base')
                )),
              }
            : {}),
          ...(command.contentScope ? { contentScope: command.contentScope } : {}),
          ...(command.taskRef ? { taskRef: command.taskRef } : {}),
          ...(command.learningMode ? { learningMode: command.learningMode } : {}),
          ...(command.learningTarget ? { learningTarget: command.learningTarget } : {}),
        },
        this.toEvidenceContext(command),
        options?.signal,
        options?.onProgress,
        options?.onTiming,
      )) {
        if (event.type === 'text_delta' || event.type === 'agent_ui') {
          yield event
          continue
        }
        const baseOutcome = this.toOutcome(
          command,
          event.content,
          event.sources,
          event.stateVersion,
        )
        const outcome = {
          ...baseOutcome,
          correlationId: event.evidenceCorrelationId || baseOutcome.correlationId,
          evidenceRefs: this.validatedEvidenceRefs(event.evidenceRefs || []),
          ...(event.userMessage && event.assistantMessage
            ? {
                messages: {
                  learner: this.toMessage(event.userMessage, 'student-v1'),
                  tutor: this.toMessage(event.assistantMessage, 'student-v1'),
                },
              }
            : {}),
        }
        attachLegacyV1Response(outcome, this.withLegacyAnswerRef(
          { content: event.content, sources: event.sources, attachments: event.assistantMessage?.attachments,
            ...(event.assistantMessage?.pdfReadPage ? { pdfReadPage: event.assistantMessage.pdfReadPage } : {}),
            ...(event.agentUi ? { agentUi: event.agentUi } : {}), ...(event.agentUiUpdates ? { agentUiUpdates: event.agentUiUpdates } : {}) },
          outcome.messages?.tutor.answerRef,
        ))
        yield { type: 'completed', outcome }
      }
    } catch (error: unknown) {
      yield this.toStreamFailure(error)
    }
  }

  private toStreamFailure(error: unknown): LearningStreamEvent {
    const normalized = normalizeLearningCoreError(error)
    const timedOut = error instanceof ChatCompletionError && error.code === 'upstream_timeout'
    return { type: 'failed', code: normalized.code, message: normalized.message, ...(timedOut ? { reason: 'upstream_timeout' as const } : {}) }
  }

  private toOutcome(
    command: AskLearningCommand,
    content: string,
    sources: LegacySource[],
    stateVersion: number,
  ): LearningOutcome {
    return {
      unitId: command.conversationRef,
      correlationId: command.context.correlationId,
      stateVersion,
      state: 'learning',
      answer: {
        content,
        sources: sources.map(source => this.toSource(source)),
      },
      evidenceRefs: [],
      nextAction: 'continue',
    }
  }

  private toSource(source: LegacySource): LearningSourceCitation {
    const documentRef = `document:${source.documentId}`
    validateDependencyRef(
      documentRef,
      'document',
      '学习问答返回了无效的文档引用',
    )
    const knowledgeBaseRef = source.knowledgeBaseId === undefined
      ? undefined
      : `knowledge-base:${source.knowledgeBaseId}`
    if (knowledgeBaseRef) {
      validateDependencyRef(
        knowledgeBaseRef,
        'knowledge-base',
        '学习问答返回了无效的知识库引用',
      )
    }
    const chunkRef = source.chunkId === undefined
      ? undefined
      : `chunk:${source.chunkId}`
    return {
      citationLabel: source.citationLabel,
      ...(knowledgeBaseRef ? { knowledgeBaseRef } : {}),
      ...(source.knowledgeBaseName ? { knowledgeBaseName: source.knowledgeBaseName } : {}),
      documentRef,
      ...(chunkRef && readCanonicalNumericLearningRef(chunkRef, 'chunk') !== null
        ? { chunkRef }
        : {}),
      ...(Number.isSafeInteger(source.documentVersionId) && source.documentVersionId! > 0
        ? { documentVersionId: source.documentVersionId }
        : {}),
      ...(source.documentVersionRef ? { documentVersionRef: source.documentVersionRef } : {}),
      ...(source.documentName || source.fileName
        ? { documentName: source.documentName || source.fileName }
        : {}),
      ...(source.fileType ? { fileType: source.fileType } : {}),
      ...(source.fileHash ? { fileHash: source.fileHash } : {}),
      ...(source.chapter ? { chapter: source.chapter } : {}),
      ...(source.section ? { section: source.section } : {}),
      ...(source.sectionCode ? { sectionCode: source.sectionCode } : {}),
      ...(source.pageStart !== undefined ? { pageStart: source.pageStart } : {}),
      ...(source.pageEnd !== undefined ? { pageEnd: source.pageEnd } : {}),
      snippet: source.snippet,
    }
  }

  private toEvidenceContext(command: AskLearningCommand): LearningUnitEvidenceContext {
    return {
      ...command.context,
      conversationRef: command.conversationRef,
      ...(this.learningEvidence && this.bindLearningEvidenceTransaction
        ? {
            record: (transaction: unknown, facts: Parameters<LearningEvidence['record']>[0], context: Parameters<LearningEvidence['record']>[1]) => (
              this.bindLearningEvidenceTransaction!(transaction).record(facts, context)
            ),
            query: this.learningEvidence.query.bind(this.learningEvidence),
          }
        : {}),
    }
  }

  private toMessage(message: LegacyV2Message, adapter: 'student-v1' | 'student-v2'): LearningMessage {
    const messageRef = `${adapter}-message:${message.id}`
    const conversationRef = `${adapter}:${message.sessionId}`
    validateDependencyRef(messageRef, `${adapter}-message`, '学习问答返回了无效的消息引用')
    validateDependencyRef(conversationRef, adapter, '学习问答返回了无效的会话引用')
    return {
      messageRef,
      conversationRef,
      role: message.role === 'assistant' ? 'assistant' as const : 'user' as const,
      content: message.content,
      ...(message.agentUi ? { agentUi: message.agentUi } : {}),
      sequence: message.sequence,
      occurredAt: new Date(message.createdAt).toISOString(),
      ...(message.answerRef ? { answerRef: message.answerRef } : {}),
    }
  }

  private withLegacyAnswerRef(response: LegacyV1Response, answerRef: string | undefined): LegacyV1Response {
    if (!answerRef) return response
    return {
      ...response,
      answerRef,
      ...(response.assistantMessage ? { assistantMessage: { ...response.assistantMessage, answerRef } } : {}),
    }
  }

  private readConversationRef(ref: string): ['student-v1' | 'student-v2', number] {
    const v1 = readCanonicalNumericLearningRef(ref, 'student-v1')
    if (v1 !== null) return ['student-v1', v1]
    const v2 = readCanonicalNumericLearningRef(ref, 'student-v2')
    if (v2 !== null) return ['student-v2', v2]
    throw new LearningCoreError('invalid_state', '不支持的对话引用')
  }

  private validatedEvidenceRefs(refs: string[]): string[] {
    validateDependencyRefs(
      refs,
      'learning-evidence',
      '学习问答返回了无效的证据引用',
    )
    return refs
  }
}
