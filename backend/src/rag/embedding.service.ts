import { Inject, Injectable, Logger, Optional } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'
import { proxyFetch, ProxyFetchOptions } from '../common/proxy-fetch'
import {
  EMBEDDING_PORT,
  type EmbeddingPort,
  type EmbeddingTextType as GatewayEmbeddingTextType,
} from '../learning-core/ports/embedding.port'
import type { RetrievalSnapshot } from './retrieval.service'

export type EmbeddingTextType = 'query' | 'document'
export type EmbeddingProvider = 'dashscope' | 'ollama' | 'lexical' | 'gateway'
export type EmbeddingFetcher = (url: string, options?: ProxyFetchOptions) => Promise<Response>

const VERSIONED_GATEWAY_BATCH_SIZE = 2

export interface EmbeddingConfig {
  provider: EmbeddingProvider
  apiKey: string
  model: string
  dimension: number
  batchSize: number
  maxRetries: number
  endpoint: string
}

@Injectable()
export class EmbeddingService {
  private readonly logger = new Logger(EmbeddingService.name)
  private readonly fetcher: EmbeddingFetcher
  private readonly config: EmbeddingConfig

  constructor(
    @Inject('PRISMA') private readonly prisma: PrismaClient,
    @Optional() @Inject('EMBEDDING_FETCH') fetcher?: EmbeddingFetcher,
    @Optional() @Inject('EMBEDDING_CONFIG') config?: Partial<EmbeddingConfig>,
    @Optional() @Inject(EMBEDDING_PORT) private readonly embeddingPort?: EmbeddingPort,
  ) {
    this.fetcher = fetcher || proxyFetch
    const envProvider = process.env.EMBEDDING_PROVIDER
    const provider = config?.provider ?? (envProvider === 'ollama' || envProvider === 'lexical' || envProvider === 'gateway'
      ? envProvider
      : 'dashscope')
    this.config = {
      provider,
      apiKey: config?.apiKey ?? process.env.DASHSCOPE_API_KEY ?? '',
      model: config?.model ?? process.env.EMBEDDING_MODEL ?? (provider === 'ollama'
        ? 'bge-m3' : provider === 'gateway'
        ? process.env.AI_GATEWAY_EMBEDDING_ALIAS || 'textbook-embedding'
        : provider === 'lexical' ? 'lexical-bigram-v1' : 'text-embedding-v4'),
      dimension: config?.dimension ?? this.parsePositiveInt(process.env.EMBEDDING_DIMENSION, 1024),
      batchSize: Math.max(1, Math.min(10, config?.batchSize ?? this.parsePositiveInt(process.env.EMBEDDING_BATCH_SIZE, 10))),
      maxRetries: config?.maxRetries ?? 2,
      endpoint: config?.endpoint ?? process.env.EMBEDDING_ENDPOINT ?? (provider === 'ollama'
        ? 'http://127.0.0.1:11434/api/embed'
        : provider === 'gateway' ? ''
        : 'https://dashscope.aliyuncs.com/api/v1/services/embeddings/text-embedding/text-embedding'),
    }
  }

  getTarget(): { model: string; dimension: number } {
    return { model: this.config.model, dimension: this.config.dimension }
  }

  isLexicalMode(): boolean {
    return this.config.provider === 'lexical'
  }

