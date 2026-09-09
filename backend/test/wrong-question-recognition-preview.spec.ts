import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { recognitionPreview } from '../src/student/wrong-question-recognition-preview'

test('unfinished title is visible before the rest of the JSON arrives', () => {
  assert.deepEqual(recognitionPreview('{"title":"求三角形'), { title: '求三角形' })
  assert.deepEqual(recognitionPreview('{"title":"题目","userAnswer":"答'), { title: '题目', userAnswer: '答' })
})

test('all chunk boundaries preserve JSON escapes and do not expose nested or unknown fields', () => {
  const source = JSON.stringify({ title: '计算 \\frac{1}{2}，标记"A"\n下一行', options: [{ title: '不是题干' }], correctAnswer: 'secret answer', userAnswer: 'B' })
  const expected = JSON.parse(source)
  for (let end = 0; end <= source.length; end++) {
    const preview = recognitionPreview(source.slice(0, end))
    if (preview.title !== undefined) assert.ok(expected.title.startsWith(preview.title), `${end}: ${preview.title}`)
    assert.ok(!('correctAnswer' in preview))
  }
  assert.deepEqual(recognitionPreview(source), { title: expected.title, userAnswer: 'B' })
})

test('split unicode escapes, surrogate pairs and fenced JSON stay display-safe', () => {
  assert.deepEqual(recognitionPreview('```json\n{"title":"A\\u4e'), { title: 'A' })
  assert.deepEqual(recognitionPreview('{"title":"A\\u4e2d'), { title: 'A中' })
  assert.deepEqual(recognitionPreview('{"title":"\\ud83d'), { title: '' })
  assert.deepEqual(recognitionPreview('{"title":"\\ud83d\\ude00'), { title: '😀' })
})
