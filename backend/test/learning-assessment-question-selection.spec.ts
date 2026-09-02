import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { InMemoryQuestionSupply } from '../src/learning-core/content/adapters/in-memory-question-supply'
import { PrismaQuestionSupply } from '../src/learning-core/content/adapters/prisma-question-supply'
import { LearningCoreError } from '../src/learning-core/public/v1/errors'
import { canonicalReviewedQuestionContentHash } from '../src/learning-core/content/implementation/reviewed-question-content'

const question = (id: number, type: string, difficulty: 1 | 2 | 3 = 2) => ({
  questionRef: `question:${id}`,
  chapterRef: 'chapter:41',
  primaryKnowledgePointRef: 'knowledge-point:12',
  sourceLabel: '八年级数学教材',
  origin: 'import',
  analysis: '完整解析',
  type,
  difficulty,
  stem: `题目 ${id}`,
  options: type === 'fill_blank' || type === 'written_response'
    ? []
    : [{ label: 'A', content: '正确项' }, { label: 'B', content: '干扰项' }],
  correctAnswer: type === 'written_response' ? '参考答案' : type === 'fill_blank' ? '填空答案' : 'A',
  ...(type === 'written_response' ? {
    content: { scoringRubric: [{ criterion: '写出关键步骤', points: 2 }, { criterion: '得出正确结论', points: 3 }] },
  } : {}),
  reviewStatus: 'approved' as const,
  reviewVersion: 1,
})

const request = {
  learnerRef: 'student:5', lessonRef: 'lesson:41', knowledgePointRef: 'knowledge-point:12',
  kind: 'post_class' as const, selectionBusinessKey: 'post-class:learning-round:9',
}

test('post-class assessment fixes exactly two choices, two blanks, and one written response', async () => {
  const supply = new InMemoryQuestionSupply([
    question(1, 'choice'), question(2, 'single_choice'), question(3, 'fill_blank'), question(4, 'fill_blank'), question(5, 'written_response'),
  ])

  const selected = await supply.selectForLearningAssessment(request)
  assert.deepEqual(selected.items.map(item => item.type), ['choice', 'single_choice', 'fill_blank', 'fill_blank', 'written_response'])
  assert.equal(selected.gradingSnapshot[4].kind, 'written_response')
  assert.equal('correctAnswer' in selected.items[4], false)
  assert.equal('scoringRubric' in selected.items[4], false)
})

test('post-class assessment fails closed when any required question category is unavailable', async () => {
  const supply = new InMemoryQuestionSupply([
    question(1, 'choice'), question(2, 'single_choice'), question(3, 'fill_blank'), question(4, 'fill_blank'),
  ])
  await assert.rejects(
    () => supply.selectForLearningAssessment(request),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'dependency_unavailable',
  )
})

test('Prisma assessment selection reads only approved, bound question-bank rows and preserves the five-question mix', async () => {
  const rows = [
    question(1, 'choice'), question(2, 'single_choice'), question(3, 'fill_blank'), question(4, 'fill_blank'), question(5, 'written_response'),
  ].map(item => {
    const row: any = {
      id: Number(item.questionRef.slice(9)), type: item.type, title: item.stem, content: item.content ?? {}, correctAnswer: item.correctAnswer,
      analysis: item.analysis, difficulty: item.difficulty, chapterId: 41, knowledgePointId: 12, origin: item.origin,
      sourceLabel: item.sourceLabel, reviewStatus: item.reviewStatus, reviewVersion: item.reviewVersion, authoringState: 'published_ready', status: 1,
      options: item.options.map(option => ({ ...option, isCorrect: option.label === item.correctAnswer ? 1 : 0 })), knowledgePoints: [{ knowledgePointId: 12 }], contentHash: '',
    }
    row.contentHash = canonicalReviewedQuestionContentHash(row)
    return row
  })
  let where: any
  const supply = new PrismaQuestionSupply({ question: { findMany: async (input: any) => { where = input.where; return rows } } } as never)

  const selected = await supply.selectForLearningAssessment(request)
  assert.deepEqual(selected.items.map(item => item.type), ['choice', 'single_choice', 'fill_blank', 'fill_blank', 'written_response'])
  assert.deepEqual(where.type.in, ['choice', 'single_choice', 'multiple_choice', 'true_false', 'fill_blank', 'written_response'])
})