  async areKnowledgeBasesReady(kbIds: number[], snapshot?: RetrievalSnapshot): Promise<boolean> {
    const uniqueIds = [...new Set(kbIds)]
    if (uniqueIds.length === 0) return false
    if (snapshot) return this.areSnapshotKnowledgeBasesReady(uniqueIds, snapshot)
    if (this.versionedReadEnabled()) return this.areVersionedKnowledgeBasesReady(uniqueIds)
    if (this.isLexicalMode()) {
      const legacyChunkCount = await this.prisma.knowledgeChunk.count({
        where: { document: { knowledgeBaseId: { in: uniqueIds }, qualityStatus: { not: 3 } } },
      })
      if (legacyChunkCount > 0) return true
      if (String(process.env.DOCUMENT_VERSION_RETRIEVAL_READ || '').trim().toLowerCase() !== 'enabled') return false
      const documents = await (this.prisma as any).knowledgeDocument.findMany({
        where: { knowledgeBaseId: { in: uniqueIds }, qualityStatus: { not: 3 }, currentReadyVersionId: { not: null } },
        select: { currentReadyVersionId: true },
      })
      const versionIds = documents.map((document: { currentReadyVersionId: number | null }) => document.currentReadyVersionId)
        .filter((id: number | null): id is number => Number.isSafeInteger(id))
      if (versionIds.length === 0) return false
      return (await (this.prisma as any).documentVersionChunk.count({
        where: { documentVersionId: { in: versionIds } },
      })) > 0
    }
    const [readyKbCount, chunkCount, embeddingCount] = await Promise.all([
      this.prisma.knowledgeBase.count({
        where: { id: { in: uniqueIds }, embeddingStatus: 2 },
      }),
      this.prisma.knowledgeChunk.count({
        where: { document: { knowledgeBaseId: { in: uniqueIds }, qualityStatus: { not: 3 } } },
      }),
      this.prisma.knowledgeEmbedding.count({
        where: {
          embeddingModel: this.config.model,
          dimension: this.config.dimension,
          chunk: { document: { knowledgeBaseId: { in: uniqueIds }, qualityStatus: { not: 3 } } },
        },
      }),
    ])
    return readyKbCount === uniqueIds.length && chunkCount > 0 && embeddingCount === chunkCount
  }

  private versionedReadEnabled(): boolean {
    return String(process.env.DOCUMENT_VERSION_RETRIEVAL_READ || '').trim().toLowerCase() === 'enabled'
  }

  private async areVersionedKnowledgeBasesReady(kbIds: number[]): Promise<boolean> {
    const documents = await this.prisma.knowledgeDocument.findMany({
      where: { knowledgeBaseId: { in: kbIds }, qualityStatus: { not: 3 } },
      select: {
        id: true,
        currentReadyVersionId: true,
        currentReadyVersion: { select: { status: true, retrievalPointer: { select: { embeddingGenerationId: true } } } },
      },
    })
    if (documents.length === 0) return false
    const versioned = documents.filter(document => document.currentReadyVersionId !== null)
    const legacyDocumentIds = documents.filter(document => document.currentReadyVersionId === null).map(document => document.id)
    if (versioned.some(document => document.currentReadyVersion?.status !== 'ready')) return false

    const versionIds = versioned.map(document => document.currentReadyVersionId!).filter(Number.isSafeInteger)
    const vectorPairs = versioned.flatMap(document => {
      const embeddingGenerationId = document.currentReadyVersion?.retrievalPointer?.embeddingGenerationId
      return Number.isSafeInteger(embeddingGenerationId)
        ? [{ documentVersionId: document.currentReadyVersionId!, embeddingGenerationId }]
        : []
    })
    if (!this.isLexicalMode() && versioned.length > 0 && vectorPairs.length !== versioned.length) return false

    const [legacyChunkCount, legacyEmbeddingCount, versionChunkCount, versionVectorCount] = await Promise.all([
      legacyDocumentIds.length > 0
        ? this.prisma.knowledgeChunk.count({ where: { documentId: { in: legacyDocumentIds } } })
        : Promise.resolve(0),
      !this.isLexicalMode() && legacyDocumentIds.length > 0
        ? this.prisma.knowledgeEmbedding.count({
          where: { embeddingModel: this.config.model, dimension: this.config.dimension, chunk: { documentId: { in: legacyDocumentIds } } },
        })
        : Promise.resolve(0),
      versionIds.length > 0
        ? this.prisma.documentVersionChunk.count({ where: { documentVersionId: { in: versionIds } } })
        : Promise.resolve(0),
      !this.isLexicalMode() && vectorPairs.length > 0
        ? this.prisma.documentEmbeddingVector.count({
          where: {
            OR: vectorPairs, dimension: this.config.dimension,
            embeddingGeneration: { modelAlias: this.config.model, dimension: this.config.dimension, status: 'ready' },
          },
        })
        : Promise.resolve(0),
    ])
    const legacyReady = legacyDocumentIds.length === 0
      || (legacyChunkCount > 0 && (this.isLexicalMode() || legacyEmbeddingCount === legacyChunkCount))
    const versionReady = versionIds.length === 0
      || (versionChunkCount > 0 && (this.isLexicalMode() || versionVectorCount === versionChunkCount))
    return legacyReady && versionReady
  }

