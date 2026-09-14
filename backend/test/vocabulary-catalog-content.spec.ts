import * as assert from 'node:assert/strict'
import { readdir, readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { test } from 'node:test'

type CatalogEntry = { grade: string; edition: string; volume: string; unitCode: string; unitTitle: string; sortOrder: number; word: string; meaning: string; phonetic: string; audioFile: string }

test('迁移词库包包含四个已审校范围及其英音资源', async () => {
  const catalog = JSON.parse(await readFile(join(__dirname, '../prisma/seed-data/vocabulary-catalog-v1.json'), 'utf8')) as { format: string; entries: CatalogEntry[] }
  assert.equal(catalog.format, 'xiangyang-vocabulary-catalog/v1')
  assert.equal(catalog.entries.length, 888)
  assert.equal(new Set(catalog.entries.map(entry => `${entry.grade}|${entry.edition}|${entry.volume}`)).size, 4)
  assert.equal(new Set(catalog.entries.map(entry => entry.audioFile)).size, 888)
  assert.ok(catalog.entries.every(entry => entry.word && entry.meaning && entry.phonetic && Number.isInteger(entry.sortOrder) && entry.sortOrder > 0))

  const directory = join(__dirname, '../prisma/seed-assets/vocabulary/catalog-v1')
  const available = new Set(await readdir(directory))
  assert.ok(catalog.entries.every(entry => available.has(entry.audioFile)))
  const files = await Promise.all(catalog.entries.map(entry => stat(join(directory, entry.audioFile))))
  assert.ok(files.every(file => file.size > 1_000))
})
