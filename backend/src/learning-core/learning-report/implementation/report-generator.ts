import { z } from 'zod'
import type { ReportCompletion } from '../public/v1/report-ports'
import type { ReportContent, ReportItem, Scope } from '../public/v1/learning-report.interface'
import type { ReportSource } from './report-source-reader'
import { assertCovered, parseReportContent } from './report-content'

export type { ReportCompletion } from '../public/v1/report-ports'
export type ReportGenerationContext = { scope: Scope; learnerName: string }
export const REPORT_GENERATOR_FACTORY = Symbol('REPORT_GENERATOR_FACTORY')
const ids = z.array(z.number().int().positive().safe())
const segmentSchema = z.strictObject({
  coveredMessageIds: ids,
  notes: z.array(z.strictObject({ messageIds: ids.min(1), summary: z.string().min(1),
    basis: z.enum(['observed', 'inferred', 'suggested']), subject: z.string().nullable() })),
  limitations: z.array(z.string().min(1)),
})
const envelopeSchema = z.strictObject({ coveredMessageIds: ids, content: z.unknown() })
const solutionSchema = z.strictObject({ answers: z.array(z.strictObject({ questionId: z.string(), answer: z.string().min(1) })) })
const verdictSchema = z.strictObject({ results: z.array(z.strictObject({ questionId: z.string(), consistent: z.boolean(), verified: z.boolean() })) })
import { rules, shape } from './report-prompts'

function exactCoverage(expected: number[], actual: number[]) {
  assertCovered(expected, actual)
  const allowed = new Set(expected)
  if (actual.some(id => !allowed.has(id))) throw new Error('source_coverage_invalid')
}
function matchesQuestions(expected: string[], actual: string[]) {
  return actual.length === expected.length && new Set(actual).size === actual.length && expected.every(id => actual.includes(id))
}

/** Model routing is owned by the authenticated session caller, never by report text. */
export class ReportGenerator {
  constructor(private readonly complete: ReportCompletion, private readonly context: ReportGenerationContext, private readonly compose?: () => Promise<unknown>) {}

  private async json(task: string, payload: unknown): Promise<unknown> {
    const response = await this.complete([{ role: 'system', content: `${rules}\n${task}` }, { role: 'user', content: JSON.stringify(payload) }])
    const fenced = /^```(?:json)?[ \t]*\r?\n([\s\S]*?)\r?\n```$/i.exec(response.trim())
    try { return JSON.parse(fenced ? fenced[1] : response) } catch { throw new Error('report_model_json_invalid') }
  }

  async generateReport(source: ReportSource, instruction: string, previous: ReportContent | null): Promise<ReportContent> {
    if (!source.messages.length || !instruction.trim()) throw new Error('report_source_empty')
    const previousContent = previous === null ? null : parseReportContent(previous)
    const segments: ReportSource['messages'][] = []
    let batch: ReportSource['messages'] = []; let size = 0
    // Split oversized messages without truncating a single character; every fragment retains its source ID.
    for (const message of source.messages) {
      for (let at = 0; at < Math.max(message.content.length, 1); at += 8000) {
        const fragment = { ...message, content: message.content.slice(at, at + 8000) }
        if (batch.length && size + fragment.content.length > 12000) { segments.push(batch); batch = []; size = 0 }
        batch.push(fragment); size += fragment.content.length
      }
    }
    if (batch.length) segments.push(batch)
    const notes: z.infer<typeof segmentSchema>[] = []
    for (const messages of segments) {
      const parsed = segmentSchema.safeParse(await this.json(`逐段整理材料。返回 {coveredMessageIds:本段全部消息ID,notes:[{messageIds:关联消息ID,summary:忠实保留题干作答与讲解的整理,basis,subject}],limitations:[]}。每条消息在 notes 中记录材料或明确排除理由。`, {
        instruction, scope: this.context.scope, materials: { messages, assetIds: source.assetIds, limitations: source.limitations },
      }))
      if (!parsed.success) throw new Error('report_segment_invalid')
      exactCoverage(messages.map(m => m.id), parsed.data.coveredMessageIds)
      exactCoverage(messages.map(m => m.id), parsed.data.notes.flatMap(n => n.messageIds))
      notes.push(parsed.data)
    }
    // Fail explicitly if the material cannot fit; never silently keep only recent segments.
    if (JSON.stringify({ notes, previousContent }).length > 180000) throw new Error('report_source_too_large')
    const messageIds = source.messages.map(m => m.id)
    for (let attempt = 0; attempt < (this.compose ? 1 : 2); attempt++) {
      const envelope = envelopeSchema.safeParse(this.compose ? await this.compose() : await this.json(`汇总所有段，返回 {coveredMessageIds:全部材料消息ID,content:报告}。${shape}`, {
        instruction, context: this.context, materials: { notes, assetIds: source.assetIds, limitations: source.limitations },
        previous: previousContent, ...(attempt ? { correction: '上一稿变式题答案未通过独立核验，请重新生成题目与答案。' } : {}),
      }))
      if (!envelope.success) throw new Error('report_content_invalid')
      exactCoverage(messageIds, envelope.data.coveredMessageIds)
      const report = parseReportContent(envelope.data.content)
      const subjects = new Set(notes.flatMap(segment => segment.notes.map(note => note.subject)).filter((subject): subject is string =>
        subject !== null && (!this.context.scope.subjects.length || this.context.scope.subjects.includes(subject))))
      this.validateStructure(report, subjects)
      this.validateSource(report, source)
      report.limitations = [...new Set([...report.limitations, ...source.limitations, ...notes.flatMap(n => n.limitations),
        ...(source.assetIds.length ? ['本次保留原图引用；未转写到对话中的图片内容未纳入学习分析。'] : [])])]
      if (await this.verifyAnswers(report)) return report
    }
    throw new Error('report_answer_verification_failed')
  }


