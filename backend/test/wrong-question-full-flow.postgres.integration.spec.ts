import * as assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PrismaClient } from '@prisma/client'
import { test } from 'node:test'
import { StudentUploadedWrongQuestionService } from '../src/student/student-uploaded-wrong-question.service'

const databaseUrl = process.env.WRONG_QUESTION_ACCEPTANCE_DATABASE_URL
const sourceImage = process.env.WRONG_QUESTION_ACCEPTANCE_IMAGE

const card = {
  title: '完全平方公式：$x^2-6x+9$', type: 'single_choice', subject: '数学', knowledgePoints: ['完全平方公式'], difficulty: 2,
  userAnswer: 'B', correctAnswer: 'A', errorReason: '把中间项的符号看反了', remediation: '展开后核对中间项。',
  stepHints: ['先看两端平方，再核对中间项'], analysis: '$x^2-6x+9=(x-3)^2$', pitfalls: ['忽略中间项的符号'],
  options: [{ label: 'A', content: '$(x-3)^2$' }, { label: 'B', content: '$(x+3)^2$' }], variants: [],
}

function practiceTurn(context: any) {
  const current = context.practice.rounds.at(-1)
  if (!current) return {
    hintProvided: false, target: '完全平方公式的中间项', reply: '请作答。', decision: 'ask', reason: '检验公式辨认', assessment: null,
    question: { responseMode: 'open', prompt: '为什么 $x^2-6x+9$ 不是 $(x+3)^2$？', answer: '中间项符号不同', rubric: '说明 $(x+3)^2$ 的中间项是 $+6x$。' },
  }
  const answer = String(context.message).trim()
  if (current.responses.length === 0) return {
    hintProvided: false, target: '完全平方公式的中间项', reply: '判断正确。再用一个新的角度核对。', decision: 'ask', reason: '继续检验',
    assessment: { verdict: 'correct', quote: answer, feedback: '你抓住了中间项的符号。' },
    question: { responseMode: 'open', prompt: '把 $(x-3)^2$ 展开后，中间项是什么？', answer: '-6x', rubric: '写出中间项为 $-6x$。' },
  }
  return {
    hintProvided: false, target: '完全平方公式的中间项', reply: '回答完成。', decision: 'finish', reason: '两次独立正确',
    assessment: { verdict: 'correct', quote: answer, feedback: '正确，已经能用展开核对。' }, question: null,
  }
}

test('用户图片经过上传、学习地图、费曼、变式、反思的完整后端流程', { skip: !databaseUrl || !sourceImage, timeout: 60000 }, async () => {
  const url = new URL(databaseUrl!)
  assert.ok(['127.0.0.1', 'localhost'].includes(url.hostname), '验收只能连接本地数据库')
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl! } } })
  const bytes = await readFile(sourceImage!)
  const recognizedImages: Buffer[] = []
  const coach: any = {
    recognizeUploadedQuestionImage: async (image: any) => { recognizedImages.push(Buffer.from(image.data)); return card },
    learningMap: async () => '## 关键知识\n\n完全平方公式的中间项是两个数乘积的两倍。\n\n## 怎样检查\n\n展开后核对一次项。',
    discussLearning: async ({ mode }: any) => ({ reply: mode === 'review' ? '请写下下次先检查哪一步。' : '请用自己的话说明中间项为什么是负数。' }),
    dialoguePracticeTurn: async (context: any) => practiceTurn(context),
  }
  const service = new StudentUploadedWrongQuestionService(prisma, coach)
  const user = await prisma.user.create({ data: { username: `acceptance-${Date.now()}`, password: 'test-only', name: '错题验收用户' } })
  let wrongQuestionId = 0
  const request = async (action: string, message = '', viewPhase?: string, questionId?: string) => {
    assert.ok(wrongQuestionId, '错题必须先入库')
    const snapshot: any = await service.coaching(user.id, wrongQuestionId)
    const actionKey = action.replace(/_/g, '-')
    return service.learningAction(user.id, wrongQuestionId, { action, message, ...(viewPhase ? { viewPhase } : {}), ...(questionId ? { questionId } : {}), version: snapshot.version, requestId: `acceptance-${actionKey}-${snapshot.version}` })
  }
  try {
    const upload = await service.recognize(user.id, { path: sourceImage!, filename: 'acceptance.png', originalname: 'acceptance.png', mimetype: 'image/png', size: bytes.length })
    assert.equal(upload.recognized.title, card.title)
    assert.deepEqual(recognizedImages, [bytes], '图片原字节必须进入后端识别入口')

    const confirmed = await service.confirm(user.id, { draftId: upload.draftId })
    wrongQuestionId = confirmed.wrongQuestionId
    const restored = await service.sourceImage(user.id, wrongQuestionId)
    assert.deepEqual(restored.data, bytes, '确认后必须能恢复同一张原图')

    let snapshot: any = await service.prepareLearningMap(user.id, wrongQuestionId)
    assert.match(snapshot.learningMap.content, /中间项/)

    snapshot = await request('navigate', '', 'explain')
    assert.equal(snapshot.viewPhase, 'explain')
    assert.match(snapshot.messages.at(-1).content, /中间项/)

    snapshot = await request('navigate', '', 'practice')
    assert.equal(snapshot.viewPhase, 'practice')
    assert.equal(snapshot.dialoguePractice.rounds.length, 1)
    const first = snapshot.dialoguePractice.rounds[0]

    snapshot = await request('dialogue_answer', '因为 $(x+3)^2$ 的中间项是 $+6x$', undefined, first.id)
    assert.equal(snapshot.dialoguePractice.progress.correctStreak, 1)
    const second = snapshot.dialoguePractice.rounds.at(-1)

    snapshot = await request('dialogue_answer', '展开后中间项是 $-6x$', undefined, second.id)
    assert.equal(snapshot.dialoguePractice.status, 'complete')
    assert.equal(snapshot.dialoguePractice.endReason, 'passed')

    snapshot = await request('navigate', '', 'review')
    assert.equal(snapshot.viewPhase, 'review')
    snapshot = await service.reflectCoaching(user.id, wrongQuestionId, { reflection: '下次先展开并核对中间项的符号。' })
    assert.match(snapshot.reflection, /展开/)
  } finally {
    await prisma.$disconnect()
  }
})
