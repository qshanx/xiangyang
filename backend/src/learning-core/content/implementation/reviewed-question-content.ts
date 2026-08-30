import { createHash } from 'node:crypto'

export type ReviewedQuestionContent = {
  type: string
  title: string
  correctAnswer: string
  analysis: string | null
  difficulty: number
  chapterId: number | null
  knowledgePointId: number | null
  origin: string
  sourceLabel: string | null
  options: Array<{ label: string; content: string; isCorrect: number }>
}

/** The one canonical content gate shared by legacy review and author publishing. */
export function isCompleteReviewedQuestionContent(question: ReviewedQuestionContent) {
  const objective = ['choice', 'single_choice', 'multiple_choice', 'true_false', 'fill_blank'].includes(question.type)
  const hasOptions = question.type === 'fill_blank'
    ? question.options.length === 0
    : question.options.length >= 2
      && question.options.every(option => option.label.trim() && option.content.trim())
      && question.options.some(option => option.isCorrect === 1 && (option.label === question.correctAnswer || option.content === question.correctAnswer))
  return objective && [1, 2, 3].includes(question.difficulty) && hasOptions
    && Boolean(question.title.trim() && question.correctAnswer.trim() && question.analysis?.trim() && question.origin.trim() && question.sourceLabel?.trim())
}

export function canonicalReviewedQuestionContentHash(question: ReviewedQuestionContent) {
  return createHash('sha256').update(JSON.stringify({
    type: question.type,
    title: question.title,
    correctAnswer: question.correctAnswer,
    analysis: question.analysis,
    difficulty: question.difficulty,
    chapterId: question.chapterId,
    knowledgePointId: question.knowledgePointId,
    origin: question.origin,
    sourceLabel: question.sourceLabel,
    options: question.options,
  })).digest('hex')
}
