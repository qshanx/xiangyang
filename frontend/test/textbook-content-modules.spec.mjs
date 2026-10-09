import assert from 'node:assert/strict'
import { test } from 'node:test'
import { textbookContentModules, isWholePageTextbookFigure } from '../src/utils/textbookContentModules.ts'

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
})
