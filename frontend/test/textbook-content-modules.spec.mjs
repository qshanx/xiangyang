import assert from 'node:assert/strict'
import { test } from 'node:test'
import { textbookContentModules, textbookPointBlocks, isWholePageTextbookFigure } from '../src/utils/textbookContentModules.ts'

test('declared roles form separate modules and keep example solutions with the correct parent', () => {
  const blocks = [
    { key: 'definition', role: 'explanation' }, { key: 'think', role: 'activity' },
    { key: 'example', role: 'example' }, { key: 'answer', role: 'solution' },
    { key: 'exercise', role: 'exercise' }, { key: 'recap', role: 'review' },
    { key: 'unknown', role: 'unclassified' },
  ]
  const modules = textbookContentModules(blocks, [{ exampleBlockKey: 'example', solutionBlockKey: 'answer' }])
  const get = id => modules.find(module => module.id === id)
  assert.deepEqual(get('explanation').blocks.map(block => block.key), ['definition'])
  assert.deepEqual(get('activity').blocks.map(block => block.key), ['think'])
  assert.deepEqual(get('example').blocks.map(block => block.key), ['example'])
  assert.deepEqual(get('example').solutions.get('example').map(block => block.key), ['answer'])
  for (const id of ['explanation', 'activity', 'exercise', 'unclassified']) assert.equal(get(id).solutions.size, 0, 'a content module cannot expose another module\'s paired answer')
  assert.deepEqual(get('exercise').blocks.map(block => block.key), ['exercise', 'recap'])
  assert.deepEqual(get('unclassified').blocks.map(block => block.key), ['unknown'])
  assert.deepEqual(get('original').blocks, blocks)
  assert.equal(get('original').solutions.size, 0)
})

test('a worked activity stays an activity and does not become an invented textbook example', () => {
  const modules = textbookContentModules([{ key: 'activity', role: 'activity' }, { key: 'answer', role: 'solution' }], [
    { exampleBlockKey: 'activity', solutionBlockKey: 'answer' },
    { exampleBlockKey: 'activity', solutionBlockKey: 'answer' },
  ])
  assert.equal(modules.find(module => module.id === 'example').blocks.length, 0)
  assert.equal(modules.find(module => module.id === 'example').solutions.size, 0)
  assert.deepEqual(modules.find(module => module.id === 'activity').solutions.get('activity'), [{ key: 'answer', role: 'solution' }])
})

test('missing parents, missing solutions and unclassified blocks remain visible without false pairing', () => {
  const blocks = [{ key: 'orphan', role: 'solution' }, { key: 'new-role', role: 'other' }]
  const modules = textbookContentModules(blocks, [{ exampleBlockKey: 'missing', solutionBlockKey: 'orphan' }])
  assert.deepEqual(modules.find(module => module.id === 'example').blocks, [blocks[0]])
  assert.deepEqual(modules.find(module => module.id === 'unclassified').blocks, [blocks[1]])
})

test('whole-page reference images are distinguished from actual teaching diagrams', () => {
  assert.equal(isWholePageTextbookFigure({ caption: 'PDF第9页原书图形（整页对照，非精裁图）' }), true)
  assert.equal(isWholePageTextbookFigure({ caption: '图2-22：仰角与俯角' }), false)
  assert.equal(isWholePageTextbookFigure({ kind: 'page_preview', caption: '原书参考' }), true)
  assert.equal(isWholePageTextbookFigure({ kind: 'crop', caption: '整页中裁出的图2-22' }), false)
})

test('a multi-block question finishes before each original solution appears exactly once', () => {
  const blocks = [{ key: 'start', role: 'example' }, { key: 'end', role: 'example' }, { key: 'answer-1', role: 'solution' }, { key: 'answer-2', role: 'solution' }]
  const links = ['answer-2', 'answer-1'].flatMap(solutionBlockKey => ['end', 'start', 'start'].map(exampleBlockKey => ({ exampleBlockKey, solutionBlockKey })))
  const module = textbookContentModules(blocks, links).find(module => module.id === 'example')
  assert.equal(module.solutions.has('start'), false)
  assert.deepEqual(module.solutions.get('end').map(block => block.key), ['answer-1', 'answer-2'])
})

test('shared diagrams have one owner across original question blocks and attached solutions', () => {
  const blocks = [{ key: 'start', role: 'example', figureKeys: ['shared'] }, { key: 'end', role: 'example', figureKeys: ['shared'] }, { key: 'answer', role: 'solution', figureKeys: ['shared', 'answer-only'] }]
  const modules = textbookContentModules(blocks, [{ exampleBlockKey: 'end', solutionBlockKey: 'answer' }])
  assert.deepEqual([...modules.find(module => module.id === 'example').figureOwners], [['shared', { kind: 'block', key: 'start' }], ['answer-only', { kind: 'block', key: 'answer' }]])
  assert.deepEqual([...modules.find(module => module.id === 'original').figureOwners], [['shared', { kind: 'block', key: 'start' }], ['answer-only', { kind: 'block', key: 'answer' }]])
})


test('a point linked through part of a question retains the whole question and its answer', () => {
  const blocks = [{ key: 'start', role: 'example' }, { key: 'end', role: 'example' }, { key: 'answer', role: 'solution' }, { key: 'unrelated', role: 'exercise' }]
  const questions = [{ key: 'q', blockKeys: ['end', 'start'], knowledgePointKeys: [], solutionBlockKeys: ['answer'] }]
  const visible = textbookPointBlocks(blocks, { key: 'point', blockKeys: ['start'] }, questions, [])
  assert.deepEqual(visible.map(block => block.key), ['start', 'end', 'answer'])
})

test('question-only and shared figures retain a unique owner after the complete original stem', () => {
  const blocks = [{ key: 'start', role: 'example', figureKeys: ['shared'] }, { key: 'end', role: 'example' }, { key: 'answer', role: 'solution', figureKeys: ['question-only'] }]
  const questions = [{ key: 'q', blockKeys: ['end', 'start'], figureKeys: ['question-only', 'shared'] }]
  const module = textbookContentModules(blocks, [{ exampleBlockKey: 'end', solutionBlockKey: 'answer' }], questions).find(module => module.id === 'example')
  assert.equal(module.questionOwners.get('q'), 'end')
  assert.deepEqual(module.figureOwners.get('shared'), { kind: 'block', key: 'start' })
  assert.deepEqual(module.figureOwners.get('question-only'), { kind: 'question', key: 'q' })
})

test('entering through an original answer or analysis recovers the whole declared question family', () => {
  const blocks = [{ key: 'start', role: 'example' }, { key: 'end', role: 'example' }, { key: 'analysis', role: 'explanation' }, { key: 'answer', role: 'solution' }, { key: 'unrelated', role: 'exercise' }]
  const questions = [{ key: 'q', blockKeys: ['start', 'end'], knowledgePointKeys: [], analysisBlockKeys: ['analysis'], solutionBlockKeys: ['answer'], figureKeys: ['question-only'] }]
  for (const entry of ['answer', 'analysis']) assert.deepEqual(textbookPointBlocks(blocks, { key: 'point', blockKeys: [entry] }, questions, []).map(block => block.key), ['start', 'end', 'analysis', 'answer'])
})
