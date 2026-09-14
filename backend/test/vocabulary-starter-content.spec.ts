import * as assert from 'node:assert/strict'
import { stat } from 'node:fs/promises'
import { join } from 'node:path'
import { test } from 'node:test'
import { gradeSevenStarterVocabulary, vocabularyStarterContentHash } from '../prisma/vocabulary-starter-content'

test('初始七年级词库包含可发布的多课时英音词条', async () => {
  assert.equal(gradeSevenStarterVocabulary.length, 8)
  assert.equal(new Set(gradeSevenStarterVocabulary.map(entry => entry.word)).size, 8)
  assert.deepEqual([...new Set(gradeSevenStarterVocabulary.map(entry => entry.unitCode))], ['U1', 'U2'])
  assert.equal(new Set(gradeSevenStarterVocabulary.map(vocabularyStarterContentHash)).size, 8)

  const audio = await Promise.all(gradeSevenStarterVocabulary.map(entry => stat(join(__dirname, '../prisma/seed-assets/vocabulary/grade-7', entry.audioFile))))
  assert.ok(audio.every(file => file.size > 1_000))
})
