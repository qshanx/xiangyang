import sharp = require('sharp')
import type { PhotoImageLayout } from '../../ocr/photo-image-layout'
import { normalizedRectToPixels } from './photo-regions'
import type { Rect } from './photo-study.types'
import { WrongQuestionAnalysisUnavailableError } from '../wrong-question-ai-errors'

type QuestionGroup = { anchorLineId: number; rect: Rect; materialRects: Rect[] }
export type GroundedPhotoQuestion = { rect: Rect; materialRects: Rect[]; numberedBand?: true }

/** The model chooses source IDs; only observed OCR rectangles determine position. */
export async function groundedPhotoRegions(groups: unknown, layout: PhotoImageLayout, width: number, height: number, mobileSolve = false, correctionImage?: Buffer): Promise<GroundedPhotoQuestion[]> {
  const invalid = () => new WrongQuestionAnalysisUnavailableError('AI 分题与文字位置不一致，请手动调整题目区域')
  if (!Array.isArray(groups) || !groups.length || groups.length > 50) throw invalid()
  const lines = new Map(layout.lines.map(line => [line.id, line]))
  const used = new Set<number>(), anchors = new Set<number>()
  const result: QuestionGroup[] = groups.map(group => {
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
    const bands = mobileSolve ? await groundedMobileBands(result, lines, width, height, correctionImage) : undefined
    if (bands) return bands
    return result.map(item => ({ rect: normalizedRectToPixels(item.rect, width, height), materialRects: item.materialRects.map((r: Rect) => normalizedRectToPixels(r, width, height)) }))
  } catch { throw invalid() }
}

function printedQuestionNumber(text: string): number | undefined {
  const match = /^(?:\((\d{1,3})\)|(?:第\s*)?(\d{1,3})\s*[.、:)])\s*\S/u.exec(text.normalize('NFKC').trim())
  return match ? Number(match[1] ?? match[2]) : undefined
}

/** Use the gap before the next printed stem only when every numbered anchor supports one column. */
async function groundedMobileBands(groups: QuestionGroup[], lines: Map<number, PhotoImageLayout['lines'][number]>, width: number, height: number, correctionImage?: Buffer): Promise<GroundedPhotoQuestion[] | undefined> {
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
    let needsBlankSeparator = false
    for (const material of item.materialRects) {
      const { x, y, width: materialWidth, height: materialHeight } = material
      const bottom = y + materialHeight
      if (![x, y, materialWidth, materialHeight].every(Number.isSafeInteger) || x < 0 || materialWidth <= 0 || materialHeight <= 0 || x + materialWidth > 1000
        || y < item.rect.y || y >= (next?.rect.y ?? 1000)) return undefined
      if (bottom <= materialLimit) continue
      // On the correction only, allow a small tail into the immediately
      // following stem if the original pixels also prove a clear cut.
      if (!correctionImage || !next || bottom > Math.min(1000, next.anchor.y + next.anchor.height * 2, ordered[index + 2]?.rect.y ?? 1000)
        || (bottom - next.rect.y) * 4 > materialHeight) return undefined
      const box = normalizedRectToPixels(material, width, height)
      const anchor = normalizedRectToPixels(next.anchor, width, height)
      const centerX = anchor.x + anchor.width / 2, centerY = anchor.y + anchor.height / 2
      if (centerX <= box.x || centerX >= box.x + box.width || centerY <= box.y || centerY >= box.y + box.height) return undefined
      const cut = tops[index + 1]
      const tail = await sharp(correctionImage).extract({ left: box.x, top: cut, width: box.width, height: box.y + box.height - cut })
        .flatten({ background: '#fff' }).greyscale().raw().toBuffer()
      // Beyond the cut, only allow ink already located in the next stem.
      // An isolated label or a disconnected part of a diagram must survive.
      if (tail.some((pixel, offset) => {
        if (pixel >= 180) return false
        const px = box.x + offset % box.width, py = cut + Math.floor(offset / box.width)
        return px < anchor.x || px >= anchor.x + anchor.width || py < anchor.y || py >= anchor.y + anchor.height
      })) return undefined
      needsBlankSeparator = true
    }
    if (needsBlankSeparator) {
      const cut = tops[index + 1]
      if (!correctionImage || cut < guard) return undefined
      const separator = await sharp(correctionImage).extract({ left: 0, top: cut - guard, width, height: guard * 2 })
        .flatten({ background: '#fff' }).greyscale().raw().toBuffer()
      if (separator.some(pixel => pixel < 180)) return undefined
    }
  }
  return tops.map((y, index) => ({ rect: { x: 0, y, width, height: (tops[index + 1] ?? height) - y }, materialRects: [], numberedBand: true }))
}
