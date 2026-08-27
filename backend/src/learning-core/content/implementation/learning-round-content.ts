import { createHash } from 'node:crypto'
import { LearningCoreError } from '../../public/v1/errors'
import { isCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import type { ContentAccess } from './content-access'

/** A private ContentSupply capability for an already-authorized lesson source. */
export const LEARNING_ROUND_CONTENT = Symbol('LEARNING_ROUND_CONTENT')

export interface LearningRoundContentSupply {
  resolveGoalContent(request: {
    requesterRef: string
    contentRefs: string[]
  }): Promise<Array<{ contentRef: string; revisionRef: string }>>
}

type ContentStore = {
  knowledgeBase: {
    findUnique(args: unknown): Promise<{
      id: number
      isActive: number
      version: string | null
      parseStatus: number
      embeddingStatus: number
    } | null>
  }
}

/**
 * Content ownership remains here. The round module only receives stable refs
 * and revisions, never paths, chunks, raw textbook text, or catalog queries.
 */
export class PrismaLearningRoundContentSupply implements LearningRoundContentSupply {
  constructor(private readonly store: ContentStore, private readonly access: ContentAccess) {}

  async resolveGoalContent(request: { requesterRef: string; contentRefs: string[] }) {
    if (!isCanonicalNumericLearningRef(request.requesterRef, 'student')
      || !Array.isArray(request.contentRefs)
      || request.contentRefs.some(ref => !isCanonicalNumericLearningRef(ref, 'knowledge-base'))
      || new Set(request.contentRefs).size !== request.contentRefs.length) {
      throw new LearningCoreError('invalid_command', '无效的教材范围')
    }
    const result: Array<{ contentRef: string; revisionRef: string }> = []
    for (const contentRef of request.contentRefs) {
      const id = Number(contentRef.slice('knowledge-base:'.length))
      const content = await this.store.knowledgeBase.findUnique({
        where: { id },
        select: { id: true, isActive: true, version: true, parseStatus: true, embeddingStatus: true },
      })
      if (!content || content.isActive !== 1) {
        throw new LearningCoreError('not_found', '教材内容不存在')
      }
      if (!(await this.access.canAccess({ actorRef: request.requesterRef, action: 'content.read', targetRef: contentRef }))) {
        throw new LearningCoreError('forbidden', '教材访问权限已撤回')
      }
      result.push({
        contentRef,
        // version is the owner-maintained content revision; status is included
        // because it affects whether the source can be used, not its wording.
        revisionRef: createHash('sha256').update(JSON.stringify({
          ref: contentRef,
          version: content.version || null,
          parseStatus: content.parseStatus,
          embeddingStatus: content.embeddingStatus,
        })).digest('hex'),
      })
    }
    return result
  }
}
