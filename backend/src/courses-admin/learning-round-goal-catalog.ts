import { createHash } from 'node:crypto'
import { LearningCoreError } from '../learning-core/public/v1'

/** Private owner capability. It deliberately has no Controller or public/v1 export. */
export const TEACHING_LEARNING_ROUND_GOAL_CATALOG = Symbol('TEACHING_LEARNING_ROUND_GOAL_CATALOG')

export interface TeachingLearningRoundGoalCatalog {
  listLessonKnowledgePoints(request: {
    lessonRef: string
    contentRefs: string[]
  }): Promise<{
    membershipRevision: string
    candidates: Array<{ knowledgePointRef: string; title: string; revision: string }>
  }>
}

type CatalogStore = {
  knowledgePoint: {
    findMany(args: unknown): Promise<Array<{
      id: number
      chapterId: number
      parentId: number | null
      name: string
      sortOrder: number
    }>>
  }
}

/** Formal knowledge-point membership remains owned by teaching administration. */
export class PrismaTeachingLearningRoundGoalCatalog implements TeachingLearningRoundGoalCatalog {
  constructor(private readonly store: CatalogStore) {}

  async listLessonKnowledgePoints(request: { lessonRef: string; contentRefs: string[] }) {
    if (!this.isStrictRef(request.lessonRef, 'lesson')
      || !Array.isArray(request.contentRefs)
      || request.contentRefs.some(ref => !this.isStrictRef(ref, 'knowledge-base'))) {
      throw new LearningCoreError('invalid_command', '无效的正式知识点目录请求')
    }
    const lessonId = Number(request.lessonRef.slice('lesson:'.length))
    const points = await this.store.knowledgePoint.findMany({
      where: { chapterId: lessonId },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      select: { id: true, chapterId: true, parentId: true, name: true, sortOrder: true },
    })
    const membership = points.map(point => [point.id, point.chapterId, point.parentId, point.sortOrder])
    return {
      // Display text intentionally is not in the revision; renaming a point is
      // not a change to formal membership or a reason to invalidate a preview.
      membershipRevision: this.hash({ lessonRef: request.lessonRef, membership }),
      candidates: points.map(point => ({
        knowledgePointRef: `knowledge-point:${point.id}`,
        title: point.name,
        revision: this.hash({ id: point.id, chapterId: point.chapterId, parentId: point.parentId, sortOrder: point.sortOrder }),
      })),
    }
  }

  private hash(value: unknown) {
    return createHash('sha256').update(JSON.stringify(value)).digest('hex')
  }

  /** Teaching owns its input boundary; it does not import LearningCore internals. */
  private isStrictRef(value: unknown, prefix: string): value is string {
    if (typeof value !== 'string' || !new RegExp(`^${prefix}:([1-9]\\d*)$`).test(value)) return false
    const id = Number(value.slice(prefix.length + 1))
    return Number.isSafeInteger(id) && id > 0
  }
}
