import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { decodeQuestionAuthoringRow } from '../src/learning-core/content/implementation/question-authoring-row'
test('authoring rows preserve legacy nulls and reject incomplete ready placement', () => {
  assert.deepEqual(decodeQuestionAuthoringRow({ authoringState: null, contentVersion: null, placementVersion: null, chapterId: 8, knowledgePointId: 13 }), { kind: 'legacy' })
  assert.throws(() => decodeQuestionAuthoringRow({ authoringState: 'published_ready', contentVersion: 1, placementVersion: 0, chapterId: 8, knowledgePointId: null }))
})