  /** A learner round must validate exactly the versions selected at its start. */
  private async areSnapshotKnowledgeBasesReady(kbIds: number[], snapshot: RetrievalSnapshot): Promise<boolean> {
    const selected = [...snapshot.entries()]
      .filter(([, value]) => kbIds.includes(value.knowledgeBaseId))
    if (selected.length === 0) return false
    const versioned = selected.filter(([, value]) => value.versionId !== null)
    const legacyDocumentIds = selected.filter(([, value]) => value.versionId === null).map(([documentId]) => documentId)
    const versionIds = versioned.map(([, value]) => value.versionId!).filter(Number.isSafeInteger)
    const vectorPairs = versioned.flatMap(([, value]) => Number.isSafeInteger(value.embeddingGenerationId)
      ? [{ documentVersionId: value.versionId!, embeddingGenerationId: value.embeddingGenerationId! }]
      : [])
    if (!this.isLexicalMode() && vectorPairs.length !== versioned.length) return false
    const [legacyChunkCount, legacyEmbeddingCount, versionChunkCount, versionVectorCount] = await Promise.all([
      legacyDocumentIds.length ? this.prisma.knowledgeChunk.count({ where: { documentId: { in: legacyDocumentIds } } }) : Promise.resolve(0),
      !this.isLexicalMode() && legacyDocumentIds.length
        ? this.prisma.knowledgeEmbedding.count({ where: { embeddingModel: this.config.model, dimension: this.config.dimension, chunk: { documentId: { in: legacyDocumentIds } } } })
        : Promise.resolve(0),
      versionIds.length ? this.prisma.documentVersionChunk.count({ where: { documentVersionId: { in: versionIds } } }) : Promise.resolve(0),
      !this.isLexicalMode() && vectorPairs.length
        ? this.prisma.documentEmbeddingVector.count({
          where: {
            OR: vectorPairs, dimension: this.config.dimension,
            embeddingGeneration: { modelAlias: this.config.model, dimension: this.config.dimension, status: 'ready' },
          },
        })
        : Promise.resolve(0),
    ])
    const legacyReady = legacyDocumentIds.length === 0 || (legacyChunkCount > 0 && (this.isLexicalMode() || legacyEmbeddingCount === legacyChunkCount))
    const versionReady = versionIds.length === 0 || (versionChunkCount > 0 && (this.isLexicalMode() || versionVectorCount === versionChunkCount))
    return legacyReady && versionReady
  }

  /** Explicit, trusted version target; does not change the global provider or read its key. */
  async embedVersionTexts(texts: string[], target: { modelAlias: string; dimension: number }, textType: EmbeddingTextType): Promise<number[][]> {
    if (!this.embeddingPort) throw new Error('VERSION_EMBEDDING_GATEWAY_UNAVAILABLE')
    const vectors: number[][] = []
    const batchSize = Math.min(this.config.batchSize, VERSIONED_GATEWAY_BATCH_SIZE)
    for (let offset = 0; offset < texts.length; offset += batchSize) {
      const batch = texts.slice(offset, offset + batchSize)
      const result = await this.embeddingPort.embed({ ...target, texts: batch, textType })
      if (result.length !== batch.length || result.some(vector => vector.length !== target.dimension
        || vector.some(value => !Number.isFinite(value)) || !vector.some(value => value !== 0))) throw new Error('VECTOR_INTEGRITY_MISMATCH')
      vectors.push(...result)
    }
    return vectors
  }

