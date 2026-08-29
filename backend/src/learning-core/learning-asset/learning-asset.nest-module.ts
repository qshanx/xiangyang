import { Injectable, Module, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import { LearningAssetCleanupWorker } from './learning-asset-cleanup-worker'
import { LearningAssetOwner } from './learning-asset-owner'
import { PrivateLearningAssetBlobStore, PrivateLearningAssetIngress } from './private-learning-asset-blob-store'
import { PrismaLearningAssetStore } from './prisma-learning-asset-store'

export const LEARNING_ASSET_OWNER = Symbol('LEARNING_ASSET_OWNER')
/** Private PaperAssessment/OCR composition token; never export it from root public/v1. */
export const PAPER_INTAKE_ASSET_OWNER = Symbol('PAPER_INTAKE_ASSET_OWNER')
const requiredRoot = (name: 'LEARNING_ASSET_STORAGE_ROOT' | 'LEARNING_ASSET_INGRESS_ROOT') => {
  const root = process.env[name]
  if (!root) throw new Error(`${name}_required`)
  return root
}

@Injectable()
class LearningAssetLifecycle implements OnApplicationBootstrap, OnApplicationShutdown {
  private timer?: NodeJS.Timeout; private draining?: Promise<unknown>
  constructor(private readonly ingress: PrivateLearningAssetIngress, private readonly blobs: PrivateLearningAssetBlobStore, private readonly owner: LearningAssetOwner, private readonly worker: LearningAssetCleanupWorker) {}
  async onApplicationBootstrap() {
    if (this.timer) return
    await this.blobs.initialize(); await this.ingress.initialize(); await this.owner.reconcile()
    await this.drain(); this.timer = setInterval(() => void this.drain(), 30_000); this.timer.unref()
  }
  private async drain() { if (!this.draining) this.draining = this.worker.drain().finally(() => { this.draining = undefined }); return this.draining }
  async onApplicationShutdown() { if (this.timer) clearInterval(this.timer); this.timer = undefined; await Promise.race([this.draining || Promise.resolve(), new Promise(resolve => setTimeout(resolve, 5000))]) }
}

@Module({
  providers: [
    { provide: PrismaLearningAssetStore, useFactory: (prisma: PrismaClient) => new PrismaLearningAssetStore(prisma), inject: ['PRISMA'] },
    { provide: PrivateLearningAssetBlobStore, useFactory: () => new PrivateLearningAssetBlobStore(requiredRoot('LEARNING_ASSET_STORAGE_ROOT')) },
    { provide: PrivateLearningAssetIngress, useFactory: () => new PrivateLearningAssetIngress(requiredRoot('LEARNING_ASSET_INGRESS_ROOT'), requiredRoot('LEARNING_ASSET_STORAGE_ROOT')) },
    { provide: LearningAssetOwner, useFactory: (store: PrismaLearningAssetStore, blobs: PrivateLearningAssetBlobStore, ingress: PrivateLearningAssetIngress) => new LearningAssetOwner(store, blobs, ingress), inject: [PrismaLearningAssetStore, PrivateLearningAssetBlobStore, PrivateLearningAssetIngress] },
    { provide: LEARNING_ASSET_OWNER, useExisting: LearningAssetOwner },
    { provide: PAPER_INTAKE_ASSET_OWNER, useExisting: LearningAssetOwner },
    { provide: LearningAssetCleanupWorker, useFactory: (store: PrismaLearningAssetStore, blobs: PrivateLearningAssetBlobStore) => new LearningAssetCleanupWorker(store, blobs), inject: [PrismaLearningAssetStore, PrivateLearningAssetBlobStore] },
    LearningAssetLifecycle,
  ],
  // The ingress is still module-private: only trusted backend composition may inject it.
  exports: [LearningAssetOwner, LEARNING_ASSET_OWNER, PAPER_INTAKE_ASSET_OWNER, PrivateLearningAssetIngress],
})
export class LearningAssetNestModule {}
