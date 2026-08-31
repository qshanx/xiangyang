import { LearningCoreError } from '../../public/v1'
import type { LearningCoachActionStore } from '../implementation/learning-coach-action-handler'

type PrismaLike = {
  $transaction<T>(work: (tx: PrismaLike) => Promise<T>): Promise<T>
  learningRound: { findFirst(args: unknown): Promise<any> }
  actionCard: { findFirst(args: unknown): Promise<any>; create(args: unknown): Promise<any>; update(args: unknown): Promise<any> }
  reflectionCard: { findFirst(args: unknown): Promise<any>; create(args: unknown): Promise<any> }
  reflectionRecord: { create(args: unknown): Promise<any> }
  actionCardRecord: { create(args: unknown): Promise<any> }
}

const actionSelect = {
  id: true, sourceRoundId: true, userId: true, title: true, description: true,
  scheduleStartLocalDate: true, learningTimezone: true, completedAt: true, status: true,
} as const

export class PrismaLearningCoachActionStore implements LearningCoachActionStore {
  constructor(private readonly prisma: PrismaLike) {}

  async readRound(input: { learnerRef: string; roundRef: string }) {
    const row = await this.prisma.learningRound.findFirst({
      where: { id: numeric(input.roundRef), learnerId: numeric(input.learnerRef) },
      select: { id: true, learnerId: true, state: true, lessonId: true },
    })
    return row ? {
      roundRef: `learning-round:${row.id}`,
      learnerRef: `student:${row.learnerId}`,
      state: row.state,
      lessonRef: row.lessonId ? `lesson:${row.lessonId}` : null,
    } : null
  }

  async readActionByRound(input: { learnerRef: string; roundRef: string }) {
    const userId = numeric(input.learnerRef)
    const sourceRoundId = numeric(input.roundRef)
    const [action, reflection] = await Promise.all([
      this.prisma.actionCard.findFirst({
      where: { userId: numeric(input.learnerRef), sourceRoundId: numeric(input.roundRef) },
      select: actionSelect,
      }),
      this.prisma.reflectionCard.findFirst({ where: { userId, sourceRoundId }, select: { id: true } }),
    ])
    if (!action || !reflection) return null
    return {
      reflection: {
        reflectionRef: `reflection-card:${reflection.id}`,
        roundRef: input.roundRef,
        learnerRef: input.learnerRef,
        answers: { learned: '', uncertain: '' },
        completedAt: action.completedAt?.toISOString() || '',
      },
      action: toAction(action),
    }
  }

  async createReflectionAndAction(input: any) {
    try {
      return await this.prisma.$transaction(async tx => {
        const existing = await tx.actionCard.findFirst({
          where: { userId: numeric(input.action.learnerRef), sourceRoundId: numeric(input.action.roundRef) },
          select: actionSelect,
        })
        if (existing) return {
          reflection: input.reflection,
          action: toAction(existing),
        }
        const reflection = await tx.reflectionCard.create({ data: {
          userId: numeric(input.reflection.learnerRef), sourceRoundId: numeric(input.reflection.roundRef),
          title: '本节学习反思',
          questions: [{ key: 'learned', label: '我学会了什么？' }, { key: 'uncertain', label: '我还不确定什么？' }],
          status: 1,
        } })
        await tx.reflectionRecord.create({ data: {
          reflectionCardId: reflection.id,
          answers: input.reflection.answers,
        } })
        const action = await tx.actionCard.create({ data: {
          userId: numeric(input.action.learnerRef), sourceRoundId: numeric(input.action.roundRef),
          title: input.action.title, description: input.action.description,
          scheduleStartLocalDate: input.action.scheduleStartLocalDate,
          learningTimezone: input.action.timezone,
          status: 0,
        }, select: actionSelect })
        return { reflection: { ...input.reflection, reflectionRef: `reflection-card:${reflection.id}` }, action: toAction(action) }
      })
    } catch (error: any) {
      if (error?.code === 'P2002') {
        const existing = await this.readActionByRound({ learnerRef: input.action.learnerRef, roundRef: input.action.roundRef })
        if (existing) return existing
      }
      throw new LearningCoreError('dependency_unavailable', '反思卡暂时无法保存')
    }
  }

  async readLatestOpenAction(learnerRef: string) {
    const row = await this.prisma.actionCard.findFirst({
      where: { userId: numeric(learnerRef), sourceRoundId: { not: null }, status: { in: [0, 1] } },
      orderBy: [{ scheduleStartLocalDate: 'desc' }, { id: 'desc' }],
      select: actionSelect,
    })
    return row ? toAction(row) : null
  }

  async completeAction(input: { learnerRef: string; actionRef: string; completedAt: string }) {
    try {
      return await this.prisma.$transaction(async tx => {
        const current = await tx.actionCard.findFirst({
          where: { id: numeric(input.actionRef), userId: numeric(input.learnerRef), sourceRoundId: { not: null } },
          select: actionSelect,
        })
        if (!current) return null
        if (current.status !== 2) {
          const completedAt = new Date(input.completedAt)
          const action = await tx.actionCard.update({ where: { id: current.id }, data: { status: 2, completedAt }, select: actionSelect })
          await tx.actionCardRecord.create({ data: { actionCardId: action.id, recordDate: completedAt, progressValue: 1, note: '学生确认已执行' } })
          return toAction(action)
        }
        return toAction(current)
      })
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '学习行动暂时无法更新')
    }
  }
}

function numeric(ref: string): number {
  const value = Number(ref.split(':')[1])
  if (!Number.isSafeInteger(value) || value < 1) throw new LearningCoreError('invalid_command', '学习行动引用无效')
  return value
}
function toAction(row: any) {
  return {
    actionRef: `action-card:${row.id}`,
    roundRef: `learning-round:${row.sourceRoundId}`,
    learnerRef: `student:${row.userId}`,
    title: row.title,
    description: row.description || '',
    scheduleStartLocalDate: row.scheduleStartLocalDate,
    timezone: row.learningTimezone,
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
  }
}