  async embedText(text: string, textType: EmbeddingTextType = 'query'): Promise<number[]> {
    const [vector] = await this.embedTexts([text], textType)
    return vector
  }

  async embedTexts(texts: string[], textType: EmbeddingTextType = 'document'): Promise<number[][]> {
    if (texts.length === 0) return []
    if (!this.hasProviderConfig()) {
      throw new Error(this.configurationErrorMessage())
    }

    const result: number[][] = []
    for (let offset = 0; offset < texts.length; offset += this.config.batchSize) {
      const batch = texts.slice(offset, offset + this.config.batchSize)
      const vectors = await this.requestBatch(batch, textType)
      result.push(...vectors)
    }
    return result
  }

  async embedKnowledgeBase(kbId: number): Promise<{ total: number; created: number }> {
    if (this.isLexicalMode()) {
      const total = await this.prisma.knowledgeChunk.count({
        where: { document: { knowledgeBaseId: kbId, qualityStatus: { not: 3 } } },
      })
      await this.prisma.knowledgeBase.update({
        where: { id: kbId },
        data: { embeddingStatus: total > 0 ? 2 : 0 },
      })
      return { total, created: 0 }
    }
    await this.markPendingWhenUnconfigured(kbId)
    await this.prisma.knowledgeBase.update({ where: { id: kbId }, data: { embeddingStatus: 1 } })

    try {
      const chunks = await this.prisma.knowledgeChunk.findMany({
        where: { document: { knowledgeBaseId: kbId, qualityStatus: { not: 3 } } },
        include: { document: { select: { fileName: true } } },
        orderBy: [{ documentId: 'asc' }, { chunkIndex: 'asc' }],
      })
      const vectors = await this.embedTexts(chunks.map(chunk => chunk.content), 'document')
      const rows = chunks.map((chunk, index) => this.toEmbeddingRow(chunk, vectors[index]))

      await this.prisma.$transaction(async tx => {
        await tx.knowledgeEmbedding.deleteMany({
          where: { chunk: { document: { knowledgeBaseId: kbId } } },
        })
        for (let offset = 0; offset < rows.length; offset += 100) {
          await tx.knowledgeEmbedding.createMany({ data: rows.slice(offset, offset + 100) })
        }
        const count = await tx.knowledgeEmbedding.count({
          where: {
            embeddingModel: this.config.model,
            dimension: this.config.dimension,
            chunk: { document: { knowledgeBaseId: kbId, qualityStatus: { not: 3 } } },
          },
        })
        if (count !== chunks.length) {
          throw new Error(`向量完整性校验失败: 期望 ${chunks.length}，实际 ${count}`)
        }
      })

      await this.prisma.knowledgeBase.update({ where: { id: kbId }, data: { embeddingStatus: 2 } })
      this.logger.log(`[Embedding] KB ${kbId}: ${rows.length} vectors committed (${this.config.model}/${this.config.dimension})`)
      return { total: chunks.length, created: rows.length }
    } catch (error: any) {
      await this.prisma.knowledgeBase.update({ where: { id: kbId }, data: { embeddingStatus: 3 } })
      this.logger.error(`[Embedding] KB ${kbId} failed before activation: ${error.message}`)
      throw error
    }
  }

