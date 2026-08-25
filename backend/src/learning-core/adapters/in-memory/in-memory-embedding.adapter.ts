import {
  EmbeddingError,
  type EmbeddingPort,
  type EmbeddingRequest,
} from '../../ports/embedding.port'

export class InMemoryEmbeddingAdapter implements EmbeddingPort {
  readonly requests: EmbeddingRequest[] = []

  constructor(private readonly vectorsByAlias: Readonly<Record<string, number[][]>>) {}

  async embed(request: EmbeddingRequest): Promise<number[][]> {
    this.requests.push({ ...request, texts: [...request.texts] })
    const vectors = this.vectorsByAlias[request.modelAlias]
    if (!vectors || vectors.length !== request.texts.length) {
      throw new EmbeddingError('model_not_available', 'Embedding model alias is not available')
    }
    return vectors.map(vector => [...vector])
  }
}
