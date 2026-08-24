import type {
  ContentSupply,
  ContentSupplyResolution,
} from '../public/v1'

type InMemoryContentSupplyEntry = {
  requesterRef: string
  result: ContentSupplyResolution
}

export class InMemoryContentSupply implements ContentSupply {
  constructor(private readonly entries: InMemoryContentSupplyEntry[]) {}

  async resolve(request: Parameters<ContentSupply['resolve']>[0]) {
    return this.entries.find(entry => (
      entry.requesterRef === request.requesterRef
      && entry.result.contentRef === request.contentRef
    ))?.result || {
      status: 'not_accessible' as const,
      contentRef: request.contentRef,
      code: 'CONTENT_ACCESS_DENIED' as const,
    }
  }
}
