import { LearningCoreError } from '../../public/v1/errors'
import { readCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import type { CollaborationReminderTask } from '../public/v1'
import type { CollaborationReminderStore, ReminderCursor, StoredReminder } from '../implementation/collaboration-reminder-handler'

type PrismaLike = any

/** Owns persistence, task ownership proof and compare-and-set receipt writes. */
export class PrismaCollaborationReminderStore implements CollaborationReminderStore {
  constructor(private readonly prisma: PrismaLike) {}
  async task(input: { learnerRef: string; taskRef: string }): Promise<CollaborationReminderTask | null> {
    const learnerId = readCanonicalNumericLearningRef(input.learnerRef, 'student'); const taskId = readCanonicalNumericLearningRef(input.taskRef, 'daily-task')
    if (!learnerId || !taskId) return null
    const row = await this.prisma.studyTasksDaily.findFirst({ where: { id: taskId, userId: learnerId, status: { in: ['pending', 'completed'] } }, select: { id: true, taskType: true } })
    if (!row || !['practice', 'review', 'lesson', 'daily'].includes(row.taskType)) return null
    return { taskRef: `daily-task:${row.id}`, taskType: row.taskType, title: this.safeTitle(row.taskType) }
  }
  async send(input: Parameters<CollaborationReminderStore['send']>[0]) {
    const senderId = readCanonicalNumericLearningRef(input.senderRef, input.senderKind === 'parent' ? 'parent' : 'teacher')!
    const learnerId = readCanonicalNumericLearningRef(input.learnerRef, 'student')!; const taskId = readCanonicalNumericLearningRef(input.task.taskRef, 'daily-task')!
    try {
      const row = await this.prisma.$transaction(async (tx: PrismaLike) => {
        await this.assertCurrentAuthorization(tx, input.senderKind, senderId, learnerId)
        const task = await tx.studyTasksDaily.findFirst({ where: { id: taskId, userId: learnerId, status: { in: ['pending', 'completed'] } }, select: { id: true, taskType: true } })
        if (!task || !['practice', 'review', 'lesson', 'daily'].includes(task.taskType)) throw new LearningCoreError('not_found', '学习任务不存在')
        return tx.collaborationReminder.create({ data: { senderId, senderKind: input.senderKind, learnerId, dailyTaskId: task.id, taskType: task.taskType, safeTaskTitle: this.safeTitle(task.taskType), reminderType: input.reminderType, body: input.body, sentAt: new Date(input.sentAt), idempotencyKey: input.idempotencyKey, commandFingerprint: input.fingerprint } })
      })
      return { record: this.record(row), replayed: false }
    } catch (error: any) {
      if (error?.code !== 'P2002') throw new LearningCoreError('dependency_unavailable', '协作提醒暂时无法保存')
      const row = await this.prisma.collaborationReminder.findUnique({ where: { senderKind_senderId_idempotencyKey: { senderKind: input.senderKind, senderId, idempotencyKey: input.idempotencyKey } } })
      if (!row) throw new LearningCoreError('dependency_unavailable', '协作提醒暂时无法保存')
      if (row.commandFingerprint !== input.fingerprint) throw new LearningCoreError('idempotency_conflict', '协作提醒幂等键冲突')
      return { record: this.record(row), replayed: true }
    }
  }
  async list(input: { learnerRef: string; senderRef?: string; senderKind?: 'parent' | 'head_teacher'; after?: ReminderCursor; take: number; receipt?: 'pending' | 'replied' }) {
    const learnerId = readCanonicalNumericLearningRef(input.learnerRef, 'student')!; const senderId = input.senderRef ? readCanonicalNumericLearningRef(input.senderRef, input.senderRef.startsWith('parent:') ? 'parent' : 'teacher') : null
    const rows = await this.prisma.collaborationReminder.findMany({ where: { learnerId, ...(senderId ? { senderId } : {}), ...(input.senderKind ? { senderKind: input.senderKind } : {}), ...(input.receipt ? { receipt: input.receipt === 'pending' ? null : { not: null } } : {}), ...(input.after ? { OR: [{ sentAt: { lt: new Date(input.after.sentAt) } }, { sentAt: new Date(input.after.sentAt), id: { lt: input.after.reminderId } }] } : {}) }, orderBy: [{ sentAt: 'desc' }, { id: 'desc' }], take: input.take })
    return rows.map((row: any) => this.record(row))
  }
  async count(input: { learnerRef: string; receipt: 'pending' | 'replied' }) {
    const learnerId = readCanonicalNumericLearningRef(input.learnerRef, 'student')!
    return this.prisma.collaborationReminder.count({ where: { learnerId, receipt: input.receipt === 'pending' ? null : { not: null } } })
  }
  async reply(input: Parameters<CollaborationReminderStore['reply']>[0]) {
    const learnerId = readCanonicalNumericLearningRef(input.learnerRef, 'student')!; const id = readCanonicalNumericLearningRef(input.reminderRef, 'collaboration-reminder')!
    const existing = await this.prisma.collaborationReminder.findFirst({ where: { id, learnerId } }); if (!existing) return null
    if (existing.replyIdempotencyKey) {
      if (existing.replyIdempotencyKey === input.idempotencyKey && existing.replyFingerprint === input.fingerprint) return { record: this.record(existing), replayed: true }
      if (existing.replyIdempotencyKey === input.idempotencyKey) throw new LearningCoreError('idempotency_conflict', '回执幂等键冲突')
      throw new LearningCoreError('invalid_state', '协作提醒已经回执')
    }
    const updated = await this.prisma.collaborationReminder.updateMany({ where: { id, learnerId, stateVersion: existing.stateVersion, receipt: null }, data: { receipt: input.receipt, repliedAt: new Date(input.repliedAt), replyIdempotencyKey: input.idempotencyKey, replyFingerprint: input.fingerprint, stateVersion: { increment: 1 } } })
    if (updated.count !== 1) throw new LearningCoreError('invalid_state', '协作提醒已经回执')
    const row = await this.prisma.collaborationReminder.findUnique({ where: { id } }); return { record: this.record(row), replayed: false }
  }
  private record(row: any): StoredReminder { return { reminderId: row.id, reminderRef: `collaboration-reminder:${row.id}`, senderRef: `${row.senderKind === 'parent' ? 'parent' : 'teacher'}:${row.senderId}`, senderKind: row.senderKind, learnerRef: `student:${row.learnerId}`, task: { taskRef: `daily-task:${row.dailyTaskId}`, taskType: row.taskType, title: row.safeTaskTitle }, reminderType: row.reminderType, body: row.body, sentAt: new Date(row.sentAt).toISOString(), receipt: row.receipt, repliedAt: row.repliedAt ? new Date(row.repliedAt).toISOString() : null, stateVersion: row.stateVersion } }
  private safeTitle(taskType: string): CollaborationReminderTask['title'] {
    return ({ practice: '练习任务', review: '复习任务', lesson: '课程任务', daily: '每日任务' } as const)[taskType as 'practice' | 'review' | 'lesson' | 'daily'] ?? '学习任务'
  }
  /** Rechecks the current relation in the same transaction as task ownership and insert. */
  private async assertCurrentAuthorization(tx: PrismaLike, senderKind: 'parent' | 'head_teacher', senderId: number, learnerId: number) {
    if (senderKind === 'parent') {
      if (senderId === learnerId) return // #44 shared_self
      const binding = await tx.guardianRelationState.findFirst({ where: { parentId: senderId, childId: learnerId, status: 'active' }, select: { id: true } })
      if (binding) return
      throw new LearningCoreError('access_revoked', '家长协作提醒授权已撤销')
    }
    const assignment = await tx.classStudent.findFirst({
      where: { studentId: learnerId, status: 1, class: { teachers: { some: { teacherId: senderId, role: 'head_teacher' } } } },
      select: { id: true },
    })
    if (!assignment) throw new LearningCoreError('access_revoked', '班主任协作提醒授权已撤销')
  }
}
