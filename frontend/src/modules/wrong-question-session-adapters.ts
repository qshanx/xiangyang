import { splitAiCoachMessage } from '../utils/aiCoachQuestion.ts'

export type LearningPhase = 'guide' | 'explain' | 'practice' | 'review'
export const questionLearningSteps = [
  { phase: 'guide', label: '学习地图', description: '看懂题目和思路', prompt: '这道题，哪里让你卡住了？' },
  { phase: 'explain', label: '费曼（可选）', description: '用自己的话讲一讲', prompt: '试着把思路讲给教练听' },
  { phase: 'practice', label: '变式练习', description: '换一道题试一试', prompt: '换个角度，看看是否理解了' },
] as const
export type SessionSnapshot = {
  wrongQuestionId: number | null; sessionId?: string; version?: number; phase?: LearningPhase; viewPhase?: LearningPhase
  conversation?: { revision: number; stage: LearningPhase; messages: Array<{ role: string; content: string; stage: LearningPhase; status: string }> }
  messages?: Array<{ role: string; content: string }>; dialoguePractice?: { status: string }
}
export type SessionTarget = { kind: 'wrong-question'; id: number } | { kind: 'photo-session'; id: string; wrongQuestionId?: number | null }
export type LearningAction = 'enter' | 'send' | 'stop' | 'end' | 'complete' | 'start' | 'pause' | 'resume' | 'next' | 'hint' | 'easier' | 'harder' | 'answer' | 'rejudge' | 'chat'
export type CommandOptions = { requestId: string; message: string; stage: LearningPhase; targetStage?: LearningPhase; imageId?: number; questionId?: string }
// Saved review history stays readable even though the student flow ends at practice.
const isPhase = (value: unknown): value is LearningPhase => ['guide', 'explain', 'practice', 'review'].includes(String(value))

/** The two live wire formats stay private; neither adapter migrates saved history. */
export function questionSessionAdapter(target: SessionTarget) {
  if (target.kind === 'wrong-question') return {
    validate(value: SessionSnapshot) {
      if (value.wrongQuestionId !== target.id || !value.conversation || !isPhase(value.conversation.stage) || !Number.isSafeInteger(value.conversation.revision)) throw new Error('学习记录不完整')
    },
    revision: (value: SessionSnapshot) => value.conversation!.revision,
    phase: (value: SessionSnapshot) => value.conversation!.stage,
    command(action: LearningAction, options: CommandOptions, _snapshot?: SessionSnapshot) {
      const names = { enter: 'conversation_stage', send: 'conversation_send', stop: 'conversation_stop', end: 'conversation_end', complete: 'conversation_complete' }
      if (!(action in names)) throw new Error('当前错题不支持此操作')
      return { action: names[action as keyof typeof names], ...options }
    },
    entryMessage(stage: LearningPhase, value: SessionSnapshot) {
      if (stage === 'explain') return '我想用自己的话讲解这道题，请听我说。'
      if (stage === 'practice' && !value.conversation!.messages.some(message => {
        if (message.stage !== 'practice' || message.role !== 'assistant' || message.status !== 'complete') return false
        const parsed = splitAiCoachMessage(message.content)
        return !!parsed.question || !!parsed.openQuestion
      })) return '请根据原题和刚才的讲解，出一道条件完整的变式题。'
      return ''
    },
  }
  return {
    validate(value: SessionSnapshot) {
      if (value.sessionId !== target.id || (target.wrongQuestionId !== undefined && value.wrongQuestionId !== target.wrongQuestionId) || !Number.isSafeInteger(value.version) || !isPhase(value.phase) || (value.viewPhase !== undefined && !isPhase(value.viewPhase)) || !Array.isArray(value.messages)) throw new Error('学习会话不完整，请重新进入')
    },
    revision: (value: SessionSnapshot) => value.version!,
    phase: (value: SessionSnapshot) => value.viewPhase || value.phase!,
    command(action: LearningAction, options: CommandOptions, value?: SessionSnapshot) {
      if (!value) throw new Error('请先恢复学习记录')
      const names = { enter: 'navigate', send: value.dialoguePractice?.status === 'active' ? 'dialogue_chat' : 'chat', start: 'dialogue_start', pause: 'dialogue_pause', resume: 'dialogue_resume', next: 'dialogue_adjust', hint: 'dialogue_chat', easier: 'dialogue_adjust', harder: 'dialogue_adjust', answer: 'dialogue_answer', rejudge: 'dialogue_rejudge', chat: 'dialogue_chat', complete: 'complete' }
      if (!(action in names)) throw new Error('当前拍题会话不支持此操作')
      const { stage: _stage, targetStage, ...fields } = options
      return { action: names[action as keyof typeof names], ...fields, version: value.version, ...(targetStage ? { viewPhase: targetStage } : {}) }
    },
    // The photo-session owner persists the opening prompt / first exercise in navigate.
    entryMessage: (_stage: LearningPhase, _value: SessionSnapshot) => '',
  }
}
