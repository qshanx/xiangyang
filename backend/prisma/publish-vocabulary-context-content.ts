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
    source: correction ? '词库例句校正；句中义项待审校' : '词库例句；句中义项待审校',
    hint: '先读完整句话，再根据前后文判断。',
  }]
  return validateContexts(result)
}

async function main() {
  if (process.argv.includes('--apply')) throw new Error('语境题仍是待审候选；此命令不发布词条。请先逐题审校，再使用独立的审校清单发布流程。')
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
    console.log(JSON.stringify({ batch, count: planned.length, reviewStatus: 'pending', candidates: planned.map(({ entry, contexts }) => ({ unit: entry.unitCode, word: entry.word, meaning: entry.meaning, sentence: contexts[0].sentence, translation: contexts[0].explanation.replace(/^句子译文：/, ''), context: contexts[0] })) }, null, 2))
  } finally { await prisma.$disconnect() }
}

if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1 })
