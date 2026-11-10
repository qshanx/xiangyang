import type { PhotoImageLayout } from '../../ocr/photo-image-layout'
import type { Rect, Region } from './photo-study.types'

type Located = { rect: Rect; materialRects: Rect[] }
type Candidate = { id: string; source: unknown; card: unknown }
const normalize = (value: string) => value.normalize('NFKC').toUpperCase().replace(/[^\p{L}\p{N}]/gu, '')
const lineNumber = (value: string) => /^\s*(?:第\s*)?(\d{1,3})\s*(?:题|[.、:：)）])/.exec(value.normalize('NFKC'))?.[1]
const number = (value: string) => /^(?:第\s*)?(\d{1,3})(?:\s*题)?[.、:：)）]?\s*$/.exec(value.normalize('NFKC').trim())?.[1]

/** Match only a unique visible question number backed by OCR text in the located region. */
export function matchPhotoLocations(candidates: Candidate[], locations: Located[], layout: PhotoImageLayout, width: number, height: number, pageId: string, scope: Rect): Map<string, Region[]> {
  const output = new Map<string, Region[]>()
  const observations = locations.map(location => {
    const lines = layout.lines.filter(line => {
      const x = (line.rect.x + line.rect.width / 2) * width / 1000
      const y = (line.rect.y + line.rect.height / 2) * height / 1000
      return x >= location.rect.x && x < location.rect.x + location.rect.width && y >= location.rect.y && y < location.rect.y + location.rect.height
    })
    const numbers = new Set(lines.map(line => /^\s*(?:第\s*)?(\d{1,3})\s*(?:题|[.、:：)）])/.exec(line.text.normalize('NFKC'))?.[1]).filter((value): value is string => !!value))
    return { location, numbers, text: normalize(lines.map(line => line.text).join('')) }
  })
  const questions = candidates.map(candidate => {
    const source = candidate.source as { pageId?: string; questionNo?: string } | null
    const card = candidate.card as { title?: string } | null
    return { candidate, number: source?.pageId === pageId && typeof source.questionNo === 'string' ? number(source.questionNo) : undefined, title: typeof card?.title === 'string' ? normalize(card.title) : '' }
  })
  for (const question of questions) {
    if (!question.number || question.title.length < 4 || questions.filter(other => other.number === question.number).length !== 1) continue
    const matching = observations.filter(item => item.numbers.size === 1 && item.numbers.has(question.number!) && Array.from({ length: question.title.length - 3 }, (_, i) => question.title.slice(i, i + 4)).some(part => item.text.includes(part)))
    if (matching.length !== 1 || observations.filter(item => item.numbers.has(question.number!)).length !== 1) continue
    const rects = [matching[0].location.rect, ...matching[0].location.materialRects]
    const regions = rects.map(rect => ({ pageId, rect: { x: scope.x + Math.round(rect.x * scope.width / width), y: scope.y + Math.round(rect.y * scope.height / height), width: Math.max(1, Math.round(rect.width * scope.width / width)), height: Math.max(1, Math.round(rect.height * scope.height / height)) } }))
    if (regions.some(({ rect }) => rect.x < scope.x || rect.y < scope.y || rect.x + rect.width > scope.x + scope.width || rect.y + rect.height > scope.y + scope.height)) continue
    output.set(question.candidate.id, regions)
  }
  if (output.size || questions.length < 2 || new Set(questions.map(item => item.number)).size !== questions.length) return output
  // Recover a numbered single-column page only when OCR independently identifies every question.
  const anchors = questions.map(question => {
    const lines = layout.lines.filter(line => lineNumber(line.text) === question.number && !!question.number)
    if (lines.length !== 1 || question.title.length < 4 || !Array.from({ length: question.title.length - 3 }, (_, i) => question.title.slice(i, i + 4)).some(part => normalize(lines[0].text).includes(part))) return null
    return { question, rect: lines[0].rect }
  })
  if (anchors.some(anchor => !anchor)) return output
  const ordered = anchors.filter(anchor => anchor !== null).sort((a, b) => a.rect.y - b.rect.y)
  const lefts = ordered.map(item => item.rect.x)
  if (Math.max(...lefts) - Math.min(...lefts) > 80 || ordered.some((item, i) => i > 0 && (
    Number(item.question.number) !== Number(ordered[i - 1].question.number) + 1
    || item.rect.y - (ordered[i - 1].rect.y + ordered[i - 1].rect.height) < 35
  ))) return output
  for (const [index, item] of ordered.entries()) {
    const top = Math.round(item.rect.y * scope.height / 1000)
    const next = ordered[index + 1]
    const bottom = next ? Math.round(next.rect.y * scope.height / 1000) - 1 : scope.height
    if (bottom > top) output.set(item.question.candidate.id, [{ pageId, rect: { x: scope.x, y: scope.y + top, width: scope.width, height: bottom - top } }])
  }
  return output
}
