import { createHash } from 'node:crypto'
import type { DialogueQuestion, DialogueTurn, ObjectivePracticeVerification } from './wrong-question-dialogue-practice'
import { readCoachJudgment, validateCoachAnswer, type CoachTask } from './wrong-question-card-protocol'

type TextObjectiveType = 'single_choice' | 'multiple_choice' | 'true_false'

export function objectiveStemRequiresReason(prompt: string) {
  return /(?:^|[，,。；;？！?!：:]|并|且|请|必须|(?<!不)需要|(?<![不无])须)\s*(?:简要|详细|分别)?(?:说明|写出|给出|解释|简述|说说)(?:你的)?(?:(?:判断|选择)的?)?(?:理由|依据|推理过程|解题过程)(?=$|[\s，,。；;？！?!：:（(])/u.test(prompt)
    || /(?:^|[.!?;]\s*|\b(?:and|then)\s+)(?:please\s+)?(?:explain\s+(?:your\s+(?:answer|reasoning|choice)|why\b[^.!?;]*)|give\s+a\s+reason|justify\s+your\s+answer|show\s+your\s+work)(?=$|[.!?;])/i.test(prompt)
}

export function objectiveDialogueQuestion(task: CoachTask): DialogueQuestion | undefined {
  if (task.type === 'open' || task.type === 'fill_blank') return
  const options = task.options?.map(({ label, text: content }) => ({ label, content }))
    ?? (task.type === 'true_false' ? ['正确', '错误'].map(label => ({ label, content: label })) : undefined)
  const question: DialogueQuestion = {
    questionType: task.type, responseMode: task.type === 'true_false' ? 'judgment' : 'choice',
    multiple: task.type === 'multiple_choice', prompt: task.stem, options, requireReason: task.requireReason,
    answer: '', rubric: '',
  }
  if (objectivePracticeType(question)) return question
}

export function objectivePracticeType(question: DialogueQuestion): TextObjectiveType | undefined {
  const { responseMode, questionType, multiple, requireReason, diagram, options } = question
  if (requireReason || diagram || question.blanks?.length || !options || options.length < 2 || !question.prompt?.trim()
    || objectiveStemRequiresReason(question.prompt)) return
  if (new Set(options.map(option => option.label)).size !== options.length) return
  const visualMaterial = /如图|下图|图中|!\[[^\]]*\]\s*[(\[]|<\s*(?:img|svg)\b|\x60{3}(?:geometry|geometry-dsl|geom|math-diagram)\b/i
  if (visualMaterial.test(question.prompt) || options.some(option => visualMaterial.test(option.content))) return
  if (responseMode === 'judgment' && (!questionType || questionType === 'true_false') && !multiple
    && readCoachJudgment(options)) return 'true_false'
  if (responseMode !== 'choice') return
  if ((!questionType || questionType === 'single_choice') && !multiple) return 'single_choice'
  if ((!questionType && multiple) || (questionType === 'multiple_choice' && multiple !== false)) return 'multiple_choice'
}

export function canonicalObjectiveAnswer(question: DialogueQuestion, type: TextObjectiveType, answer: string) {
  return validateCoachAnswer({ type, options: question.options!.map(({ label, content }) => ({ label, text: content })) }, answer)
    .split(',').map(label => label.trim()).sort().join(',')
}

export function readObjectiveReference(question: DialogueQuestion, type: TextObjectiveType, answer: unknown) {
  if (typeof answer !== 'string' || !answer.trim() || answer.length > 1000) return
  try {
    return canonicalObjectiveAnswer(question, type, answer)
  } catch {
    // A model reference must use the actual labels allowed by this question.
  }
}

export function checkedOptionAnswer(options: readonly { label: string }[], candidate: unknown, multiple = false): string | undefined {
  if (!Array.isArray(candidate) || candidate.length !== options.length) return
  const byLabel = new Map(candidate.map(option => [option?.label, option?.correct]))
  if (byLabel.size !== options.length || options.some(({ label }) => typeof byLabel.get(label) !== 'boolean')) return
  const correct = options.filter(({ label }) => byLabel.get(label) === true).map(({ label }) => label)
  if (correct.length === 1 || multiple && correct.length > 1) return correct.sort().join(',')
}

function fingerprint(question: DialogueQuestion, type: TextObjectiveType) {
  return createHash('sha256').update(JSON.stringify([
    type, question.prompt, question.options!.map(({ label, content }) => [label, content]),
  ])).digest('hex')
}

export function objectivePracticeVerification(
  question: DialogueQuestion, type: TextObjectiveType, answer: string, explanation?: string,
): ObjectivePracticeVerification {
  return { answer, fingerprint: fingerprint(question, type), verifiedAt: new Date().toISOString(), ...(explanation ? { explanation } : {}) }
}

export function savedObjectivePracticeAnswer(question: DialogueQuestion, type: TextObjectiveType) {
  const proof = question.verifiedObjectiveAnswer
  if (objectivePracticeType(question) !== type || !proof || typeof proof.verifiedAt !== 'string' || !Number.isFinite(Date.parse(proof.verifiedAt))
    || typeof proof.answer !== 'string' || proof.fingerprint !== fingerprint(question, type)) return
  if (proof.answer === readObjectiveReference(question, type, proof.answer)) return proof
}

export function gradeObjectivePractice(
  question: DialogueQuestion, type: TextObjectiveType, submitted: string, proof: Pick<ObjectivePracticeVerification, 'answer' | 'explanation'>,
) {
  const verdict = canonicalObjectiveAnswer(question, type, submitted) === proof.answer ? 'correct' : 'incorrect'
  const simpleFeedback = type === 'true_false'
    ? verdict === 'correct' ? '判断正确。' : '本次判断不正确。'
    : verdict === 'correct' ? '选对了。' : '本次选项不正确。'
  const explanation = typeof proof.explanation === 'string' && proof.explanation.length <= 600 ? proof.explanation : undefined
  const feedback = simpleFeedback + (explanation || '')
  return { independentlyAssessed: true, hintProvided: false, target: '当前题核对', reply: feedback,
    decision: 'explain', reason: explanation || simpleFeedback, question: null,
    assessment: { verdict, quote: submitted, feedback } } satisfies DialogueTurn
}
