import { spellingDifference } from './vocabulary-evidence'
import { createHash } from 'node:crypto'
import { PrismaClient } from '@prisma/client'
import { validateContexts } from './vocabulary-review'
export const ADMIN_DEMO_SCOPE = { grade: '七年级', edition: '鲁教版（五四学制）', volume: '上册' }
const batchKey = 'grade7-volume1-v1', seed = 'vocabulary-demo-20260927-v1'
/** Explicit operator command only. Never invoked on application startup. */
export async function seedAdminVocabularyDemo(prisma: PrismaClient, apply = false) {
  return prisma.$transaction(async tx => {
    const owner = await tx.user.findUnique({ where: { username: 'admin' }, include: { roles: { include: { role: true } } } })
    if (!owner || owner.status !== 1 || !owner.roles.some(member => ['admin_super', 'admin_authorized', 'admin_regular'].includes(member.role.name))) throw new Error('目标 admin 不存在、已禁用或没有管理员角色')
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(650, ${owner.id}::int)::text`
    const entries = await tx.vocabularyEntry.findMany({ where: { ...ADMIN_DEMO_SCOPE, isCurrent: true, status: 'published' }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] })
    if (entries.length !== 344) throw new Error(`七年级上册发布词库应为 344 条，实际 ${entries.length}；停止并核对教材范围`)
    const contentHash = createHash('sha256').update(JSON.stringify(entries.map(entry => [entry.id, entry.contentHash]))).digest('hex')
    const existing = await tx.vocabularyDemoDataset.findUnique({ where: { ownerUserId_batchKey: { ownerUserId: owner.id, batchKey } } })
    if (existing && (existing.contentHash !== contentHash || existing.seed !== seed)) throw new Error('已有批次与当前教材不一致；不能覆盖，请核对后建立新版本')
    const units = [...new Set(entries.map(entry => entry.unitCode))]
    const attempts: any[] = []
    let sequence = 0
    for (const [index, entry] of entries.entries()) {
      const unit = units.indexOf(entry.unitCode)
      if (unit === units.length - 1 || index % 11 === 0) continue
      const contexts = validateContexts(entry.contexts)
      const directions = ['english_to_chinese', 'chinese_to_english', ...(contexts.length ? ['context'] : [])]
      for (const [directionIndex, direction] of directions.entries()) {
        const threshold = [10, 8, 6, 2][unit % 4]
        const wrong = (index + directionIndex * 3) % 10 >= threshold
        const assisted = !wrong && index % 7 === 0
        const revealed = wrong && index % 9 === 0
        const context = contexts[0]
        const other = entries.find(candidate => candidate.meaning !== entry.meaning && !entry.acceptedChinese.includes(candidate.meaning) && !candidate.acceptedChinese.includes(entry.meaning))!
        const correctAnswer = direction === 'chinese_to_english' ? entry.word : direction === 'context' ? context.options[context.correctIndex] : entry.meaning
        const answer = revealed ? '[查看答案]' : !wrong ? correctAnswer : direction === 'chinese_to_english' ? entry.word.length > 2 ? entry.word.slice(0, 1) + entry.word.slice(2) : entry.word + entry.word.slice(-1) : direction === 'context' ? context.options[(context.correctIndex + 1) % context.options.length] : other.meaning
        const evidence = { schemaVersion: 1, taskId: `demo:${index}:${direction}`, contentVersion: entry.id, hintLevel: revealed ? 3 : assisted ? 1 : 0, answerExposed: revealed, retryOf: null, submittedAnswer: answer, correctAnswer, ...(wrong && !revealed && direction === 'chinese_to_english' ? { spellingDifference: spellingDifference(correctAnswer, answer) } : {}), errorType: revealed ? 'revealed' : wrong ? direction === 'chinese_to_english' ? 'spelling_mismatch' : 'choice_mismatch' : null, ...(direction === 'context' ? { options: context.options, prompt: context.sentence } : direction === 'english_to_chinese' ? { options: [entry.meaning, other.meaning], prompt: entry.word } : { prompt: entry.meaning }) }
        const first = ++sequence
        const createdAt = new Date(Date.UTC(2026, 8, 1 + index % 24, 8, directionIndex))
        attempts.push({ entryId: entry.id, sequence: first, direction, answer, verdict: revealed ? 'revealed' : wrong ? 'incorrect' : 'correct', isRetry: false, evidence, createdAt })
        if (wrong && !revealed && index % 3 === 0) attempts.push({ entryId: entry.id, sequence: ++sequence, direction, answer: correctAnswer, verdict: 'correct', isRetry: true, evidence: { ...evidence, answerExposed: true, submittedAnswer: correctAnswer, errorType: null, spellingDifference: null, retryOf: first }, createdAt: new Date(+createdAt + 60000) })
      }
    }
    if (existing && await tx.vocabularyDemoAttempt.count({ where: { datasetId: existing.id } }) !== attempts.length) throw new Error('已有批次记录数不一致；停止，不补写或覆盖')
    const preview = { ownerUserId: owner.id, username: 'admin', scope: ADMIN_DEMO_SCOPE, words: entries.length, units: units.length, attempts: attempts.length, contentHash, batchKey, existing: Boolean(existing), applied: apply, datasetId: existing?.id }
    if (!apply || existing) return preview
    const dataset = await tx.vocabularyDemoDataset.create({ data: { ownerUserId: owner.id, ...ADMIN_DEMO_SCOPE, batchKey, seed, contentHash, attempts: { create: attempts } } })
    return { ...preview, datasetId: dataset.id }
  }, { timeout: 30000 })
}
