import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { StudentUploadedWrongQuestionService } from '../src/student/student-uploaded-wrong-question.service'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'

test('#538: 上传错题五题训练的判分忽略 LaTeX 包裹与大小写，且不删小数点、不压上标', async () => {
  const questionIds = [1, 2, 3, 4, 5]
  const questions = [
    { id: 1, title: 'x', options: [], correctAnswer: '$(x-6)^2$', analysis: '' },
    { id: 2, title: 'x', options: [], correctAnswer: '2.5', analysis: '' },
    { id: 3, title: 'x', options: [], correctAnswer: '2³', analysis: '' },
    { id: 4, title: 'x', options: [], correctAnswer: 'B', analysis: '' },
    { id: 5, title: 'x', options: [], correctAnswer: '２．５', analysis: '' },
  ]
  let savedResults: any = null
  const coachingState = { version: 3, phase: 'practice', messages: [] }
  const prisma: any = {
    $transaction: async (work: any) => work(prisma),
    $queryRaw: async () => [{ coachingState }],
    wrongQuestion: {
      findFirst: async () => ({ id: 9, userId: 8, coachingState }),
      updateMany: async () => ({ count: 1 }),
      update: async () => ({}),
    },
    studentUploadedWrongQuestionTrainingSet: {
      findFirst: async () => ({ id: 100, userId: 8, wrongQuestionId: 9, status: 'active', attempt: 1, questionIds }),
      updateMany: async () => ({ count: 1 }),
      update: async ({ data }: any) => { savedResults = data.submittedAnswers },
    },
    question: {
      findMany: async ({ where }: any) => questions.filter(question => where.id.in.includes(question.id)),
    },
  }
  const ai = new StudentWrongQuestionAiAnalysisService(prisma, {} as any, {} as any, {} as any)
  const service = new StudentUploadedWrongQuestionService(prisma, ai)

  await service.submitTraining(8, 9, {
    answers: [
      { questionId: 1, answer: '(x-6)^2' }, // LaTeX 包裹差异 → 判对（#538 原例）
      { questionId: 2, answer: '25' }, // 小数点 2.5 ≠ 25 → 判错（R2 回归）
      { questionId: 3, answer: '23' }, // 上标 2³ ≠ 23 → 判错（R3 回归）
      { questionId: 4, answer: 'b' }, // 大小写 → 判对
      { questionId: 5, answer: '25' }, // 全角小数点 ２．５ ≠ 25 → 判错（第二轮复评补充）
    ],
  })

  const byId = Object.fromEntries(savedResults.map((result: any) => [result.questionId, result.correct]))
  assert.equal(byId[1], true, 'LaTeX 包裹的正确答案应判对')
  assert.equal(byId[2], false, '小数点被删会误判，应判错')
  assert.equal(byId[3], false, '上标被压平会误判，应判错')
  assert.equal(byId[4], true, '大小写差异应判对')
  assert.equal(byId[5], false, '全角小数点被删会误判，应判错')
})

test('#538: 上传错题五题训练将全角小数和半角小数判为同一答案', async () => {
  const questionIds = [1, 2, 3, 4, 5]
  let savedResults: any = null
  const coachingState = { version: 3, phase: 'practice', messages: [] }
  const prisma: any = {
    $transaction: async (work: any) => work(prisma),
    $queryRaw: async () => [{ coachingState }],
    wrongQuestion: {
      findFirst: async () => ({ id: 9, userId: 8, coachingState }),
      updateMany: async () => ({ count: 1 }),
    },
    studentUploadedWrongQuestionTrainingSet: {
      findFirst: async () => ({ id: 100, userId: 8, wrongQuestionId: 9, status: 'active', attempt: 1, questionIds }),
      updateMany: async () => ({ count: 1 }),
      update: async ({ data }: any) => { savedResults = data.submittedAnswers },
    },
    question: { findMany: async () => questionIds.map(id => ({ id, title: 'x', options: [], correctAnswer: id === 1 ? '２．５' : 'A', analysis: '' })) },
  }
  const service = new StudentUploadedWrongQuestionService(prisma, new StudentWrongQuestionAiAnalysisService(prisma, {} as any, {} as any, {} as any))
  await service.submitTraining(8, 9, { answers: questionIds.map(questionId => ({ questionId, answer: questionId === 1 ? '2.5' : 'A' })) })
  assert.equal(savedResults.find((result: any) => result.questionId === 1).correct, true)
})
