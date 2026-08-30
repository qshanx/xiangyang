import type { ReviewedWholePaperOcrCapability } from '../learning-asset/learning-asset-owner'
import type { TrustedReviewedWholePaperOcrPage } from './reviewed-whole-paper-state'

/**
 * Private adapter boundary for a whole-paper OCR source. The adapter alone
 * receives the asset-read capability and therefore is the only consumer that
 * can obtain bytes from LearningAsset. It must prove every page, including an
 * empty page, before reporting success.
 *
 * The current PaperAssessment OCR port cannot implement this: it returns one
 * text payload and optional page markers, without a page count or empty-page
 * evidence. It deliberately remains outside this boundary.
 */
export interface ReviewedWholePaperOcrPort {
  recognize(input: { capability: ReviewedWholePaperOcrCapability }): Promise<ReviewedWholePaperOcrResult>
}

export type ReviewedWholePaperOcrResult =
  | { status: 'failed' }
  | { status: 'completed', pageCount: number, pages: TrustedReviewedWholePaperOcrPage[] }

/** Converts only a complete provider response into the page sequence accepted by the private Store. */
export function normalizeReviewedWholePaperOcrPages(result: ReviewedWholePaperOcrResult): TrustedReviewedWholePaperOcrPage[] | undefined {
  if (result.status !== 'completed' || !Number.isSafeInteger(result.pageCount) || result.pageCount < 1 || result.pageCount > 30
    || !Array.isArray(result.pages) || result.pages.length !== result.pageCount) return undefined
  const pages = result.pages.map(page => ({ pageNumber: page?.pageNumber, text: page?.text }))
  if (pages.some(page => !Number.isSafeInteger(page.pageNumber) || page.pageNumber < 1 || page.pageNumber > result.pageCount || typeof page.text !== 'string')) return undefined
  pages.sort((left, right) => left.pageNumber - right.pageNumber)
  if (pages.some((page, index) => page.pageNumber !== index + 1)) return undefined
  return pages as TrustedReviewedWholePaperOcrPage[]
}
