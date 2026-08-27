import type { PaperAssessmentOcrPort } from '../../implementation/ports'

/** Fail-closed production placeholder until the OCR destination is explicitly approved. */
export class UnavailablePaperAssessmentOcr implements PaperAssessmentOcrPort {
  async recognize(): Promise<{ status: 'failed' }> {
    return { status: 'failed' }
  }
}
