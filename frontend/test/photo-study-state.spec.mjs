import assert from 'node:assert/strict'
import { test } from 'node:test'
import { nextPhotoStep, displayedImageBounds, displayRectToNatural, naturalRectToDisplay, unwrapPhotoResponse, photoCollectionIntent, photoEntryMode, photoError, photoSourceReady, photoReferenceReady } from '../src/modules/photo-study.ts'
import { decodeNotebooks } from '../src/modules/wrong-question-notebooks.ts'
import { decodeWrongQuestionList } from '../src/modules/wrong-question-correction.ts'
import { stopStream } from '../src/composables/usePhotoCamera.ts'
import { createPhotoSaveQueue } from '../src/modules/photo-study-save.ts'
import { canEditPhotoRegion, loadDecodedPhotoImage } from '../src/modules/photo-study-image.ts'
import { photoRouteDecision } from '../src/modules/photo-study-navigation.ts'
import { pendingPhotoParts, photoCardDisplayTitle } from '../src/modules/photo-study-display.ts'

test('photo card displays embedded duplicate options only once without losing question text', () => {
  const options = [{ label: 'A', content: '{1/2}' }, { label: 'B', content: '{0, 1/2}' }, { label: 'C', content: '{0, 1/4}' }, { label: 'D', content: '{1/4}' }]
  const title = '已知集合 A={1,x,y}，求 x 的取值集合（ ）\nA. {1/2}\nB. {0, 1/2}\nC. {0, 1/4}\nD. {1/4}'
  assert.equal(photoCardDisplayTitle(title, options), '已知集合 A={1,x,y}，求 x 的取值集合（ ）')
  assert.equal(photoCardDisplayTitle('求 x 的值', options), '求 x 的值')
  assert.equal(photoCardDisplayTitle(title, options.slice(0, 3)), title, 'do not hide unmatched content')
  assert.equal(photoCardDisplayTitle(title, options.map((option, i) => i === 1 ? { ...option, content: 'different' } : option)), title)
  assert.equal(photoCardDisplayTitle(title + '\n补充条件', options), title + '\n补充条件')
  assert.equal(photoCardDisplayTitle('A. {1/2}\nB. {0, 1/2}\nC. {0, 1/4}\nD. {1/4}', options), 'A. {1/2}\nB. {0, 1/2}\nC. {0, 1/4}\nD. {1/4}', 'never erase the whole stem')
})

test('new entry defaults to four-step learning even with a notebook and preserves explicit historical intent', () => {
  for (const notebook of [null, 7]) {
    assert.equal(photoEntryMode(undefined, notebook), 'teacher')
    for (const mode of ['solve', 'teacher', 'collect']) assert.equal(photoEntryMode(mode, notebook), mode)
  }
})

test('photo errors preserve a changed-question review message and HTTP failure details', () => {
  const changed = '核验后题目内容有变化，请核对右侧结果再进入学习。'
  assert.equal(photoError(new Error(changed)), changed)
  const http = Object.assign(new Error('Request failed with status code 503'), { response: { data: { message: '修改后的题目暂时无法核验' } } })
  assert.equal(photoError(http), '修改后的题目暂时无法核验')
  assert.equal(photoError({ response: { data: { message: ['题面不完整', '缺必要图表'] } } }), '题面不完整；缺必要图表')
  assert.equal(photoError({}), '操作未确认，请检查网络后重试。')
})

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

const batchView = revision => ({ id: 'batch-1', revision, mode: 'collect', status: 'draft', targetNotebookId: null, pages: [], candidates: [{ id: 'candidate-1', revision, selected: true, regions: [], status: 'located', card: null, wrongQuestionId: null, error: null }] })

test('collection without a notebook keeps a replayable unfiled manifest', () => {
  const view = batchView(1)
  const intent = photoCollectionIntent(view, ['candidate-1'], null)
  assert.equal(intent.targetNotebookId, null)
  assert.equal(photoCollectionIntent(view, ['candidate-1'], intent), intent)
  assert.equal(photoCollectionIntent(view, ['missing'], null), null)
})

