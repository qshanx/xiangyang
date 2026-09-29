import { createHash, randomUUID } from 'node:crypto'
import type { Prisma } from '@prisma/client'
import type { PrivateLearningAssetIngressRef } from './private-learning-asset-blob-store'
import { PrivateLearningAssetBlobStore, PrivateLearningAssetIngress } from './private-learning-asset-blob-store'
import { PrismaLearningAssetStore } from './prisma-learning-asset-store'
import type { PaperIntakeAssetOwner } from './paper-intake-asset-owner'

const scopeMarker = Symbol('learning-asset-private-scope')
export type TrustedStudentActor = { role: 'student', actorId: string }
export type TrustedTeacherActor = { role: 'teacher', actorId: string }
export type LearningAssetPrivateTransactionScope = { readonly [scopeMarker]: true }
type Scope = LearningAssetPrivateTransactionScope & { tx: Prisma.TransactionClient, closed: boolean }
export type AssetReceipt = { assetRef: string, expiresAt: string, replayed: boolean }
export type TrustedAssetDescriptor = { assetRef: string, displayName: string, detectedMime: string, sizeBytes: number, sha256: string }
export type UsageRevocationCapability = { readonly token: symbol }
export type PaperIntakeOcrCapability = { readonly token: symbol }
/** Opaque, single-read capability for a reviewed whole-paper OCR adapter. */
export type ReviewedWholePaperOcrCapability = { readonly token: symbol }
export type ReviewedWholePaperIntakeAdmission = { assetRef: string, replayed: boolean }
export type ReviewedWholePaperIntakeCommandContext = { requestId: string, correlationId: string, occurredAt: string }

/** #49B's only private participant seam; it cannot open a nested Prisma transaction. */
export interface TutorConversationTransactionParticipant {
  lockAndCasActive(scope: LearningAssetPrivateTransactionScope, request: { actorRef: string, conversationRef: string, expectedSessionKbIds?: string | null }): Promise<unknown>
  deleteClaimedConversations(scope: LearningAssetPrivateTransactionScope, claim: unknown): Promise<void>
}

const parseOwner = (actor: TrustedStudentActor) => {
  if (actor?.role !== 'student' || !/^student:[1-9]\d*$/.test(actor.actorId)) throw new Error('learning_asset_forbidden')
  const ownerId = Number(actor.actorId.slice(8)); if (!Number.isSafeInteger(ownerId)) throw new Error('learning_asset_forbidden'); return ownerId
}
const parseTeacher = (actor: TrustedTeacherActor) => {
  if (actor?.role !== 'teacher' || !/^teacher:[1-9]\d*$/.test(actor.actorId)) throw new Error('learning_asset_forbidden')
  return actor.actorId
}
const fingerprint = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex')
const retention = (now: Date, days: number) => new Date(now.getTime() + days * 86400_000)

/** Internal owner: scopes, keys, paths, rows and cleanup authority never cross this Module boundary. */
export class LearningAssetOwner implements PaperIntakeAssetOwner {
  private readonly capabilities = new WeakMap<object, { scope: Scope, ownerId: number, usageRefs: string[], reason: string }>()
  private readonly paperReadCapabilities = new WeakMap<object, { ownerId: number, assetRef: string, usageRef: string }>()
  private readonly reviewedWholePaperReadCapabilities = new WeakMap<object, {
    teacherRef: string, ownerId: number, assetRef: string, expectedContentHash: string, usageRef: string
  }>()
  constructor(private readonly store: PrismaLearningAssetStore, private readonly blobs: PrivateLearningAssetBlobStore, private readonly ingress: PrivateLearningAssetIngress, private readonly now: () => Date = () => new Date()) {}

  async withOwnerTransaction<T>(callback: (scope: LearningAssetPrivateTransactionScope) => Promise<T>): Promise<T> {
    return this.withScopedTransaction(callback)
  }
  private async withScopedTransaction<T>(callback: (scope: Scope) => Promise<T>): Promise<T> {
    return this.store.transaction(async (tx: Prisma.TransactionClient) => {
      const scope = { [scopeMarker]: true, tx, closed: false } as Scope
      try { return await callback(scope) } finally { scope.closed = true }
    })
  }
  private scope(value: LearningAssetPrivateTransactionScope): Scope { const scope = value as Scope; if (!scope?.[scopeMarker] || scope.closed) throw new Error('learning_asset_scope_invalid'); return scope }

