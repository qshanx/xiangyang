import sharp = require('sharp')
import type { PhotoImageLayout } from '../../ocr/photo-image-layout'
import { normalizedRectToPixels } from './photo-regions'
import type { Rect } from './photo-study.types'
import { WrongQuestionAnalysisUnavailableError } from '../wrong-question-ai-errors'

type QuestionGroup = { anchor: Rect; number: number | undefined; leadingNumber?: number; rect: Rect; lineRects: Rect[]; materialRects: Rect[] }
type PrintedAnchor = { number: number; anchor: Rect }
export type GroundedPhotoQuestion = { rect: Rect; materialRects: Rect[]; numberedBand?: true; preserveBounds?: true }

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
    const anchor = lines.get(group.anchorLineId)!
    const number = mobileSolve ? printedQuestionNumber(anchor.text) : undefined
    const leadingNumber = mobileSolve && number === undefined ? leadingQuestionNumber(anchor.text) : undefined
    return { anchor: anchor.rect, number, leadingNumber,
      rect: { x, y, width: right - x, height: bottom - y }, lineRects: rects, materialRects: group.materialRects }
  })
  for (const item of result) for (const other of result) {
    if (item === other) continue
    const anchor = other.anchor
    const centerX = anchor.x + anchor.width / 2, centerY = anchor.y + anchor.height / 2
    if (centerX > item.rect.x && centerX < item.rect.x + item.rect.width && centerY > item.rect.y && centerY < item.rect.y + item.rect.height) throw invalid()
  }
  try {
    const omitted = mobileSolve ? [...lines.values()].flatMap(line => {
      const number = printedQuestionNumber(line.text)
      if (number === undefined || result.some(item => item.number === number
        && Math.abs(item.anchor.x - line.rect.x) <= 80 && Math.abs(item.anchor.y - line.rect.y) <= 12)) return []
      return [{ id: line.id, number, anchor: line.rect }]
    }).sort((a, b) => a.anchor.y - b.anchor.y) : []
    const bands = mobileSolve ? await groundedMobileBands(result, omitted, width, height, correctionImage) : undefined
    if (bands) return bands
    const ordered = mobileSolve ? [...result].sort((a, b) => a.anchor.y - b.anchor.y) : []
    const foreignAnchors = omitted.filter(item => !used.has(item.id)).map(item => item.anchor)
    // Weak, unassigned markers can veto local recovery without defining a band.
    if (mobileSolve) for (const line of lines.values()) {
      if (used.has(line.id) || printedQuestionNumber(line.text) !== undefined) continue
      if (leadingQuestionNumber(line.text) !== undefined || printedQuestionNumber(line.text, true) !== undefined) foreignAnchors.push(line.rect)
    }
    const preserveBounds = omitted.length > 0 || result.length === 1 && foreignAnchors.length > 0
    return result.map(item => (mobileSolve ? recoverMobileQuestionBand(item, ordered, foreignAnchors, width, height) : undefined) ?? ({
      rect: normalizedRectToPixels(item.rect, width, height),
      materialRects: item.materialRects.map((r: Rect) => normalizedRectToPixels(r, width, height)),
      ...(preserveBounds ? { preserveBounds: true as const } : {}) }))
  } catch { throw invalid() }
}

function printedQuestionNumber(text: string, allowBare = false): number | undefined {
  const match = /^(?:\((\d{1,3})\)|(?:第\s*)?(\d{1,3})\s*[.、:)])(?:\s*(\S)|$)/u.exec(text.normalize('NFKC').trim())
  return match && (allowBare || match[3]) ? Number(match[1] ?? match[2]) : undefined
}

function leadingQuestionNumber(text: string): number | undefined {
  const match = /^(\d{1,3})\s+\S/u.exec(text.normalize('NFKC').trim())
  return match ? Number(match[1]) : undefined
}

