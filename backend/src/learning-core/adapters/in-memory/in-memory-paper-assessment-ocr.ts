import type { PaperAssessmentOcrPort } from '../../implementation/ports'

/** Deterministic external OCR seam for public-interface tests. */
export class InMemoryPaperAssessmentOcr implements PaperAssessmentOcrPort {
  constructor(private readonly result: Awaited<ReturnType<PaperAssessmentOcrPort['recognize']>>) {}

  async recognize(): ReturnType<PaperAssessmentOcrPort['recognize']> {
    return JSON.parse(JSON.stringify(this.result))
  }
}
