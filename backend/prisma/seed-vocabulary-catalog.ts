import { createHash } from 'node:crypto'
import { copyFile, mkdir, readFile, stat } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { PrismaClient } from '@prisma/client'

type CatalogEntry = {
  grade: string
  edition: string
  volume: string
  unitCode: string
  unitTitle: string
  sortOrder: number
  word: string
  meaning: string
  partOfSpeech: string
  phonetic: string
  example: string
  exampleTranslation: string | null
  contextHintZh?: string | null
  acceptedChinese: string[]
  audioFile: string
}

type Catalog = { format: string; source: string; entries: CatalogEntry[] }

const prisma: any = new PrismaClient()
const sourceDirectory = join(__dirname, 'seed-assets', 'vocabulary', 'catalog-v1')
const destinationDirectory = resolve(process.env.VOCABULARY_AUDIO_TARGET_ROOT || join(__dirname, '..', 'uploads', 'vocabulary', 'catalog-v1'))
const publicAudioPrefix = '/uploads/vocabulary/catalog-v1'
const localDemoScope = { grade: '七年级', edition: '人教版（本机样例）', volume: '上册', unitCode: 'LOCAL-DEMO' }

function contentHash(entry: CatalogEntry) {
  return createHash('sha256').update(JSON.stringify({
    grade: entry.grade, edition: entry.edition, volume: entry.volume,
    unitCode: entry.unitCode, unitTitle: entry.unitTitle, sortOrder: entry.sortOrder,
    version: 1, word: entry.word, meaning: entry.meaning, partOfSpeech: entry.partOfSpeech,
    phonetic: entry.phonetic, example: entry.example, exampleTranslation: entry.exampleTranslation,
    acceptedEnglish: [], acceptedChinese: entry.acceptedChinese,
    wordAudioRef: `${publicAudioPrefix}/${entry.audioFile}`, accent: 'en-GB',
    sourceNote: '已审校词库迁移包（2026-09-14）',
  })).digest('hex')
}

function isCatalogEntry(value: any): value is CatalogEntry {
  return typeof value?.grade === 'string' && typeof value.edition === 'string' && typeof value.volume === 'string'
    && typeof value.unitCode === 'string' && typeof value.unitTitle === 'string' && Number.isInteger(value.sortOrder)
    && typeof value.word === 'string' && typeof value.meaning === 'string' && typeof value.partOfSpeech === 'string'
    && typeof value.phonetic === 'string' && typeof value.example === 'string' && Array.isArray(value.acceptedChinese)
    && typeof value.audioFile === 'string' && /^[A-Za-z0-9._-]+\.(mp3|wav)$/i.test(value.audioFile)
}

async function loadCatalog(): Promise<Catalog> {
  const catalog = JSON.parse(await readFile(join(__dirname, 'seed-data', 'vocabulary-catalog-v1.json'), 'utf8')) as Catalog
  if (catalog.format !== 'xiangyang-vocabulary-catalog/v1' || !Array.isArray(catalog.entries) || catalog.entries.length !== 879 || !catalog.entries.every(isCatalogEntry)) {
    throw new Error('词库迁移包格式或条目数量无效')
  }
  const audioFiles = new Set(catalog.entries.map(entry => entry.audioFile))
  if (audioFiles.size !== catalog.entries.length) throw new Error('词库迁移包存在重复音频文件名')
  return catalog
}

async function main() {
  const catalog = await loadCatalog()
  await mkdir(destinationDirectory, { recursive: true })
  for (const entry of catalog.entries) {
    const source = join(sourceDirectory, entry.audioFile)
    const target = join(destinationDirectory, entry.audioFile)
    if ((await stat(source)).size < 1_000) throw new Error(`音频文件过小: ${entry.audioFile}`)
    await copyFile(source, target)
  }

  const publishedAt = new Date()
  await prisma.vocabularyEntry.updateMany({
    where: { ...localDemoScope, status: 'published' },
    data: { status: 'draft', publishedAt: null },
  })
  for (const entry of catalog.entries) {
    const identityKey = createHash('sha256').update(JSON.stringify([entry.grade, entry.edition, entry.volume, entry.unitCode, entry.word])).digest('hex')
    const word = await prisma.vocabularyWord.upsert({ where: { identityKey }, update: {}, create: { identityKey, grade: entry.grade, edition: entry.edition, volume: entry.volume, unitCode: entry.unitCode, word: entry.word } })
    const data = {
      grade: entry.grade,
      edition: entry.edition,
      volume: entry.volume,
      unitCode: entry.unitCode,
      unitTitle: entry.unitTitle,
      sortOrder: entry.sortOrder,
      version: 1,
      wordId: word.id,
      isCurrent: true,
      status: 'published',
      publishedAt,
      word: entry.word,
      partOfSpeech: entry.partOfSpeech,
      meaning: entry.meaning,
      phonetic: entry.phonetic,
      example: entry.example,
      exampleTranslation: entry.exampleTranslation,
      contextHintZh: entry.contextHintZh ?? entry.exampleTranslation,
      acceptedEnglish: [],
      acceptedChinese: entry.acceptedChinese,
      wordAudioRef: `${publicAudioPrefix}/${entry.audioFile}`,
      accent: 'en-GB',
      sourceNote: '已审校词库迁移包（2026-09-14）',
      contentHash: contentHash(entry),
    }
    const saved = await prisma.vocabularyEntry.upsert({ where: { contentHash: data.contentHash }, update: {}, create: data })
    if (!word.currentEntryId) await prisma.vocabularyWord.updateMany({ where: { id: word.id, currentEntryId: null }, data: { currentEntryId: saved.id } })
  }

  console.log(`已迁移并发布 ${catalog.entries.length} 条词条，音频目录：${destinationDirectory}`)
}

main()
  .catch(error => { console.error('词库迁移失败：', error); process.exitCode = 1 })
  .finally(() => prisma.$disconnect())
