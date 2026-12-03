import type { CoachAgentBinding } from '../learning-core/coach-agent/coach-agent-capability'
import { BadRequestException, ConflictException } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import type { SourceCitation } from '../rag/source-citation.service'
import type { TextbookObservation } from '../rag/coach-textbook-context'
import type { CoachAgentExecution, CoachAgentToolResult } from '../learning-core/coach-agent/coach-agent-runner'
import type { CoachAgentUiUpdate, CoachUiInput, CoachUiSubmission } from '../learning-core/public/v1/coach-agent-ui'
import { applyAgentSubmission, coachAgentJson, createAgentPresentation, readCoachAgentState, type CoachAgentState } from './coach-agent-state'

export function coachModelCitation(source: SourceCitation) {
  return {
    citationLabel: source.citationLabel,
    documentName: source.documentName,
    ...(source.documentVersionRef ? { documentVersionRef: source.documentVersionRef } : {}),
    ...(source.chapter ? { chapter: source.chapter } : {}),
    ...(source.section ? { section: source.section } : {}),
    ...(source.sectionCode ? { sectionCode: source.sectionCode } : {}),
    ...(source.pageStart ? { pdfPhysicalPageStart: source.pageStart } : {}),
    ...(source.pageEnd ? { pdfPhysicalPageEnd: source.pageEnd } : {}),
    snippet: source.snippet.slice(0, 3000),
  }
}

/** Private participant of StudentService's existing ChatSession/ChatMessage owner. */
export class StudentCoachAgentOwner {
  readonly uiUpdates: CoachAgentUiUpdate[] = []
  constructor(private readonly prisma: PrismaClient, private readonly userId: number, private readonly sessionId: number,
    private readonly messageId: number, private readonly runId: string, private readonly expectedKbIds: string | null,
    private readonly signal?: AbortSignal, private readonly expectedInstructionVersionId?: number) {}

  static async submit(tx: any, sessionId: number, value: CoachUiSubmission): Promise<{ content: string; update: CoachAgentUiUpdate }> {
    const row = await tx.chatMessage.findFirst({ where: { sessionId, role: 'assistant',
      agentState: { path: ['ui', 'presentations'], array_contains: [{ id: value.presentationId }] } } })
    const state = readCoachAgentState(row?.agentState)
    if (!row || !state) throw new BadRequestException('互动卡片不存在或无权提交')
    const submission = applyAgentSubmission(state, value)
    if (!submission.replay) await tx.chatMessage.update({ where: { id: row.id }, data: { agentState: state as any } })
    return { content: submission.content, update: { messageId: row.id, agentUi: state.ui } }
  }

  private async locked<T>(work: (tx: any, state: CoachAgentState) => Promise<T>, signal: AbortSignal | undefined = this.signal): Promise<T> {
    signal?.throwIfAborted()
    return this.prisma.$transaction(async tx => {
      const session = await tx.chatSession.updateMany({ where: { id: this.sessionId, userId: this.userId, status: 1, selectedKbIds: this.expectedKbIds,
        ...(this.expectedInstructionVersionId !== undefined ? { instructionVersionId: this.expectedInstructionVersionId } : {}) }, data: { updatedAt: new Date() } })
      if (session.count !== 1) throw new ConflictException('对话状态已变化，请刷新')
      const row = await tx.chatMessage.findFirst({ where: { id: this.messageId, sessionId: this.sessionId, role: 'assistant', contentType: 'process_pending' } })
      const state = readCoachAgentState(row?.agentState)
      if (!state || state.runId !== this.runId || state.status !== 'running') throw new ConflictException('本次回复已结束，请刷新查看')
      signal?.throwIfAborted()
      const result = await work(tx, state)
      signal?.throwIfAborted()
      return result
    })
  }

  async assertActive(signal?: AbortSignal): Promise<void> { await this.locked(async () => {}, signal) }

  async refreshBinding(binding: CoachAgentBinding, signal?: AbortSignal): Promise<void> {
    await this.locked(async (tx, state) => {
      state.binding = binding
      const saved = await tx.chatMessage.updateMany({ where: { id: this.messageId, contentType: 'process_pending',
        agentState: { path: ['runId'], equals: this.runId } }, data: { agentState: state } })
      if (saved.count !== 1) throw new ConflictException('本次回复已结束，请刷新查看')
    }, signal)
  }

