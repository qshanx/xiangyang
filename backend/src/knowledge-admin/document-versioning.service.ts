import { ConflictException, Inject, Injectable, NotFoundException, Optional } from '@nestjs/common'
import { createHash, randomUUID } from 'node:crypto'
import { PrismaClient } from '@prisma/client'
import { DOCUMENT_VERSION_SOURCE_STORAGE, DocumentVersionSourceStorage } from './document-versioning.ports'

type DocumentKind = 'textbook' | 'generic'
type RetrievalMode = 'lexical' | 'vector'

export type BeginDocumentVersionInput = {
  documentId: number
  createdById: number
  idempotencyKey: string
  documentKind: DocumentKind
  retrievalMode: RetrievalMode
  retrievalModelAlias?: string
  retrievalDimension?: number
  parserVersion?: string
  displayTitleSnapshot?: string
  policyFingerprint: string
  source: { storageObjectRef: string; fileName: string; mediaType: string; sizeBytes: number; sha256: string; bytes?: Buffer }
}

export type VersionAttempt = { versionRef: string; generation: number; stateVersion: number; attemptToken?: string; status: 'building' | 'ready' | 'failed' }
export type PromoteDocumentVersionInput = { versionRef: string; attemptToken: string; expectedStateVersion: number; expectedCurrentVersionRef?: string | null; structureContentHash: string }
export type WriteArtifactsInput = {
  versionRef: string; attemptToken: string; expectedStateVersion: number
  contents?: Array<{ contentRef: string; contentType: string; content: string; contentHash: string; sortOrder: number; charCount?: number; pageNumber?: number; metadata?: unknown }>
  blocks?: Array<{ blockRef: string; blockIndex: number; blockType: string; content: string; normalizedContent: string; contentHash: string; qualityLevel: string; metadata?: unknown }>
  chunks?: Array<{ chunkRef: string; chunkIndex: number; content: string; contentHash: string; tokenCount: number; metadata?: unknown }>
  outlines?: Array<{ outlineRef: string; chapterNo: number; chapterLabel: string; chapterTitle: string; sortOrder: number; contentHash: string }>
  sections?: Array<{ sectionRef: string; outlineRef: string; sectionNo: string; sectionTitle: string; sortOrder: number; contentHash: string }>
  manifest: Record<string, unknown>
}
export type BeginRetrievalInput = { versionRef: string; idempotencyKey: string; modelAlias: string; dimension: number; inputContentHash: string }
export type RetrievalAttempt = { embeddingGenerationRef: string; generation: number; stateVersion: number; status: 'building' | 'ready' | 'failed'; attemptToken?: string }
export type WriteRetrievalVectorsInput = { embeddingGenerationRef: string; attemptToken: string; expectedStateVersion: number; vectors: Array<{ chunkId: number; vector: number[]; vectorHash: string; inputContentHash: string; dimension: number }> }
export type PromoteRetrievalInput = { embeddingGenerationRef: string; attemptToken: string; expectedStateVersion: number; expectedPointerStateVersion?: number | null }

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex')
const canonicalVectorHash = (vector: number[]) => sha256(stableJson(vector))
const stableJson = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`
  if (value && typeof value === 'object') {
    const object = value as Record<string, unknown>
    return `{${Object.keys(object).sort().map(key => `${JSON.stringify(key)}:${stableJson(object[key])}`).join(',')}}`
  }
  return JSON.stringify(value)
}

@Injectable()
export class DocumentVersioningService {
  constructor(
    @Inject('PRISMA') private readonly prisma: PrismaClient,
    @Optional() @Inject(DOCUMENT_VERSION_SOURCE_STORAGE) private readonly sourceStorage?: DocumentVersionSourceStorage,
  ) {}

  async begin(input: BeginDocumentVersionInput): Promise<VersionAttempt> {
    this.assertBeginInput(input)
    if (!this.sourceStorage?.cleanupUnbound) throw new ConflictException('不可变 source storage/cleanup capability 未装配')
    const sourceStorage = this.sourceStorage
    const source = { fileName: input.source.fileName, mediaType: input.source.mediaType, sizeBytes: input.source.sizeBytes, sha256: input.source.sha256 }
    const fingerprint = sha256(stableJson({
      documentId: input.documentId, documentKind: input.documentKind, retrievalMode: input.retrievalMode,
      retrievalModelAlias: input.retrievalModelAlias ?? null, retrievalDimension: input.retrievalDimension ?? null,
      parserVersion: input.parserVersion ?? null, displayTitleSnapshot: input.displayTitleSnapshot ?? null,
      policyFingerprint: input.policyFingerprint, source,
    }))
    const db = this.prisma as any
    let stagedRef: string | undefined
    let loserStagedRef: string | undefined
    try {
      const existingReceipt = await db.$transaction(async (tx: any) => {
        await tx.$executeRawUnsafe?.('SELECT pg_advisory_xact_lock($1)', input.documentId)
        const document = await tx.knowledgeDocument.findUnique({ where: { id: input.documentId } })
        if (!document) throw new NotFoundException('文档不存在')
        const existing = await tx.knowledgeDocumentVersion.findFirst({ where: { documentId: input.documentId, idempotencyKey: input.idempotencyKey } })
        if (existing) {
          if (existing.canonicalInputFingerprint !== fingerprint) throw new ConflictException('幂等键已用于不同版本输入')
          return { versionRef: existing.versionRef, generation: existing.generation, stateVersion: existing.stateVersion, status: existing.status as VersionAttempt['status'] }
        }
        return null
      })
      if (existingReceipt) return existingReceipt
      const staged = await sourceStorage.stageImmutable(input.source)
      if (!staged.storageObjectRef) throw new ConflictException('不可变 source storage 复核失败')
      stagedRef = staged.storageObjectRef
      if (staged.sha256 !== input.source.sha256 || staged.sizeBytes !== input.source.sizeBytes) throw new ConflictException('不可变 source storage 复核失败')
      const result = await db.$transaction(async (tx: any) => {
        await tx.$executeRawUnsafe?.('SELECT pg_advisory_xact_lock($1)', input.documentId)
        const document = await tx.knowledgeDocument.findUnique({ where: { id: input.documentId } })
        if (!document) throw new NotFoundException('文档不存在')
        const existing = await tx.knowledgeDocumentVersion.findFirst({ where: { documentId: input.documentId, idempotencyKey: input.idempotencyKey }, include: { source: { select: { storageObjectRef: true } } } })
        if (existing) {
          loserStagedRef = existing.source?.storageObjectRef === stagedRef ? undefined : stagedRef
          stagedRef = undefined
          if (existing.canonicalInputFingerprint !== fingerprint) throw new ConflictException('幂等键已用于不同版本输入')
          return { versionRef: existing.versionRef, generation: existing.generation, stateVersion: existing.stateVersion, status: existing.status as VersionAttempt['status'] }
        }
        const attemptToken = randomUUID()
        const allocation = await tx.knowledgeDocument.update({ where: { id: input.documentId }, data: { nextVersionGeneration: { increment: 1 } }, select: { nextVersionGeneration: true } })
        const generation = allocation.nextVersionGeneration
        const versionRef = `document-version:${input.documentId}:${generation}`
        const version = await tx.knowledgeDocumentVersion.create({
          data: {
            versionRef, documentId: input.documentId, generation, idempotencyKey: input.idempotencyKey,
            canonicalInputFingerprint: fingerprint, attemptTokenHash: sha256(attemptToken), stateVersion: 1,
            documentKind: input.documentKind, retrievalMode: input.retrievalMode,
            retrievalModelAlias: input.retrievalMode === 'vector' ? input.retrievalModelAlias : null,
            retrievalDimension: input.retrievalMode === 'vector' ? input.retrievalDimension : null,
            versionPolicyFingerprint: input.policyFingerprint, status: 'building',
            sourceFileNameSnapshot: source.fileName, sourceFileType: source.mediaType,
            sourceFileSizeBytes: source.sizeBytes, sourceFileHash: source.sha256,
            displayTitleSnapshot: input.displayTitleSnapshot, parserVersion: input.parserVersion, createdById: input.createdById,
            source: { create: { sourceRef: `document-source:${randomUUID()}`, storageObjectRef: staged.storageObjectRef,
              fileNameSnapshot: source.fileName, mediaType: source.mediaType, sizeBytes: source.sizeBytes, sha256: source.sha256 } },
          },
        })
        return { versionRef: version.versionRef, generation: version.generation, stateVersion: version.stateVersion, attemptToken, status: 'building' as const }
      })
      stagedRef = undefined
      if (loserStagedRef) await sourceStorage.cleanupUnbound(loserStagedRef)
      return result
    } catch (error) {
      if (stagedRef) await sourceStorage.cleanupUnbound(stagedRef)
      if (loserStagedRef) await sourceStorage.cleanupUnbound(loserStagedRef)
      throw error
    }
  }

  async markFailed(versionRef: string, attemptToken: string, expectedStateVersion: number, failureCode: string) {
    return (this.prisma as any).knowledgeDocumentVersion.updateMany({
      where: { versionRef, status: 'building', stateVersion: expectedStateVersion, attemptTokenHash: sha256(attemptToken) },
      data: { status: 'failed', failureCode, stateVersion: { increment: 1 } },
    }).then((result: { count: number }) => {
      if (result.count !== 1) throw new ConflictException('版本 worker attempt 已过期或状态已变化')
      return { status: 'failed' as const }
    })
  }

  async resumeBuilding(versionRef: string, expectedStateVersion: number): Promise<VersionAttempt> {
    const token = randomUUID()
    const db = this.prisma as any
    return db.$transaction(async (tx: any) => {
      const version = await tx.knowledgeDocumentVersion.findUnique({ where: { versionRef } })
      if (!version) throw new NotFoundException('文档版本不存在')
      await tx.$executeRawUnsafe?.('SELECT pg_advisory_xact_lock($1)', version.documentId)
      const result = await tx.knowledgeDocumentVersion.updateMany({
        where: { id: version.id, status: 'building', stateVersion: expectedStateVersion },
        data: { attemptTokenHash: sha256(token), stateVersion: { increment: 1 } },
      })
      if (result.count !== 1) throw new ConflictException('版本 worker attempt 已过期或状态已变化')
      return { versionRef, generation: version.generation, stateVersion: expectedStateVersion + 1, attemptToken: token, status: 'building' }
    })
  }

  async writeArtifacts(input: WriteArtifactsInput) {
    const db = this.prisma as any
    return db.$transaction(async (tx: any) => {
      const version = await this.requireBuildingAttempt(tx, input.versionRef, input.attemptToken, input.expectedStateVersion)
      const contentRows = input.contents ?? []
      const blockRows = input.blocks ?? []
      const chunkRows = input.chunks ?? []
      const outlineRows = input.outlines ?? []
      const sectionRows = input.sections ?? []
      this.assertArtifactInput(version.versionRef, version.documentKind, input.manifest, contentRows, blockRows, chunkRows, outlineRows, sectionRows)
      if (contentRows.length) await tx.documentVersionContent.createMany({ data: contentRows.map(row => ({ ...row, documentVersionId: version.id, charCount: row.charCount ?? row.content.length })) })
      if (blockRows.length) await tx.documentVersionBlock.createMany({ data: blockRows.map(row => ({ ...row, documentVersionId: version.id, qualityLevel: row.qualityLevel, source: row.metadata })) })
      if (chunkRows.length) await tx.documentVersionChunk.createMany({ data: chunkRows.map(row => ({ ...row, documentVersionId: version.id })) })
      if (outlineRows.length) await tx.documentOutlineVersion.createMany({ data: outlineRows.map(row => ({ ...row, documentVersionId: version.id, confidence: 'high' })) })
      if (sectionRows.length) {
        const outlines = await tx.documentOutlineVersion.findMany({ where: { documentVersionId: version.id, outlineRef: { in: sectionRows.map(row => row.outlineRef) } }, select: { id: true, outlineRef: true } })
        const ids = new Map(outlines.map((outline: any) => [outline.outlineRef, outline.id]))
        if (sectionRows.some(row => !ids.has(row.outlineRef))) throw new ConflictException('section 未绑定同版本 outline')
        await tx.documentSectionVersion.createMany({ data: sectionRows.map(({ outlineRef, ...row }) => ({ ...row, outlineVersionId: ids.get(outlineRef), documentVersionId: version.id })) })
      }
      const updated = await tx.knowledgeDocumentVersion.updateMany({
        where: { id: version.id, status: 'building', stateVersion: input.expectedStateVersion, attemptTokenHash: sha256(input.attemptToken) },
        data: { artifactManifest: input.manifest, stateVersion: { increment: 1 } },
      })
      if (updated.count !== 1) throw new ConflictException('版本 worker attempt 已过期或状态已变化')
      return { stateVersion: input.expectedStateVersion + 1 }
    })
  }

  async promoteDocument(input: PromoteDocumentVersionInput) {
    if (!/^[a-f0-9]{64}$/.test(input.structureContentHash)) throw new ConflictException('结构内容哈希不合法')
    const db = this.prisma as any
    return db.$transaction(async (tx: any) => {
      let version = await tx.knowledgeDocumentVersion.findUnique({ where: { versionRef: input.versionRef }, include: { source: true } })
      if (!version) throw new NotFoundException('文档版本不存在')
      if (version.status !== 'building' || version.stateVersion !== input.expectedStateVersion || version.attemptTokenHash !== sha256(input.attemptToken)) {
        throw new ConflictException('版本 worker attempt 已过期或状态已变化')
      }
      await tx.$executeRawUnsafe?.('SELECT pg_advisory_xact_lock($1)', version.documentId)
      await tx.$executeRawUnsafe?.('SELECT "id" FROM "knowledge_document_versions" WHERE "id" = $1 FOR UPDATE', version.id)
      version = await tx.knowledgeDocumentVersion.findUnique({ where: { versionRef: input.versionRef }, include: { source: true } })
      if (!version || version.status !== 'building' || version.stateVersion !== input.expectedStateVersion || version.attemptTokenHash !== sha256(input.attemptToken)) throw new ConflictException('版本 worker attempt 已过期或状态已变化')
      const [contentRows, blockRows, chunkRows, outlineRows, sectionRows, badBlocks] = await Promise.all([
        tx.documentVersionContent.findMany({ where: { documentVersionId: version.id }, select: { contentRef: true, sortOrder: true, contentHash: true } }),
        tx.documentVersionBlock.findMany({ where: { documentVersionId: version.id }, select: { blockRef: true, blockIndex: true, contentHash: true, qualityLevel: true } }),
        tx.documentVersionChunk.findMany({ where: { documentVersionId: version.id }, select: { chunkRef: true, chunkIndex: true, contentHash: true } }),
        tx.documentOutlineVersion.findMany({ where: { documentVersionId: version.id }, select: { outlineRef: true, chapterNo: true, contentHash: true } }),
        tx.documentSectionVersion.findMany({ where: { documentVersionId: version.id }, select: { sectionRef: true, sectionNo: true, sortOrder: true, contentHash: true, outlineVersion: { select: { outlineRef: true } } } }),
        tx.documentVersionBlock.count({ where: { documentVersionId: version.id, qualityLevel: 'FAILED' } }),
      ])
      const counts = { contents: contentRows.length, blocks: blockRows.length, chunks: chunkRows.length, outlines: outlineRows.length, sections: sectionRows.length }
      if (!version.source || version.source.sha256 !== version.sourceFileHash || version.source.sizeBytes !== version.sourceFileSizeBytes || badBlocks > 0 || !this.isCompleteManifest(version.documentKind, version.artifactManifest, counts) || !this.hasStableArtifactRows(version.versionRef, contentRows, blockRows, chunkRows, outlineRows, sectionRows) || this.structureContentHash(contentRows, blockRows, chunkRows, outlineRows, sectionRows) !== input.structureContentHash) {
        throw new ConflictException('版本私有产物或质量门禁不完整')
      }
      const root = await tx.knowledgeDocument.findUnique({ where: { id: version.documentId }, select: { currentReadyVersionId: true } })
      if (!root) throw new NotFoundException('文档不存在')
      const current = input.expectedCurrentVersionRef ?? null
      if (current === null && root.currentReadyVersionId !== null) throw new ConflictException('当前 ready 指针已变化')
      if (current !== null) {
        const old = await tx.knowledgeDocumentVersion.findUnique({ where: { versionRef: current }, select: { id: true, documentId: true, status: true } })
        if (!old || old.documentId !== version.documentId || old.status !== 'ready' || old.generation >= version.generation || root.currentReadyVersionId !== old.id) throw new ConflictException('当前 ready 指针已变化或候选 generation 倒退')
      }
      const promoted = await tx.knowledgeDocumentVersion.updateMany({
        where: { id: version.id, status: 'building', stateVersion: input.expectedStateVersion, attemptTokenHash: sha256(input.attemptToken) },
        data: { status: 'ready', readyAt: new Date(), structureContentHash: input.structureContentHash, stateVersion: { increment: 1 } },
      })
      if (promoted.count !== 1) throw new ConflictException('版本 worker attempt 已过期或状态已变化')
      const pointer = await tx.knowledgeDocument.updateMany({ where: { id: version.documentId, currentReadyVersionId: root.currentReadyVersionId }, data: { currentReadyVersionId: version.id, currentReadyVersionDocumentId: version.documentId } })
      if (pointer.count !== 1) throw new ConflictException('当前 ready 指针已变化')
      return { versionRef: version.versionRef, status: 'ready' as const }
    })
  }

  async beginRetrieval(input: BeginRetrievalInput) {
    if (!input.idempotencyKey || !input.modelAlias || !Number.isInteger(input.dimension) || input.dimension < 1 || !/^[a-f0-9]{64}$/.test(input.inputContentHash)) throw new ConflictException('retrieval generation 输入不合法')
    const token = randomUUID()
    const db = this.prisma as any
    return db.$transaction(async (tx: any) => {
      const version = await tx.knowledgeDocumentVersion.findUnique({ where: { versionRef: input.versionRef } })
      if (!version) throw new NotFoundException('文档版本不存在')
      if (version.status !== 'ready' || version.retrievalMode !== 'vector' || version.retrievalModelAlias !== input.modelAlias || version.retrievalDimension !== input.dimension) throw new ConflictException('版本 retrieval 策略不匹配')
      await tx.$executeRawUnsafe?.('SELECT pg_advisory_xact_lock($1)', version.id)
      const fingerprint = sha256(stableJson({ versionRef: input.versionRef, modelAlias: input.modelAlias, dimension: input.dimension, inputContentHash: input.inputContentHash }))
      const existing = await tx.documentEmbeddingGeneration.findFirst({ where: { documentVersionId: version.id, idempotencyKey: input.idempotencyKey } })
      if (existing) {
        if (existing.canonicalInputFingerprint !== fingerprint) throw new ConflictException('retrieval 幂等键已用于不同输入')
        return { embeddingGenerationRef: existing.embeddingGenerationRef, generation: existing.generation, stateVersion: existing.stateVersion, status: existing.status as RetrievalAttempt['status'] }
      }
      const chunks = await tx.documentVersionChunk.findMany({ where: { documentVersionId: version.id }, select: { chunkIndex: true, contentHash: true } })
      if (chunks.length === 0 || this.retrievalInputHash(chunks) !== input.inputContentHash) throw new ConflictException('retrieval generation 输入内容哈希不匹配')
      const latest = await tx.documentEmbeddingGeneration.aggregate({ where: { documentVersionId: version.id }, _max: { generation: true } })
      const generation = (latest._max.generation ?? 0) + 1
      const record = await tx.documentEmbeddingGeneration.create({ data: { embeddingGenerationRef: `document-embedding:${version.versionRef}:${generation}`, documentVersionId: version.id, generation, idempotencyKey: input.idempotencyKey, canonicalInputFingerprint: fingerprint, modelAlias: input.modelAlias, dimension: input.dimension, inputContentHash: input.inputContentHash, attemptTokenHash: sha256(token), status: 'building' } })
      return { embeddingGenerationRef: record.embeddingGenerationRef, generation, stateVersion: record.stateVersion, attemptToken: token, status: 'building' as const }
    })
  }

  async resumeRetrieval(embeddingGenerationRef: string, expectedStateVersion: number): Promise<RetrievalAttempt> {
    const token = randomUUID()
    const db = this.prisma as any
    return db.$transaction(async (tx: any) => {
      const generation = await tx.documentEmbeddingGeneration.findUnique({ where: { embeddingGenerationRef } })
      if (!generation) throw new NotFoundException('retrieval generation 不存在')
      await tx.$executeRawUnsafe?.('SELECT pg_advisory_xact_lock($1)', generation.documentVersionId)
      const updated = await tx.documentEmbeddingGeneration.updateMany({ where: { id: generation.id, status: 'building', stateVersion: expectedStateVersion }, data: { attemptTokenHash: sha256(token), stateVersion: { increment: 1 } } })
      if (updated.count !== 1) throw new ConflictException('retrieval worker attempt 已过期或状态已变化')
      return { embeddingGenerationRef, generation: generation.generation, stateVersion: expectedStateVersion + 1, attemptToken: token, status: 'building' }
    })
  }

  async markRetrievalFailed(embeddingGenerationRef: string, attemptToken: string, expectedStateVersion: number) {
    const result = await (this.prisma as any).documentEmbeddingGeneration.updateMany({ where: { embeddingGenerationRef, status: 'building', stateVersion: expectedStateVersion, attemptTokenHash: sha256(attemptToken) }, data: { status: 'failed', stateVersion: { increment: 1 } } })
    if (result.count !== 1) throw new ConflictException('retrieval worker attempt 已过期或状态已变化')
    return { status: 'failed' as const }
  }

  async writeRetrievalVectors(input: WriteRetrievalVectorsInput) {
    const db = this.prisma as any
    return db.$transaction(async (tx: any) => {
      let generation = await tx.documentEmbeddingGeneration.findUnique({ where: { embeddingGenerationRef: input.embeddingGenerationRef } })
      if (!generation || generation.status !== 'building' || generation.stateVersion !== input.expectedStateVersion || generation.attemptTokenHash !== sha256(input.attemptToken)) throw new ConflictException('retrieval worker attempt 已过期或状态已变化')
      const chunks = await tx.documentVersionChunk.findMany({ where: { documentVersionId: generation.documentVersionId }, select: { id: true, chunkIndex: true, contentHash: true } })
      if (this.retrievalInputHash(chunks) !== generation.inputContentHash) throw new ConflictException('retrieval generation 输入内容哈希已漂移')
      if (chunks.length === 0 || input.vectors.length !== chunks.length || new Set(input.vectors.map(vector => vector.chunkId)).size !== chunks.length || input.vectors.some(vector => vector.dimension !== generation.dimension || !Array.isArray(vector.vector) || vector.vector.length !== generation.dimension || vector.vector.some(value => !Number.isFinite(value)) || vector.vectorHash !== canonicalVectorHash(vector.vector) || !/^[a-f0-9]{64}$/.test(vector.inputContentHash))) throw new ConflictException('retrieval vector 不完整')
      const chunkHashes = new Map(chunks.map((chunk: any) => [chunk.id, chunk.contentHash]))
      if (input.vectors.some(vector => chunkHashes.get(vector.chunkId) !== vector.inputContentHash)) throw new ConflictException('retrieval vector 内容哈希不匹配')
      await tx.documentEmbeddingVector.createMany({ data: input.vectors.map(vector => ({ ...vector, documentVersionId: generation.documentVersionId, embeddingGenerationId: generation.id })) })
      const updated = await tx.documentEmbeddingGeneration.updateMany({ where: { id: generation.id, status: 'building', stateVersion: input.expectedStateVersion, attemptTokenHash: sha256(input.attemptToken) }, data: { stateVersion: { increment: 1 } } })
      if (updated.count !== 1) throw new ConflictException('retrieval worker attempt 已过期或状态已变化')
      return { stateVersion: input.expectedStateVersion + 1 }
    })
  }

  async promoteRetrieval(input: PromoteRetrievalInput) {
    const db = this.prisma as any
    return db.$transaction(async (tx: any) => {
      let generation = await tx.documentEmbeddingGeneration.findUnique({ where: { embeddingGenerationRef: input.embeddingGenerationRef } })
      if (!generation || generation.status !== 'building' || generation.stateVersion !== input.expectedStateVersion || generation.attemptTokenHash !== sha256(input.attemptToken)) throw new ConflictException('retrieval worker attempt 已过期或状态已变化')
      await tx.$executeRawUnsafe?.('SELECT pg_advisory_xact_lock($1)', generation.documentVersionId)
      await tx.$executeRawUnsafe?.('SELECT "id" FROM "document_embedding_generations" WHERE "id" = $1 FOR UPDATE', generation.id)
      generation = await tx.documentEmbeddingGeneration.findUnique({ where: { embeddingGenerationRef: input.embeddingGenerationRef } })
      if (!generation || generation.status !== 'building' || generation.stateVersion !== input.expectedStateVersion || generation.attemptTokenHash !== sha256(input.attemptToken)) throw new ConflictException('retrieval worker attempt 已过期或状态已变化')
      const [chunks, vectors] = await Promise.all([
        tx.documentVersionChunk.findMany({ where: { documentVersionId: generation.documentVersionId }, select: { id: true, chunkIndex: true, contentHash: true } }),
        tx.documentEmbeddingVector.findMany({ where: { embeddingGenerationId: generation.id, documentVersionId: generation.documentVersionId }, select: { chunkId: true, inputContentHash: true, dimension: true, vector: true, vectorHash: true } }),
      ])
      const chunkHashes = new Map(chunks.map((chunk: any) => [chunk.id, chunk.contentHash]))
      if (chunks.length === 0 || this.retrievalInputHash(chunks) !== generation.inputContentHash || vectors.length !== chunks.length || new Set(vectors.map((vector: any) => vector.chunkId)).size !== chunks.length || vectors.some((vector: any) => vector.dimension !== generation.dimension || !Array.isArray(vector.vector) || vector.vector.length !== generation.dimension || vector.vector.some((value: unknown) => typeof value !== 'number' || !Number.isFinite(value)) || vector.vectorHash !== canonicalVectorHash(vector.vector) || chunkHashes.get(vector.chunkId) !== vector.inputContentHash)) throw new ConflictException('retrieval vector/hash/dimension 门禁未通过')
      const pointer = await tx.documentVersionRetrievalPointer.findUnique({ where: { documentVersionId: generation.documentVersionId } })
      if ((input.expectedPointerStateVersion ?? null) !== (pointer?.stateVersion ?? null)) throw new ConflictException('retrieval current 指针已变化')
      if (pointer) {
        const current = await tx.documentEmbeddingGeneration.findUnique({ where: { id: pointer.embeddingGenerationId }, select: { generation: true, status: true } })
        if (!current || current.status !== 'ready' || current.generation >= generation.generation) throw new ConflictException('retrieval 候选 generation 倒退或 current 指针已变化')
      }
      const promoted = await tx.documentEmbeddingGeneration.updateMany({ where: { id: generation.id, status: 'building', stateVersion: input.expectedStateVersion, attemptTokenHash: sha256(input.attemptToken) }, data: { status: 'ready', readyAt: new Date(), stateVersion: { increment: 1 } } })
      if (promoted.count !== 1) throw new ConflictException('retrieval worker attempt 已过期或状态已变化')
      if (pointer) {
        const moved = await tx.documentVersionRetrievalPointer.updateMany({ where: { documentVersionId: generation.documentVersionId, stateVersion: pointer.stateVersion }, data: { embeddingGenerationId: generation.id, stateVersion: { increment: 1 } } })
        if (moved.count !== 1) throw new ConflictException('retrieval current 指针已变化')
      } else await tx.documentVersionRetrievalPointer.create({ data: { documentVersionId: generation.documentVersionId, embeddingGenerationId: generation.id } })
      return { status: 'ready' as const }
    })
  }

  async cleanupNonReady(versionRef: string, approvedById: number, reason: string, retentionBefore: Date) {
    const db = this.prisma as any
    if (!this.sourceStorage?.cleanupUnbound) throw new ConflictException('source cleanup capability 未装配')
    const prepared = await db.$transaction(async (tx: any) => {
      const completed = await tx.documentVersionCleanupAudit.findFirst({ where: { documentVersionRef: versionRef, status: 'completed' } })
      if (completed) return { cleanupRef: completed.cleanupRef, completed: true }
      let version = await tx.knowledgeDocumentVersion.findUnique({ where: { versionRef }, include: { source: true } })
      if (!version) throw new NotFoundException('文档版本不存在')
      await tx.$executeRawUnsafe?.('SELECT pg_advisory_xact_lock($1)', version.documentId)
      version = await tx.knowledgeDocumentVersion.findUnique({ where: { versionRef }, include: { source: true } })
      if (!version) throw new NotFoundException('文档版本不存在')
      if (!['building', 'failed'].includes(version.status) || !version.source || !reason || !(retentionBefore instanceof Date) || version.createdAt > retentionBefore) throw new ConflictException('版本不满足非 ready retention 清理条件')
      if (version.status === 'building') {
        const claimed = await tx.knowledgeDocumentVersion.updateMany({
          where: { id: version.id, status: 'building', stateVersion: version.stateVersion },
          data: { status: 'failed', failureCode: 'cleanup_pending', attemptTokenHash: sha256(randomUUID()), stateVersion: { increment: 1 } },
        })
        if (claimed.count !== 1) throw new ConflictException('版本清理 claim 已过期或状态已变化')
        version = { ...version, status: 'failed', failureCode: 'cleanup_pending', stateVersion: version.stateVersion + 1 }
      } else if (!version.failureCode) {
        throw new ConflictException('failed 版本缺少终态失败原因')
      }
      await this.assertNoCleanupReferences(tx, version)
      const previous = await tx.documentVersionCleanupAudit.findFirst({ where: { documentVersionRef: versionRef, status: { in: ['pending', 'storage_deleted', 'failed'] } }, orderBy: { createdAt: 'desc' } })
      if (previous) return { cleanupRef: previous.cleanupRef, storageObjectRef: version.source.storageObjectRef, storageDeletedAt: previous.storageDeletedAt, completed: false }
      const audit = await tx.documentVersionCleanupAudit.create({ data: { cleanupRef: `document-cleanup:${randomUUID()}`, documentVersionRef: versionRef, targetRef: version.source.storageObjectRef, reason, approvedByRef: `user:${approvedById}`, status: 'pending' } })
      return { cleanupRef: audit.cleanupRef, storageObjectRef: version.source.storageObjectRef, storageDeletedAt: null, completed: false }
    })
    if (prepared.completed) return { cleanupRef: prepared.cleanupRef, status: 'completed' as const }
    if (!prepared.storageDeletedAt) {
      try {
        await this.sourceStorage.cleanupUnbound(prepared.storageObjectRef)
        await db.documentVersionCleanupAudit.update({ where: { cleanupRef: prepared.cleanupRef }, data: { status: 'storage_deleted', storageDeletedAt: new Date(), failureCode: null } })
      } catch {
        await db.documentVersionCleanupAudit.update({ where: { cleanupRef: prepared.cleanupRef }, data: { status: 'failed', failureCode: 'storage_cleanup_failed' } })
        throw new ConflictException('source blob 清理失败，可使用同一版本重试')
      }
    }
    await db.$transaction(async (tx: any) => {
      const version = await tx.knowledgeDocumentVersion.findUnique({ where: { versionRef }, include: { source: true } })
      if (!version || !['building', 'failed'].includes(version.status) || !version.source) throw new ConflictException('版本清理状态已变化')
      await this.assertNoCleanupReferences(tx, version)
      await tx.documentVersionRetrievalPointer.deleteMany({ where: { documentVersionId: version.id } })
      await tx.documentEmbeddingVector.deleteMany({ where: { documentVersionId: version.id } })
      await tx.documentEmbeddingGeneration.deleteMany({ where: { documentVersionId: version.id } })
      await tx.documentSectionVersion.deleteMany({ where: { documentVersionId: version.id } })
      await tx.documentOutlineVersion.deleteMany({ where: { documentVersionId: version.id } })
      await tx.documentVersionChunk.deleteMany({ where: { documentVersionId: version.id } })
      await tx.documentVersionBlock.deleteMany({ where: { documentVersionId: version.id } })
      await tx.documentVersionContent.deleteMany({ where: { documentVersionId: version.id } })
      await tx.documentVersionSource.deleteMany({ where: { documentVersionId: version.id } })
      await tx.knowledgeDocumentVersion.delete({ where: { id: version.id } })
      await tx.documentVersionCleanupAudit.update({ where: { cleanupRef: prepared.cleanupRef }, data: { status: 'completed', completedAt: new Date() } })
    })
    return { cleanupRef: prepared.cleanupRef }
  }

  private assertBeginInput(input: BeginDocumentVersionInput) {
    if (!Number.isInteger(input.documentId) || input.documentId < 1 || !input.idempotencyKey) throw new ConflictException('版本输入不合法')
    if (!/^[a-f0-9]{64}$/.test(input.source.sha256) || !/^[a-f0-9]{64}$/.test(input.policyFingerprint) || !Number.isInteger(input.source.sizeBytes) || input.source.sizeBytes < 0) throw new ConflictException('不可变 source 或策略快照不合法')
    if ((input.retrievalMode === 'vector') !== Boolean(input.retrievalModelAlias && Number.isInteger(input.retrievalDimension) && input.retrievalDimension! > 0)) throw new ConflictException('检索策略快照不合法')
  }

  private async requireBuildingAttempt(tx: any, versionRef: string, attemptToken: string, expectedStateVersion: number) {
    const version = await tx.knowledgeDocumentVersion.findUnique({ where: { versionRef } })
    if (!version) throw new NotFoundException('文档版本不存在')
    if (version.status !== 'building' || version.stateVersion !== expectedStateVersion || version.attemptTokenHash !== sha256(attemptToken)) throw new ConflictException('版本 worker attempt 已过期或状态已变化')
    return version
  }

  private assertArtifactInput(versionRef: string, kind: string, manifest: Record<string, unknown>, contents: Array<any>, blocks: Array<any>, chunks: Array<any>, outlines: Array<any>, sections: Array<any>) {
    if (!manifest || contents.length === 0 || blocks.length === 0 || chunks.length === 0 || (kind === 'textbook' && (outlines.length === 0 || sections.length === 0)) || (kind === 'generic' && (manifest.outline !== 'not_applicable' || manifest.section !== 'not_applicable')) || !this.hasStableArtifactRows(versionRef, contents, blocks, chunks, outlines, sections)) throw new ConflictException('版本私有产物 manifest 不合法')
  }

  private hasStableArtifactRows(versionRef: string, contents: Array<any>, blocks: Array<any>, chunks: Array<any>, outlines: Array<any>, sections: Array<any>) {
    const hash = (value: unknown) => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)
    return contents.every(row => row.contentRef === `document-content-version:${versionRef}:${row.sortOrder}` && Number.isInteger(row.sortOrder) && row.sortOrder >= 0 && hash(row.contentHash))
      && blocks.every(row => row.blockRef === `document-block-version:${versionRef}:${row.blockIndex}` && Number.isInteger(row.blockIndex) && row.blockIndex >= 0 && hash(row.contentHash) && ['PASS', 'WARNING', 'FAILED'].includes(row.qualityLevel))
      && chunks.every(row => row.chunkRef === `document-chunk-version:${versionRef}:${row.chunkIndex}` && Number.isInteger(row.chunkIndex) && row.chunkIndex >= 0 && hash(row.contentHash))
      && outlines.every(row => row.outlineRef === `document-outline-version:${versionRef}:${row.chapterNo}` && Number.isInteger(row.chapterNo) && row.chapterNo >= 1 && hash(row.contentHash))
      && sections.every(row => {
        const outlineRef = row.outlineRef ?? row.outlineVersion?.outlineRef
        return typeof outlineRef === 'string' && row.sectionRef === `document-section-version:${outlineRef}:${row.sectionNo}` && outlineRef.startsWith(`document-outline-version:${versionRef}:`) && typeof row.sectionNo === 'string' && row.sectionNo.length > 0 && hash(row.contentHash)
      })
  }

  private structureContentHash(contents: Array<any>, blocks: Array<any>, chunks: Array<any>, outlines: Array<any>, sections: Array<any>) {
    const by = (rows: Array<any>, index: string, ref: string) => rows.slice().sort((left, right) => left[index] - right[index] || String(left[ref]).localeCompare(String(right[ref]))).map(row => ({ ref: row[ref], hash: row.contentHash }))
    return sha256(stableJson({ contents: by(contents, 'sortOrder', 'contentRef'), blocks: by(blocks, 'blockIndex', 'blockRef'), chunks: by(chunks, 'chunkIndex', 'chunkRef'), outlines: by(outlines, 'chapterNo', 'outlineRef'), sections: by(sections, 'sortOrder', 'sectionRef') }))
  }

  private isCompleteManifest(kind: string, manifest: unknown, counts: { contents: number; blocks: number; chunks: number; outlines: number; sections: number }) {
    const value = manifest as Record<string, unknown> | null
    if (!value || value.contents !== counts.contents || value.blocks !== counts.blocks || value.chunks !== counts.chunks) return false
    return kind === 'textbook'
      ? value.outlines === counts.outlines && value.sections === counts.sections && counts.outlines > 0 && counts.sections > 0
      : value.outline === 'not_applicable' && value.section === 'not_applicable' && counts.outlines === 0 && counts.sections === 0
  }

  private retrievalInputHash(chunks: Array<{ chunkIndex: number; contentHash: string }>) {
    return sha256(stableJson(chunks.slice().sort((left, right) => left.chunkIndex - right.chunkIndex).map(chunk => ({ chunkIndex: chunk.chunkIndex, contentHash: chunk.contentHash }))))
  }

  private async assertNoCleanupReferences(tx: any, version: { id: number }) {
    const [backfillItems, retrievalPointers, currentRoots] = await Promise.all([
      tx.documentVersionBackfillAuditItem.count({ where: { documentVersionId: version.id } }),
      tx.documentVersionRetrievalPointer.count({ where: { documentVersionId: version.id } }),
      tx.knowledgeDocument.count({ where: { currentReadyVersionId: version.id } }),
    ])
    if (backfillItems > 0 || retrievalPointers > 0 || currentRoots > 0) throw new ConflictException('版本仍被 audit/retry/binding/current 引用，不能清理')
  }
}
