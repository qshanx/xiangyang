import type { PhotoImageLayout } from '../../ocr/photo-image-layout'
import { normalizedRectToPixels } from './photo-regions'
import type { Rect } from './photo-study.types'
import { WrongQuestionAnalysisUnavailableError } from '../wrong-question-ai-errors'

/** The model chooses source IDs; only observed OCR rectangles determine position. */
export function groundedPhotoRegions(groups: unknown, layout: PhotoImageLayout, width: number, height: number): Array<{ rect: Rect; materialRects: Rect[] }> {
  const invalid = () => new WrongQuestionAnalysisUnavailableError('AI 分题与文字位置不一致，请手动调整题目区域')
  if (!Array.isArray(groups) || !groups.length || groups.length > 50) throw invalid()
  const lines = new Map(layout.lines.map(line => [line.id, line]))
  const used = new Set<number>(), anchors = new Set<number>()
  const result = groups.map(group => {
    if (!Number.isSafeInteger(group?.anchorLineId) || anchors.has(group.anchorLineId)
      || !Array.isArray(group.lineIds) || !group.lineIds.length || group.lineIds.length > 400
      || !group.lineIds.includes(group.anchorLineId) || !Array.isArray(group.materialRects) || group.materialRects.length > 20) throw invalid()
    anchors.add(group.anchorLineId)
    const rects = group.lineIds.map((id: number) => {
      const line = lines.get(id)
      if (!Number.isSafeInteger(id) || !line || used.has(id)) throw invalid()
      used.add(id)
      return line.rect
    })
    const x = Math.min(...rects.map((r: Rect) => r.x)), y = Math.min(...rects.map((r: Rect) => r.y))
    const right = Math.max(...rects.map((r: Rect) => r.x + r.width)), bottom = Math.max(...rects.map((r: Rect) => r.y + r.height))
    return { anchorLineId: group.anchorLineId, rect: { x, y, width: right - x, height: bottom - y }, materialRects: group.materialRects }
  })
  for (const item of result) for (const other of result) {
    if (item === other) continue
    const anchor = lines.get(other.anchorLineId)!.rect
    const centerX = anchor.x + anchor.width / 2, centerY = anchor.y + anchor.height / 2
    if (centerX > item.rect.x && centerX < item.rect.x + item.rect.width && centerY > item.rect.y && centerY < item.rect.y + item.rect.height) throw invalid()
  }
  try {
    return result.map(item => ({ rect: normalizedRectToPixels(item.rect, width, height), materialRects: item.materialRects.map((r: Rect) => normalizedRectToPixels(r, width, height)) }))
  } catch { throw invalid() }
}
