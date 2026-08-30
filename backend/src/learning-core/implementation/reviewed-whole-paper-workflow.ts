import { createHash } from 'node:crypto'
import type { PaperIntakeAssetOwner } from '../learning-asset/paper-intake-asset-owner'
import type { PrivateLearningAssetIngress } from '../learning-asset/private-learning-asset-blob-store'
import type { ReviewedWholePaperOcrPort } from './reviewed-whole-paper-ocr-port'
import { normalizeReviewedWholePaperOcrPages } from './reviewed-whole-paper-ocr-port'
import type { ReviewedWholePaperHandler, ReviewedWholePaperTeacherActor } from './reviewed-whole-paper-handler'
import type { ReviewedWholePaperIntake } from './reviewed-whole-paper-intake'

type Context = { idempotencyKey: string, requestId: string, correlationId: string, occurredAt: string }

/** Private orchestration owner: it is the only place that joins teacher scope, asset, OCR and attempt state. */
export class ReviewedWholePaperWorkflow {
  constructor(
    private readonly intake: ReviewedWholePaperIntake,
    private readonly attempts: ReviewedWholePaperHandler,
    private readonly assets: Pick<PaperIntakeAssetOwner, 'stageReviewedWholePaperIntake' | 'claimReviewedWholePaperIntakeForOcr' | 'revokeReviewedWholePaperIntake'>,
    private readonly ingress: Pick<PrivateLearningAssetIngress, 'receive' | 'discard'>,
    private readonly ocr: ReviewedWholePaperOcrPort,
  ) {}

  async prepare(input: {
    actor: ReviewedWholePaperTeacherActor
    learnerRef: string
    classRef: string
    courseRef: string
    bindingRef: string
    filePath: string
    fileName: string
    mimeType: string
    contentHash: string
    context: Context
  }) {
    // Scope is proved before bytes move out of the multipart ingress directory.
    const scope = await this.intake.resolveUploadScope(input)
    let transferred = false
    let attemptRef = `reviewed-whole-paper:${stableUuid(`${input.actor.actorId}:${input.learnerRef}:${input.context.idempotencyKey}`)}`
    try {
      const ingressRef = await this.ingress.receive(input.filePath)
      transferred = true
      const staged = await this.assets.stageReviewedWholePaperIntake({
        actor: input.actor, learnerRef: scope.learnerRef, idempotencyKey: input.context.idempotencyKey,
        displayName: input.fileName, declaredMimeType: input.mimeType, ingressRef,
      })
      const admitted = await this.intake.admit({
        actor: input.actor, attemptRef, learnerRef: scope.learnerRef, classRef: scope.classRef, courseRef: scope.courseRef,
        lessonRef: scope.lessonRef, bindingRef: scope.bindingRef, assetRef: staged.assetRef, assetContentHash: input.contentHash, context: input.context,
      })
      attemptRef = admitted.attemptRef
      const recognizing = await this.attempts.beginRecognition({ actor: input.actor, attemptRef, expectedAttemptVersion: 1 })
      const capability = await this.assets.claimReviewedWholePaperIntakeForOcr({
        actor: input.actor, learnerRef: scope.learnerRef, attemptRef, assetRef: staged.assetRef, expectedContentHash: input.contentHash, context: input.context,
      })
      const recognized = await this.ocr.recognize({ capability })
      const pages = normalizeReviewedWholePaperOcrPages(recognized)
      if (!pages) return this.attempts.failRecognition({ actor: input.actor, attemptRef, expectedAttemptVersion: recognizing.attemptVersion, ocrGeneration: recognizing.ocrGeneration })
      return (await this.attempts.completeRecognition({
        actor: input.actor, attemptRef, expectedAttemptVersion: recognizing.attemptVersion, ocrGeneration: recognizing.ocrGeneration, pages,
      })).attempt
    } finally {
      if (!transferred) await this.ingress.discard(input.filePath).catch(() => undefined)
      // The asset is single-use: a completed or failed OCR result remains only as immutable page blocks/attempt audit.
      if (transferred) await this.assets.revokeReviewedWholePaperIntake({
        actor: input.actor, learnerRef: scope.learnerRef, attemptRef, reason: 'reviewed_whole_paper_ocr_finished', context: input.context,
      }).catch(() => undefined)
    }
  }
}

function stableUuid(value: string) {
  const hash = createHash('sha256').update(value).digest('hex')
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-8${hash.slice(17, 20)}-${hash.slice(20, 32)}`
}
