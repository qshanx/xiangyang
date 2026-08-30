import { LOCAL_PAPER_ASSESSMENT_OCR_URL } from './local-paper-assessment-ocr'
import type { PaperIntakeAssetOwner } from '../../learning-asset/paper-intake-asset-owner'
import type { ReviewedWholePaperOcrPort, ReviewedWholePaperOcrResult } from '../../implementation/reviewed-whole-paper-ocr-port'

const EXTENSION: Record<string, string> = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }

/**
 * Whole-paper keeps the existing loopback OCR boundary. The only new logic is
 * preserving every declared page (including an empty page) for the private
 * page-block owner; it never returns bytes, paths, or provider JSON.
 */
export class LocalReviewedWholePaperOcr implements ReviewedWholePaperOcrPort {
  constructor(private readonly assets: Pick<PaperIntakeAssetOwner, 'readReviewedWholePaperIntakeOnce'>, private readonly fetchImpl: typeof fetch = fetch) {}

  async recognize(input: Parameters<ReviewedWholePaperOcrPort['recognize']>[0]): Promise<ReviewedWholePaperOcrResult> {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 60_000)
    try {
      const asset = await this.assets.readReviewedWholePaperIntakeOnce({ capability: input.capability })
      const extension = EXTENSION[asset.mimeType]
      if (!extension || asset.bytes.length < 1 || asset.bytes.length > 10 * 1024 * 1024) return { status: 'failed' }
      const form = new FormData()
      form.set('file', new Blob([new Uint8Array(asset.bytes)], { type: asset.mimeType }), `paper.${extension}`)
      const response = await this.fetchImpl(LOCAL_PAPER_ASSESSMENT_OCR_URL, {
        method: 'POST', body: form, headers: { 'x-xiangyang-paper-assessment': '1' }, redirect: 'error', signal: controller.signal,
      })
      if (!response.ok) return { status: 'failed' }
      const bytes = new Uint8Array(await response.arrayBuffer())
      if (bytes.length > 5 * 1024 * 1024) return { status: 'failed' }
      const payload = JSON.parse(new TextDecoder().decode(bytes)) as { success?: unknown, text?: unknown }
      if (payload.success !== true || typeof payload.text !== 'string') return { status: 'failed' }
      const pages = pagesFromText(payload.text)
      return pages ? { status: 'completed', pageCount: pages.length, pages } : { status: 'failed' }
    } catch {
      return { status: 'failed' }
    } finally { clearTimeout(timeout) }
  }
}

function pagesFromText(value: string): Array<{ pageNumber: number, text: string }> | undefined {
  const text = value.normalize('NFC').replace(/\r\n?/g, '\n')
  const marker = /^--- 第 (\d+) 页 ---\s*$/gm
  const matches = [...text.matchAll(marker)]
  // The loopback OCR seam has no trustworthy page count unless it emits every
  // page marker. Do not turn an old, unmarked text blob into a guessed page.
  if (!matches.length) return undefined
  if (matches.length > 30 || matches.some((match, index) => Number(match[1]) !== index + 1)) return undefined
  return matches.map((match, index) => ({
    pageNumber: index + 1,
    text: text.slice((match.index || 0) + match[0].length, matches[index + 1]?.index || text.length).trim(),
  }))
}
