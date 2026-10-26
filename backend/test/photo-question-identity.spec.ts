import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { photoQuestionIdentity, photoStoredQuestionIdentity } from '../src/learning-core/correction/implementation/photo-question-identity'
import { createPrismaPhotoCollectionOwner } from '../src/learning-core/correction/adapters/prisma/uploaded-wrong-question-state'

const card = { title: '计算 1 - 2', type: 'short_answer', subject: '数学', options: [], userAnswer: '3' }
const question = { title: card.title, type: card.type, content: {}, subject: { name: '数学' }, options: [] }

test('complete question identity excludes learning facts while retaining symbols, subject and ordered labeled options', () => {
  const identity = photoQuestionIdentity(card)
  assert.ok(identity)
  assert.equal(photoQuestionIdentity({ ...card, userAnswer: '-1', correctAnswer: '-1', analysis: '说明', difficulty: 3 }), identity)
  assert.equal(photoQuestionIdentity({ ...card, title: ` ${card.title}\r\n` }), identity)
  for (const change of [{ title: '计算 1 + 2' }, { title: '计算1 - 2' }, { type: 'fill_blank' }, { subject: '物理' }]) {
    assert.notEqual(photoQuestionIdentity({ ...card, ...change }), identity)
  }
  const choice = { ...card, type: 'single_choice', options: [{ label: 'A', content: 'x' }, { label: 'B', content: 'X' }] }
  const choiceId = photoQuestionIdentity(choice)
  assert.ok(choiceId)
  assert.notEqual(photoQuestionIdentity({ ...choice, options: [...choice.options].reverse() }), choiceId)
  assert.notEqual(photoQuestionIdentity({ ...choice, options: [{ label: 'a', content: 'x' }, choice.options[1]] }), choiceId)
  assert.equal(photoQuestionIdentity({ ...choice, options: [choice.options[0], choice.options[0]] }), null)
})

test('incomplete or necessary visual material cannot be deduplicated by a generic description', () => {
  for (const change of [{ subject: null }, { recognitionEvidence: { complete: false } }, { requiresDiagram: true },
    { diagramDescription: '一个三角形' }, { diagram: { points: [] } }, { title: '如图求角度' }, { title: '![题图](image.png)' }]) {
    assert.equal(photoQuestionIdentity({ ...card, ...change }), null)
  }
  assert.equal(photoStoredQuestionIdentity({ uploadCoachCard: null, question }), photoQuestionIdentity(card))
  assert.equal(photoStoredQuestionIdentity({ uploadCoachCard: card, question: { ...question, content: { diagram: { points: [] } } } }), null)
  assert.equal(photoStoredQuestionIdentity({ uploadCoachCard: null, question: { ...question, content: { material: '必要材料' } } }), null)
  assert.equal(photoStoredQuestionIdentity({ uploadCoachCard: { ...card, diagramDescription: '三角形' }, question }), null)
})

test('collection owner locks before reading all active learner records, without notebook or mastery filters or writes', async () => {
  const operations: string[] = []
  let lockKey: unknown
  const tx: any = {
    $queryRaw: async (_query: unknown, key: unknown) => { operations.push('lock'); lockKey = key; return [] },
    wrongQuestion: { findMany: async (input: any) => {
      operations.push('read')
      assert.deepEqual(input.where, { userId: 7, photoSupersededAt: null })
      assert.deepEqual(input.select.question.select.options.orderBy, [{ sortOrder: 'asc' }, { id: 'asc' }])
      return [{ id: 11, uploadCoachCard: null, question }]
    } },
  }
  const owner = createPrismaPhotoCollectionOwner({} as any)
  assert.deepEqual(await owner.findDuplicate({ userId: 7, card }, tx), { id: 11 })
  assert.deepEqual(operations, ['lock', 'read'])
  assert.equal(lockKey, `photo-question:7:${photoQuestionIdentity(card)}`)
  assert.equal(await owner.findDuplicate({ userId: 7, card: { ...card, requiresDiagram: true } }, tx), null)
  assert.deepEqual(operations, ['lock', 'read'])
})
