import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import type { PhotoImageLayout } from '../src/ocr/photo-image-layout'
import type { PhotoPageProposal } from '../src/student/photo-study/photo-agent-tools'
import { confirmPhotoTeachingStems, photoOcrConfirmsStem } from '../src/student/photo-study/photo-teaching-stem-proof'

const question: PhotoPageProposal = {
  questionKey: 'q23', questionNo: '23', answerStatus: 'blank', complete: true, missing: [],
  card: { title: '计算 $2+2$。', type: 'short_answer', subject: '数学', options: [], userAnswer: '' },
  assessment: { verdict: 'pending', correctAnswer: '', analysis: '' },
}
const rect = { x: 10, y: 10, width: 500, height: 25 }
const layout = (...lines: string[]): PhotoImageLayout => ({
  version: 1, coordinateSpace: 'normalized_1000',
  lines: lines.map((text, index) => ({ id: index + 1, text, rect: { ...rect, y: rect.y + index * 30 }, confidence: 0.99 })),
})

function verify(title: string, { proposal = question, questionNo = '23', options = [] as PhotoPageProposal['card']['options'] } = {}) {
  return confirmPhotoTeachingStems({
    actualModel: 'test-model', routeRevision: 'test-route', modelAlias: 'photo',
    port: { complete: async () => ({
      model: 'test-model', routeRevision: 'test-route', content: '', finishReason: 'tool_calls',
      toolCalls: [{ id: 'proof', type: 'function', function: { name: 'confirm_page_question_stems',
        arguments: JSON.stringify({ results: [{ questionKey: proposal.questionKey, questionNo, title, rect, options }] }),
      } }],
    }) },
  }, { mimeType: 'image/png', data: Buffer.alloc(0) }, [proposal], new AbortController().signal, true)
}

const withTitle = (title: string) => ({ ...question, card: { ...question.card, title } })

test('OCR confirms an unchanged printed calculation when the proposed stem only adds inline math formatting', () => {
  assert.equal(photoOcrConfirmsStem(layout('23. 计算 2+2。'), question), true)
  assert.equal(photoOcrConfirmsStem(layout('23. 计算 $2+2$。'), withTitle('计算 2+2。')), true)
})

test('independent vision confirms an unchanged stem despite inline formatting in either transcription', async () => {
  assert.deepEqual(await verify('计算 2+2。'), new Set(['q23']))
  assert.deepEqual(await verify('计算 $2+2$。', { proposal: withTitle('计算 2+2。') }), new Set(['q23']))
})

test('source proof still rejects changed arithmetic, wrong numbering, changed options and answer-only OCR', async () => {
  assert.deepEqual(await verify('计算 2-2。'), new Set())
  assert.deepEqual(await verify('计算 2+3。'), new Set())
  assert.deepEqual(await verify('计算 2+2。', { questionNo: '24' }), new Set())
  assert.equal(photoOcrConfirmsStem(layout('第23题作答：', '由题可得', '2+2=4'), question), false)
  const options = [{ label: 'A', content: '4' }, { label: 'B', content: '2' }]
  const proposal: PhotoPageProposal = { ...question, card: { ...question.card, options, type: 'single_choice' } }
  assert.deepEqual(await verify('计算 2+2。', { proposal, options: [...options].reverse() }), new Set())
})

test('currency, escaped or unbalanced delimiters, and code do not count as formatting-only differences', async () => {
  for (const [proposed, visible] of [
    ['共花 $2。', '共花 2。'],
    ['价格 $2 + $3。', '价格 2 + 3。'],
    ['价格 $2-3$。', '价格 2-3。'],
    ['计算 $2+2$ 元。', '计算 2+2 元。'],
    ['计算 ＄2+2＄。', '计算 2+2。'],
    ['价格 USD$2+2$USD。', '价格 USD2+2USD。'],
    ['计算 \\$2+2\\$。', '计算 2+2。'],
    ['计算 \\$2+2$。', '计算 \\2+2。'],
    ['计算 $2+2。', '计算 2+2。'],
    ['计算 $$2+2$$。', '计算 2+2。'],
    ['计算 `$2+2$`。', '计算 `2+2`。'],
  ]) {
    const proposal = withTitle(proposed)
    assert.deepEqual(await verify(visible, { proposal }), new Set(), proposed)
    assert.equal(photoOcrConfirmsStem(layout(`23. ${visible}`), proposal), false, proposed)
  }
})

test('both readers preserve #1482 printed blank equivalence without dropping or moving a blank', async () => {
  const proposal = { ...withTitle('Mia ____ home yesterday.'), card: {
    ...withTitle('Mia ____ home yesterday.').card, type: 'fill_blank' as const, subject: '英语',
  } }
  for (const [visible, ok] of [
    ['Mia _ home yesterday.', true],
    ['Mia____ home yesterday.', true],
    ['Mia __ __ home yesterday.', false],
    ['Mia home ____ yesterday.', false],
    ['Mia home yesterday.', false],
  ] as const) {
    assert.equal(photoOcrConfirmsStem(layout(`23. ${visible}`), proposal), ok, visible)
    assert.deepEqual(await verify(visible, { proposal }), new Set(ok ? ['q23'] : []), visible)
  }
  const englishCalculation = { ...question, card: { ...question.card, subject: '英语' } }
  assert.equal(photoOcrConfirmsStem(layout('23. 计算 2+2。'), englishCalculation), false)
  assert.deepEqual(await verify('计算 2+2。', { proposal: englishCalculation }), new Set())
})
