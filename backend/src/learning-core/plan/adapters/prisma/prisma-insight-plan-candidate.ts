import type {
  PlanCandidateRequest,
  PlanCandidateSource,
} from '../../implementation/learning-plan-ports'
import type { PlanCandidate } from '../../implementation/plan-priority'
import type { LearnerInsightReader } from '../../../insight/public/v1'

/**
 * 未掌握知识点候选源：只读 LearnerInsight 快照中 needs_reinforcement 的知识点，
 * 名称经知识点读侧解析；不直接访问 insight 内部状态。
 */
export class InsightPlanCandidateSource implements PlanCandidateSource {
  constructor(
    private readonly insight: LearnerInsightReader,
    private readonly knowledgePointNames: KnowledgePointNameReader,
    private readonly scopes: ReinforcementScopeReader,
  ) {}

  async collect(request: PlanCandidateRequest): Promise<PlanCandidate[]> {
    const snapshot = await this.insight.snapshot({ learnerRef: request.learnerRef })
    const reinforcements = snapshot.knowledgePoints
      .filter(point => point.stage === 'needs_reinforcement')
    if (reinforcements.length === 0) return []
    const scopes = await this.scopes.resolve({
      learnerRef: request.learnerRef,
      knowledgePointRefs: reinforcements.map(point => point.knowledgePointRef),
    })
    const scopeByKnowledgePoint = new Map(scopes.map(scope => [scope.knowledgePointRef, scope]))
    const authorized = reinforcements.flatMap(point => {
      const scope = scopeByKnowledgePoint.get(point.knowledgePointRef)
      return scope ? [{ point, scope }] : []
    })
    if (authorized.length === 0) return []
    const names = await this.knowledgePointNames.namesOf(authorized.map(entry => entry.point.knowledgePointRef))
    return authorized.map(({ point, scope }) => ({
      candidateKey: `unmastered:${point.knowledgePointRef}:${scope.lessonRef}`,
      sourceType: 'unmastered_reinforcement' as const,
      sourceSnapshot: {
        knowledgePointRef: point.knowledgePointRef,
        stage: point.stage,
        evidenceCount: point.evidenceCount,
        lastObservedAt: point.lastObservedAt,
        lessonRef: scope.lessonRef,
        questionRefs: scope.questionRefs,
      },
      title: `巩固练习：${names.get(point.knowledgePointRef) || point.knowledgePointRef}`,
      description: '该知识点仍需巩固，建议先完成一组针对性练习。',
      scheduledFor: null,
      dueAt: null,
      action: {
        kind: 'commit_plan_item' as const,
        target: {
          kind: 'reinforcement_practice' as const,
          lessonRef: scope.lessonRef,
          knowledgePointRef: point.knowledgePointRef,
          questionRefs: scope.questionRefs,
        },
      },
    }))
  }
}

export type KnowledgePointNameReader = {
  namesOf(knowledgePointRefs: string[]): Promise<Map<string, string>>
}

export type ReinforcementScope = {
  knowledgePointRef: string
  lessonRef: string
  questionRefs: [string, string, string]
}

/**
 * 只从该学习者已经留下的练习事实中恢复课时，再按该知识点挑出可作答的三题。
 * 没有事实链或题目不足时返回空，候选层绝不猜测一个通用练习入口。
 */
export type ReinforcementScopeReader = {
  resolve(request: { learnerRef: string; knowledgePointRefs: string[] }): Promise<ReinforcementScope[]>
}

type ReinforcementEvidenceRow = {
  contentRefs: string[]
  knowledgePointRefs: string[]
  occurredAt: Date
}

type ReinforcementQuestionRow = { id: number; chapterId: number | null }

type ReinforcementScopeStore = {
  learningEvidenceRecord: { findMany(args: unknown): Promise<ReinforcementEvidenceRow[]> }
  question: { findMany(args: unknown): Promise<ReinforcementQuestionRow[]> }
}

export class PrismaReinforcementScopeReader implements ReinforcementScopeReader {
  constructor(private readonly store: ReinforcementScopeStore) {}

  async resolve(request: { learnerRef: string; knowledgePointRefs: string[] }): Promise<ReinforcementScope[]> {
    const learnerId = this.learnerId(request.learnerRef)
    const knowledgePointIds = request.knowledgePointRefs
      .map(ref => Number(ref.replace(/^knowledge-point:/, '')))
      .filter(id => Number.isSafeInteger(id) && id > 0)
    if (knowledgePointIds.length === 0) return []
    const facts = await this.store.learningEvidenceRecord.findMany({
      where: {
        learnerId,
        behaviorType: { in: ['practice_submitted', 'teachback_submitted'] },
        knowledgePointRefs: { hasSome: knowledgePointIds.map(id => `knowledge-point:${id}`) },
      },
      select: { contentRefs: true, knowledgePointRefs: true, occurredAt: true },
      orderBy: [{ occurredAt: 'desc' }],
      take: 200,
    })
    const resolved: ReinforcementScope[] = []
    for (const knowledgePointId of knowledgePointIds) {
      const knowledgePointRef = `knowledge-point:${knowledgePointId}`
      const evidence = facts.find(row => row.knowledgePointRefs.includes(knowledgePointRef)
        && row.contentRefs.some(ref => /^lesson:[1-9]\d*$/.test(ref)))
      const lessonRef = evidence?.contentRefs.find(ref => /^lesson:[1-9]\d*$/.test(ref))
      if (!lessonRef) continue
      const lessonId = Number(lessonRef.slice('lesson:'.length))
      const questions = await this.store.question.findMany({
        where: {
          chapterId: lessonId,
          status: 1,
          OR: [
            { knowledgePointId },
            { knowledgePoints: { some: { knowledgePointId } } },
          ],
        },
        select: { id: true, chapterId: true },
        orderBy: [{ id: 'asc' }],
        take: 3,
      })
      if (questions.length !== 3 || questions.some(question => question.chapterId !== lessonId)) continue
      resolved.push({
        knowledgePointRef,
        lessonRef,
        questionRefs: questions.map(question => `question:${question.id}`) as [string, string, string],
      })
    }
    return resolved
  }

  private learnerId(ref: string): number {
    const id = Number(ref.replace(/^student:/, ''))
    if (!/^student:[1-9]\d*$/.test(ref) || !Number.isSafeInteger(id)) {
      throw new Error('reinforcement_scope_invalid_learner')
    }
    return id
  }
}

type KnowledgePointRow = { id: number; name: string }

type KnowledgePointStore = {
  knowledgePoint: {
    findMany(args: unknown): Promise<KnowledgePointRow[]>
  }
}

/** 知识点名称读侧：仅按 id 批量取名称，缺失时回退引用本身。 */
export class PrismaKnowledgePointNameReader implements KnowledgePointNameReader {
  constructor(private readonly store: KnowledgePointStore) {}

  async namesOf(knowledgePointRefs: string[]): Promise<Map<string, string>> {
    const ids = knowledgePointRefs
      .map(ref => Number(ref.replace(/^knowledge-point:/, '')))
      .filter(id => Number.isSafeInteger(id) && id > 0)
    if (ids.length === 0) return new Map()
    const rows = await this.store.knowledgePoint.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true },
    })
    return new Map(rows.map(row => [`knowledge-point:${row.id}`, row.name]))
  }
}

export function createPrismaKnowledgePointNameReader(store: unknown) {
  return new PrismaKnowledgePointNameReader(store as KnowledgePointStore)
}

export function createPrismaReinforcementScopeReader(store: unknown) {
  return new PrismaReinforcementScopeReader(store as ReinforcementScopeStore)
}