/** A local numbered sequence can bound a left-only OCR crop even when the full page cannot be split into bands. */
function recoverMobileQuestionBand(item: QuestionGroup, ordered: QuestionGroup[], foreignAnchors: Rect[], width: number, height: number): GroundedPhotoQuestion | undefined {
  const number = item.number ?? item.leadingNumber
  if (number === undefined || item.rect.x + item.rect.width > 500 || item.materialRects.length) return undefined

  const column = ordered.filter(other => Math.abs(other.anchor.x - item.anchor.x) <= 80)
  const index = column.indexOf(item)
  const previous = column[index - 1], next = column[index + 1]
  if (!previous || !next || (previous.number ?? previous.leadingNumber) !== number - 1 || next.number !== number + 1
    || Math.abs(previous.anchor.x - next.anchor.x) > 80) return undefined

  const stem = normalizedRectToPixels(item.rect, width, height)
  const prior = normalizedRectToPixels(previous.rect, width, height)
  const priorBottom = prior.y + prior.height
  const bottom = normalizedRectToPixels(next.anchor, width, height).y
  if (stem.y < priorBottom || stem.y + stem.height > bottom) return undefined
  const y = Math.max(stem.y - Math.round(height * 0.02), Math.floor((priorBottom + stem.y) / 2))
  const x = Math.max(0, stem.x - Math.round(width * 0.016))
  const overlaps = (rect: Rect) => {
    const bounds = normalizedRectToPixels(rect, width, height)
    return bounds.x + bounds.width > x && bounds.y < bottom && bounds.y + bounds.height > y
  }
  if (foreignAnchors.some(overlaps)) return { rect: stem, materialRects: [], preserveBounds: true }
  if (ordered.some(other => other !== item && (overlaps(other.rect) || other.materialRects.some(overlaps)))) return undefined

  return { rect: { x, y, width: width - x, height: bottom - y }, materialRects: [], numberedBand: true }
}

