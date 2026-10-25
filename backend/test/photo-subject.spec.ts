import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { photoSubject } from '../src/student/photo-study/photo-subject'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
import { createPhotoUploadedContent } from '../src/student/student-uploaded-wrong-question.service'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'

test('recognition preserves fixed subjects and makes ambiguous or missing labels unclassified', async () => {
  const model = { id: 1, provider: 'zhipu', modelCode: 'glm-5.3-flash', connectionStatus: 1 }
  const service = new StudentWrongQuestionAiAnalysisService({ aiModel: { findMany: async () => [model] }, $executeRaw: async () => 1 } as any,
    {} as any, {} as any, ChatGatewayRouting.disabled())
  let subject: unknown
  ;(service as any).photoRequests.complete = async () => JSON.stringify({ title: '原题面', type: 'short_answer', subject, options: [], correctAnswer: '参考', userAnswer: '', recognitionEvidence: { complete: true, missing: [], answerStatus: 'blank' } })
  for (const [input, expected] of [['数学', '数学'], ['英语', '英语'], [' 语文 ', '语文'], ['生物', '生物'], ['地理', '地理'], [null, null], [undefined, null], ['', null], ['unknown', null], ['可能是数学', null], ['语文或英语', null], ['第一次月考', null], [{ name: '数学' }, null]]) {
    subject = input
    const card = await service.recognizePhotoStudyQuestionImage({ mimeType: 'image/png', data: Buffer.from('synthetic-only') })
    assert.equal(card.subject, expected, JSON.stringify(input))
    assert.equal(card.title, '原题面')
    assert.equal(card.recognitionEvidence?.complete, true)
  }
})

test('content enrollment resolves only fixed catalog subjects without creating a guessed catalog row', async () => {
  const lookups: string[] = [], saved: any[] = []
  const tx: any = {
    subject: { findFirst: async ({ where }: any) => { lookups.push(where.name); return where.name === '数学' ? { id: 3 } : null } },
    questionBank: { findFirst: async () => ({ id: 9 }) },
    question: { create: async ({ data }: any) => { saved.push(data); return { id: saved.length, ...data } } },
  }
  const card: any = { title: '保留的题目', type: 'short_answer', options: [], correctAnswer: '', difficulty: 1 }
  for (const [subject, expected] of [['数学', 3], ['英语', null], ['可能是数学', null], ['第一次月考', null], [null, null]]) {
    const question = await createPhotoUploadedContent(tx, 7, { ...card, subject }, 'synthetic-source')
    assert.equal(question.subjectId, expected)
    assert.equal(question.title, card.title)
  }
  assert.deepEqual(lookups, ['数学', '英语'])
  assert.equal(photoSubject('数学/英语'), null)
})