  async stage(scopeValue: LearningAssetPrivateTransactionScope, input: { actor: TrustedStudentActor, idempotencyKey: string, displayName: string, declaredMimeType: string, ingressRef: PrivateLearningAssetIngressRef, purpose?: 'tutor_attachment' | 'paper_intake' }): Promise<AssetReceipt> {
    const scope = this.scope(scopeValue); const ownerId = parseOwner(input.actor)
    return this.stageForOwner(scope, ownerId, input)
  }

  private async stageForOwner(scope: Scope, ownerId: number, input: { idempotencyKey: string, displayName: string, declaredMimeType: string, ingressRef: PrivateLearningAssetIngressRef, purpose?: 'tutor_attachment' | 'paper_intake' }): Promise<AssetReceipt> {
    if (!input.idempotencyKey || input.idempotencyKey.length > 100 || !input.displayName || input.displayName.length > 500) throw new Error('learning_asset_invalid_command')
    await this.store.requireStudent(scope.tx, ownerId)
    const purpose = input.purpose || 'tutor_attachment'
    const stagingKey = await this.ingress.keyFor(input.ingressRef); const inspected = await this.blobs.inspect(stagingKey, input.declaredMimeType)
    const commandFingerprint = fingerprint({ displayName: input.displayName, declaredMimeType: input.declaredMimeType, purpose, sha256: inspected.sha256, sizeBytes: inspected.sizeBytes })
    let receipt = await this.store.receipt(scope.tx, ownerId, input.idempotencyKey)
    if (receipt?.phase === 'committed' && receipt.asset) {
      if (receipt.asset.purpose !== purpose) throw new Error('idempotency_conflict')
      if (receipt.fingerprint !== commandFingerprint) throw new Error('idempotency_conflict')
      return { assetRef: receipt.asset.publicRef, expiresAt: receipt.asset.expiresAt.toISOString(), replayed: true }
    }
    if (receipt) {
      if (receipt.fingerprint !== commandFingerprint) throw new Error('idempotency_conflict')
      if (receipt.stagingKey !== stagingKey) throw new Error('learning_asset_invalid_state')
    } else receipt = await scope.tx.learningAssetStageReceipt.create({ data: { ownerId, idempotencyKey: input.idempotencyKey, fingerprint: commandFingerprint, phase: 'receiving', stagingKey, leaseUntil: retention(this.now(), 1) } })
    let finalKey = receipt.finalKey
    try {
      if (!finalKey) {
        finalKey = await this.blobs.promote(stagingKey)
        receipt = await scope.tx.learningAssetStageReceipt.update({ where: { id: receipt.id }, data: { phase: 'promoted', stagingKey: null, finalKey, leaseUntil: retention(this.now(), 7) } })
      }
      const expiresAt = retention(this.now(), 1)
      const asset = await scope.tx.learningAsset.create({ data: { publicRef: randomUUID(), ownerId, purpose, originalName: input.displayName, detectedType: inspected.type, detectedMime: inspected.mime, sizeBytes: inspected.sizeBytes, sha256: inspected.sha256, privateObjectKey: finalKey, status: 'staged', expiresAt } })
      await scope.tx.learningAssetStageReceipt.update({ where: { id: receipt.id }, data: { phase: 'committed', assetId: asset.id, finalKey, leaseUntil: null } })
      return { assetRef: asset.publicRef, expiresAt: expiresAt.toISOString(), replayed: false }
    } catch (error) {
      // A committed failed receipt plus intent is the only cleanup authority; if the DB transaction itself aborts, reconcile quarantines the orphan.
      if (receipt?.id && finalKey) {
        const quarantineKey = await this.blobs.quarantine(finalKey)
        await scope.tx.learningAssetStageReceipt.update({ where: { id: receipt.id }, data: { phase: 'failed', stagingKey: null, finalKey: null, leaseUntil: null, quarantineKey, failureCode: 'promote_or_commit_failed', retentionUntil: retention(this.now(), 7) } })
        await this.store.createCleanupIntent(scope.tx, { ownerId, targetKind: 'quarantine', targetKey: quarantineKey, receiptId: receipt.id, reason: 'promote_or_commit_failed', notBefore: retention(this.now(), 7) })
      }
      throw error
    }
  }
  /** A private, PaperAssessment-only staging entry point. HTTP can only receive its opaque assetRef. */
  async stagePaperIntake(input: { actor: TrustedStudentActor, idempotencyKey: string, displayName: string, declaredMimeType: string, ingressRef: PrivateLearningAssetIngressRef }): Promise<AssetReceipt> {
    try {
      const receipt = await this.withOwnerTransaction(scope => this.stage(scope, { ...input, purpose: 'paper_intake' }))
      if (receipt.replayed) await this.ingress.discardReceipt(input.ingressRef)
      else await this.ingress.acknowledge(input.ingressRef)
      return receipt
    } catch (error) {
      await this.ingress.discardReceipt(input.ingressRef).catch(() => undefined)
      throw error
    }
  }
  /**
   * The whole-paper owner has already re-proved the teacher's class/learner
   * scope before calling here. LearningAsset still owns ingress inspection,
   * learner-owned identity, receipts and acknowledgement; no file locator
   * crosses this boundary.
   */
  async stageReviewedWholePaperIntake(input: { actor: TrustedTeacherActor, learnerRef: string, idempotencyKey: string, displayName: string, declaredMimeType: string, ingressRef: PrivateLearningAssetIngressRef }): Promise<AssetReceipt> {
    parseTeacher(input.actor)
    const ownerId = parseOwner({ role: 'student', actorId: input.learnerRef })
    try {
      const receipt = await this.withScopedTransaction(scope => this.stageForOwner(scope, ownerId, {
        idempotencyKey: input.idempotencyKey, displayName: input.displayName,
        declaredMimeType: input.declaredMimeType, ingressRef: input.ingressRef, purpose: 'paper_intake',
      }))
      if (receipt.replayed) await this.ingress.discardReceipt(input.ingressRef)
      else await this.ingress.acknowledge(input.ingressRef)
      return receipt
    } catch (error) {
      await this.ingress.discardReceipt(input.ingressRef).catch(() => undefined)
      throw error
    }
  }
  /** Bind the single paper attempt before any OCR consumer can receive bytes. */
  async claimPaperIntakeForOcr(input: { actor: TrustedStudentActor, assetRef: string, attemptRef: string }): Promise<PaperIntakeOcrCapability> {
    const ownerId = parseOwner(input.actor); const usageRef = this.paperUsageRef(input.attemptRef)
    return this.withScopedTransaction(async scope => {
      await this.store.requireStudent(scope.tx, ownerId)
      const asset = await scope.tx.learningAsset.findFirst({ where: { publicRef: input.assetRef, ownerId, purpose: 'paper_intake', status: { in: ['staged', 'claimed'] } } })
      if (!asset || asset.expiresAt <= this.now() || !await this.blobs.exists(asset.privateObjectKey)) throw new Error('learning_asset_not_found')
      const usage = await scope.tx.learningAssetUsage.findFirst({ where: { assetId: asset.id, ownerId } })
      if (asset.status === 'staged') {
        if (usage) throw new Error('learning_asset_invalid_state')
        await this.claimUsage(scope, { actor: input.actor, assetRef: input.assetRef, usageRef })
      } else if (!usage || usage.usageRef !== usageRef || usage.status !== 'active') {
        throw new Error('learning_asset_invalid_state')
      }
      const capability: PaperIntakeOcrCapability = { token: Symbol('paper-intake-ocr') }
      this.paperReadCapabilities.set(capability, { ownerId, assetRef: input.assetRef, usageRef })
      return capability
    })
  }
  /** Capability is single-use and rechecks the active paper usage before bytes enter a trusted OCR adapter. */
  async readPaperIntakeOnce(input: { capability: PaperIntakeOcrCapability }): Promise<{ displayName: string, mimeType: string, bytes: Buffer }> {
    const capability = this.paperReadCapabilities.get(input.capability)
    if (!capability) throw new Error('learning_asset_capability_invalid')
    this.paperReadCapabilities.delete(input.capability)
    return this.withScopedTransaction(async scope => {
      const asset = await scope.tx.learningAsset.findFirst({ where: { publicRef: capability.assetRef, ownerId: capability.ownerId, purpose: 'paper_intake', status: 'claimed' } })
      const usage = asset && await scope.tx.learningAssetUsage.findFirst({ where: { assetId: asset.id, ownerId: capability.ownerId, usageRef: capability.usageRef, status: 'active' } })
      if (!asset || !usage || asset.expiresAt <= this.now()) throw new Error('learning_asset_not_found')
      return { displayName: asset.originalName, mimeType: asset.detectedMime, bytes: await this.blobs.read(asset.privateObjectKey) }
    })
  }
  /** Completion, OCR failure and abandon all use the existing durable revocation/delete-intent path. */
  async revokePaperIntake(input: { actor: TrustedStudentActor, attemptRef: string, reason: string }) {
    return this.withScopedTransaction(async scope => {
      const capability = await this.authorizeUsageRevocation(scope, { actor: input.actor, usageRefs: [this.paperUsageRef(input.attemptRef)], reason: input.reason })
      return this.revokeUsage(scope, { capability })
    })
  }
  /**
   * Reserves a learner-owned paper asset for one reviewed whole-paper attempt.
   * Authorization of teacher/class/content scope belongs to the caller's owner;
   * this owner only proves the asset is live, unchanged, and singly claimed.
   */
  async admitReviewedWholePaperIntake(input: {
    actor: TrustedTeacherActor
    learnerRef: string
    attemptRef: string
    assetRef: string
    expectedContentHash: string
    context: ReviewedWholePaperIntakeCommandContext
  }): Promise<ReviewedWholePaperIntakeAdmission> {
    parseTeacher(input.actor)
    const ownerId = parseOwner({ role: 'student', actorId: input.learnerRef })
    const usageRef = this.reviewedWholePaperUsageRef(input.attemptRef)
    if (!/^[a-f0-9]{64}$/.test(input.expectedContentHash) || !this.trace(input.context)) throw new Error('learning_asset_invalid_command')
    return this.withScopedTransaction(async scope => {
      await scope.tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(hashtext($1))', `reviewed-whole-paper-intake:${usageRef}`)
      const existing = await scope.tx.learningAssetUsage.findFirst({ where: { usageRef } })
      if (existing && existing.ownerId !== ownerId) throw new Error('idempotency_conflict')
      await this.store.requireStudent(scope.tx, ownerId)
      if (existing) {
        if (existing.status !== 'active') throw new Error('learning_asset_invalid_state')
        const asset = await scope.tx.learningAsset.findFirst({ where: { id: existing.assetId, ownerId, purpose: 'paper_intake', status: 'claimed' } })
        if (!asset || asset.expiresAt <= this.now() || !await this.blobs.exists(asset.privateObjectKey)) throw new Error('learning_asset_not_found')
        if (asset.publicRef !== input.assetRef || asset.sha256 !== input.expectedContentHash) throw new Error('idempotency_conflict')
        return { assetRef: asset.publicRef, replayed: true }
      }
      const asset = await scope.tx.learningAsset.findFirst({ where: { publicRef: input.assetRef, ownerId, purpose: 'paper_intake', status: 'staged' } })
      if (!asset || asset.expiresAt <= this.now() || !await this.blobs.exists(asset.privateObjectKey) || asset.sha256 !== input.expectedContentHash) {
        throw new Error('learning_asset_not_found')
      }
      await scope.tx.learningAssetUsage.create({ data: { assetId: asset.id, ownerId, usageRef, status: 'active' } })
      const claimed = await scope.tx.learningAsset.updateMany({ where: { id: asset.id, ownerId, status: 'staged' }, data: { status: 'claimed' } })
      if (claimed.count !== 1) throw new Error('learning_asset_invalid_state')
      return { assetRef: asset.publicRef, replayed: false }
    })
  }
  async revokeReviewedWholePaperIntake(input: {
    actor: TrustedTeacherActor
    learnerRef: string
    attemptRef: string
    reason: string
    context: ReviewedWholePaperIntakeCommandContext
  }) {
    parseTeacher(input.actor)
    if (!this.trace(input.context)) throw new Error('learning_asset_invalid_command')
    const actor = { role: 'student' as const, actorId: input.learnerRef }
    const usageRef = this.reviewedWholePaperUsageRef(input.attemptRef)
    return this.withScopedTransaction(async scope => {
      const capability = await this.authorizeUsageRevocation(scope, { actor, usageRefs: [usageRef], reason: input.reason })
      return this.revokeUsage(scope, { capability })
    })
  }
  /**
   * Binds an already-admitted asset to one trusted teacher/learner/attempt OCR
   * read. It never stages, reclaims, or substitutes an asset during a retry.
   */
  async claimReviewedWholePaperIntakeForOcr(input: {
    actor: TrustedTeacherActor
    learnerRef: string
    attemptRef: string
    assetRef: string
    expectedContentHash: string
    context: ReviewedWholePaperIntakeCommandContext
  }): Promise<ReviewedWholePaperOcrCapability> {
    const teacherRef = parseTeacher(input.actor)
    const ownerId = parseOwner({ role: 'student', actorId: input.learnerRef })
    const usageRef = this.reviewedWholePaperUsageRef(input.attemptRef)
    if (!/^[a-f0-9]{64}$/.test(input.expectedContentHash) || !this.trace(input.context)) throw new Error('learning_asset_invalid_command')
    return this.withScopedTransaction(async scope => {
      await scope.tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(hashtext($1))', `reviewed-whole-paper-intake:${usageRef}`)
      await this.store.requireStudent(scope.tx, ownerId)
      const usage = await scope.tx.learningAssetUsage.findFirst({ where: { usageRef, ownerId, status: 'active' } })
      const asset = usage && await scope.tx.learningAsset.findFirst({
        where: { id: usage.assetId, ownerId, publicRef: input.assetRef, purpose: 'paper_intake', status: 'claimed', sha256: input.expectedContentHash },
      })
      if (!asset || asset.expiresAt <= this.now() || !await this.blobs.exists(asset.privateObjectKey)) throw new Error('learning_asset_not_found')
      const capability: ReviewedWholePaperOcrCapability = { token: Symbol('reviewed-whole-paper-ocr') }
      this.reviewedWholePaperReadCapabilities.set(capability, {
        teacherRef, ownerId, assetRef: input.assetRef, expectedContentHash: input.expectedContentHash, usageRef,
      })
      return capability
    })
  }
  /** Only a trusted OCR adapter receives bytes; the capability is consumed before every read. */
  async readReviewedWholePaperIntakeOnce(input: {
    capability: ReviewedWholePaperOcrCapability
  }): Promise<{ displayName: string, mimeType: string, bytes: Buffer }> {
    const capability = this.reviewedWholePaperReadCapabilities.get(input.capability)
    if (!capability) throw new Error('learning_asset_capability_invalid')
    this.reviewedWholePaperReadCapabilities.delete(input.capability)
    return this.withScopedTransaction(async scope => {
      const asset = await scope.tx.learningAsset.findFirst({
        where: {
          publicRef: capability.assetRef, ownerId: capability.ownerId, purpose: 'paper_intake', status: 'claimed',
          sha256: capability.expectedContentHash,
        },
      })
      const usage = asset && await scope.tx.learningAssetUsage.findFirst({
        where: { assetId: asset.id, ownerId: capability.ownerId, usageRef: capability.usageRef, status: 'active' },
      })
      if (!asset || !usage || asset.expiresAt <= this.now() || !await this.blobs.exists(asset.privateObjectKey)) throw new Error('learning_asset_not_found')
      return { displayName: asset.originalName, mimeType: asset.detectedMime, bytes: await this.blobs.read(asset.privateObjectKey) }
    })
  }
  async readStaged(scopeValue: LearningAssetPrivateTransactionScope, input: { actor: TrustedStudentActor, assetRef: string }): Promise<TrustedAssetDescriptor> {
    const scope = this.scope(scopeValue); const ownerId = parseOwner(input.actor); await this.store.requireStudent(scope.tx, ownerId)
    const asset = await scope.tx.learningAsset.findFirst({ where: { publicRef: input.assetRef, ownerId, status: { in: ['staged', 'claimed'] } } })
    if (!asset || asset.expiresAt <= this.now() || !await this.blobs.exists(asset.privateObjectKey)) throw new Error('learning_asset_not_found')
    return { assetRef: asset.publicRef, displayName: asset.originalName, detectedMime: asset.detectedMime, sizeBytes: asset.sizeBytes, sha256: asset.sha256 }
  }
  /** Narrow report-image read: owner and liveness are checked again before any private bytes leave this owner. */
  async readReportImage(scopeValue: LearningAssetPrivateTransactionScope, input: { actor: TrustedStudentActor, assetRef: string }): Promise<{ assetRef: string; mimeType: string; bytes: Buffer }> {
    const scope = this.scope(scopeValue); const ownerId = parseOwner(input.actor)
    await this.store.requireStudent(scope.tx, ownerId)
    const asset = await scope.tx.learningAsset.findFirst({ where: { publicRef: input.assetRef, ownerId, status: { in: ['staged', 'claimed'] } } })
    if (!asset || asset.expiresAt <= this.now() || !await this.blobs.exists(asset.privateObjectKey)) throw new Error('learning_asset_not_found')
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(asset.detectedMime)) throw new Error('learning_asset_unsupported_content')
    const bytes = await this.blobs.read(asset.privateObjectKey)
    if (bytes.length !== asset.sizeBytes || createHash('sha256').update(bytes).digest('hex') !== asset.sha256) throw new Error('learning_asset_integrity_failed')
    return { assetRef: asset.publicRef, mimeType: asset.detectedMime, bytes }
  }

  async claimUsage(scopeValue: LearningAssetPrivateTransactionScope, input: { actor: TrustedStudentActor, assetRef: string, usageRef: string }) {
    const scope = this.scope(scopeValue); const ownerId = parseOwner(input.actor); await this.store.requireStudent(scope.tx, ownerId)
    const asset = await scope.tx.learningAsset.findFirst({ where: { publicRef: input.assetRef, ownerId, status: 'staged' } }); if (!asset || !input.usageRef) throw new Error('learning_asset_invalid_state')
    await scope.tx.learningAssetUsage.create({ data: { assetId: asset.id, ownerId, usageRef: input.usageRef, status: 'active' } }); await scope.tx.learningAsset.update({ where: { id: asset.id }, data: { status: 'claimed' } })
  }
  async authorizeUsageRevocation(scopeValue: LearningAssetPrivateTransactionScope, input: { actor: TrustedStudentActor, usageRefs: string[], reason: string }): Promise<UsageRevocationCapability> {
    const scope = this.scope(scopeValue); const ownerId = parseOwner(input.actor); await this.store.requireStudent(scope.tx, ownerId); const usageRefs = [...input.usageRefs].sort()
    if (!input.reason || !usageRefs.length || new Set(usageRefs).size !== usageRefs.length) throw new Error('learning_asset_invalid_state')
    const usages = await scope.tx.learningAssetUsage.findMany({ where: { ownerId, usageRef: { in: usageRefs }, status: 'active' }, include: { asset: true } })
    if (usages.length !== usageRefs.length || usages.some(usage => usage.asset.ownerId !== ownerId)) throw new Error('learning_asset_forbidden')
    const capability: UsageRevocationCapability = { token: Symbol('usage-revocation') }; this.capabilities.set(capability, { scope, ownerId, usageRefs, reason: input.reason }); return capability
  }
  async revokeUsage(scopeValue: LearningAssetPrivateTransactionScope, input: { capability: UsageRevocationCapability }): Promise<unknown[]> {
    const scope = this.scope(scopeValue); const cap = this.capabilities.get(input.capability); if (!cap || cap.scope !== scope) throw new Error('learning_asset_capability_invalid'); this.capabilities.delete(input.capability)
    const usages = await scope.tx.learningAssetUsage.findMany({ where: { ownerId: cap.ownerId, usageRef: { in: cap.usageRefs }, status: 'active' }, include: { asset: true } }); if (usages.length !== cap.usageRefs.length) throw new Error('learning_asset_invalid_state')
    const intents: unknown[] = []; for (const usage of usages) { await scope.tx.learningAssetUsage.update({ where: { id: usage.id }, data: { status: 'revoked', revokedAt: this.now(), revokeReason: cap.reason } }); await scope.tx.learningAsset.update({ where: { id: usage.assetId }, data: { status: 'delete_pending' } }); intents.push(await this.store.createCleanupIntent(scope.tx, { ownerId: cap.ownerId, targetKind: 'asset_final', targetKey: usage.asset.privateObjectKey, assetId: usage.assetId, reason: cap.reason, notBefore: this.now() })) }
    return intents
  }
  async reconcile(now = this.now()) {
    return this.store.transaction(async (tx: Prisma.TransactionClient) => {
      const receipts = await tx.learningAssetStageReceipt.findMany({ where: { OR: [{ phase: { in: ['receiving', 'failed'] }, leaseUntil: { lte: now } }, { phase: 'promoted' }] } })
      for (const receipt of receipts) {
        let key = receipt.phase === 'promoted' ? receipt.finalKey : receipt.stagingKey
        // A crash between rename and the promoted receipt update leaves a receiving row;
        // its random ingress key determines exactly one recoverable final key.
        if (receipt.phase === 'receiving' && key && !await this.blobs.exists(key)) {
          const promotedKey = this.blobs.finalKeyFor(key)
          if (await this.blobs.exists(promotedKey)) key = promotedKey
        }
        if (!key || !await this.blobs.exists(key)) continue
        const quarantineKey = await this.blobs.quarantine(key)
        await tx.learningAssetStageReceipt.update({ where: { id: receipt.id }, data: { phase: 'failed', stagingKey: null, finalKey: null, leaseUntil: null, quarantineKey, retentionUntil: retention(now, receipt.phase === 'receiving' ? 1 : 7), failureCode: 'reconciled' } })
        await this.store.createCleanupIntent(tx, { ownerId: receipt.ownerId, targetKind: 'quarantine', targetKey: quarantineKey, receiptId: receipt.id, reason: 'reconciled', notBefore: retention(now, receipt.phase === 'receiving' ? 1 : 7) })
      }
      const assets = await tx.learningAsset.findMany({ where: { status: 'staged', expiresAt: { lte: now } } })
      for (const asset of assets) { await tx.learningAsset.update({ where: { id: asset.id }, data: { status: 'delete_pending' } }); await this.store.createCleanupIntent(tx, { ownerId: asset.ownerId, targetKind: 'asset_final', targetKey: asset.privateObjectKey, assetId: asset.id, reason: 'staged_expired', notBefore: now }) }
    })
  }
  private paperUsageRef(attemptRef: string) {
    if (!/^paper-assessment:[1-9]\d*$/.test(attemptRef)) throw new Error('learning_asset_invalid_command')
    return attemptRef
  }
  private reviewedWholePaperUsageRef(attemptRef: string) {
    if (!/^reviewed-whole-paper:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(attemptRef)) throw new Error('learning_asset_invalid_command')
    return attemptRef
  }
  private trace(value: ReviewedWholePaperIntakeCommandContext) {
    return !!value && typeof value.requestId === 'string' && value.requestId.length > 0 && value.requestId.length <= 160
      && typeof value.correlationId === 'string' && value.correlationId.length > 0 && value.correlationId.length <= 160
      && typeof value.occurredAt === 'string' && Number.isFinite(Date.parse(value.occurredAt))
      && new Date(value.occurredAt).toISOString() === value.occurredAt
  }
}