  async execute(call: CoachAgentExecution, search: (query: string) => Promise<{ sources: SourceCitation[]; figureContext?: string; retrieval?: TextbookObservation } | null>): Promise<CoachAgentToolResult> {
    const replay = await this.locked(async (_tx, state) => {
      const previous = state.receipts.find(receipt => receipt.callId === call.callId)
      if (previous) {
        if (previous.fingerprint !== call.inputFingerprint || previous.name !== call.name) throw new ConflictException('工具调用身份冲突')
        return { output: previous.output, waiting: previous.waiting,
          presentation: state.ui.presentations.find(item => item.id === previous.presentationId) }
      }
      if (state.receipts.length >= 8) throw new BadRequestException('本轮工具调用已达上限')
    }, call.signal)
    if (replay) return replay
    // Only new reads execute outside the transaction; the commit rechecks identity and run state.
    const searched = call.name === 'search_learning_material' ? await search((call.input as { query: string }).query) : undefined
    const result = await this.locked(async (tx, state) => {
      const updates: CoachAgentUiUpdate[] = []
      const previous = state.receipts.find(receipt => receipt.callId === call.callId)
      if (previous) {
        if (previous.fingerprint !== call.inputFingerprint || previous.name !== call.name) throw new ConflictException('工具调用身份冲突')
        return { output: previous.output, waiting: previous.waiting, updates,
          presentation: state.ui.presentations.find(item => item.id === previous.presentationId) }
      }
      if (state.receipts.length >= 8) throw new BadRequestException('本轮工具调用已达上限')
      let output: unknown = searched, presentation: ReturnType<typeof createAgentPresentation> | undefined, waiting = false
      if (call.name === 'present_learning_ui') {
        const input = call.input as CoachUiInput
        presentation = createAgentPresentation(state, call.callId, input, call.afterTextOffset)
        if (input.replaces) {
          const current = state.ui.presentations.find(item => item.id === input.replaces)
          if (current) {
            if (current.status !== 'active') throw new ConflictException('要替换的卡片已变化')
            current.status = 'superseded'
          }
          else {
            const old = await tx.chatMessage.findFirst({ where: { sessionId: this.sessionId, role: 'assistant', agentState: { path: ['ui', 'presentations'], array_contains: [{ id: input.replaces }] } } })
            const oldState = readCoachAgentState(old?.agentState)
            const oldCard = oldState?.ui.presentations.find(item => item.id === input.replaces)
            if (!old || !oldState || !oldCard || oldCard.status !== 'active') throw new ConflictException('要替换的卡片已变化')
            oldCard.status = 'superseded'
            await tx.chatMessage.update({ where: { id: old.id }, data: { agentState: oldState as any } })
            updates.push({ messageId: old.id, agentUi: oldState.ui })
          }
        }
        state.ui.presentations.push(presentation)
        waiting = presentation.blocks.some(block => block.type === 'choice' || block.type === 'fill_blank')
        output = { presentationId: presentation.id, saved: true, waitingForStudent: waiting }
      } else if (call.name !== 'search_learning_material') throw new BadRequestException('工具不可用')
      if (searched) {
        const saved = [...(state.sourceCitations || [])]
        let last = Math.max(0, ...saved.map(source => Number(source.citationLabel.slice(1))))
        const sources: SourceCitation[] = []
        for (const candidate of searched.sources) {
          let source = saved.find(item => item.knowledgeBaseId === candidate.knowledgeBaseId && item.documentId === candidate.documentId
            && item.documentVersionId === candidate.documentVersionId && item.documentVersionRef === candidate.documentVersionRef
            && item.fileHash === candidate.fileHash && item.chunkId === candidate.chunkId && item.sectionCode === candidate.sectionCode
            && item.pageStart === candidate.pageStart && item.pageEnd === candidate.pageEnd)
          if (!source) { source = { ...candidate, citationLabel: `S${++last}` }; saved.push(source) }
          if (!sources.some(item => item.citationLabel === source!.citationLabel)) sources.push(source)
        }
        state.sourceCitations = saved
        output = { sources: sources.map(coachModelCitation),
          ...(sources.length && searched.figureContext ? { figureContext: searched.figureContext.slice(0, 6000) } : {}) }
      }
      state.receipts.push({ callId: call.callId, name: call.name, fingerprint: call.inputFingerprint, input: coachAgentJson(call.input),
        output: coachAgentJson(output), afterTextOffset: call.afterTextOffset, ...(presentation ? { presentationId: presentation.id } : {}), waiting,
        ...(searched?.retrieval ? { retrieval: searched.retrieval } : {}) })
      await tx.chatMessage.update({ where: { id: this.messageId }, data: { agentState: state as any } })
      return { output, presentation, waiting, updates }
    }, call.signal)
    this.uiUpdates.push(...result.updates)
    const { updates: _updates, ...publicResult } = result
    return publicResult
  }

}
