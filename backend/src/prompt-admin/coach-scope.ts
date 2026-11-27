export type CoachScope = { subjectId: number | null; materialId: number | null }

function idOrNull(value: unknown): value is number | null {
  return value === null || typeof value === 'number' && Number.isSafeInteger(value) && value > 0
}

export function isCoachScope(value: unknown): value is CoachScope {
  if (!value || typeof value !== 'object') return false
  const { subjectId, materialId } = value as Record<string, unknown>
  return Object.keys(value).length === 2 && idOrNull(subjectId) && idOrNull(materialId)
    && (materialId === null || subjectId !== null)
}

export function commonCoachScope(sources: CoachScope[]): CoachScope {
  const first = sources[0]
  if (!first || first.subjectId === null || sources.some(source => source.subjectId !== first.subjectId)) {
    return { subjectId: null, materialId: null }
  }
  return {
    subjectId: first.subjectId,
    materialId: sources.every(source => source.materialId === first.materialId) ? first.materialId : null,
  }
}

export function coachScopeRank(rule: CoachScope, context: CoachScope): number | null {
  if (rule.subjectId === null) return 1
  if (rule.subjectId !== context.subjectId) return null
  if (rule.materialId === null) return 2
  return rule.materialId === context.materialId ? 3 : null
}