test('partial collection retry retains the complete reviewed manifest including successful receipts', () => {
  const first = { ...batchView(1), targetNotebookId: 7 }
  first.candidates[0].status = 'ready'
  first.candidates.push({ ...first.candidates[0], id: 'candidate-2' })
  const intent = photoCollectionIntent(first, ['candidate-1', 'candidate-2'], null)
  assert.equal(photoCollectionIntent(first, ['candidate-1', 'candidate-2'], intent), intent, 'lost response retries the same command')
  const partial = structuredClone(first)
  partial.revision++
  Object.assign(partial.candidates[0], { status: 'collected', revision: 2, wrongQuestionId: 42 })
  assert.equal(photoCollectionIntent(partial, ['candidate-2'], intent), intent, 'successful item stays in immutable replay manifest')
  assert.deepEqual(intent.candidates, [{ id: 'candidate-1', expectedRevision: 1 }, { id: 'candidate-2', expectedRevision: 1 }])
})

test('a new confirmation after editing the same selected card binds its newly reviewed revision', () => {
  const first = { ...batchView(1), targetNotebookId: 7 }
  const intent = photoCollectionIntent(first, ['candidate-1'], null)
  const revised = { ...batchView(2), targetNotebookId: 7 }
  const next = photoCollectionIntent(revised, ['candidate-1'], intent)
  assert.notEqual(next.requestId, intent.requestId)
  assert.equal(next.expectedBatchRevision, 2)
  assert.equal(next.candidates[0].expectedRevision, 2)
  const moved = photoCollectionIntent({ ...revised, targetNotebookId: 8 }, ['candidate-1'], next)
  assert.notEqual(moved.requestId, next.requestId)
  assert.equal(moved.targetNotebookId, 8)
})

test('pending patch blocks leaving; a late save cannot restore a discarded batch', async () => {
  let resolveSave
  let shown = null
  const queue = createPhotoSaveQueue(() => new Promise(resolve => { resolveSave = resolve }), view => { shown = view }, () => {})
  queue.load(batchView(1))
  queue.enqueue('candidate-1', { selected: false })
  assert.equal(queue.saving, true)
  assert.equal(queue.hasUnsaved, true)
  assert.equal(shown.candidates[0].selected, false)
  queue.discard()
  resolveSave(batchView(2))
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(shown, null)
  assert.equal(queue.pending.length, 0)
  assert.equal(queue.hasUnsaved, false)
})

test('failed patch retains local edit and retry drains it before leaving', async () => {
  let calls = 0
  let shown = null
  let message = ''
  const queue = createPhotoSaveQueue(async () => { if (++calls === 1) throw new Error('network down'); return { ...batchView(2), candidates: [{ ...batchView(2).candidates[0], selected: false }] } }, view => { shown = view }, value => { message = value })
  queue.load(batchView(1))
  queue.enqueue('candidate-1', { selected: false })
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(queue.pending.length, 1)
  assert.equal(queue.hasUnsaved, true)
  assert.equal(message, 'network down')
  assert.equal(shown.candidates[0].selected, false)
  queue.retry()
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(queue.pending.length, 0)
  assert.equal(queue.hasUnsaved, false)
  assert.equal(shown.candidates[0].selected, false)
})

test('a committed patch retry reuses the original request identity and expected revision', async () => {
  const attempts = []
  let calls = 0
  const queue = createPhotoSaveQueue(async (_batchId, candidate, intent) => {
    attempts.push({ requestId: intent.requestId, revision: candidate.revision })
    if (++calls === 1) throw new Error('response lost after commit')
    return { ...batchView(2), candidates: [{ ...batchView(2).candidates[0], selected: false }] }
  }, () => {}, () => {})
  queue.load(batchView(1))
  queue.enqueue('candidate-1', { selected: false })
  await new Promise(resolve => setImmediate(resolve))
  queue.retry()
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(attempts.length, 2)
  assert.equal(attempts[0].requestId, attempts[1].requestId)
  assert.deepEqual(attempts.map(item => item.revision), [1, 1])
})

