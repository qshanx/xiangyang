import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { PrismaClient } from '@prisma/client'
import { validateContexts } from '../src/vocabulary/vocabulary-review'
import { validateStudyContent } from '../src/vocabulary/vocabulary-study-content'

type CatalogEntry = {
  grade: string; edition: string; volume: string; unitCode: string; sortOrder: number;
  word: string; meaning: string; example: string; exampleTranslation: string
}
const scope = { grade: '七年级', edition: '鲁教版（五四学制）', volume: '上册' }
const batch = 'grade7-lujiao-context-v1'
const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex')
const correctedExamples: Record<string, { sentence: string; translation: string }> = {
  'UNIT-1\u0000such': { sentence: 'She is such a kind person that everyone likes her.', translation: '她是如此善良的人，大家都喜欢她。' },
  'UNIT-6\u0000lift': { sentence: 'The lift is broken, so we must take the stairs.', translation: '电梯坏了，所以我们必须走楼梯。' },
}

export function generateContextContent(entry: CatalogEntry, studyContent: unknown) {
  const study = validateStudyContent(studyContent, entry.meaning)
  if (!study) throw new Error(`${entry.word} 缺少已发布的四选一内容`)
  const correction = correctedExamples[`${entry.unitCode}\u0000${entry.word}`]
  const sentence = correction?.sentence || entry.example
  const translation = correction?.translation || entry.exampleTranslation
  if (!sentence || !translation) throw new Error(`${entry.word} 缺少例句或译文`)
  const offset = (study.correctIndex + 1) % 4
  const options = [...study.options.slice(offset), ...study.options.slice(0, offset)]
  const result = [{
    id: `${batch}-${entry.unitCode}-${entry.sortOrder}`,
    sense: entry.meaning,
    sentence,
    question: `这句话中，“${entry.word}”表达什么意思？`,
    options,
    correctIndex: options.indexOf(entry.meaning),
    explanation: `句子译文：${translation}`,
    source: correction ? '已审校词库例句校正（语境题批次 2026-09-28）' : '已审校词库例句（语境题批次 2026-09-28）',
    hint: '先读完整句话，再根据前后文判断。',
  }]
  return validateContexts(result)
}

async function main() {
  const catalog = JSON.parse(await readFile(join(__dirname, 'seed-data', 'vocabulary-catalog-v1.json'), 'utf8')).entries as CatalogEntry[]
  const entries = catalog.filter(item => item.grade === scope.grade && item.edition === scope.edition && item.volume === scope.volume)
  if (entries.length !== 344) throw new Error(`目标词条数量异常：${entries.length}`)
  const prisma: any = new PrismaClient()
  try {
    const current: any[] = await prisma.vocabularyEntry.findMany({ where: { ...scope, status: 'published', isCurrent: true }, orderBy: [{ unitCode: 'asc' }, { sortOrder: 'asc' }] })
    if (current.length !== entries.length) throw new Error(`线上当前词条数量异常：${current.length}`)
    const byKey = new Map<string, any>(current.map(item => [`${item.unitCode}\u0000${item.word}`, item]))
    const planned = entries.map(entry => {
      const published = byKey.get(`${entry.unitCode}\u0000${entry.word}`)
      if (!published || published.meaning !== entry.meaning || published.example !== entry.example || published.exampleTranslation !== entry.exampleTranslation) throw new Error(`线上内容与审核词库不一致：${entry.unitCode} ${entry.word}`)
      const contexts = generateContextContent(entry, published.studyContent)
      if (Array.isArray(published.contexts) && published.contexts.length && JSON.stringify(validateContexts(published.contexts)) !== JSON.stringify(contexts)) throw new Error(`已有不同的语境题，拒绝覆盖：${entry.unitCode} ${entry.word}`)
      return { entry, published, contexts }
    })
    if (!process.argv.includes('--apply')) {
      const sample = planned.filter((_, index) => index % 15 === 0 || index === planned.length - 1).map(({ entry, contexts }) => ({ unit: entry.unitCode, word: entry.word, ...contexts[0] }))
      console.log(JSON.stringify({ batch, count: planned.length, sample }, null, 2))
      return
    }
    let publishedCount = 0
    for (const { published, contexts } of planned) {
      if (published.contexts?.length) continue
      await prisma.$transaction(async (tx: any) => {
        await tx.$queryRawUnsafe('SELECT pg_advisory_xact_lock(hashtext($1))::text', published.wordId)
        const word = await tx.vocabularyWord.findUniqueOrThrow({ where: { id: published.wordId } })
        if (word.currentEntryId !== published.id) throw new Error(`发布期间词条版本变化：${published.word}`)
        const latest = await tx.vocabularyEntry.aggregate({ where: { wordId: published.wordId }, _max: { version: true } })
        const version = (latest._max.version || 0) + 1
        const { id: _id, createdAt: _createdAt, publishedAt: _publishedAt, isCurrent: _isCurrent, status: _status, contentHash: _contentHash, demoAttempts: _demoAttempts, ...copy } = published as typeof published & { demoAttempts?: unknown }
        await tx.vocabularyEntry.update({ where: { id: published.id }, data: { isCurrent: false } })
        const revision = await tx.vocabularyEntry.create({ data: {
          ...copy, version, contexts, status: 'published', publishedAt: new Date(), isCurrent: true,
          sourceNote: `${published.sourceNote}\n批次 ${batch}：由已审校词库例句与四选一释义生成、抽检语境题`,
          contentHash: hash([published.id, version, contexts]),
        } })
        await tx.vocabularyWord.update({ where: { id: published.wordId }, data: { currentEntryId: revision.id } })
      }, { timeout: 20_000 })
      publishedCount++
    }
    console.log(JSON.stringify({ batch, total: entries.length, publishedCount, alreadyPublished: entries.length - publishedCount }))
  } finally { await prisma.$disconnect() }
}

if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1 })
