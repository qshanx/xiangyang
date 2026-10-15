import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { EventEmitter } from 'node:events'
import { mkdtemp, writeFile, rm, access } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { StudentUploadedWrongQuestionService } from '../src/student/student-uploaded-wrong-question.service'
import { StudentUploadedWrongQuestionController } from '../src/student/student-uploaded-wrong-question.controller'

const bytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADklEQVR4nGP4DwYMEAoAU7oL9ZisIGcAAAAASUVORK5CYII=', 'base64')
const card = { title: '如图，证明 BD=CD', type: 'short_answer', subject: '数学', knowledgePoints: ['全等三角形'], difficulty: 2, userAnswer: '不会', correctAnswer: 'BD=CD', errorReason: '待确认', remediation: '', stepHints: [], analysis: '', pitfalls: [], options: [], variants: [], diagramDescription: 'D在BC上，E为AD中点，AF平行BC。' }
function fixture() {
  let draft: any, image: any, row: any
  const aiInputs: any[] = []
  const prisma: any = {
    studentUploadedWrongQuestionDraft: { create: async ({ data }: any) => (draft = { ...data, id: 1 }), findFirst: async () => draft, updateMany: async () => ({ count: 1 }), update: async () => ({}), deleteMany: async () => ({ count: 0 }) },
    studentWrongQuestionSourceImage: {
      create: async ({ data }: any) => (image = { ...data, id: 1 }),
      findFirst: async ({ where }: any) => image && image.wrongQuestionId === where.wrongQuestionId ? image : null,
      updateMany: async ({ where, data }: any) => { if (image?.draftId !== where.draftId) return { count: 0 }; Object.assign(image, data); return { count: 1 } },
      deleteMany: async () => ({ count: 0 }),
    },
    subject: { findFirst: async () => null }, knowledgePoint: { findMany: async () => [] },
    questionBank: { findFirst: async () => ({ id: 1 }), update: async () => ({}) },
    question: { create: async ({ data }: any) => ({ ...data, id: 2, options: [], knowledgePoints: [], subject: null }), update: async () => ({}) },
    wrongQuestion: { create: async ({ data }: any) => (row = { ...data, id: 7, question: { title: card.title, type: card.type, options: [], knowledgePoints: [], subject: null } }),
      findFirst: async ({ where }: any) => row && where.id === row.id && where.userId === row.userId ? row : null,
      updateMany: async ({ data }: any) => { Object.assign(row, data); return { count: 1 } } },
    studentUploadedWrongQuestionTrainingSet: { findFirst: async () => null },
  }
  prisma.$transaction = async (run: any) => run(prisma)
  const ai: any = { recognizeUploadedQuestionImage: async () => card, recognizeUploadedQuestionImageStream: async function* () { yield { type: 'completed', recognized: card } }, guideWrongQuestion: async (input: any) => { aiInputs.push(input); return { reply: '先看中点条件。', nextStep: 'guide' } } }
  return { prisma, ai, aiInputs, service: new StudentUploadedWrongQuestionService(prisma, ai), row: () => row }
}

for (const stream of [false, true]) test(`原图在${stream ? '流式' : '普通'}识别清理临时文件后仍可恢复，且只允许题目本人读取`, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'source-image-regression-'))
  const path = join(dir, 'question.png'); await writeFile(path, bytes)
  const f = fixture(), controller = new StudentUploadedWrongQuestionController(f.service)
  const file: any = { path, filename: 'question.png', originalname: 'question.png', mimetype: 'image/png', size: bytes.length }
  try {
    if (stream) await controller.recognizeStream(file, { user: { id: 8, roles: ['student'] } }, Object.assign(new EventEmitter(), { status() { return this }, setHeader() {}, flushHeaders() {}, write() {}, end() {} }) as any)
    else await controller.recognize(file, { user: { id: 8, roles: ['student'] } })
    await assert.rejects(access(path))
    await f.service.confirm(8, { draftId: 1 })
    const restored = new StudentUploadedWrongQuestionService(f.prisma, f.ai)
    const source = await (restored as any).sourceImage(8, 7)
    assert.deepEqual(source.data, bytes)
    assert.equal(source.mimeType, 'image/png')
    await assert.rejects((restored as any).sourceImage(9, 7), /错题不存在/)
    assert.equal((await restored.coaching(8, 7) as any).question.hasSourceImage, true)
    assert.ok(!JSON.stringify(await restored.coaching(8, 7)).includes(bytes.toString('base64')))
    await restored.coachMessage(8, 7, { version: 0, requestId: 'source-image-1', message: '下一步呢' })
    assert.equal(f.aiInputs[0].question.diagramDescription, card.diagramDescription)
    assert.equal(f.aiInputs[0].sourceImage, undefined)
    await restored.coachMessage(8, 7, { version: 1, requestId: 'source-image-2', message: '帮我看看图', useSourceImage: true })
    assert.equal(f.aiInputs[1].sourceImage, undefined, '辅导接口不因额外参数外发原图')
  } finally { await rm(dir, { recursive: true, force: true }) }
})
