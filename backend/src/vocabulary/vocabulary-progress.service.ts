import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common'
import { Prisma, PrismaClient } from '@prisma/client'
import { MapAttempt, projectVocabulary, VOCABULARY_DIRECTIONS } from './vocabulary-evidence'
export type VocabularyBookScope = { grade: string; edition: string; volume: string }
export class VocabularyProgressService {
  constructor(private readonly prisma: PrismaClient) {}
  async datasets(ownerUserId: number) {
    return this.prisma.vocabularyDemoDataset.findMany({ where: { ownerUserId, status: 'active' }, select: { id: true, grade: true, edition: true, volume: true, createdAt: true }, orderBy: { createdAt: 'desc' } })
  }
  private async source(ownerUserId: number, datasetId?: string) {
    if (datasetId) {
      if (!/^[0-9a-f-]{36}$/i.test(datasetId)) throw new NotFoundException('演示批次不存在')
      const dataset = await this.prisma.vocabularyDemoDataset.findFirst({ where: { id: datasetId, ownerUserId, status: 'active' } })
      if (!dataset) throw new NotFoundException('演示批次不存在')
      return { table: Prisma.sql`public.vocabulary_demo_attempts`, where: Prisma.sql`a.dataset_id = ${datasetId}::uuid`, dataset }
    }
    return { table: Prisma.sql`public.vocabulary_attempts`, where: Prisma.sql`a.learner_id = ${ownerUserId}`, dataset: null }
  }
  private async projection(ownerUserId: number, scope: VocabularyBookScope, datasetId?: string) {
    if (![scope.grade, scope.edition, scope.volume].every(value => typeof value === 'string' && value.length > 0 && value.length <= 100)) throw new BadRequestException('请选择完整教材范围')
    const source = await this.source(ownerUserId, datasetId)
    if (source.dataset && ['grade', 'edition', 'volume'].some(key => source.dataset![key] !== scope[key])) throw new NotFoundException('演示教材不存在')
    const entries = await this.prisma.vocabularyEntry.findMany({ where: { ...scope, status: 'published', isCurrent: true }, select: { id: true, wordId: true, word: true, meaning: true, unitCode: true, unitTitle: true, contexts: true }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] })
    // Only latest first attempts and historical error counts leave PostgreSQL, not the full history.
    const rows = await this.prisma.$queryRaw<MapAttempt[]>(Prisma.sql`
      WITH valid AS (
        SELECT a.*, e.word_id, count(*) FILTER (WHERE a.verdict IN ('incorrect','partial')) OVER (PARTITION BY e.word_id, a.direction)::int AS "errorCount"
        FROM ${source.table} a JOIN public.vocabulary_entries e ON e.id = a.entry_id
        WHERE ${source.where} AND NOT a.is_retry AND e.grade = ${scope.grade} AND e.edition = ${scope.edition} AND e.volume = ${scope.volume}
        AND NOT EXISTS (SELECT 1 FROM public.vocabulary_content_invalidations i WHERE i.entry_id = a.entry_id AND (i.direction IS NULL OR i.direction = a.direction))
      )
      SELECT DISTINCT ON (word_id, direction) id, word_id AS "wordId", direction, verdict, is_retry AS "isRetry", evidence, created_at AS "createdAt", "errorCount"
      FROM valid ORDER BY word_id, direction, created_at DESC, id DESC`)
    return { ...projectVocabulary(entries.map(({ contexts, ...entry }) => ({ ...entry, availableDirections: [...VOCABULARY_DIRECTIONS.filter(direction => direction !== 'context' || (Array.isArray(contexts) && contexts.length > 0))] })), rows), source: datasetId ? 'demo' : 'real', metricVersion: 'latest-independent-v1', window: 'all-recorded', asOf: new Date().toISOString() }
  }
  async book(ownerUserId: number, scope: VocabularyBookScope, datasetId?: string) {
    const { words, ...book } = await this.projection(ownerUserId, scope, datasetId)
    return { ...book, wordCount: words.length, practicedWords: words.filter(word => word.score !== null).length }
  }
  async unit(ownerUserId: number, scope: VocabularyBookScope, unitCode: string, query: { page?: number; search?: string; direction?: string }, datasetId?: string) {
    if (query.search !== undefined && typeof query.search !== 'string') throw new BadRequestException('搜索词无效')
    const page = this.page(query.page), { words, units, ...metadata } = await this.projection(ownerUserId, scope, datasetId)
    const unit = units.find(item => item.unitCode === unitCode)
    if (!unit) throw new NotFoundException('单元不存在')
    if (query.direction && !VOCABULARY_DIRECTIONS.includes(query.direction as any)) throw new BadRequestException('方向无效')
    const selected = words.filter(word => word.unitCode === unitCode && (!query.search || word.word.toLowerCase().includes(query.search.toLowerCase().slice(0, 100))) && (!query.direction || word.directions[query.direction]))
    return { ...metadata, unit, total: selected.length, page, items: selected.slice(page * 30, (page + 1) * 30).map(({ meaning, ...word }) => word) }
  }
  async history(ownerUserId: number, wordId: string, page = 0, datasetId?: string) {
    page = this.page(page)
    if (!/^[0-9a-f-]{36}$/i.test(wordId)) throw new BadRequestException('单词标识无效')
    const source = await this.source(ownerUserId, datasetId)
    if (!datasetId && await this.prisma.vocabularyLearningRoundTask.findFirst({ where: { entry: { wordId }, status: 'pending', round: { learnerId: ownerUserId, status: 'active' } } })) throw new ConflictException('当前正在练习这个单词，作答后再查看历史答案')
    const word = await this.prisma.vocabularyWord.findUnique({ where: { id: wordId } })
    if (!word || (source.dataset && ['grade', 'edition', 'volume'].some(key => word[key] !== source.dataset![key]))) throw new NotFoundException('单词不存在')
    const items = await this.prisma.$queryRaw<any[]>(Prisma.sql`
      SELECT a.id, a.direction, a.answer, a.verdict, a.is_retry AS "isRetry", a.evidence, a.created_at AS "createdAt", e.word, e.meaning, e.version,
      EXISTS (SELECT 1 FROM public.vocabulary_content_invalidations i WHERE i.entry_id = a.entry_id AND (i.direction IS NULL OR i.direction = a.direction)) AS excluded
      FROM ${source.table} a JOIN public.vocabulary_entries e ON e.id = a.entry_id
      WHERE ${source.where} AND e.word_id = ${wordId}::uuid ORDER BY a.created_at DESC, a.id DESC LIMIT 21 OFFSET ${page * 20}`)
    return { source: datasetId ? 'demo' : 'real', metricVersion: 'latest-independent-v1', window: 'all-recorded', word: word.word, page, hasMore: items.length > 20, items: items.slice(0, 20) }
  }
  async weakWords(ownerUserId: number, scope: VocabularyBookScope, unitCode?: string, direction?: string) {
    if (direction && !VOCABULARY_DIRECTIONS.includes(direction as any)) throw new BadRequestException('方向无效')
    const { words } = await this.projection(ownerUserId, scope)
    return words.filter(word => !unitCode || word.unitCode === unitCode).flatMap(word => VOCABULARY_DIRECTIONS.filter(d => (!direction || d === direction) && ['incorrect', 'assisted', 'revealed'].includes(word.directions[d] || '')).map(d => ({ entryId: word.id, wordId: word.wordId, word: word.word, unitCode: word.unitCode, direction: d }))).slice(0, 30)
  }
  private page(value: number = 0) { if (!Number.isInteger(Number(value)) || Number(value) < 0 || Number(value) > 10000) throw new BadRequestException('分页无效'); return Number(value) }
}
