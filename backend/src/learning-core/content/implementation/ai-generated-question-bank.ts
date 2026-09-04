import { LearningCoreError } from '../../public/v1/errors'
import { readCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import { canonicalReviewedQuestionContentHash } from './reviewed-question-content'

type GeneratedOption = { label: string; content: string }
type GeneratedQuestion = { type: 'choice' | 'single_choice' | 'multiple_choice' | 'true_false' | 'fill_blank'; stem: string; difficulty: 1 | 2 | 3; options: GeneratedOption[]; correctAnswer: string; analysis: string }

export type IngestAiGeneratedQuestionsCommand = {
  requesterRef: string
  courseRef: string
  lessonRef: string
  knowledgePointRef: string
  source: { bindingRef: string; documentVersionRef: string; chunkRefs: string[] }
  modelRef: string
  promptVersion: string
  generatedAt: string
  questions: GeneratedQuestion[]
}

type Store = {
  courseContentScopeBinding: { findFirst(args: unknown): Promise<{ lessonId: number; documentVersion: { versionRef: string }; lesson: { courseId: number } } | null> }
  knowledgePoint: { findFirst(args: unknown): Promise<{ id: number } | null> }
  questionBank: { findUnique(args: unknown): Promise<{ id: number } | null> }
  question: { create(args: unknown): Promise<{ id: number }> }
}

/**
 * Content-owned ingestion seam.  The caller supplies structured model output;
 * this owner alone turns valid, bound output into selectable course questions.
 */
export class AiGeneratedQuestionBank {
  constructor(private readonly store: Store) {}

  async ingest(command: IngestAiGeneratedQuestionsCommand): Promise<Array<{ questionRef: string }>> {
    const ids = this.validate(command)
    const binding = await this.store.courseContentScopeBinding.findFirst({
      where: { bindingRef: command.source.bindingRef, lessonId: ids.lessonId, status: 'active', documentVersion: { versionRef: command.source.documentVersionRef, status: 'ready' }, lesson: { courseId: ids.courseId } },
      select: { lessonId: true, documentVersion: { select: { versionRef: true } }, lesson: { select: { courseId: true } } },
    })
    if (!binding || binding.lessonId !== ids.lessonId || binding.lesson.courseId !== ids.courseId || binding.documentVersion.versionRef !== command.source.documentVersionRef) throw invalid()
    const knowledgePoint = await this.store.knowledgePoint.findFirst({ where: { id: ids.knowledgePointId, chapterId: ids.lessonId }, select: { id: true } })
    const bank = await this.store.questionBank.findUnique({ where: { courseId: ids.courseId }, select: { id: true } })
    if (!knowledgePoint || !bank) throw invalid()

    const provenance = {
      schemaVersion: 'ai-question-provenance.v1', origin: 'ai_generated',
      source: { bindingRef: command.source.bindingRef, documentVersionRef: command.source.documentVersionRef, chunkRefs: [...new Set(command.source.chunkRefs)] },
      generation: { modelRef: command.modelRef, promptVersion: command.promptVersion, generatedAt: command.generatedAt },
    }
    const result: Array<{ questionRef: string }> = []
    for (const item of command.questions) {
      const options = item.options.map((option, index) => ({ label: option.label.trim(), content: option.content.trim(), isCorrect: option.label.trim() === item.correctAnswer.trim() || option.content.trim() === item.correctAnswer.trim() ? 1 : 0, sortOrder: index }))
      const contentHash = canonicalReviewedQuestionContentHash({ type: item.type, title: item.stem.trim(), correctAnswer: item.correctAnswer.trim(), analysis: item.analysis.trim(), difficulty: item.difficulty, chapterId: ids.lessonId, knowledgePointId: ids.knowledgePointId, origin: 'ai_generated', sourceLabel: 'AI 生成 · 教材依据', options })
      const question = await this.store.question.create({ data: {
        questionBankId: bank.id, type: item.type, title: item.stem.trim(), content: { provenance }, analysis: item.analysis.trim(), correctAnswer: item.correctAnswer.trim(),
        difficulty: item.difficulty, status: 1, origin: 'ai_generated', sourceRef: command.source.bindingRef, sourceLabel: 'AI 生成 · 教材依据', reviewStatus: 'approved', reviewVersion: 1, contentHash, authoringState: 'published_ready',
        createdById: ids.requesterId, chapterId: ids.lessonId, knowledgePointId: ids.knowledgePointId,
        knowledgePoints: { create: [{ knowledgePointId: ids.knowledgePointId }] },
        options: { create: options },
      } })
      result.push({ questionRef: `question:${question.id}` })
    }
    return result
  }

  private validate(command: IngestAiGeneratedQuestionsCommand) {
    const requesterId = readCanonicalNumericLearningRef(command?.requesterRef, 'student')
    const courseId = readCanonicalNumericLearningRef(command?.courseRef, 'course')
    const lessonId = readCanonicalNumericLearningRef(command?.lessonRef, 'lesson')
    const knowledgePointId = readCanonicalNumericLearningRef(command?.knowledgePointRef, 'knowledge-point')
    const sourceOk = /^course-content-binding:[0-9a-f-]{36}$/.test(command?.source?.bindingRef || '') && /^document-version:[^\s]{1,100}$/.test(command?.source?.documentVersionRef || '') && Array.isArray(command?.source?.chunkRefs) && command.source.chunkRefs.length > 0 && command.source.chunkRefs.every(ref => /^chunk:[1-9]\d*$/.test(ref))
    if (requesterId === null || courseId === null || lessonId === null || knowledgePointId === null || !sourceOk || !bounded(command.modelRef, 100) || !bounded(command.promptVersion, 100) || !instant(command.generatedAt) || !Array.isArray(command.questions) || command.questions.length < 1 || command.questions.length > 8 || command.questions.some(item => !validQuestion(item))) throw invalid()
    return { requesterId, courseId, lessonId, knowledgePointId }
  }
}

function validQuestion(item: GeneratedQuestion) {
  if (!item || !['choice', 'single_choice', 'multiple_choice', 'true_false', 'fill_blank'].includes(item.type) || !bounded(item.stem, 20_000) || ![1, 2, 3].includes(item.difficulty) || !bounded(item.correctAnswer, 20_000) || !bounded(item.analysis, 20_000) || !Array.isArray(item.options)) return false
  if (item.type === 'fill_blank') return item.options.length === 0
  if (item.options.length < 2 || item.options.length > 8 || item.options.some(option => !bounded(option?.label, 10) || !bounded(option?.content, 20_000)) || new Set(item.options.map(option => option.label.trim())).size !== item.options.length) return false
  return item.options.some(option => option.label.trim() === item.correctAnswer.trim() || option.content.trim() === item.correctAnswer.trim())
}

function bounded(value: unknown, max: number) { return typeof value === 'string' && value.trim().length > 0 && value.length <= max }
function instant(value: unknown) { return typeof value === 'string' && !Number.isNaN(Date.parse(value)) }
function invalid(): never { throw new LearningCoreError('invalid_command', 'AI_GENERATED_QUESTION_INVALID') }
