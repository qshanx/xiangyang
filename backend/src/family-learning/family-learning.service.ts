import { Inject, Injectable, NotFoundException } from '@nestjs/common'

@Injectable()
export class FamilyLearningService {
  constructor(@Inject('PRISMA') private readonly prisma: any) {}

  async getChildren(parentId: number) {
    const bindings = await this.prisma.parentChild.findMany({
      where: { parentId },
      include: {
        child: {
          select: {
            id: true,
            name: true,
            avatar: true,
            studentProfile: { include: { grade: { select: { name: true } } } },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    })
    return bindings.map((binding: any) => ({
      id: binding.child.id,
      name: binding.child.name,
      avatar: binding.child.avatar,
      relation: binding.relation,
      gradeName: binding.child.studentProfile?.grade?.name || '',
    }))
  }

  async getOverview(parentId: number, childId: number) {
    await this.assertBinding(parentId, childId)
    const now = new Date()
    const today = new Date(now)
    today.setHours(0, 0, 0, 0)
    const nextWeek = new Date(today)
    nextWeek.setDate(nextWeek.getDate() + 8)
    const since = new Date(now)
    since.setDate(since.getDate() - 30)

    const [child, tasks, facts] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: childId },
        select: {
          id: true,
          name: true,
          avatar: true,
          studentProfile: { include: { grade: { select: { name: true } } } },
        },
      }),
      this.prisma.studyTasksDaily.findMany({
        where: { userId: childId, taskDate: { gte: today, lt: nextWeek } },
        orderBy: [{ taskDate: 'asc' }, { sortOrder: 'asc' }],
      }),
      this.prisma.learningEvidenceRecord.findMany({
        where: {
          learnerId: childId,
          occurredAt: { gte: since },
          behaviorType: { in: ['practice_submitted', 'teachback_submitted', 'task_completed'] },
        },
        orderBy: { occurredAt: 'desc' },
        take: 100,
      }),
    ])
    if (!child) throw new NotFoundException('孩子账号不存在')

    const weakCounts = new Map<number, { attempts: number; latestScore: number }>()
    const initialMastery = new Set<number>()
    for (const fact of facts) {
      const result = fact.result as { score?: number; correct?: boolean }
      for (const ref of fact.knowledgePointRefs || []) {
        const knowledgePointId = this.readNumericRef(ref, 'knowledge-point')
        if (!knowledgePointId) continue
        if (fact.behaviorType === 'teachback_submitted' && result.correct === true) {
          initialMastery.add(knowledgePointId)
          continue
        }
        if (fact.behaviorType === 'practice_submitted' && result.correct !== true) {
          const current = weakCounts.get(knowledgePointId) || { attempts: 0, latestScore: 0 }
          current.attempts += 1
          current.latestScore = Number(result.score || 0)
          weakCounts.set(knowledgePointId, current)
        }
      }
    }
    const knowledgePointIds = [...new Set([...weakCounts.keys(), ...initialMastery])]
    const knowledgePoints = knowledgePointIds.length
      ? await this.prisma.knowledgePoint.findMany({
          where: { id: { in: knowledgePointIds } },
          select: { id: true, name: true, chapter: { select: { title: true } } },
        })
      : []
    const knowledgeById = new Map(knowledgePoints.map((point: any) => [point.id, point]))

    return {
      child: {
        id: child.id,
        name: child.name,
        avatar: child.avatar,
        gradeName: child.studentProfile?.grade?.name || '',
      },
      summary: {
        pendingTasks: tasks.filter((task: any) => task.status === 'pending').length,
        completedTasks: tasks.filter((task: any) => task.status === 'completed').length,
        recentMicroAssessments: facts.filter((fact: any) => fact.behaviorType === 'practice_submitted').length,
        initialMasteryCount: initialMastery.size,
      },
      tasks,
      weakKnowledgePoints: [...weakCounts.entries()].map(([id, stats]) => ({
        id,
        name: (knowledgeById.get(id) as any)?.name || `知识点 ${id}`,
        chapterTitle: (knowledgeById.get(id) as any)?.chapter?.title || '',
        ...stats,
        initialMastery: initialMastery.has(id),
      })),
      privacyBoundary: '仅展示任务、测评结果和知识点状态，不展示学生与 AI 的私密问答内容。',
    }
  }

  private async assertBinding(parentId: number, childId: number) {
    const binding = await this.prisma.parentChild.findUnique({
      where: { parentId_childId: { parentId, childId } },
    })
    if (!binding) throw new NotFoundException('未找到家长与孩子的绑定关系')
    return binding
  }

  private readNumericRef(ref: string, prefix: string): number | null {
    const value = Number(ref.slice(prefix.length + 1))
    return ref.startsWith(`${prefix}:`) && Number.isInteger(value) && value > 0 ? value : null
  }
}
