import type { PhotoImageLayout, PhotoImageLine } from '../../ocr/photo-image-layout'
import type { PhotoReviewCard } from './photo-agent-contract'
import type { PhotoPageProposal } from './photo-agent-tools'

type Options = PhotoReviewCard['options']
const labels = 'ABCD'
const centerY = ({ rect }: PhotoImageLine) => rect.y + rect.height / 2
const right = ({ rect }: PhotoImageLine) => rect.x + rect.width
const bottom = ({ rect }: PhotoImageLine) => rect.y + rect.height
const angle = (content: string) => /^(\d{1,3})(?:[°º]|\^\{?\\circ\}?)$/.exec(content.normalize('NFKC').replace(/[\s$]/g, ''))?.[1]
const questionNumber = (value: string) => /^(?:第\s*)?(\d{1,3})(?:\s*题|[.、:])?$/.exec(value.trim().normalize('NFKC'))?.[1]
const lettersAndNumbers = (value: string) => value.normalize('NFKC').replace(/[^\p{L}\p{N}]/gu, '')
const printedNumber = (value: string) => /^\s*(\d{1,3})(?=\s*[.、:](?!\d)|\s*$)/.exec(value.normalize('NFKC'))?.[1]
const sourceNumber = (question: PhotoPageProposal) => printedNumber(question.card.title) ?? questionNumber(question.questionNo)

export function canVerifyPhotoAngleChoices(question: PhotoPageProposal) {
  return question.complete && !question.missing.length && (question.hasVisualMaterial === true || /^(?:\s*\d+[.、:]\s*)?如\s*图/.test(question.card.title))
    && !!sourceNumber(question)
    && question.card.type === 'single_choice' && question.card.options.length === labels.length
    && question.card.options.every((option, index) => option.label === labels[index] && angle(option.content) !== undefined)
}

function findAnchor(lines: PhotoImageLine[], number: string, lower: boolean, title = ''): PhotoImageLine | undefined {
  const anchors = lines.filter(line => printedNumber(line.text) === number && line.confidence >= 0.45
    && (line.text.trim() !== number || lower && line.confidence >= 0.85 && lines.some(other =>
      Math.abs(centerY(other) - centerY(line)) < 20 && other.rect.x >= right(line)
      && other.rect.x - right(line) < 35 && /[\p{L}]{1,}/u.test(other.text) && other.text.length >= 10)))
  if (anchors.length || lower) return anchors.length === 1 ? anchors[0] : undefined
  // A pen mark can hide the number. Require two disjoint fragments of the proposed stem.
  const stem = lettersAndNumbers(title).replace(/^\d{1,3}/, '')
  const matches = lines.filter(line => {
    if (line.confidence < 0.4) return false
    const text = lettersAndNumbers(line.text)
    let first: { offset: number; position: number } | undefined
    for (let offset = 0; offset + 4 <= text.length; offset++) {
      if (first && offset < first.offset + 4) continue
      const part = text.slice(offset, offset + 4)
      const position = stem.indexOf(part)
      if (!/\p{Script=Han}/u.test(part) || position < 0) continue
      if (first && position >= first.position + 4) return true
      if (!first && offset <= 9 && position <= 4) first = { offset, position }
    }
    return false
  })
  return matches.length === 1 ? matches[0] : undefined
}

type AngleToken = { line: PhotoImageLine; valueLine: PhotoImageLine; label: string; value: string; degrees: boolean }

function inferredAngleRow(band: PhotoImageLine[], row: AngleToken[]): Options | undefined {
  // A faded label may be misread, but four printed degree values in a regular row
  // plus two correctly aligned labels establish the slots without guessing values.
  if (row.length < 2) return
  const first = row[0].valueLine
  const readings = band.flatMap(line => {
    if (line.confidence < 0.85 || line.rect.x < first.rect.x || Math.abs(centerY(line) - centerY(first)) > 40) return []
    const value = angle(line.text) ?? row.find(token => token.valueLine === line && token.degrees)?.value
    return value !== undefined && Number(value) <= 360 ? [{ line, value }] : []
  }).sort((a, b) => a.line.rect.x - b.line.rect.x)
  if (readings.length !== labels.length || readings[0].line !== first
    || row.some(token => token.valueLine !== readings[labels.indexOf(token.label)]?.line)) return
  const last = readings[readings.length - 1].line
  const span = last.rect.x - first.rect.x
  if (span < 75 || readings.some(({ line }, index) =>
    Math.abs(line.rect.x - first.rect.x - span * index / (labels.length - 1)) > 15
    || Math.abs(centerY(line) - centerY(first) - (centerY(last) - centerY(first)) * (line.rect.x - first.rect.x) / span) > 8)) return
  return readings.map(({ value }, index) => ({ label: labels[index], content: value + '°' }))
}