test('same-batch server refresh keeps queued edits and their retry state', async () => {
  let resolveSave
  let shown = null
  const saves = []
  const queue = createPhotoSaveQueue((_batchId, candidate, intent) => {
    saves.push({ candidate, intent })
    return new Promise(resolve => { resolveSave = resolve })
  }, view => { shown = view }, () => {})
  queue.load(batchView(1))
  queue.enqueue('candidate-1', { selected: false })
  queue.enqueue('candidate-1', { card: { title: '保留的第二次修改', type: 'short_answer', subject: null, options: [], userAnswer: '' } })
  queue.reconcile(batchView(1))
  assert.equal(queue.pending.length, 2)
  assert.equal(shown.candidates[0].selected, false)
  assert.equal(shown.candidates[0].card.title, '保留的第二次修改')
  resolveSave({ ...batchView(2), candidates: [{ ...batchView(2).candidates[0], selected: false }] })
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(saves.length, 2)
  assert.equal(queue.pending.length, 1)
})

test('enqueued save identities freeze payloads and recover receipt replay after a committed response is lost', async () => {
  let server = batchView(1)
  let releaseFirst
  const firstDelivery = new Promise(resolve => { releaseFirst = resolve })
  const receipts = new Map()
  const attempts = []
  let commits = 0
  const queue = createPhotoSaveQueue(async (_batchId, candidate, intent) => {
    const body = { expectedRevision: candidate.revision, patch: structuredClone(intent.patch) }
    attempts.push({ requestId: intent.requestId, body })
    const receipt = receipts.get(intent.requestId)
    if (receipt) {
      assert.deepEqual(body, receipt.body, 'receipt replay must have the identical fingerprint')
      return receipt.view
    }
    if (!commits) await firstDelivery
    assert.equal(candidate.revision, server.candidates[0].revision, 'stale new identities would return 409')
    server = { ...server, revision: server.revision + 1, candidates: [{ ...server.candidates[0], ...structuredClone(intent.patch), revision: candidate.revision + 1 }] }
    receipts.set(intent.requestId, { body, view: structuredClone(server) })
    if (++commits === 1) throw new Error('response lost after server commit')
    return server
  }, () => {}, () => {})
  queue.load(server)
  queue.enqueue('candidate-1', { selected: false })
  const card = { title: '用户确认的题干', type: 'short_answer', subject: null, options: [{ label: 'A', content: '甲' }], userAnswer: '' }
  queue.enqueue('candidate-1', { card })
  const identity = structuredClone(queue.pending[1])
  assert.ok(identity.requestId, 'queued intents already own an identity before delivery')
  assert.equal(identity.expectedRevision, 2)
  card.title = '后来修改的草稿'
  card.options[0].content = '乙'
  assert.equal(queue.pending[1].patch.card.title, '用户确认的题干')
  assert.equal(queue.pending[1].patch.card.options[0].content, '甲')
  releaseFirst()
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(queue.pending.length, 2)
  assert.equal(queue.hasUnsaved, true)
  queue.reconcile(structuredClone(server))
  queue.retry()
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(attempts[0], attempts[1])
  assert.equal(attempts[2].requestId, identity.requestId)
  assert.deepEqual(attempts[2].body, { expectedRevision: 2, patch: identity.patch })
  assert.equal(commits, 2)
  assert.equal(receipts.size, 2)
  assert.equal(queue.pending.length, 0)
  assert.equal(queue.hasUnsaved, false)
})