/** Use the gap before the next printed stem only when every numbered anchor supports one column. */
async function groundedMobileBands(groups: QuestionGroup[], omitted: PrintedAnchor[], width: number, height: number, correctionImage?: Buffer): Promise<GroundedPhotoQuestion[] | undefined> {
  if (groups.length < 2) return undefined
  const ordered = [...groups].sort((a, b) => a.anchor.y - b.anchor.y)
  const left = ordered[0].anchor.x
  if (ordered.some((item, index) => item.number === undefined || Math.abs(item.anchor.x - left) > 80
    || (index > 0 && item.number !== ordered[index - 1].number! + 1))) return undefined

  // An omitted stem can bound the final crop only as part of the same column's numbered suffix.
  let previous: { number?: number; anchor: Rect } = ordered[ordered.length - 1]
  let previousBottom = previous.anchor.y + previous.anchor.height
  for (const item of omitted) {
    if (Math.abs(item.anchor.x - left) > 80) return undefined
    if (item.number === previous.number && Math.abs(item.anchor.x - previous.anchor.x) <= 80 && Math.abs(item.anchor.y - previous.anchor.y) <= 12) {
      previousBottom = Math.max(previousBottom, item.anchor.y + item.anchor.height)
      continue
    }
    if (item.number !== previous.number! + 1 || item.anchor.y < previousBottom) return undefined
    previous = item
    previousBottom = item.anchor.y + item.anchor.height
  }

  const stems = ordered.map(item => normalizedRectToPixels(item.rect, width, height))
  const guard = Math.max(1, Math.round(height * 0.002))
  const tops = stems.map(rect => Math.max(0, rect.y - guard))
  const end = omitted.length ? normalizedRectToPixels(omitted[0].anchor, width, height).y - guard : height
  for (const [index, item] of ordered.entries()) {
    const next = ordered[index + 1], stem = stems[index]
    if (stem.y + stem.height > (tops[index + 1] ?? end)) return undefined
    // A little overhang into the next stem, or past the page edge, is only a rough material box.
    // Separate/shared material and major coordinate errors still go through the original validation.
    const materialLimit = next ? next.anchor.y + next.anchor.height + 12 : 1020
    let needsBlankSeparator = false
    for (const material of item.materialRects) {
      const { x, y, width: materialWidth, height: materialHeight } = material
      const bottom = y + materialHeight
      if (![x, y, materialWidth, materialHeight].every(Number.isSafeInteger) || x < 0 || materialWidth <= 0 || materialHeight <= 0 || x + materialWidth > 1000
        || y < item.rect.y || y >= (next?.rect.y ?? 1000)) return undefined
      if (!next && omitted.length) {
        const bounds = normalizedRectToPixels(material, width, height)
        if (bounds.y + bounds.height > end) return undefined
      }
      if (bottom <= materialLimit) continue
      // Only trim bounded overlap when the next question's observed lines
      // account for all ink in the overlapping tail.
      if (!correctionImage || !next) return undefined
      const nextBounds = Math.max(next.anchor.y + next.anchor.height * 2, next.rect.y + next.rect.height)
      if (bottom > Math.min(1000, nextBounds, ordered[index + 2]?.rect.y ?? 1000)
        || (bottom - next.rect.y) * 3 > materialHeight) return undefined
      const box = normalizedRectToPixels(material, width, height)
      const anchor = normalizedRectToPixels(next.anchor, width, height)
      const horizontalOverlap = Math.min(box.x + box.width, anchor.x + anchor.width) - Math.max(box.x, anchor.x)
      if (horizontalOverlap <= Math.min(box.width, anchor.width) / 2) return undefined
      const nextLines = next.lineRects.map(rect => normalizedRectToPixels(rect, width, height))
      const bandEnd = ordered[index + 2]?.rect.y ?? 1000
      const boxBottom = box.y + box.height
      const continuations = next.materialRects
        .filter(rect => rect.y >= next.anchor.y + next.anchor.height && rect.y + rect.height <= bandEnd)
        .map(rect => normalizedRectToPixels(rect, width, height))
        .filter(rect => rect.y < boxBottom && rect.y + rect.height > boxBottom)
      if (!await tailInkBelongsToNext(correctionImage, box, stems[index + 1], nextLines, tops[index + 1], continuations)) return undefined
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
  return tops.map((y, index) => ({ rect: { x: 0, y, width, height: (tops[index + 1] ?? end) - y }, materialRects: [], numberedBand: true }))
}

/** A drawing can extend outside a text box and still touch a separately observed label. */
async function tailInkBelongsToNext(image: Buffer, box: Rect, nextStem: Rect, nextLines: Rect[], cut: number, continuations: Rect[]): Promise<boolean> {
  const left = Math.min(box.x, nextStem.x)
  const width = Math.max(box.x + box.width, nextStem.x + nextStem.width) - left
  const boxBottom = box.y + box.height
  const height = Math.max(boxBottom + Number(continuations.length > 0), nextStem.y + nextStem.height) - cut
  if (width * height > 4_000_000) return false
  const ink = await sharp(image).extract({ left, top: cut, width, height })
    .flatten({ background: '#fff' }).greyscale().raw().toBuffer()
  const queue = new Uint32Array(ink.length)
  let size = 0
  function visit(pixel: number) {
    if (ink[pixel] >= 180) return
    ink[pixel] = 255
    queue[size++] = pixel
  }
  for (const line of nextLines) {
    for (let y = line.y - cut; y < line.y + line.height - cut; y++) {
      for (let x = line.x - left; x < line.x + line.width - left; x++) visit(y * width + x)
    }
  }
  // A following question's separate diagram can claim strokes that
  // continue beyond the offending box. Detached ink still needs OCR evidence.
  for (const rect of continuations) {
    const start = Math.max(box.x, rect.x), end = Math.min(box.x + box.width, rect.x + rect.width)
    for (let x = start; x < end; x++) visit((boxBottom - cut) * width + x - left)
  }
  for (let index = 0; index < size; index++) {
    const pixel = queue[index], x = pixel % width, y = Math.floor(pixel / width)
    for (let row = Math.max(0, y - 1); row <= Math.min(height - 1, y + 1); row++) {
      for (let column = Math.max(0, x - 1); column <= Math.min(width - 1, x + 1); column++) visit(row * width + column)
    }
  }
  for (let y = 0; y < box.y + box.height - cut; y++) {
    const start = y * width + box.x - left
    if (ink.subarray(start, start + box.width).some(pixel => pixel < 180)) return false
  }
  return true
}