function angleRow(lines: PhotoImageLine[], from: PhotoImageLine, to: PhotoImageLine): Options | undefined {
  const band = lines.filter(line => line.confidence >= 0.7 && line.rect.x >= from.rect.x - 10
    && line.rect.y >= bottom(from) && bottom(line) <= to.rect.y)
  const tokens = band.flatMap(line => {
    const text = line.text.normalize('NFKC').trim()
    const complete = /^([A-D])[.、:]?\s*(\d{1,3})\s*([°º]?)$/.exec(text)
    if (complete) return [{ line, valueLine: line, label: complete[1], value: complete[2], degrees: !!complete[3] }]
    const label = /^([A-D])[.、:]?$/.exec(text)?.[1]
    if (!label) return []
    const neighbors = band.flatMap(other => {
      if (other.rect.x < right(line) || other.rect.x - right(line) > 30 || Math.abs(centerY(other) - centerY(line)) > 8) return []
      const match = /^(\d{1,3})\s*([°º]?)$/.exec(other.text.normalize('NFKC').trim())
      return match ? [{ valueLine: other, value: match[1], degrees: !!match[2] }] : []
    })
    return neighbors.length === 1 ? [{ line, label, ...neighbors[0] }] : []
  })
  const rows = tokens.filter(token => token.label === 'A' && token.line.rect.x - from.rect.x <= 65).flatMap(start => {
    const row = tokens.filter(token => Math.abs(centerY(token.line) - centerY(start.line)) <= 40)
      .sort((a, b) => a.line.rect.x - b.line.rect.x)
    if (row[0] !== start) return []
    if (row.map(token => token.label).join('') === 'ABD') {
      const [a, b, d] = row.map(token => token.line)
      const expectedColumn = (b.rect.x + d.rect.x) / 2
      if (Math.abs(b.rect.x - a.rect.x - (expectedColumn - b.rect.x)) <= 25) {
        // Three printed labels and one degree reading in the evenly spaced gap establish the fourth slot.
        const gap = band.flatMap(line => {
          if (line.rect.x < expectedColumn || line.rect.x > expectedColumn + 35
            || Math.abs(centerY(line) - (centerY(b) + centerY(d)) / 2) > 10
            || row.some(token => token.valueLine === line)) return []
          const value = angle(line.text)
          return value ? [{ line, valueLine: line, label: 'C', value, degrees: true }] : []
        })
        if (gap.length === 1) row.splice(2, 0, gap[0])
      }
    }
    if (row.map(token => token.label).join('') !== labels) {
      const inferred = inferredAngleRow(band, row)
      return inferred ? [inferred] : []
    }
    if (!row.some(token => token.degrees)
      || row.some((token, index) => Number(token.value) > 360 || index > 0 && token.line.rect.x - row[index - 1].line.rect.x < 25)) return []
    return [row.map(token => ({ label: token.label, content: token.value + '°' }))]
  })
  return rows.length === 1 ? rows[0] : undefined
}

// A null correction means the only confirmed match is the preceding printed row.
export function photoAngleChoiceCorrections(questions: PhotoPageProposal[], layouts: PhotoImageLayout[]): Map<string, Options | null> {
  const corrections = new Map<string, Options | null>()
  for (const [index, question] of questions.entries()) {
    if (!canVerifyPhotoAngleChoices(question)) continue
    const number = sourceNumber(question)!
    const nextNumber = questions[index + 1] && sourceNumber(questions[index + 1])
    if (!nextNumber || Number(nextNumber) !== Number(number) + 1) continue
    const alternatives = new Map<string, Options>()
    const matchesProposal = (options: Options) => options.every((option, index) => angle(option.content) === angle(question.card.options[index].content))
    let precedingMatch = false
    for (const { lines } of layouts) {
      const from = findAnchor(lines, number, false, question.card.title), to = findAnchor(lines, nextNumber, true)
      if (!from || !to || Math.abs(from.rect.x - to.rect.x) > 35 || to.rect.y - bottom(from) < 35) continue
      const options = angleRow(lines, from, to)
      if (options) alternatives.set(JSON.stringify(options), options)
      const above = { ...from, rect: { ...from.rect, y: Math.max(0, from.rect.y - 160), height: 0 } }
      const preceding = angleRow(lines, above, from)
      if (preceding && matchesProposal(preceding)) precedingMatch = true
    }
    if (alternatives.size === 1) {
      const [options] = alternatives.values()
      if (!matchesProposal(options)) corrections.set(question.questionKey, options)
    } else if (precedingMatch && ![...alternatives.values()].some(matchesProposal)) {
      corrections.set(question.questionKey, null)
    }
  }
  return corrections
}

export function withPhotoAngleChoices(card: PhotoReviewCard, options: Options): PhotoReviewCard {
  const markers = [...card.title.matchAll(/(?:^|\s)([A-D])[.、:]\s*/g)]
  const exactSuffix = markers.length === labels.length && markers.every((marker, index) =>
    marker[1] === card.options[index].label && angle(card.title.slice(marker.index + marker[0].length, markers[index + 1]?.index)) === angle(card.options[index].content))
  const title = exactSuffix ? card.title.slice(0, markers[0].index).trimEnd() || card.title : card.title
  return { ...card, title, options }
}