test('delayed target snapshot preserves sequential edits, errors and the newest acknowledged state', async () => {
  const deliveries = []
  let shown
  const queue = createPhotoSaveQueue((_batchId, candidate, intent) => new Promise((resolve, reject) => {
    deliveries.push({ candidate, intent, resolve, reject })
  }), view => { shown = view }, () => {})
  const targetSnapshot = { ...batchView(2), targetNotebookId: 7, candidates: batchView(1).candidates }
  queue.load(batchView(1))
  queue.enqueue('candidate-1', { selected: false })
  queue.enqueue('candidate-1', { card: { title: '第二次编辑', type: 'short_answer', subject: null, options: [], userAnswer: '' } })
  queue.reconcile(targetSnapshot)
  assert.equal(queue.pending.length, 2)
  assert.equal(queue.saving, true)
  assert.equal(queue.hasUnsaved, true)
  deliveries[0].resolve({ ...targetSnapshot, revision: 3, candidates: [{ ...batchView(2).candidates[0], selected: false }] })
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(deliveries.length, 2)
  assert.equal(deliveries[1].candidate.revision, 2)
  queue.reconcile(targetSnapshot)
  assert.equal(shown.revision, 3, 'late snapshot must not roll back acknowledged saves')
  assert.equal(shown.candidates[0].card.title, '第二次编辑')
  deliveries[1].reject(new Error('第二次保存响应丢失'))
  await new Promise(resolve => setImmediate(resolve))
  queue.reconcile(targetSnapshot)
  assert.equal(queue.pending.length, 1)
  assert.equal(queue.error, '第二次保存响应丢失')
  assert.equal(queue.hasUnsaved, true)
  queue.load({ ...batchView(1), id: 'batch-2' })
  assert.equal(queue.pending.length, 0)
  assert.equal(queue.hasUnsaved, false)
  assert.equal(shown.id, 'batch-2')
})

test('a save receipt older than a reconciled snapshot acknowledges the intent without rolling state back', async () => {
  let resolveSave, shown
  const queue = createPhotoSaveQueue(() => new Promise(resolve => { resolveSave = resolve }), view => { shown = view }, () => {})
  queue.load(batchView(1))
  queue.enqueue('candidate-1', { selected: false })
  const saved = { ...batchView(2), candidates: [{ ...batchView(2).candidates[0], selected: false }] }
  queue.reconcile({ ...saved, revision: 3, targetNotebookId: 7 })
  resolveSave(saved)
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(queue.hasUnsaved, false)
  assert.equal(shown.revision, 3)
  assert.equal(shown.targetNotebookId, 7)
})

test('private original remains non-editable until image decode; failed decode revokes URL and retry succeeds', async () => {
  const blob = new Blob(['synthetic image'])
  const revoked = []
  let fail = true
  let state = 'loading'
  assert.equal(canEditPhotoRegion(state), false)
  await assert.rejects(loadDecodedPhotoImage(async () => blob, async () => { if (fail) throw Error('decode failed') }, () => 'blob:one', url => revoked.push(url)), /decode failed/)
  state = 'failed'
  assert.equal(canEditPhotoRegion(state), false)
  assert.deepEqual(revoked, ['blob:one'])
  fail = false
  const url = await loadDecodedPhotoImage(async () => blob, async () => { if (fail) throw Error('decode failed') }, () => 'blob:two', value => revoked.push(value))
  state = 'ready'
  assert.equal(url, 'blob:two')
  assert.equal(canEditPhotoRegion(state), true)
  assert.deepEqual(revoked, ['blob:one'])
})

test('same-component history navigation blocks unsaved A→B and reconciles only clean external changes', () => {
  const a = { batch: 'batch-a', mode: 'collect' }
  const b = { batch: 'batch-b', mode: 'collect' }
  assert.equal(photoRouteDecision(a, b, true, false, false), 'block')
  assert.equal(photoRouteDecision(a, b, false, true, false), 'block')
  assert.equal(photoRouteDecision(a, b, false, false, false), 'reconcile')
  assert.equal(photoRouteDecision(a, b, true, true, true), 'internal')
  assert.equal(photoRouteDecision(a, a, true, false, false), 'same')
  assert.equal(photoRouteDecision(a, { batch: null, mode: 'solve' }, true, false, false), 'block')
})


