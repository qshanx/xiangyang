import type {
  ContentSupply,
  ContentSupplyResolution,
} from '../public/v1'
import { isCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import {
  isCanonicalContentRequesterRef,
  isCanonicalContentSupplyReady,
} from '../implementation/canonical-content-supply'

type InMemoryContentSupplyEntry = {
  requesterRef: string
  result: ContentSupplyResolution
}

export class InMemoryContentSupply implements ContentSupply {
  constructor(private readonly entries: InMemoryContentSupplyEntry[]) {}

  async resolve(request: Parameters<ContentSupply['resolve']>[0]) {
    if (!isCanonicalContentRequesterRef(request.requesterRef)
      || !isCanonicalNumericLearningRef(request.contentRef, 'knowledge-base')) {
      return this.notAccessible(request.contentRef)
    }
    const result = this.entries.find(entry => (
      entry.requesterRef === request.requesterRef
      && entry.result.contentRef === request.contentRef
    ))?.result
    if (!result) return this.notAccessible(request.contentRef)
    if (result.status === 'ready' && !isCanonicalContentSupplyReady(result)) {
      return {
        status: 'failed' as const,
        contentRef: request.contentRef,
        code: 'CONTENT_PROCESSING_FAILED' as const,
      }
    }
    return result
  }

  private notAccessible(contentRef: string) {
    return {
      status: 'not_accessible' as const,
      contentRef,
      code: 'CONTENT_ACCESS_DENIED' as const,
    }
  }
}
