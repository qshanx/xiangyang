export type LessonFiveStepStatus = 'pending' | 'in_progress' | 'completed' | 'not_applicable'

export type LessonFiveStep = Readonly<{
  step: number
  title: string
  status: LessonFiveStepStatus
}>

export type LessonFiveStepProgress = Readonly<{
  lessonRef: string
  lessonTitle: string
  attempt: number
  state: 'active' | 'completed'
  currentStep: number
  revision: number
  completedAt: string | null
  steps: ReadonlyArray<LessonFiveStep>
  preClassKnowledgePointRef: string | null
  preClassConversationRef: string | null
  preClassReason: 'previous_learning_review_available' | 'first_learning'
  latestCompletedRoundRef: string | null
}>

const TITLES = ['课前小测', '引导学习', '题型归纳', '课后小测', '反思复盘']
const STATUSES = ['pending', 'in_progress', 'completed', 'not_applicable']

export function decodeLessonFiveStepProgress(value: unknown): LessonFiveStepProgress {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('lesson_five_step_invalid')
  const row = value as Record<string, unknown>
  if (!/^lesson:[1-9]\d*$/.test(String(row.lessonRef ?? ''))) throw new Error('lesson_five_step_invalid')
  if (typeof row.lessonTitle !== 'string' || !['active', 'completed'].includes(String(row.state))) throw new Error('lesson_five_step_invalid')
  if (!Number.isSafeInteger(row.attempt) || !Number.isSafeInteger(row.currentStep) || !Number.isSafeInteger(row.revision)) throw new Error('lesson_five_step_invalid')
  if (!Array.isArray(row.steps) || row.steps.length !== 5) throw new Error('lesson_five_step_invalid')
  const steps = row.steps.map((item, index) => {
    if (!item || typeof item !== 'object') throw new Error('lesson_five_step_invalid')
    const step = item as Record<string, unknown>
    if (step.step !== index + 1 || step.title !== TITLES[index] || !STATUSES.includes(String(step.status))) throw new Error('lesson_five_step_invalid')
    return Object.freeze({ step: index + 1, title: TITLES[index], status: step.status as LessonFiveStepStatus })
  })
  if (row.preClassKnowledgePointRef !== null && !/^knowledge-point:[1-9]\d*$/.test(String(row.preClassKnowledgePointRef))) throw new Error('lesson_five_step_invalid')
  if (row.preClassConversationRef !== null && !/^chat-session:[1-9]\d*$/.test(String(row.preClassConversationRef))) throw new Error('lesson_five_step_invalid')
  if (!['previous_learning_review_available', 'first_learning'].includes(String(row.preClassReason))) throw new Error('lesson_five_step_invalid')
  if (row.latestCompletedRoundRef !== null && !/^learning-round:[1-9]\d*$/.test(String(row.latestCompletedRoundRef))) throw new Error('lesson_five_step_invalid')
  return Object.freeze({
    lessonRef: String(row.lessonRef),
    lessonTitle: String(row.lessonTitle),
    attempt: row.attempt as number,
    state: row.state as 'active' | 'completed',
    currentStep: row.currentStep as number,
    revision: row.revision as number,
    completedAt: typeof row.completedAt === 'string' ? row.completedAt : null,
    steps: Object.freeze(steps),
    preClassKnowledgePointRef: row.preClassKnowledgePointRef as string | null,
    preClassConversationRef: row.preClassConversationRef as string | null,
    preClassReason: row.preClassReason as LessonFiveStepProgress['preClassReason'],
    latestCompletedRoundRef: row.latestCompletedRoundRef as string | null,
  })
}