test('complete source permits checking while collection waits for a complete reference', () => {
  const candidate = { ...batchView(3).candidates[0], status: 'source_ready', referenceStatus: 'pending', card: { title: '解方程 x+3=8', type: 'short_answer', subject: '数学', options: [], userAnswer: '' }, recognitionEvidence: { complete: true, missing: [], answerStatus: 'blank', source: 'image' } }
  for (const referenceStatus of ['pending', 'running', 'failed', 'unsolvable', 'cancelled']) {
    assert.equal(photoSourceReady({ ...candidate, referenceStatus }), true)
    assert.equal(photoReferenceReady({ ...candidate, referenceStatus }), false)
  }
  assert.equal(photoReferenceReady({ ...candidate, referenceStatus: 'ready' }), false, 'a ready label without an answer cannot unlock collection')
  assert.equal(photoReferenceReady({ ...candidate, referenceStatus: 'ready', referenceAnswer: { value: '5', source: 'model_reference' } }), true)
  for (const patch of [{ card: null }, { status: 'located' }, { recognitionEvidence: null }, { recognitionEvidence: { ...candidate.recognitionEvidence, complete: false } }, { recognitionEvidence: { ...candidate.recognitionEvidence, missing: ['必要图形'] } }]) assert.equal(photoSourceReady({ ...candidate, ...patch }), false)
  assert.equal(photoReferenceReady({ ...candidate, status: 'ready', referenceStatus: undefined }), true, 'legacy ready contract remains valid')
})

test('same revision reference receipt preserves unsaved card and exact retry intent', async () => {
  let shown
  const attempts = []
  const queue = createPhotoSaveQueue(async (_id, candidate, intent) => { attempts.push({ revision: candidate.revision, requestId: intent.requestId, patch: structuredClone(intent.patch) }); throw new Error('保存响应未知') }, view => { shown = view }, () => {})
  const source = batchView(3)
  Object.assign(source.candidates[0], { status: 'source_ready', referenceStatus: 'pending', card: { title: '原题', type: 'short_answer', subject: '数学', options: [], userAnswer: '' } })
  queue.load(source)
  queue.enqueue('candidate-1', { card: { ...source.candidates[0].card, userAnswer: '学生草稿' } })
  await new Promise(resolve => setImmediate(resolve))
  const ready = structuredClone(source)
  Object.assign(ready.candidates[0], { referenceStatus: 'ready', referenceAnswer: { value: '5', source: 'model_reference' } })
  queue.reconcile(ready)
  assert.equal(shown.candidates[0].referenceStatus, 'ready')
  assert.equal(shown.candidates[0].card.userAnswer, '学生草稿')
  assert.equal(queue.error, '保存响应未知')
  queue.retry()
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(attempts[1], attempts[0])
})

test('original-paper review reports only evidenced numbered parts without grading ambiguity', () => {
  const stem = '共同条件\n（1）求值\n（2）写式\n（3）求值\n（4）求值\n（5）写式'
  const answer = '（1）3\n（2）x+1/3x\n（4）8'
  const reference = '(1)3\n(2)4x/3\n(3)5\n(5)9'
  assert.deepEqual(pendingPhotoParts(stem, answer, reference, true), [
    { number: '1', message: '转录与参考答案一致' },
    { number: '2', message: '请对照原图核对原作答' },
    { number: '3', message: '未确认这小问的原作答' },
    { number: '4', message: '缺少可对照的参考答案' },
    { number: '5', message: '未确认这小问的原作答' },
  ])
  assert.equal(pendingPhotoParts(stem, answer, reference, false)[0].message, '请对照原图核对原作答')
  assert.deepEqual(pendingPhotoParts('式子 (1)+ (2)', answer, reference, true), [])
  assert.deepEqual(pendingPhotoParts('(1)题\n(1)重复 (2)题', answer, reference, true), [])
})

test('desktop pending review pairs all five line-joined reference answers without changing any judgement', () => {
  const stem = '共同条件\n（1）第一问\n（2）第二问\n（3）第三问\n（4）第四问\n（5）第五问'
  const answer = '（1）$8$\n（2）$-7$\n（3）$5$\n（4）$3/4$\n（5）$6$'
  const reference = '（1）$8$；（2）$7$；（3）$5$；（4）$3/4$；（5）$6$'
  assert.deepEqual(pendingPhotoParts(stem, answer, reference, true), [
    { number: '1', message: '转录与参考答案一致' },
    { number: '2', message: '请对照原图核对原作答' },
    { number: '3', message: '转录与参考答案一致' },
    { number: '4', message: '转录与参考答案一致' },
    { number: '5', message: '转录与参考答案一致' },
  ])
  assert.equal(pendingPhotoParts(stem, answer, reference, false)[3].message, '请对照原图核对原作答')
  assert.equal(pendingPhotoParts(stem, answer.replace('（3）$5$\n', ''), reference, true)[2].message, '未确认这小问的原作答')
})

