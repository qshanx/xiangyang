import type { PhotoImageLayout } from '../../ocr/photo-image-layout'
import { normalizedRectToPixels } from './photo-regions'
import type { Rect } from './photo-study.types'
import { notePhotoLocateRule, type PhotoLocateDiagnostic, type PhotoLocateRule } from './photo-locate-diagnostic'
import { WrongQuestionAnalysisUnavailableError } from '../wrong-question-ai-errors'

type QuestionGroup = { anchorLineId: number; rect: Rect; materialRects: Rect[] }
export type GroundedPhotoQuestion = { rect: Rect; materialRects: Rect[]; numberedBand?: true }

/** The model chooses source IDs; only observed OCR rectangles determine position. */
export function groundedPhotoRegions(groups: unknown, layout: PhotoImageLayout, width: number, height: number, mobileSolve = false, diagnostic?: PhotoLocateDiagnostic): GroundedPhotoQuestion[] {
  const invalid = (rule: PhotoLocateRule) => {
    notePhotoLocateRule(diagnostic, rule)
    return new WrongQuestionAnalysisUnavailableError('AI 分题与文字位置不一致，请手动调整题目区域')
  }
  if (!Array.isArray(groups) || !groups.length || groups.length > 50) throw invalid('ocr.groups_shape')
  const lines = new Map(layout.lines.map(line => [line.id, line]))
  const used = new Set<number>(), anchors = new Set<number>()
  const result: QuestionGroup[] = groups.map(group => {
    if (!Number.isSafeInteger(group?.anchorLineId)) throw invalid('ocr.anchor_invalid')
    if (anchors.has(group.anchorLineId)) throw invalid('ocr.anchor_reused')
    if (!Array.isArray(group.lineIds) || !group.lineIds.length || group.lineIds.length > 400
      || !Array.isArray(group.materialRects) || group.materialRects.length > 20) throw invalid('ocr.group_shape')
    if (!group.lineIds.includes(group.anchorLineId)) throw invalid('ocr.anchor_not_in_group')
    anchors.add(group.anchorLineId)
    const rects = group.lineIds.map((id: number) => {
      const line = lines.get(id)
      if (!Number.isSafeInteger(id) || !line) throw invalid('ocr.line_unknown')
      if (used.has(id)) throw invalid('ocr.line_reused')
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
    if (centerX > item.rect.x && centerX < item.rect.x + item.rect.width && centerY > item.rect.y && centerY < item.rect.y + item.rect.height) throw invalid('ocr.group_crosses_anchor')
  }
  const convert = (rect: Rect, rule: PhotoLocateRule) => {
    try { return normalizedRectToPixels(rect, width, height) }
    catch { throw invalid(rule) }
  }
  try {
    const bands = mobileSolve ? groundedMobileBands(result, lines, width, height) : undefined
    if (bands) return bands
    return result.map(item => ({
      rect: convert(item.rect, 'geometry.stem_bounds'),
      materialRects: item.materialRects.map(rect => convert(rect, 'geometry.material_bounds')),
    }))
  } catch { throw invalid('geometry.invalid') }
}

function printedQuestionNumber(text: string): number | undefined {
  const match = /^(?:\((\d{1,3})\)|(?:第\s*)?(\d{1,3})\s*[.、:)])\s*\S/u.exec(text.normalize('NFKC').trim())
  return match ? Number(match[1] ?? match[2]) : undefined
}

/** Use the gap before the next printed stem only when every numbered anchor supports one column. */
function groundedMobileBands(groups: QuestionGroup[], lines: Map<number, PhotoImageLayout['lines'][number]>, width: number, height: number): GroundedPhotoQuestion[] | undefined {
  if (groups.length < 2) return undefined
  const ordered = groups.map(group => {
    const anchor = lines.get(group.anchorLineId)!
    return { ...group, anchor: anchor.rect, number: printedQuestionNumber(anchor.text) }
  }).sort((a, b) => a.anchor.y - b.anchor.y)
  const left = ordered[0].anchor.x
  if (ordered.some((item, index) => item.number === undefined || Math.abs(item.anchor.x - left) > 80
    || (index > 0 && item.number !== ordered[index - 1].number! + 1))) return undefined

  // A numbered stem omitted by the model or in another column rules out full-width crops.
  for (const line of lines.values()) {
    const number = printedQuestionNumber(line.text)
    if (number !== undefined && !ordered.some(item => item.number === number
      && Math.abs(item.anchor.x - line.rect.x) <= 80 && Math.abs(item.anchor.y - line.rect.y) <= 12)) return undefined
  }

  const stems = ordered.map(item => normalizedRectToPixels(item.rect, width, height))
  const guard = Math.max(1, Math.round(height * 0.002))
  const tops = stems.map(rect => Math.max(0, rect.y - guard))
  for (const [index, item] of ordered.entries()) {
    const next = ordered[index + 1], stem = stems[index]
    if (next && stem.y + stem.height > tops[index + 1]) return undefined
    // A little overhang into the next stem, or past the page edge, is only a rough material box.
    // Separate/shared material and major coordinate errors still go through the original validation.
    const materialLimit = next ? next.anchor.y + next.anchor.height + 12 : 1020
    if (item.materialRects.some(({ x, y, width, height }) => ![x, y, width, height].every(Number.isSafeInteger)
      || x < 0 || width <= 0 || height <= 0 || x + width > 1000
      || y < item.rect.y || y >= (next?.rect.y ?? 1000) || y + height > materialLimit)) return undefined
  }
  return tops.map((y, index) => ({ rect: { x: 0, y, width, height: (tops[index + 1] ?? height) - y }, materialRects: [], numberedBand: true }))
}
