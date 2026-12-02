import { BadRequestException, ConflictException } from '@nestjs/common'
import { createHash } from 'node:crypto'
import { z } from 'zod'

const source = z.object({ assetId: z.string().uuid(), page: z.number().int().positive(), region: z.string().max(200).default('') })
export const questionSchema = z.object({
  id: z.string().uuid(), number: z.string().max(50), type: z.enum(['single', 'multiple', 'boolean', 'blank', 'written']),
  material: z.string().max(20000).default(''), stem: z.string().max(20000),
  options: z.array(z.object({ label: z.string().min(1).max(10), content: z.string().max(5000) })).max(20),
  answer: z.string().max(20000), analysis: z.string().max(20000).default(''), rubric: z.string().max(10000).default(''),
  maxCenti: z.number().int().min(1).max(100000), source: source.optional(), answerSource: source.optional(),
  imageIds: z.array(z.string().uuid()).max(10).default([]), warnings: z.array(z.string().max(500)).max(20).default([]),
  questionId: z.number().int().positive().optional(),
})
export const draftSchema = z.object({ questions: z.array(questionSchema).max(200) })
export type TestQuestion = z.infer<typeof questionSchema>

export function testQuestionContentHash(question: TestQuestion) {
  return createHash('sha256').update(JSON.stringify(question)).digest('hex')
}
/** AI output can represent a printed question number as a number and blank fields as null. */
export function normalizeRecognitionQuestion(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  const question = value as Record<string, unknown>
  const material = normalizeRecognitionText(question.material)
  const stem = normalizeRecognitionText(question.stem)
  const materialOnly = (stem == null || (typeof stem === 'string' && !stem.trim())) && typeof material === 'string' && !!material.trim()
  return {
    ...question,
    number: normalizeRecognitionText(question.number),
    material: materialOnly ? '' : material,
    stem: materialOnly ? material : stem,
    answer: normalizeRecognitionText(question.answer),
    analysis: normalizeRecognitionText(question.analysis),
    rubric: normalizeRecognitionText(question.rubric),
    options: Array.isArray(question.options) ? question.options.map(normalizeRecognitionOption) : question.options,
    source: normalizeRecognitionSource(question.source),
    answerSource: question.answerSource === null ? undefined : normalizeRecognitionSource(question.answerSource),
  }
}
function normalizeRecognitionOption(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value
  const option = value as Record<string, unknown>
  return { ...option, label: normalizeRecognitionText(option.label), content: normalizeRecognitionText(option.content) }
}
function normalizeRecognitionText(value: unknown) {
  return value === null ? '' : typeof value === 'number' ? String(value) : value
}
function normalizeRecognitionSource(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value
  const source = value as Record<string, unknown>
  return { ...source, region: normalizeRecognitionText(source.region) }
}
export const answerSchema = z.object({ questionId: z.string().uuid(), text: z.string().max(30000), imageIds: z.array(z.string().uuid()).max(6) })
export const answersSchema = z.array(answerSchema).max(200)
export const gradesSchema = z.array(z.object({ questionId: z.string().uuid(), earnedCenti: z.number().int().min(0), comment: z.string().max(20000), recognizedText: z.string().max(30000).optional() })).max(200)
export function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value)
  if (!result.success) throw new BadRequestException(result.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('; '))
  return result.data
}
export function readyQuestions(questions: TestQuestion[]) {
  if (!questions.length || new Set(questions.map(q => q.id)).size !== questions.length) throw new BadRequestException('题目不能为空或重复')
  for (const q of questions) {
    if (!q.stem.trim() || !q.answer.trim()) throw new BadRequestException('请补齐题干和标准答案')
    if (q.warnings.length) throw new BadRequestException('请处理并确认所有识别疑点')
    const labels = q.options.map(o => o.label)
    if (new Set(labels).size !== labels.length) throw new BadRequestException('选项标签不能重复')
    if (['single', 'multiple', 'boolean'].includes(q.type)) {
      const answers = q.type === 'multiple' ? q.answer.split(/[,，、\s]+/).filter(Boolean) : [q.answer.trim()]
      if (labels.length < 2 || !answers.length || answers.some(a => !labels.includes(a))) throw new BadRequestException('正确答案必须对应选项标签；多选用逗号分隔')
    }
  }
}
export function canWrite(attempt: { state: string }, task: { deadline: Date | null; withdrawnAt: Date | null }, now = new Date()) {
  if (!['assigned', 'answering'].includes(attempt.state)) throw new ConflictException('已交卷，不能修改或重做')
  if (task.withdrawnAt) throw new ConflictException('测试已撤回')
  if (task.deadline && task.deadline <= now) throw new ConflictException('已截止，请联系老师延期')
}
export function validateAnswers(questions: TestQuestion[], answers: z.infer<typeof answersSchema>) {
  if (new Set(answers.map(a => a.questionId)).size !== answers.length || answers.some(a => !questions.some(q => q.id === a.questionId))) throw new BadRequestException('作答题目不属于本次试卷或重复')
}
export function objectiveGrade(q: TestQuestion, text: string): number | null {
  if (q.type === 'written') return null
  const normalize = (s: string) => s.normalize('NFKC').trim()
  const canonical = (s: string) => q.type === 'multiple' ? [...new Set(normalize(s).split(/[,，、\s]+/).filter(Boolean))].sort().join(',') : normalize(s)
  return canonical(text) === canonical(q.answer) ? q.maxCenti : 0
}
export function studentSnapshot(snapshot: any, published: boolean) {
  if (published) return snapshot
  return { title: snapshot.title, subject: snapshot.subject, questions: snapshot.questions.map((q: TestQuestion) => ({ id: q.id, number: q.number, type: q.type, material: q.material, stem: q.stem, options: q.options, maxCenti: q.maxCenti, imageIds: q.imageIds })) }
}