  async embedDocument(documentId: number): Promise<{ total: number; created: number }> {
    const document = await this.prisma.knowledgeDocument.findUnique({
      where: { id: documentId },
      select: { knowledgeBaseId: true },
    })
    if (!document) throw new Error(`文档 ${documentId} 不存在`)

    if (this.isLexicalMode()) {
      const total = await this.prisma.knowledgeChunk.count({ where: { documentId } })
      await this.prisma.knowledgeBase.update({
        where: { id: document.knowledgeBaseId },
        data: { embeddingStatus: total > 0 ? 2 : 0 },
      })
      return { total, created: 0 }
    }

    await this.markPendingWhenUnconfigured(document.knowledgeBaseId)
    await this.prisma.knowledgeBase.update({
      where: { id: document.knowledgeBaseId },
      data: { embeddingStatus: 1 },
    })

    try {
      const chunks = await this.prisma.knowledgeChunk.findMany({
        where: { documentId },
        include: { document: { select: { fileName: true } } },
        orderBy: { chunkIndex: 'asc' },
      })
      const vectors = await this.embedTexts(chunks.map(chunk => chunk.content), 'document')
      const rows = chunks.map((chunk, index) => this.toEmbeddingRow(chunk, vectors[index]))

      await this.prisma.$transaction(async tx => {
        await tx.knowledgeEmbedding.deleteMany({ where: { chunk: { documentId } } })
        for (let offset = 0; offset < rows.length; offset += 100) {
          await tx.knowledgeEmbedding.createMany({ data: rows.slice(offset, offset + 100) })
        }
      })

      await this.refreshKnowledgeBaseStatus(document.knowledgeBaseId)
      return { total: chunks.length, created: rows.length }
    } catch (error) {
      await this.prisma.knowledgeBase.update({
        where: { id: document.knowledgeBaseId },
        data: { embeddingStatus: 3 },
      })
      throw error
    }
  }

  cosineSimilarity(a: number[], b: number[]): number {
    if (a.length !== b.length) return 0
    let dot = 0
    let magA = 0
    let magB = 0
    for (let i = 0; i < a.length; i++) {
      dot += a[i] * b[i]
      magA += a[i] * a[i]
      magB += b[i] * b[i]
    }
    const denom = Math.sqrt(magA) * Math.sqrt(magB)
    return denom === 0 ? 0 : dot / denom
  }

