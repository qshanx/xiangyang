import { LearningCoreError } from '../../public/v1/errors'
import { readCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import type { ReviewedQuestionPresentation } from '../public/v1/question-supply.interface'

export type ReviewedQuestionSelectionSnapshot = {
  policyVersion: 'reviewed-question-selection.v1'
  items: ReviewedQuestionPresentation[]
  grades: Array<{ questionRef: string; answer: string }>
}

/** Content-private decoder.  Any persisted selection projection must cross this gate. */
export function decodeReviewedQuestionSelectionSnapshot(value: unknown): ReviewedQuestionSelectionSnapshot {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid()
  const snapshot = value as Record<string, unknown>
  if (Object.keys(snapshot).some(key => !['policyVersion', 'items', 'grades'].includes(key))
    || snapshot.policyVersion !== 'reviewed-question-selection.v1' || !Array.isArray(snapshot.items)
    || !Array.isArray(snapshot.grades) || snapshot.items.length === 0 || snapshot.items.length !== snapshot.grades.length) invalid()
  const items = snapshot.items.map(decodeItem)
  const grades = snapshot.grades.map(decodeGrade)
  if (new Set(items.map(item => item.questionRef)).size !== items.length
    || new Set(grades.map(item => item.questionRef)).size !== grades.length
    || items.some((item, index) => item.questionRef !== grades[index].questionRef)) invalid()
  return { policyVersion: 'reviewed-question-selection.v1', items, grades }
}

function decodeItem(value: unknown): ReviewedQuestionPresentation {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid()
  const item = value as Record<string, unknown>
  const allowed = ['questionRef', 'snapshotRef', 'snapshotHash', 'chapterRef', 'primaryKnowledgePointRef', 'sourceLabel', 'type', 'difficulty', 'stem', 'options']
  if (Object.keys(item).some(key => !allowed.includes(key)) || !canonical(item.questionRef, 'question')
    || !/^question-snapshot:[1-9]\d*:[1-9]\d*$/.test(String(item.snapshotRef))
    || !/^[a-f0-9]{64}$/.test(String(item.snapshotHash)) || !canonical(item.chapterRef, 'chapter')
    || !canonical(item.primaryKnowledgePointRef, 'knowledge-point') || !bounded(item.sourceLabel, 200)
    || !['choice', 'single_choice', 'multiple_choice', 'true_false', 'fill_blank'].includes(String(item.type))
    || typeof item.difficulty !== 'number' || ![1, 2, 3].includes(item.difficulty)
    || !bounded(item.stem, 20000) || !Array.isArray(item.options)) invalid()
  const options = item.options.map(decodeOption)
  if (String(item.type) === 'fill_blank' ? options.length !== 0 : options.length < 2) invalid()
  const questionId = readCanonicalNumericLearningRef(item.questionRef, 'question')
  if (questionId === null || item.snapshotRef !== `question-snapshot:${questionId}:${String(item.snapshotRef).split(':')[2]}`) invalid()
  return { questionRef: item.questionRef as string, snapshotRef: item.snapshotRef as string,
    snapshotHash: item.snapshotHash as string, chapterRef: item.chapterRef as string,
    primaryKnowledgePointRef: item.primaryKnowledgePointRef as string, sourceLabel: item.sourceLabel as string,
    type: item.type as string, difficulty: item.difficulty as 1 | 2 | 3, stem: item.stem as string, options }
}

function decodeOption(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid()
  const option = value as Record<string, unknown>
  if (Object.keys(option).some(key => key !== 'label' && key !== 'content') || !bounded(option.label, 10) || !bounded(option.content, 20000)) invalid()
  return { label: option.label as string, content: option.content as string }
}

function decodeGrade(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid()
  const grade = value as Record<string, unknown>
  if (Object.keys(grade).some(key => key !== 'questionRef' && key !== 'answer') || !canonical(grade.questionRef, 'question') || !bounded(grade.answer, 20000)) invalid()
  return { questionRef: grade.questionRef as string, answer: grade.answer as string }
}

function canonical(value: unknown, prefix: string) { return readCanonicalNumericLearningRef(value, prefix) !== null }
function bounded(value: unknown, max: number) { return typeof value === 'string' && value.trim().length > 0 && value.length <= max }
function invalid(): never { throw new LearningCoreError('invalid_state', '题目选择快照损坏') }
