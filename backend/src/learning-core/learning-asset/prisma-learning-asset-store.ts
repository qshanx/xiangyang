import { createHash, randomUUID } from 'node:crypto'
export type LearningAssetTransaction = any

export class PrismaLearningAssetStore {
  constructor(private readonly prisma: any) {}
  transaction<T>(work: (tx: LearningAssetTransaction) => Promise<T>) { return this.prisma.$transaction(work) }
  async requireStudent(tx: any, ownerId: number) {
    const user = await tx.user.findUnique({ where: { id: ownerId }, include: { roles: { include: { role: true } } } })
    if (!user || user.status !== 1 || !user.roles.some((entry: any) => entry.role?.name === 'student')) throw new Error('learning_asset_forbidden')
  }
  receipt(tx: any, ownerId: number, idempotencyKey: string) { return tx.learningAssetStageReceipt.findUnique({ where: { ownerId_idempotencyKey: { ownerId, idempotencyKey } }, include: { asset: true } }) }
  authorizationHash(ownerId: number, targetKind: string, targetKey: string, reason: string) { return createHash('sha256').update(`${ownerId}\u0000${targetKind}\u0000${targetKey}\u0000${reason}`).digest('hex') }
  createCleanupIntent(tx: any, input: { ownerId: number, targetKind: 'asset_final' | 'receipt_staging' | 'quarantine', targetKey: string, assetId?: number, receiptId?: number, reason: string, notBefore: Date }) {
    return tx.learningAssetCleanupIntent.create({ data: { intentRef: randomUUID(), ownerId: input.ownerId, targetKind: input.targetKind, targetKey: input.targetKey, assetId: input.assetId, receiptId: input.receiptId, reason: input.reason, notBefore: input.notBefore, authorizationHash: this.authorizationHash(input.ownerId, input.targetKind, input.targetKey, input.reason), status: 'pending', availableAt: input.notBefore } })
  }
  async claimDue(now: Date, leaseUntil: Date, take = 20) {
    return this.transaction(async tx => {
      const rows = await tx.$queryRawUnsafe(`SELECT id FROM learning_asset_cleanup_intents WHERE (status = 'pending' AND available_at <= $1) OR (status = 'leased' AND lease_until < $1) ORDER BY id FOR UPDATE SKIP LOCKED LIMIT $2`, now, take)
      const claimed: any[] = []
      for (const row of rows as any[]) {
        const updated = await tx.learningAssetCleanupIntent.updateMany({ where: { id: row.id, OR: [{ status: 'pending', availableAt: { lte: now } }, { status: 'leased', leaseUntil: { lt: now } }] }, data: { status: 'leased', leaseUntil, attempts: { increment: 1 } } })
        if (updated.count) claimed.push(await tx.learningAssetCleanupIntent.findUnique({ where: { id: row.id } }))
      }
      return claimed
    })
  }
  async authorizeClaim(id: number, now: Date) {
    return this.transaction(async tx => tx.learningAssetCleanupIntent.findUnique({ where: { id }, include: { asset: true, receipt: true } }))
  }
  async completeIntent(id: number, now: Date) {
    return this.transaction(async tx => {
      const intent = await tx.learningAssetCleanupIntent.findUnique({ where: { id } })
      if (!intent || intent.status !== 'leased' || !intent.leaseUntil || intent.leaseUntil < now) throw new Error('cleanup_lease_lost')
      await tx.learningAssetCleanupIntent.update({ where: { id }, data: { status: 'completed', completedAt: now, leaseUntil: null } })
      if (intent.targetKind === 'asset_final' && intent.assetId) await tx.learningAsset.updateMany({ where: { id: intent.assetId, ownerId: intent.ownerId, status: 'delete_pending' }, data: { status: 'deleted', deletedAt: now } })
    })
  }
  async retryIntent(id: number, availableAt: Date, failureCode: string) { return this.prisma.learningAssetCleanupIntent.updateMany({ where: { id, status: 'leased' }, data: { status: 'pending', availableAt, leaseUntil: null, failureCode } }) }
}
