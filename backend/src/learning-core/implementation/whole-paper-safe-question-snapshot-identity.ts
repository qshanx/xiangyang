export type SafeWholePaperQuestionSnapshotIdentity = {
  questionRef: string
  snapshotRef: string
  snapshotVersion: number
  contentHash: string
}

/** Private canonical identity for already-authorized immutable question snapshots. */
export function isSafeWholePaperQuestionSnapshotIdentity(value: unknown): value is SafeWholePaperQuestionSnapshotIdentity {
  if (!isRecord(value) || !hasOnly(value, ['questionRef', 'snapshotRef', 'snapshotVersion', 'contentHash'])
    || typeof value.questionRef !== 'string' || !/^question:[1-9]\d*$/.test(value.questionRef)
    || typeof value.snapshotRef !== 'string' || !/^question-snapshot:[1-9]\d*:[1-9]\d*$/.test(value.snapshotRef)
    || typeof value.snapshotVersion !== 'number' || !Number.isSafeInteger(value.snapshotVersion) || value.snapshotVersion < 1
    || typeof value.contentHash !== 'string' || !/^[a-f0-9]{64}$/.test(value.contentHash)) return false
  const questionId = Number(value.questionRef.split(':')[1])
  const snapshotQuestionId = Number(value.snapshotRef.split(':')[1])
  const snapshotVersion = Number(value.snapshotRef.split(':')[2])
  return Number.isSafeInteger(questionId) && questionId > 0
    && Number.isSafeInteger(snapshotQuestionId) && snapshotQuestionId > 0
    && Number.isSafeInteger(snapshotVersion) && snapshotVersion > 0
    && snapshotQuestionId === questionId && snapshotVersion === value.snapshotVersion
}

function hasOnly(value: Record<string, unknown>, keys: string[]): boolean {
  const actual = Object.keys(value)
  return actual.length === keys.length && actual.every(key => keys.includes(key))
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
