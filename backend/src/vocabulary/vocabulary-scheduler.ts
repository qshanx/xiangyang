export type VocabularyVerdict = 'correct' | 'partial' | 'incorrect' | 'uncertain'

export type VocabularySchedule = {
  state: 'new' | 'learning' | 'stable'
  correctStreak: number
  intervalDays: number
  dueAt: Date
}

/**
 * Small, explainable first-release scheduler. It is intentionally not a fixed
 * Ebbinghaus calendar: only an actual answer moves the interval, and a missed
 * or incorrect word comes back sooner.
 */
export function scheduleVocabularyReview(
  current: Pick<VocabularySchedule, 'state' | 'correctStreak' | 'intervalDays'>,
  verdict: VocabularyVerdict,
  now: Date,
): VocabularySchedule {
  if (verdict === 'uncertain') return {
    state: current.state,
    correctStreak: current.correctStreak,
    intervalDays: current.intervalDays,
    dueAt: now,
  }

  if (verdict === 'correct') {
    const correctStreak = current.correctStreak + 1
    const intervalDays = current.intervalDays === 0 ? 1 : Math.min(60, Math.ceil(current.intervalDays * 2.25))
    return {
      state: correctStreak >= 4 ? 'stable' : 'learning',
      correctStreak,
      intervalDays,
      dueAt: addDays(now, intervalDays),
    }
  }

  const intervalDays = verdict === 'partial' ? 1 : 0
  return {
    state: 'learning',
    correctStreak: 0,
    intervalDays,
    dueAt: intervalDays === 0 ? addHours(now, 6) : addDays(now, intervalDays),
  }
}

export function normalizeEnglishAnswer(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, ' ')
}

export function normalizeChineseAnswer(value: string) {
  return value.trim().replace(/[，。；、！!？?]/g, '').replace(/\s+/g, '')
}

/**
 * A semicolon/comma-separated textbook gloss often lists interchangeable
 * Chinese renderings (for example, “现在；立刻”).  Treat each complete gloss
 * as an accepted answer, never an arbitrary substring of the student's text.
 * Explicitly curated accepted expressions are included as well.
 */
export function chineseAnswerCandidates(meaning: string, accepted: string[] = []) {
  return [...new Set([
    meaning,
    ...accepted,
    ...meaning.split(/[；;、，,]/),
  ].map(normalizeChineseAnswer).filter(Boolean))]
}

function addDays(now: Date, days: number) {
  return new Date(now.getTime() + days * 24 * 60 * 60 * 1000)
}

function addHours(now: Date, hours: number) {
  return new Date(now.getTime() + hours * 60 * 60 * 1000)
}
