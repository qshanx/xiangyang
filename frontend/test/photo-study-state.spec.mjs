import assert from 'node:assert/strict'
import { test } from 'node:test'
import { nextPhotoStep, displayedImageBounds, displayRectToNatural, naturalRectToDisplay, unwrapPhotoResponse } from '../src/modules/photo-study.ts'
import { decodeNotebooks } from '../src/modules/wrong-question-notebooks.ts'
import { decodeWrongQuestionList } from '../src/modules/wrong-question-correction.ts'
import { stopStream } from '../src/composables/usePhotoCamera.ts'

test('three photo modes choose the next real step', () => {
  assert.equal(nextPhotoStep('teacher', 2), 'select-one')
  assert.equal(nextPhotoStep('solve', 1), 'solve')
  assert.equal(nextPhotoStep('collect', 1), 'review-many')
  assert.equal(nextPhotoStep('collect', 0), 'manual-region')
  assert.equal(nextPhotoStep('teacher', 1), 'teacher')
})

test('letterboxed image rectangles round trip in natural pixels', () => {
  const bounds = displayedImageBounds(1000, 500, 400, 400)
  assert.deepEqual(bounds, { left: 0, top: 100, width: 400, height: 200 })
  const natural = { x: 100, y: 50, width: 200, height: 100 }
  assert.deepEqual(displayRectToNatural(naturalRectToDisplay(natural, bounds, 1000, 500), bounds, 1000, 500), natural)
})

test('authenticated JSON envelope is unwrapped before notebook and batch decoding', () => {
  const response = { code: 200, message: '操作成功', data: [{ id: 1, name: '数学', count: 0 }] }
  assert.deepEqual(decodeNotebooks(unwrapPhotoResponse(response)), [{ id: 1, name: '数学', count: 0 }])
  assert.equal(unwrapPhotoResponse({ data: null }), null)
})

test('wrong-question notebook association accepts null and rejects foreign malformed ids', () => {
  const item = notebookId => ({ id: 1, questionId: 2, resolved: false, wrongCount: 1, notebookId })
  assert.equal(decodeWrongQuestionList([item(null)])[0].notebookId, null)
  assert.equal(decodeWrongQuestionList([item(7)])[0].notebookId, 7)
  assert.throws(() => decodeWrongQuestionList([item('7')]), /wrong_question_invalid_response/)
})

test('camera shutdown stops every acquired track', () => {
  let stopped = 0
  stopStream({ getTracks: () => [{ stop: () => stopped++ }, { stop: () => stopped++ }] })
  assert.equal(stopped, 2)
  stopStream(null)
})
