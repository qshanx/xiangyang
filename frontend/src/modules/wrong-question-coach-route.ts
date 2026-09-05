export type WrongQuestionCoachRoute = {
  name: 'StudentWrongQuestionCoach'
  params: { id: string }
}

export function wrongQuestionCoachRoute(value: unknown): WrongQuestionCoachRoute | null {
  const id = typeof value === 'number'
    ? value
    : typeof value === 'string' && /^[1-9]\d*$/.test(value)
      ? Number(value)
      : NaN
  if (!Number.isSafeInteger(id) || id < 1) return null
  return { name: 'StudentWrongQuestionCoach', params: { id: String(id) } }
}
