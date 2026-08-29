import type { PaperAssessmentOcrPort } from '../../implementation/ports'
import type { PaperIntakeAssetOwner } from '../../learning-asset/paper-intake-asset-owner'

/** Fail-closed production placeholder until the OCR destination is explicitly approved. */
export class UnavailablePaperAssessmentOcr implements PaperAssessmentOcrPort {
  constructor(private readonly paperIntakeAssets?: PaperIntakeAssetOwner) {}
  async recognize(request: Parameters<PaperAssessmentOcrPort['recognize']>[0]): Promise<{ status: 'failed' }> {
    if (request.kind === 'paper_intake_asset' && this.paperIntakeAssets) {
      const actor = { actorId: request.learnerRef, role: 'student' as const }
      try {
        await this.paperIntakeAssets.claimPaperIntakeForOcr({ actor, assetRef: request.assetRef, attemptRef: request.attemptRef })
        await this.paperIntakeAssets.revokePaperIntake({ actor, attemptRef: request.attemptRef, reason: 'paper_ocr_unavailable' })
      } catch {
        // The unavailable adapter never receives bytes or reports a successful OCR result.
      }
    }
    return { status: 'failed' }
  }
}
