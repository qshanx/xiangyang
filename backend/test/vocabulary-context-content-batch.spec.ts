import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { generateStudyContent } from '../prisma/publish-vocabulary-study-content'
import { generateContextContent } from '../prisma/publish-vocabulary-context-content'

test('七年级上册 344 词待审语境候选具备例句、四选一和唯一答案', () => {
  const catalog = JSON.parse(readFileSync(join(__dirname, '../prisma/seed-data/vocabulary-catalog-v1.json'), 'utf8')).entries
  const entries = catalog.filter((item: any) => item.grade === '七年级' && item.edition === '鲁教版（五四学制）' && item.volume === '上册')
  assert.equal(entries.length, 344)
  const ids = new Set<string>()
  const reviewedVariants = new Set([
    'work on', 'drop off', 'make progress', 'from ... to ...', 'leaf', 'entry',
    'get out', "to sb's surprise", 'make a promise', 'set ... free',
    'succeed in doing sth', "take sb's breath away", 'ready to do sth',
    'fight against sb / sth', 'add sth to sth', 'give sb a lift',
    'share sth with sb', 'get shocked',
  ])
  for (const entry of entries) {
    const study = generateStudyContent(entry, entries)
    const [context] = generateContextContent(entry, study)
    assert.equal(context.options.length, 4, entry.word)
    assert.equal(new Set(context.options).size, 4, entry.word)
    assert.equal(context.options[context.correctIndex], entry.meaning, entry.word)
    assert.equal(context.sense, entry.meaning, entry.word)
    assert.ok(context.sentence && context.explanation.includes('句子译文：'), entry.word)
    if (!reviewedVariants.has(entry.word)) assert.match(context.sentence.toLowerCase(), new RegExp(entry.word.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), entry.word)
    assert.equal(ids.has(context.id), false, entry.word)
    ids.add(context.id)
  }
  const such = entries.find((item: any) => item.word === 'such')
  const lift = entries.find((item: any) => item.word === 'lift')
  assert.match(generateContextContent(such, generateStudyContent(such, entries))[0].sentence, /such/)
  assert.match(generateContextContent(lift, generateStudyContent(lift, entries))[0].sentence, /lift/)
})
