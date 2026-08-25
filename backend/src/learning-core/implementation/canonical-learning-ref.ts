export function readCanonicalNumericLearningRef(
  value: unknown,
  prefix: string,
): number | null {
  if (typeof value !== 'string') return null
  const escapedPrefix = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = new RegExp(`^${escapedPrefix}:([1-9]\\d*)$`).exec(value)
  if (!match) return null
  const id = Number(match[1])
  return Number.isSafeInteger(id) ? id : null
}

export function isCanonicalNumericLearningRef(
  value: unknown,
  prefix: string,
): value is string {
  return readCanonicalNumericLearningRef(value, prefix) !== null
}

export function isCanonicalNumericLearningRefValue(value: unknown): boolean {
  if (typeof value !== 'string') return false
  const match = /^([a-z][a-z0-9-]*):([1-9]\d*)$/.exec(value)
  return Boolean(match && readCanonicalNumericLearningRef(value, match[1]) !== null)
}
