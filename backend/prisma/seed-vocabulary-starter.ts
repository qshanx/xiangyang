import { copyFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { PrismaClient } from '@prisma/client'
import { gradeSevenStarterVocabulary, vocabularyStarterContentHash } from './vocabulary-starter-content'

// 该脚本会在迁移后的数据库上执行；避免本地旧生成客户端影响种子脚本的运行。
const prisma: any = new PrismaClient()
const sourceAudioDirectory = join(__dirname, 'seed-assets', 'vocabulary', 'grade-7')
const targetAudioDirectory = join(__dirname, '..', 'uploads', 'vocabulary', 'grade-7')

async function main() {
  await mkdir(targetAudioDirectory, { recursive: true })

  for (const entry of gradeSevenStarterVocabulary) {
    await copyFile(join(sourceAudioDirectory, entry.audioFile), join(targetAudioDirectory, entry.audioFile))
    const contentHash = vocabularyStarterContentHash(entry)
    const data = {
      grade: '七年级',
      edition: '人教版',
      volume: '上册',
      unitCode: entry.unitCode,
      unitTitle: entry.unitTitle,
      sortOrder: entry.sortOrder,
      version: 1,
      status: 'published',
      publishedAt: new Date(),
      word: entry.word,
      partOfSpeech: entry.partOfSpeech,
      meaning: entry.meaning,
      phonetic: entry.phonetic,
      example: entry.example,
      exampleTranslation: entry.exampleTranslation,
      contextHintZh: entry.exampleTranslation,
      acceptedEnglish: [],
      acceptedChinese: entry.acceptedChinese,
      wordAudioRef: `/uploads/vocabulary/grade-7/${entry.audioFile}`,
      accent: 'en-GB',
      sourceNote: '开发初始词库：Kokoro bf_emma 英音',
      contentHash,
    }
    await prisma.vocabularyEntry.upsert({ where: { contentHash }, update: data, create: data })
  }

  console.log(`已发布 ${gradeSevenStarterVocabulary.length} 个七年级英音样例词条。`)
}

main()
  .catch((error) => { console.error('初始词库发布失败：', error); process.exitCode = 1 })
  .finally(() => prisma.$disconnect())