test('desktop pending review will not split arithmetic, unverified numbering, or the student answer into reference parts', () => {
  const stem = '共同条件\n（1）第一问\n（2）第二问'
  const answer = '（1）$8$\n（2）$9$'
  const missing = '缺少可对照的参考答案'
  for (const reference of [
    '（1）$8；（2）9$',
    '（1）$8$；（2）$9$；（2）$10$',
    '（1）$8$；（3）$10$',
    '（1）$8$ 以及（2）$9$',
    '（1）$8\\$；（2）$9$',
  ]) assert.equal(pendingPhotoParts(stem, answer, reference, true)[1].message, missing, reference)
  assert.equal(pendingPhotoParts(stem, '（1）$8$；（2）$9$', '（1）$8$；（2）$9$', true)[1].message, '未确认这小问的原作答')
  assert.deepEqual(pendingPhotoParts('目标是（1）$8$；（2）$9$', answer, '（1）$8$；（2）$9$', true), [])
})

test('math content in a joined reference does not create an extra part marker', () => {
  const stem = '（1）第一问\n（2）第二问'
  const firstReference = '$8；（2）9$'
  const checked = pendingPhotoParts(stem, `（1）${firstReference}\n（2）$10$`, `（1）${firstReference}；（2）$10$`, true)
  assert.deepEqual(checked.map(part => part.message), ['转录与参考答案一致', '转录与参考答案一致'])
})

test('desktop pending review pairs the five plain references without losing the second answer condition after readback', () => {
  const title = '共同条件\n（1）第一问\n（2）第二问\n（3）第三问\n（4）第四问\n（5）第五问'
  const values = ['y+12', '18/y（y≠0）', '5y-8', 'y/3+7', '8y/5']
  const label = (value, index) => `（${index + 1}）${value}`
  const userAnswer = values.map(label).join('\n')
  const correctAnswer = values.map(label).join('；')
  const candidate = { card: { title, userAnswer }, review: { current: { correctAnswer, verdict: 'pending' } }, recognitionEvidence: { answerStatus: 'readable' } }
  const project = ({ card, review, recognitionEvidence }) => pendingPhotoParts(card.title, card.userAnswer, review.current.correctAnswer, recognitionEvidence.answerStatus === 'readable')
  const pairs = values.map((_, index) => ({ number: String(index + 1), message: '转录与参考答案一致' }))
  assert.deepEqual(project(candidate), pairs)
  const afterReadback = JSON.parse(JSON.stringify(candidate))
  assert.deepEqual(project(afterReadback), pairs)
  assert.deepEqual(afterReadback, candidate)
  const missingCondition = { ...candidate, card: { title, userAnswer: userAnswer.replace('（y≠0）', '') } }
  assert.equal(project(missingCondition)[1].message, '请对照原图核对原作答')
  const unreadable = { ...candidate, recognitionEvidence: { answerStatus: 'unreadable' } }
  assert.ok(project(unreadable).every(part => part.message === '请对照原图核对原作答'))
})

test('desktop plain inline references still require complete unambiguous numbering and formula boundaries', () => {
  const title = '共同条件\n（1）第一问\n（2）第二问\n（3）第三问'
  const userAnswer = '（1）y+12\n（2）18/y（y≠0）\n（3）5y-8'
  for (const reference of [
    '（1）y+12；（3）5y-8；（2）18/y（y≠0）',
    '（1）y+12；（2）18/y（y≠0）；（2）5y-8',
    '（1）y+12；（2）18/y（y≠0；（3）5y-8',
    '（1）y+12；（2）18/y+（1；（3）5y-8）',
    '（1）y+12；（2）18/y（y≠0））；（3）5y-8',
    '（1）y+12；（2）18/y（y≠0）（3）5y-8',
    '（1）y+12（2）18/y（y≠0）（3）5y-8',
    '（1）y+12；（2）；（3）5y-8',
    '（1）y+12；（2）按图作答；（3）5y-8',
  ]) assert.equal(pendingPhotoParts(title, userAnswer, reference, true)[1].message, '缺少可对照的参考答案', reference)
})
