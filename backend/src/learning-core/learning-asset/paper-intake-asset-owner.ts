import type { PrivateLearningAssetIngressRef } from './private-learning-asset-blob-store'
import type {
  AssetReceipt,
  PaperIntakeOcrCapability,
  ReviewedWholePaperIntakeAdmission,
  ReviewedWholePaperIntakeCommandContext,
  ReviewedWholePaperOcrCapability,
  TrustedStudentActor,
  TrustedTeacherActor,
} from './learning-asset-owner'

/**
 * Private composition port for PaperAssessment and its OCR adapter.  It is not
 * part of root public/v1, role HTTP, or a client DTO.
 */
export interface PaperIntakeAssetOwner {
  stagePaperIntake(input: {
    actor: TrustedStudentActor
    idempotencyKey: string
    displayName: string
    declaredMimeType: string
    ingressRef: PrivateLearningAssetIngressRef
  }): Promise<AssetReceipt>
  /** Trusted whole-paper composition stages bytes as the selected learner's private paper asset. */
  stageReviewedWholePaperIntake(input: {
    actor: TrustedTeacherActor
    learnerRef: string
    idempotencyKey: string
    displayName: string
    declaredMimeType: string
    ingressRef: PrivateLearningAssetIngressRef
  }): Promise<AssetReceipt>
  claimPaperIntakeForOcr(input: {
    actor: TrustedStudentActor
    assetRef: string
    attemptRef: string
  }): Promise<PaperIntakeOcrCapability>
  readPaperIntakeOnce(input: {
    capability: PaperIntakeOcrCapability
  }): Promise<{ displayName: string, mimeType: string, bytes: Buffer }>
  revokePaperIntake(input: {
    actor: TrustedStudentActor
    attemptRef: string
    reason: string
  }): Promise<unknown>
  admitReviewedWholePaperIntake(input: {
    actor: TrustedTeacherActor
    learnerRef: string
    attemptRef: string
    assetRef: string
    expectedContentHash: string
    context: ReviewedWholePaperIntakeCommandContext
  }): Promise<ReviewedWholePaperIntakeAdmission>
  revokeReviewedWholePaperIntake(input: {
    actor: TrustedTeacherActor
    learnerRef: string
    attemptRef: string
    reason: string
    context: ReviewedWholePaperIntakeCommandContext
  }): Promise<unknown>
  claimReviewedWholePaperIntakeForOcr(input: {
    actor: TrustedTeacherActor
    learnerRef: string
    attemptRef: string
    assetRef: string
    expectedContentHash: string
    context: ReviewedWholePaperIntakeCommandContext
  }): Promise<ReviewedWholePaperOcrCapability>
  readReviewedWholePaperIntakeOnce(input: {
    capability: ReviewedWholePaperOcrCapability
  }): Promise<{ displayName: string, mimeType: string, bytes: Buffer }>
}
