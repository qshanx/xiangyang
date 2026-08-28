import { PrivateLearningAssetBlobStore } from './private-learning-asset-blob-store'
import { PrismaLearningAssetStore } from './prisma-learning-asset-store'

export class LearningAssetCleanupWorker {
  private draining?: Promise<number>
  constructor(private readonly store: PrismaLearningAssetStore, private readonly blobs: PrivateLearningAssetBlobStore, private readonly now: () => Date = () => new Date()) {}
  drain(limit = 20) {
    if (!this.draining) this.draining = this.doDrain(limit).finally(() => { this.draining = undefined })
    return this.draining
  }
  private async doDrain(limit: number) {
    const now = this.now(); const claimed = await this.store.claimDue(now, new Date(now.getTime() + 60_000), limit)
    for (const row of claimed) {
      try {
        const intent = await this.store.authorizeClaim(row.id, now)
        if (!intent || intent.status !== 'leased' || !intent.leaseUntil || intent.leaseUntil < now || intent.authorizationHash !== this.store.authorizationHash(intent.ownerId, intent.targetKind, intent.targetKey, intent.reason) || intent.notBefore > now) throw new Error('cleanup_authorization_invalid')
        const target = intent.targetKind === 'asset_final' ? intent.asset : intent.receipt
        const targetKey = intent.targetKind === 'asset_final' ? target?.privateObjectKey : intent.targetKind === 'receipt_staging' ? target?.stagingKey : target?.quarantineKey
        if (!target || targetKey !== intent.targetKey || (intent.targetKind === 'asset_final' && target.status !== 'delete_pending')) throw new Error('cleanup_target_invalid')
        await this.blobs.remove(intent.targetKey)
        await this.store.completeIntent(intent.id, now)
      } catch (error) {
        const retryAt = new Date(now.getTime() + 1000 * Math.min(300, 2 ** Math.min(8, Number(row.attempts) || 1)))
        await this.store.retryIntent(row.id, retryAt, error instanceof Error ? error.message.slice(0, 1000) : 'cleanup_failed')
      }
    }
    return claimed.length
  }
}