  private validateStructure(report: ReportContent, subjects: Set<string>) {
    for (const section of report.sections) {
      if (section.subject !== null && !subjects.has(section.subject)) throw new Error('report_subject_unsupported')
    }
  }

  private disclosesMissingMaterial(item: ReportItem, report: ReportContent): boolean {
    // A missing section must remain visibly readable, with the same explicit limitation in the report.
    // This does not synthesize replacement facts, questions or answers.
    return item.basis !== 'observed' && item.blocks.every(block => block.kind === 'paragraph' &&
      block.content.every(part => part.kind === 'text') &&
      report.limitations.includes(block.content.map(part => part.kind === 'text' ? part.text : '').join('').trim()))
  }

  private validateSource(report: ReportContent, source: ReportSource) {
    const expected = this.context.scope; const actual = report.scope
    if (actual.sessionId !== expected.sessionId || actual.cutoffSequence !== expected.cutoffSequence || actual.from !== expected.from || actual.to !== expected.to ||
      JSON.stringify(actual.subjects) !== JSON.stringify(expected.subjects) || report.learnerName !== this.context.learnerName) throw new Error('report_scope_mismatch')
    const refs = new Set([...source.messages.map(m => `chat-message:${m.id}`), ...source.assetIds.map(id => `asset:${id}`)])
    const questions: string[] = []; const answers: string[] = []
    for (const section of report.sections) {
      if (expected.subjects.length && section.subject && !expected.subjects.includes(section.subject)) throw new Error('report_scope_mismatch')
      for (const item of section.items) {
        if (item.evidenceRefs.some(ref => !refs.has(ref))) throw new Error('report_evidence_invalid')
        if (section.kind === 'practice' && (item.basis !== 'suggested' || (!item.questionIds.length && !this.disclosesMissingMaterial(item, report)))) throw new Error('report_practice_invalid')
        questions.push(...item.questionIds); answers.push(...item.answerFor)
        for (const block of item.blocks) {
          if (block.kind === 'image' && !source.assetIds.includes(block.assetId)) throw new Error('report_asset_unavailable')
          if (block.kind === 'table' && block.rows.some(row => row.length !== block.headers.length)) throw new Error('report_table_invalid')
        }
      }
    }
    if (!matchesQuestions(questions, answers)) throw new Error('report_answer_verification_failed')
    if (!questions.length && report.sections.filter(section => section.kind === 'answers').some(section =>
      section.items.some(item => !this.disclosesMissingMaterial(item, report)))) throw new Error('report_answer_verification_failed')
  }

  private async verifyAnswers(report: ReportContent): Promise<boolean> {
    const questions = report.sections.filter(s => s.kind === 'practice').flatMap(s => s.items.filter(i => i.questionIds.length).map(i => ({ questionIds: i.questionIds, title: i.title, blocks: i.blocks })))
    const ids = questions.flatMap(q => q.questionIds)
    if (!ids.length) return true
    // The solver receives only questions, never the proposed answers or prior report.
    const solution = solutionSchema.safeParse(await this.json('独立解答每道变式题。返回 {answers:[{questionId,answer:完整独立答案}]}。无法核验或题图不可见时不得猜测，answers 留空。', { materials: { questions } }))
    if (!solution.success || !matchesQuestions(ids, solution.data.answers.map(a => a.questionId))) throw new Error('report_answer_verification_failed')
    const answers = report.sections.filter(s => s.kind === 'answers').flatMap(s => s.items.filter(i => i.answerFor.length).map(i => ({ answerFor: i.answerFor, blocks: i.blocks })))
    const verdict = verdictSchema.safeParse(await this.json('逐题比较独立解答与报告答案，检查题干条件、计算、单位和所有解。返回 {results:[{questionId,consistent:布尔,verified:布尔}]}。无法完成核验必须 verified=false。', { materials: { questions, independentAnswers: solution.data.answers, proposedAnswers: answers } }))
    if (!verdict.success || !matchesQuestions(ids, verdict.data.results.map(r => r.questionId))) throw new Error('report_answer_verification_failed')
    return verdict.data.results.every(r => r.consistent && r.verified)
  }
}
