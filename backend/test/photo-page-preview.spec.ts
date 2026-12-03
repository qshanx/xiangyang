import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PhotoPageQuestionStream, renderPhotoPageQuestion } from '../src/student/photo-study/photo-page-preview'

function photoPagePreview(text: string, firstOnly = false): string {
  const previews = new PhotoPageQuestionStream().read(text)
    .map(({ question, index }) => question ? renderPhotoPageQuestion(question, index) : '')
    .filter(Boolean)
  return firstOnly ? previews[0] || '' : previews.join('\n\n')
}

const card = { title: '计算 {1+2}，保留 "card": 字样与中文。', type: 'fill_blank', subject: '数学', options: [], userAnswer: 'private answer' }
const question = { questionNo: '8', questionKey: 'q8', card, assessment: { correctAnswer: 'secret reference', analysis: 'secret reasoning', verdict: 'wrong' }, answerStatus: 'readable', complete: true, missing: [] }
test('preview waits for a closed complete question and excludes answers', () => {
  const source = '{"questions":[' + JSON.stringify(question)
  for (let size = 0; size < source.length; size++) assert.equal(photoPagePreview(source.slice(0, size)), '')
  assert.equal(photoPagePreview(source), '第 8 题\n' + card.title)
  assert.ok(!photoPagePreview(source).includes('private answer'))
  assert.ok(!photoPagePreview(source).includes('secret reference'))
  assert.equal(photoPagePreview(JSON.stringify({ questions: [{ ...question, complete: false, missing: ['缺少选项D'] }] })), '')
  assert.equal(photoPagePreview(JSON.stringify({ questions: [{ ...question, complete: true, missing: ['缺少题干'] }] })), '')
})
test('preview handles multiple complete questions and rejects malformed or oversized input', () => {
  const source = JSON.stringify({ questions: [question, { ...question, questionNo: '2', card: { ...card, title: '第二题\\n与换行\n内容' } }] })
  assert.equal(photoPagePreview(source), '第 8 题\n' + card.title + '\n\n第 2 题\n第二题\\n与换行\n内容')
  assert.equal(photoPagePreview(source, true), '第 8 题\n' + card.title)
  assert.equal(photoPagePreview(JSON.stringify({ wrong: { questions: [question] } })), '')
  assert.equal(photoPagePreview(JSON.stringify({ questions: [{ ...question, card: { title: 'incomplete' } }] })), '')
  assert.equal(photoPagePreview(source + ' '.repeat(32000)), '')
  assert.equal(photoPagePreview(JSON.stringify({ questions: [{ ...question, card: { ...card, title: '每小题\n(1) 1+1\n(2) 2+2' } }] })), '', 'independent calculations may not appear as one question')
})


test('preview rejects a missing question number and gaps in multiple-choice options', () => {
  const withoutNumber = { ...question, questionNo: '' }
  assert.equal(photoPagePreview(JSON.stringify({ questions: [withoutNumber] })), '')
  const choices = { ...question, card: { ...card, type: 'single_choice', options: [{ label: 'A', content: '1' }, { label: 'C', content: '3' }] } }
  assert.equal(photoPagePreview(JSON.stringify({ questions: [choices] })), '')
  choices.card.options = [{ label: 'Ａ', content: '1' }, { label: 'Ｃ', content: '3' }]
  assert.equal(photoPagePreview(JSON.stringify({ questions: [choices] })), '')
  choices.card.title = '从 A、B、C、D 中选择正确答案'
  choices.card.options = [{ label: 'A', content: '1' }, { label: 'B', content: '2' }]
  assert.equal(photoPagePreview(JSON.stringify({ questions: [choices] })), '')
  choices.card.title = card.title
  choices.card.options = [{ label: 'A', content: '1' }, { label: 'B', content: '2' }, { label: 'C', content: '3' }]
  assert.match(photoPagePreview(JSON.stringify({ questions: [choices] })), /B\. 2/)
})

