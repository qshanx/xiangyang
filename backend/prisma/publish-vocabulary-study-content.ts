import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { PrismaClient } from '@prisma/client'
import { validateStudyContent } from '../src/vocabulary/vocabulary-study-content'

type CatalogEntry = {
  grade: string; edition: string; volume: string; unitCode: string; word: string;
  meaning: string; phonetic: string; example: string
}
const scope = { grade: '七年级', edition: '鲁教版（五四学制）', volume: '上册' }
const batch = 'grade7-lujiao-top-v1'
const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex')
const chars = (value: string) => new Set((value.match(/[\u3400-\u9fff]/g) || []).filter(character => !'的地'.includes(character)))
const firstSense = (value: string) => value.split(/[；;，,]/)[0].trim()
const grammar = (value: string) => firstSense(value).endsWith('地') ? 'adverb' : firstSense(value).endsWith('的') ? 'adjective' : 'other'

export function generateStudyContent(entry: CatalogEntry, catalog: CatalogEntry[]) {
  const targetCharacters = chars(entry.meaning)
  const candidates = catalog
    .filter(item => item.word !== entry.word && item.meaning !== entry.meaning)
    .filter(item => [...chars(item.meaning)].every(character => !targetCharacters.has(character)))
    .sort((a, b) => {
      const score = (item: CatalogEntry) => (grammar(item.meaning) === grammar(entry.meaning) ? 0 : 8)
        + Math.abs(chars(firstSense(item.meaning)).size - chars(firstSense(entry.meaning)).size) * 3
        + Math.abs(item.meaning.split('；').length - entry.meaning.split('；').length) * 2
        + (item.unitCode === entry.unitCode ? 0 : 1)
      return score(a) - score(b) || a.word.localeCompare(b.word)
    })
  const pool = candidates.slice(0, 20)
  const offset = Number.parseInt(hash([entry.unitCode, entry.word]).slice(0, 8), 16) % pool.length
  const distractors = [...pool.slice(offset), ...pool.slice(0, offset)].filter((item, index, rows) => rows.findIndex(other => other.meaning === item.meaning) === index).slice(0, 3).map(item => item.meaning)
  if (distractors.length !== 3 || new Set([entry.meaning, ...distractors]).size !== 4) throw new Error(`${entry.word} 无法生成唯一四选一`)
  const correctIndex = Number.parseInt(hash(entry.word).slice(0, 2), 16) % 4
  const options = [...distractors]
  options.splice(correctIndex, 0, entry.meaning)
  const parts = entry.word.trim().split(/\s+/)
  const mnemonic = parts.length > 1
    ? `词形线索：${parts.join(' + ')}。结合例句，想想整个短语表达什么。`
    : grammar(entry.meaning) === 'adverb' && entry.word.endsWith('ly')
      ? `词形线索：${entry.word.slice(0, -2)} + ly。留意它在句中怎样修饰动作。`
      : `读音线索：${entry.phonetic}。先听发音，再判断词义。`
  return validateStudyContent({
    schemaVersion: 1,
    mnemonic,
    example: entry.example,
    translation: entry.meaning,
    options,
    correctIndex,
    source: '已审校词库的音标、例句与释义；干扰项取自同册已审校词条',
    generationBatch: batch,
    templateVersion: 'spelling-example-translation-v1',
  }, entry.meaning)!
}

async function main() {
  const catalog = JSON.parse(await readFile(join(__dirname, 'seed-data', 'vocabulary-catalog-v1.json'), 'utf8')).entries as CatalogEntry[]
  const target = catalog.filter(item => item.grade === scope.grade && item.edition === scope.edition && item.volume === scope.volume)
  if (target.length !== 344) throw new Error(`目标词条数量异常：${target.length}`)
  const generated = target.map(entry => ({ entry, content: generateStudyContent(entry, target) }))
  if (!process.argv.includes('--apply')) {
    const sample = generated.filter((_, index) => index % 15 === 0 || index === generated.length - 1).map(({ entry, content }) => ({ unit: entry.unitCode, word: entry.word, meaning: entry.meaning, ...content }))
    console.log(JSON.stringify({ batch, count: generated.length, sample }, null, 2))
    return
  }

  const prisma: any = new PrismaClient()
  try {
    const current: any[] = await prisma.vocabularyEntry.findMany({ where: { ...scope, status: 'published', isCurrent: true }, orderBy: [{ unitCode: 'asc' }, { sortOrder: 'asc' }] })
    if (current.length !== target.length) throw new Error(`线上当前词条数量异常：${current.length}`)
    const byKey = new Map<string, any>(current.map(item => [`${item.unitCode}\u0000${item.word}`, item]))
    for (const { entry, content } of generated) {
      const published = byKey.get(`${entry.unitCode}\u0000${entry.word}`)
      if (!published || published.meaning !== entry.meaning || !published.wordAudioRef || !published.phonetic) throw new Error(`线上内容与审核词库不一致：${entry.unitCode} ${entry.word}`)
      if (published.studyContent && JSON.stringify(validateStudyContent(published.studyContent, published.meaning)) !== JSON.stringify(content)) {
        throw new Error(`已有不同的审核内容，拒绝覆盖：${entry.unitCode} ${entry.word}`)
      }
    }
    let publishedCount = 0
    for (const { entry, content } of generated) {
      const source = byKey.get(`${entry.unitCode}\u0000${entry.word}`)!
      if (source.studyContent) continue
      await prisma.$transaction(async (tx: any) => {
        await tx.$queryRawUnsafe('SELECT pg_advisory_xact_lock(hashtext($1))::text', source.wordId)
        const word = await tx.vocabularyWord.findUniqueOrThrow({ where: { id: source.wordId } })
        if (word.currentEntryId !== source.id) throw new Error(`发布期间词条版本变化：${entry.word}`)
        const latest = await tx.vocabularyEntry.aggregate({ where: { wordId: source.wordId }, _max: { version: true } })
        const version = (latest._max.version || 0) + 1
        const { id: _id, createdAt: _createdAt, publishedAt: _publishedAt, isCurrent: _isCurrent, status: _status, contentHash: _contentHash, demoAttempts: _demoAttempts, ...copy } = source as typeof source & { demoAttempts?: unknown }
        const revision = await tx.vocabularyEntry.create({ data: {
          ...copy, version, studyContent: content, status: 'published', publishedAt: new Date(), isCurrent: true,
          sourceNote: `${source.sourceNote}\n批次 ${batch}：自动生成并抽检四选一与三层提示`,
          contentHash: hash([source.id, version, content]),
        } })
        await tx.vocabularyEntry.update({ where: { id: source.id }, data: { isCurrent: false } })
        await tx.vocabularyWord.update({ where: { id: source.wordId }, data: { currentEntryId: revision.id } })
      }, { timeout: 20_000 })
      publishedCount++
    }
    console.log(JSON.stringify({ batch, total: target.length, publishedCount, alreadyPublished: target.length - publishedCount }))
  } finally { await prisma.$disconnect() }
}

if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1 })