  private async requestBatch(texts: string[], textType: EmbeddingTextType): Promise<number[][]> {
    if (this.isLexicalMode()) {
      throw new Error('文本检索模式不生成语义向量')
    }
    if (this.config.provider === 'gateway') {
      if (!this.embeddingPort) throw new Error('AI Gateway 向量接口未配置，无法生成语义向量')
      return this.embeddingPort.embed({
        modelAlias: this.config.model,
        texts,
        dimension: this.config.dimension,
        textType: textType as GatewayEmbeddingTextType,
      })
    }
    let lastError: Error | null = null
    // Student queries are latency-sensitive. Retrying the 30-second provider timeout
    // three times can block the tutor before it even contacts the chat model. Document
    // indexing remains retryable, while an interactive query gets one short attempt and
    // lets RetrievalService fall back to lexical matching.
    const requestTimeoutMs = textType === 'query'
      ? 8000
      : this.config.provider === 'ollama' ? 120000 : 30000
    const maxRetries = textType === 'query' ? 0 : this.config.maxRetries
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' }
        if (this.config.provider === 'dashscope') headers.Authorization = `Bearer ${this.config.apiKey}`
        const body = this.config.provider === 'ollama'
          ? { model: this.config.model, input: texts, truncate: true }
          : {
            model: this.config.model,
            input: { texts },
            parameters: {
              dimension: this.config.dimension,
              output_type: 'dense',
              text_type: textType,
            },
          }
        const response = await this.fetcher(this.config.endpoint, {
          method: 'POST',
          headers,
          body: JSON.stringify(body),
          timeout: requestTimeoutMs,
        })
        if (!response.ok) {
          const body = (await response.text()).slice(0, 500)
          throw new Error(`${this.providerLabel()} embedding API ${response.status}: ${body}`)
        }

        const payload: any = await response.json()
        const embeddings = this.config.provider === 'ollama'
          ? payload?.embeddings
          : payload?.output?.embeddings
        if (!Array.isArray(embeddings) || embeddings.length !== texts.length) {
          throw new Error(`${this.providerLabel()} embedding API 返回数量不完整`)
        }
        const ordered = this.config.provider === 'ollama'
          ? embeddings
          : embeddings
            .map((item: any, index: number) => ({ index: item.text_index ?? index, vector: item.embedding }))
            .sort((a: any, b: any) => a.index - b.index)
            .map((item: any) => item.vector)
        for (const vector of ordered) {
          if (!Array.isArray(vector) || vector.length !== this.config.dimension) {
            throw new Error(`${this.providerLabel()} embedding API 返回维度错误，期望 ${this.config.dimension}`)
          }
        }
        return ordered
      } catch (error: any) {
        lastError = error
        if (attempt < maxRetries) {
          await new Promise(resolve => setTimeout(resolve, 250 * (attempt + 1)))
        }
      }
    }
    throw lastError || new Error('DashScope embedding API 调用失败')
  }

  private toEmbeddingRow(chunk: any, vector: number[]) {
    return {
      chunkId: chunk.id,
      vectorId: `${this.config.model}-${this.config.dimension}:${chunk.id}`,
      embeddingModel: this.config.model,
      dimension: this.config.dimension,
      metadata: {
        vector,
        contentHash: chunk.contentHash,
        fileName: chunk.document.fileName,
        chunkIndex: chunk.chunkIndex,
        documentId: chunk.documentId,
      },
    }
  }

  private async refreshKnowledgeBaseStatus(kbId: number): Promise<void> {
    const [chunkCount, embeddingCount] = await Promise.all([
      this.prisma.knowledgeChunk.count({
        where: { document: { knowledgeBaseId: kbId, qualityStatus: { not: 3 } } },
      }),
      this.prisma.knowledgeEmbedding.count({
        where: {
          embeddingModel: this.config.model,
          dimension: this.config.dimension,
          chunk: { document: { knowledgeBaseId: kbId, qualityStatus: { not: 3 } } },
        },
      }),
    ])
    await this.prisma.knowledgeBase.update({
      where: { id: kbId },
      data: { embeddingStatus: chunkCount === embeddingCount ? 2 : 0 },
    })
  }

  private async markPendingWhenUnconfigured(kbId: number): Promise<void> {
    if (this.hasProviderConfig()) return
    await this.prisma.knowledgeBase.updateMany({
      where: { id: kbId, embeddingStatus: { not: 2 } },
      data: { embeddingStatus: 0 },
    })
    throw new Error(this.configurationErrorMessage())
  }

  private hasProviderConfig(): boolean {
    if (this.config.provider === 'lexical') return true
    if (this.config.provider === 'ollama') return Boolean(this.config.endpoint && this.config.model)
    if (this.config.provider === 'gateway') return Boolean(this.embeddingPort && this.config.model)
    return Boolean(this.config.apiKey && this.config.apiKey.length >= 8)
  }

  private configurationErrorMessage(): string {
    return this.config.provider === 'lexical'
      ? '文本检索模式不生成语义向量'
      : this.config.provider === 'ollama'
      ? 'Ollama 向量服务未配置，无法生成语义向量'
      : this.config.provider === 'gateway'
      ? 'AI Gateway 向量接口未配置，无法生成语义向量'
      : 'DASHSCOPE_API_KEY 未配置，无法生成语义向量'
  }

  private providerLabel(): string {
    return this.config.provider === 'ollama' ? 'Ollama' : this.config.provider === 'lexical' ? 'Lexical' : this.config.provider === 'gateway' ? 'AI Gateway' : 'DashScope'
  }

  private parsePositiveInt(raw: string | undefined, fallback: number): number {
    const value = Number(raw)
    return Number.isInteger(value) && value > 0 ? value : fallback
  }
}