test('preview respects explicit choice counts without treating mathematical points as options', () => {
  const incomplete = { ...question, card: { ...card, title: '从 A、B、C 和 D 四项中选择正确答案', type: 'single_choice', options: [{ label: 'A', content: '1' }, { label: 'B', content: '2' }, { label: 'C', content: '3' }] } }
  assert.equal(photoPagePreview(JSON.stringify({ questions: [incomplete] })), '')
  const four = { ...incomplete, card: { ...incomplete.card, title: '以下四个选项中，正确的是（ ）', options: incomplete.card.options.slice(0, 2) } }
  assert.equal(photoPagePreview(JSON.stringify({ questions: [four] })), '')
  for (const separator of ['或', '以及']) {
    const explicit = { ...incomplete, card: { ...incomplete.card, title: `从 A、B、C ${separator} D 中选择正确答案` } }
    assert.equal(photoPagePreview(JSON.stringify({ questions: [explicit] })), '')
  }
  const sequence = { ...incomplete, card: { ...incomplete.card, title: '下面关于等差数列前四项的说法中，正确的是（ ）' } }
  assert.match(photoPagePreview(JSON.stringify({ questions: [sequence] })), /等差数列/)
  const selectingTerms = { ...incomplete, card: { ...incomplete.card, title: '从数列的前五项中选出三项，求其和的最大值' } }
  assert.match(photoPagePreview(JSON.stringify({ questions: [selectingTerms] })), /前五项/)
  const fourItems = { ...incomplete, card: { ...incomplete.card, title: '以下四项中，正确的是（ ）' } }
  assert.equal(photoPagePreview(JSON.stringify({ questions: [fourItems] })), '')
  const given = { ...incomplete, card: { ...incomplete.card, title: '从所给的四项中选择正确答案（ ）' } }
  assert.equal(photoPagePreview(JSON.stringify({ questions: [given] })), '')
  const namedSequence = { ...incomplete, card: { ...incomplete.card, title: '在数列的以下五项中，偶数的个数为（ ）：2、3、4、5、6。' } }
  assert.match(photoPagePreview(JSON.stringify({ questions: [namedSequence] })), /数列/)
  const mixed = { ...incomplete, card: { ...incomplete.card, title: '在数列的以下五项中求偶数的个数，再从四个选项中选择答案（ ）' } }
  assert.equal(photoPagePreview(JSON.stringify({ questions: [mixed] })), '')
  const median = { ...incomplete, card: { ...incomplete.card, title: '从所给的五项中求中位数（ ）：1、2、3、4、5。' } }
  assert.match(photoPagePreview(JSON.stringify({ questions: [median] })), /中位数/)
  const sequenceSelect = { ...incomplete, card: { ...incomplete.card, title: '从数列的以下五项中选出三项，求其和的最大值（ ）' } }
  assert.match(photoPagePreview(JSON.stringify({ questions: [sequenceSelect] })), /数列/)
  const givenCondition = { ...incomplete, card: { ...incomplete.card, title: '从所给的四项中，只有一项能被 3 整除，请选出该项（ ）。' } }
  assert.equal(photoPagePreview(JSON.stringify({ questions: [givenCondition] })), '')
  const calculation = { ...question, card: { ...card, title: '已知 A、B 两点坐标，求线段 AB 的长度。', type: 'short_answer', options: [] } }
  assert.match(photoPagePreview(JSON.stringify({ questions: [calculation] })), /线段 AB/)
})

test('stream parses each closed card once across arbitrary fragment and escape boundaries', () => {
  const stream = new PhotoPageQuestionStream()
  const second = { ...question, questionKey: 'q9', questionNo: '9', card: { ...card, title: '文字、\\、" 与 }' } }
  const text = JSON.stringify({ questions: [question, second] })
  const found: ReturnType<PhotoPageQuestionStream['read']> = []
  for (let end = 1; end <= text.length; end++) {
    found.push(...stream.read(text.slice(0, end)))
  }
  assert.deepEqual(found, [{ question, index: 0 }, { question: second, index: 1 }])
  assert.deepEqual(stream.read(text + ' '.repeat(32_000)), [])
  assert.equal(stream.oversized, true)
})
