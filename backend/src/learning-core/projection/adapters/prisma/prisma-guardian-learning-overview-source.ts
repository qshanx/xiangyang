import { LearningCoreError } from '../../../public/v1/errors'
import type {
  GuardianLearningOverviewSource,
  GuardianOverviewKnowledgePoint,
  GuardianOverviewSourceData,
} from '../../implementation/guardian-learning-overview-source'

export class PrismaGuardianLearningOverviewSource implements GuardianLearningOverviewSource {
  constructor(private readonly prisma: any) {}

  async read(query: {
    learnerRef: string
    taskDateFrom: string
    taskDateUntil: string
    evidenceSince: string
  }): Promise<GuardianOverviewSourceData> {
    const learnerId = this.toId(query.learnerRef, 'student')
    try {
      const [child, tasks, facts] = await Promise.all([
        this.prisma.user.findUnique({
          where: { id: learnerId },
          select: {
            id: true,
            name: true,
            studentProfile: { include: { grade: { select: { name: true } } } },
          },
        }),
        this.prisma.studyTasksDaily.findMany({
          where: {
            userId: learnerId,
            taskDate: { gte: new Date(query.taskDateFrom), lt: new Date(query.taskDateUntil) },
          },
          orderBy: [{ taskDate: 'asc' }, { sortOrder: 'asc' }],
        }),
        this.prisma.learningEvidenceRecord.findMany({
          where: {
            learnerId,
            occurredAt: { gte: new Date(query.evidenceSince) },
            behaviorType: { in: ['practice_submitted', 'teachback_submitted', 'task_completed'] },
          },
          orderBy: { occurredAt: 'desc' },
          take: 100,
        }),
      ])
      if (!child?.name?.trim()) {
        throw new LearningCoreError('not_found', '学习者不存在')
      }
      return {
        learnerRef: query.learnerRef,
        child: {
          displayName: child.name.trim(),
          gradeName: child.studentProfile?.grade?.name?.trim() || '',
        },
        tasks: tasks.map((task: any) => ({
          taskRef: `daily-task:${task.id}`,
          title: String(task.title || '').trim() || `学习任务 ${task.id}`,
          description: task.description ? String(task.description) : null,
          status: task.status,
          scheduledFor: new Date(task.taskDate).toISOString(),
        })),
        facts: facts.map((fact: any) => ({
          behaviorType: fact.behaviorType,
          knowledgePointRefs: Array.isArray(fact.knowledgePointRefs) ? fact.knowledgePointRefs : [],
          result: typeof fact.result === 'object' && fact.result !== null ? fact.result : {},
        })),
      }
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '家长学习概览暂时无法读取')
    }
  }

  async findKnowledgePoints(query: {
    knowledgePointRefs: string[]
  }): Promise<GuardianOverviewKnowledgePoint[]> {
    const ids = [...new Set(query.knowledgePointRefs.map(ref => this.toId(ref, 'knowledge-point')))]
    if (ids.length === 0) return []
    try {
      const rows = await this.prisma.knowledgePoint.findMany({
        where: { id: { in: ids } },
        select: { id: true, name: true, chapter: { select: { title: true } } },
      })
      return rows.map((point: any) => ({
        knowledgePointRef: `knowledge-point:${point.id}`,
        displayName: String(point.name || '').trim() || `知识点 ${point.id}`,
        chapterTitle: String(point.chapter?.title || '').trim(),
      }))
    } catch {
      throw new LearningCoreError('dependency_unavailable', '知识点概览暂时无法读取')
    }
  }

  private toId(ref: string, prefix: string): number {
    const matched = new RegExp(`^${prefix}:(\\d+)$`).exec(ref)
    const id = Number(matched?.[1])
    if (!Number.isSafeInteger(id) || id <= 0) {
      throw new LearningCoreError('invalid_command', '学习概览引用无效')
    }
    return id
  }
}
