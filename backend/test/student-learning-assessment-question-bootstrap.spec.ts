import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { StudentLearningAssessmentQuestionBootstrapService } from '../src/student/student-learning-assessment-question-bootstrap.service'
import { canonicalReviewedQuestionContentHash } from '../src/learning-core/content/implementation/reviewed-question-content'

function question(type: 'choice' | 'fill_blank' | 'written_response', index: number) {
  const base = {
    type,
    title: `${type} ${index}`,
    correctAnswer: type === 'choice' ? 'A' : '标准答案',
    analysis: '完整解析',
    difficulty: 2,
    chapterId: 7,
    knowledgePointId: 9,
    origin: 'ai_generated',
    sourceLabel: 'AI 生成 · 教材依据',
    content: type === 'written_response' ? { scoringRubric: [{ criterion: '写出关键步骤', points: 1 }] } : { provenance: { source: 'textbook' } },
    options: type === 'choice'
      ? [{ label: 'A', content: '正确项', isCorrect: 1 }, { label: 'B', content: '错误项', isCorrect: 0 }]
      : [],
  }
  return {
    ...base,
    contentHash: canonicalReviewedQuestionContentHash(base),
    reviewStatus: 'approved',
    status: 1,
    authoringState: 'published_ready',
    knowledgePoints: [{ knowledgePointId: 9 }],
  }
}

function service(questions: ReturnType<typeof question>[]) {
  const prisma = {
    chapter: { findFirst: async () => ({ id: 7 }) },
    knowledgePoint: { findFirst: async () => ({ id: 9 }) },
    question: { findMany: async () => questions },
  }
  return new StudentLearningAssessmentQuestionBootstrapService(prisma as any)
}

test('student assessment only accepts the fixed teacher-prepared question bank baseline', async () => {
  const questions = [
    question('choice', 1), question('choice', 2), question('choice', 3), question('choice', 4),
    question('fill_blank', 5), question('fill_blank', 6), question('fill_blank', 7),
    question('written_response', 8),
  ]
  await service(questions).ensure({ lessonId: 7, knowledgePointId: 9, kind: 'pre_class' })
  await service(questions).ensure({ lessonId: 7, knowledgePointId: 9, kind: 'post_class' })
})

test('student assessment reports the teacher action when the fixed bank is incomplete', async () => {
  await assert.rejects(
    () => service([question('choice', 1), question('fill_blank', 2)]).ensure({ lessonId: 7, knowledgePointId: 9, kind: 'pre_class' }),
    /题库待准备/,
  )
})
