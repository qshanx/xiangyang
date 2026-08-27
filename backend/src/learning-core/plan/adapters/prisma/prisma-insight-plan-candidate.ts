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
  ) {}

  async collect(request: PlanCandidateRequest): Promise<PlanCandidate[]> {
    const snapshot = await this.insight.snapshot({ learnerRef: request.learnerRef })
    const reinforcements = snapshot.knowledgePoints
      .filter(point => point.stage === 'needs_reinforcement')
    if (reinforcements.length === 0) return []
    const names = await this.knowledgePointNames.namesOf(
      reinforcements.map(point => point.knowledgePointRef),
    )
    return reinforcements.map(point => ({
      candidateKey: `unmastered:knowledge-point:${point.knowledgePointRef.replace(/^knowledge-point:/, '')}`,
      sourceType: 'unmastered_reinforcement' as const,
      sourceSnapshot: {
        knowledgePointRef: point.knowledgePointRef,
        stage: point.stage,
        evidenceCount: point.evidenceCount,
        lastObservedAt: point.lastObservedAt,
      },
      title: `巩固练习：${names.get(point.knowledgePointRef) || point.knowledgePointRef}`,
      description: '该知识点仍需巩固，建议先完成一组针对性练习。',
      scheduledFor: null,
      dueAt: null,
      action: {
        kind: 'commit_and_start' as const,
        route: '/student/ai-teacher',
      },
    }))
  }
}

export type KnowledgePointNameReader = {
  namesOf(knowledgePointRefs: string[]): Promise<Map<string, string>>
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
