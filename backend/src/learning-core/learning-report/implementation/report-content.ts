import { z } from 'zod'
import type { ReportContent } from '../public/v1/learning-report.interface'

const plain = z.string().min(1).refine(value => !/<\/?[a-z][^>]*>/i.test(value), 'HTML is not report content')
const id = z.string().min(1).max(120).regex(/^[\w.-]+$/)
const positive = z.number().int().positive().safe()
const scope = z.strictObject({
  sessionId: positive, cutoffSequence: positive,
  subjects: z.array(plain), from: z.iso.datetime().nullable(), to: z.iso.datetime().nullable(),
})
const inline = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('text'), text: plain }),
  z.strictObject({ kind: z.literal('math'), latex: plain }),
])
const block = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('paragraph'), content: z.array(inline).min(1) }),
  z.strictObject({ kind: z.literal('table'), headers: z.array(plain).min(1), rows: z.array(z.array(z.array(inline))).min(1) }),
  z.strictObject({ kind: z.literal('image'), assetId: z.uuid(), alt: plain }),
])
// This stage validates reference syntax; generation must resolve each reference against the authorized source manifest.
const evidenceRef = z.string().regex(/^(?:chat-message|learning-evidence):[1-9]\d*$|^asset:[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i)
const item = z.strictObject({
  id, title: plain, blocks: z.array(block).min(1),
  basis: z.enum(['observed', 'inferred', 'suggested']),
  evidenceRefs: z.array(evidenceRef), questionIds: z.array(id), answerFor: z.array(id),
})
const content = z.strictObject({
  schemaVersion: z.literal(1), title: plain, learnerName: plain, scope,
  sections: z.array(z.strictObject({
    id, title: plain,
    kind: z.enum(['goals', 'diagnosis', 'mistakes', 'explanation', 'practice', 'plan', 'answers', 'self_check', 'other']),
    subject: plain.nullable(), items: z.array(item).min(1),
  })).min(1),
  limitations: z.array(plain),
})

export function parseReportContent(value: unknown): ReportContent {
  const parsed = content.safeParse(value)
  if (!parsed.success) throw new Error('report_content_invalid')
  const report = parsed.data
  const sectionIds = new Set<string>()
  const itemIds = new Set<string>()
  const questions = new Set<string>()
  const answers = new Set<string>()
  for (const section of report.sections) {
    if (sectionIds.has(section.id)) throw new Error('report_content_invalid')
    sectionIds.add(section.id)
    for (const entry of section.items) {
      if (itemIds.has(entry.id)) throw new Error('report_content_invalid')
      itemIds.add(entry.id)
      if (entry.basis === 'observed' && entry.evidenceRefs.length === 0) throw new Error('report_content_invalid')
      if (entry.questionIds.length && section.kind !== 'practice') throw new Error('report_content_invalid')
      if (entry.answerFor.length && section.kind !== 'answers') throw new Error('report_content_invalid')
      for (const questionId of entry.questionIds) {
        if (questions.has(questionId)) throw new Error('report_content_invalid')
        questions.add(questionId)
      }
      for (const questionId of entry.answerFor) {
        if (answers.has(questionId)) throw new Error('report_content_invalid')
        answers.add(questionId)
      }
    }
  }
  if ([...answers].some(questionId => !questions.has(questionId))) throw new Error('report_content_invalid')
  return report
}

export function assertCovered(expected: number[], covered: number[]): void {
  const seen = new Set(covered)
  if (expected.some(id => !seen.has(id))) throw new Error('source_coverage_incomplete')
}
