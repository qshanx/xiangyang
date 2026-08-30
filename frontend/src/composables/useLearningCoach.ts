import { ref } from 'vue'

// Development-only prototype state. Production AI remains owned by the
// canonical V1 chat and learning-round resources in AiTeacher.vue.

export type LearningCoachSession = {
  id: number
  title: string
  subject: string
  updatedAt: string
  totalMessages: number
}

export type LearningCoachMessage = {
  id: number
  sessionId: number
  role: 'user' | 'assistant'
  content: string
  createdAt: string
}

export type LearningCoachAnswer = { questionId: number; answer: string }

export type LearningCoachAssessment = {
  lessonId: number
  answers: LearningCoachAnswer[]
  knowledgePointIds?: number[]
}

export type LearningCoachAssessmentResult = {
  total: number
  correct: number
  nextAction?: string
  assessmentRef?: string
  correlationId?: string
}

export type LearningCoachTeachback = {
  lessonId: number
  assessmentRef: string
  explanation: string
  followUpQuestion?: string
  followUpAnswer?: string
  knowledgePointIds?: number[]
}

export interface LearningCoachGateway {
  listSessions(): Promise<LearningCoachSession[]>
  createSession(input: { subject: string; title?: string }): Promise<LearningCoachSession>
  listMessages(sessionId: number): Promise<LearningCoachMessage[]>
  sendMessage(input: { sessionId: number; content: string; modelId?: number; taskId?: number }): Promise<{
    userMessage: LearningCoachMessage
    assistantMessage: LearningCoachMessage
  }>
  submitMicroAssessment(input: LearningCoachAssessment): Promise<LearningCoachAssessmentResult>
  submitTeachback(input: LearningCoachTeachback): Promise<unknown>
}

export function createPrototypeLearningCoachGateway(): LearningCoachGateway {
  let nextSessionId = 4
  const sessions: LearningCoachSession[] = [
    { id: 1, title: '分数除法的意义', subject: '数学', updatedAt: new Date().toISOString(), totalMessages: 1 },
    { id: 2, title: '分数除法练习', subject: '数学', updatedAt: '2026-08-28T09:00:00.000Z', totalMessages: 3 },
    { id: 3, title: '看一道例题', subject: '数学', updatedAt: '2026-08-26T09:00:00.000Z', totalMessages: 2 },
  ]

  return {
    async listSessions() { return sessions.map(session => ({ ...session })) },
    async createSession(input) {
      const session = { id: nextSessionId++, title: input.title || '新的学习对话', subject: input.subject, updatedAt: new Date().toISOString(), totalMessages: 0 }
      sessions.unshift(session)
      return session
    },
    async listMessages() { return [] },
    async sendMessage(input) {
      const now = new Date().toISOString()
      return {
        userMessage: { id: -1, sessionId: input.sessionId, role: 'user', content: input.content, createdAt: now },
        assistantMessage: {
          id: -2,
          sessionId: input.sessionId,
          role: 'assistant',
          content: '你已经抓住关键：除以 1/2 是在问“里面有几个半”，所以等于乘它的倒数。接着用 3 道题确认一下。',
          createdAt: now,
        },
      }
    },
    async submitMicroAssessment(input) {
      const correctAnswers = ['6', '乘 4', '4 段']
      const correct = input.answers.reduce((count, answer, index) => count + Number(answer.answer === correctAnswers[index]), 0)
      return { total: input.answers.length, correct, nextAction: 'learning_recorded', assessmentRef: 'prototype:assessment' }
    },
    async submitTeachback() { return { teachback: { passed: true } } },
  }
}

export function useLearningCoach(gateway: LearningCoachGateway) {
  const pending = ref(false)
  const error = ref<string | null>(null)

  async function run<T>(operation: () => Promise<T>): Promise<T> {
    pending.value = true
    error.value = null
    try {
      return await operation()
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : '学习服务暂时不可用，请稍后重试。'
      throw cause
    } finally {
      pending.value = false
    }
  }

  return {
    pending,
    error,
    listSessions: () => run(() => gateway.listSessions()),
    createSession: (input: { subject: string; title?: string }) => run(() => gateway.createSession(input)),
    listMessages: (sessionId: number) => run(() => gateway.listMessages(sessionId)),
    sendMessage: (input: { sessionId: number; content: string; modelId?: number; taskId?: number }) => run(() => gateway.sendMessage(input)),
    submitMicroAssessment: (input: LearningCoachAssessment) => run(() => gateway.submitMicroAssessment(input)),
    submitTeachback: (input: LearningCoachTeachback) => run(() => gateway.submitTeachback(input)),
  }
}
