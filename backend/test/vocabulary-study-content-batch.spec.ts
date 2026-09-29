import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { generateStudyContent } from '../prisma/publish-vocabulary-study-content'

test('七年级上册 344 词均生成唯一四选一与逐层提示', () => {
  const catalog = JSON.parse(readFileSync(join(__dirname, '../prisma/seed-data/vocabulary-catalog-v1.json'), 'utf8')).entries
  const entries = catalog.filter((item: any) => item.grade === '七年级' && item.edition === '鲁教版（五四学制）' && item.volume === '上册')
  assert.equal(entries.length, 344)
  for (const entry of entries) {
    const result = generateStudyContent(entry, entries)
    assert.equal(result.options.length, 4, entry.word)
    assert.equal(new Set(result.options).size, 4, entry.word)
    assert.equal(result.options[result.correctIndex], entry.meaning, entry.word)
    assert.equal(result.translation, entry.meaning, entry.word)
    assert.equal(result.example, entry.example, entry.word)
    assert.equal(result.mnemonic.includes(entry.meaning), false, entry.word)
  }
})
