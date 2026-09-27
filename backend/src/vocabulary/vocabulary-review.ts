import { BadRequestException } from '@nestjs/common'
import type { VocabularySchedule } from './vocabulary-scheduler'

export type ContextQuestion = { id: string; sense: string; sentence: string; question: string; options: string[]; correctIndex: number; explanation: string; source: string; hint?: string; diagnostic?: { question: string; options: string[]; correctIndex: number } }
export function validateContexts(value: unknown): ContextQuestion[] {
  if (value == null) return []
  if (!Array.isArray(value) || value.length > 20) throw new BadRequestException('contexts 必须是最多 20 道审核题的数组')
  const ids = new Set<string>()
  const text = (v: any, name: string, max = 1500) => { if (typeof v !== 'string' || !v.trim() || v.length > max) throw new BadRequestException(`语境题 ${name} 无效`); return v.trim() }
  const choice = (v: any) => {
    if (!v || !Array.isArray(v.options) || v.options.length < 2 || v.options.length > 6 || !Number.isInteger(v.correctIndex) || v.correctIndex < 0 || v.correctIndex >= v.options.length) throw new BadRequestException('语境选项或答案无效')
    const options = v.options.map((x: any) => text(x, 'option', 300))
    if (new Set(options).size !== options.length) throw new BadRequestException('语境选项重复')
    return { question: text(v.question, 'question', 500), options, correctIndex: v.correctIndex }
  }
  return value.map(v => { const c = choice(v), id = text(v.id, 'id', 80); if (ids.has(id)) throw new BadRequestException('语境题号重复'); ids.add(id); return { id, ...c, sense: text(v.sense, 'sense', 300), sentence: text(v.sentence, 'sentence'), explanation: text(v.explanation, 'explanation'), source: text(v.source, 'source', 500), ...(v.hint ? { hint: text(v.hint, 'hint', 500) } : {}), ...(v.diagnostic ? { diagnostic: choice(v.diagnostic) } : {}) } })
}
export function scheduleRecall(current: Partial<VocabularySchedule> | null, outcome: string, now: Date) {
  const correctStreak = outcome === 'uncertain' ? current?.correctStreak ?? 0 : outcome === 'independent' ? (current?.correctStreak ?? 0) + 1 : 0
  const intervalDays = outcome === 'uncertain' ? current?.intervalDays ?? 0 : outcome === 'independent' ? [3, 7, 14][Math.min(correctStreak - 1, 2)] : 1
  return { state: outcome === 'uncertain' ? current?.state ?? 'new' : correctStreak >= 3 ? 'stable' : 'learning', correctStreak, intervalDays, dueAt: new Date(now.getTime() + (outcome === 'uncertain' ? 1 : intervalDays) * 86400000), lastOutcome: outcome }
}
