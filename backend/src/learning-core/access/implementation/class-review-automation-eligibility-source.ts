import { createHash } from 'node:crypto'
import { LearningCoreError } from '../../public/v1/errors'
import { isCanonicalNumericLearningRef, readCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'

export const LEARNING_ACCESS_CLASS_REVIEW_AUTOMATION_ELIGIBILITY_SOURCE = Symbol('LEARNING_ACCESS_CLASS_REVIEW_AUTOMATION_ELIGIBILITY_SOURCE')

export type ClassReviewAutomationEligibility = {
  classRef: `class:${number}`
  eligibility: true
  authorizedHeadTeacherRefs: Array<`teacher:${number}`>
  sourceVersion: string
}

export type ClassReviewAutomationEligibilityPage = {
  items: ClassReviewAutomationEligibility[]
  nextCursor: string | null
  sourceVersion: string
}

export interface ClassReviewAutomationEligibilitySource {
  list(input?: { cursor?: string; limit?: number }): Promise<ClassReviewAutomationEligibilityPage>
}

type Candidate = Omit<ClassReviewAutomationEligibility, 'sourceVersion'>
type Cursor = { afterClassId: number; sourceVersion: string }

/** Shared private pagination and integrity rules for authoritative and in-memory adapters. */
export abstract class ClassReviewAutomationEligibilityPager implements ClassReviewAutomationEligibilitySource {
  protected abstract eligibleClasses(): Promise<Candidate[]>

  async list(input: { cursor?: string; limit?: number } = {}): Promise<ClassReviewAutomationEligibilityPage> {
    const limit = input.limit ?? 50
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100 || (input.cursor !== undefined && typeof input.cursor !== 'string')) {
      throw new LearningCoreError('invalid_command', '班级复盘自动化资格分页参数无效')
    }
    let candidates: Candidate[]
    try { candidates = this.validate(await this.eligibleClasses()) } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '班级复盘自动化资格暂时不可用')
    }
    const sourceVersion = version(candidates)
    const cursor = input.cursor === undefined ? undefined : decodeCursor(input.cursor)
    if (cursor && cursor.sourceVersion !== sourceVersion) {
      throw new LearningCoreError('invalid_state', '班级复盘自动化资格游标已失效')
    }
    const after = cursor?.afterClassId ?? 0
    const available = candidates.filter(item => classId(item.classRef) > after)
    const selected = available.slice(0, limit)
    const items = selected.map(item => ({ ...item, sourceVersion }))
    const last = selected.at(-1)
    return {
      items,
      nextCursor: last && available.length > selected.length
        ? encodeCursor({ afterClassId: classId(last.classRef), sourceVersion })
        : null,
      sourceVersion,
    }
  }

  private validate(items: Candidate[]): Candidate[] {
    if (!Array.isArray(items)) throw new LearningCoreError('dependency_unavailable', '班级复盘自动化资格数据无效')
    const seen = new Set<string>()
    const result = items.map(item => {
      if (item?.eligibility !== true || !isCanonicalNumericLearningRef(item.classRef, 'class')
        || !Array.isArray(item.authorizedHeadTeacherRefs) || item.authorizedHeadTeacherRefs.length === 0
        || item.authorizedHeadTeacherRefs.some(ref => !isCanonicalNumericLearningRef(ref, 'teacher'))
        || new Set(item.authorizedHeadTeacherRefs).size !== item.authorizedHeadTeacherRefs.length
        || seen.has(item.classRef)) {
        throw new LearningCoreError('dependency_unavailable', '班级复盘自动化资格数据无效')
      }
      seen.add(item.classRef)
      return { classRef: item.classRef, eligibility: true as const, authorizedHeadTeacherRefs: [...item.authorizedHeadTeacherRefs].sort() }
    }).sort((left, right) => classId(left.classRef) - classId(right.classRef))
    if (result.some((item, index) => index > 0 && classId(result[index - 1].classRef) >= classId(item.classRef))) {
      throw new LearningCoreError('dependency_unavailable', '班级复盘自动化资格排序无效')
    }
    return result
  }
}

function version(items: Candidate[]) {
  return createHash('sha256').update(JSON.stringify({ v: 1, items })).digest('hex')
}

function classId(value: string) {
  const id = readCanonicalNumericLearningRef(value, 'class')
  if (id === null) throw new LearningCoreError('dependency_unavailable', '班级复盘自动化资格引用无效')
  return id
}

function encodeCursor(value: Cursor) {
  return Buffer.from(JSON.stringify(value)).toString('base64url')
}

function decodeCursor(value: string): Cursor {
  try {
    const parsed = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'))
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || Object.keys(parsed).length !== 2
      || !Number.isSafeInteger(parsed.afterClassId) || parsed.afterClassId < 1
      || typeof parsed.sourceVersion !== 'string' || !/^[a-f0-9]{64}$/.test(parsed.sourceVersion)) {
      throw new Error('invalid_cursor')
    }
    return { afterClassId: parsed.afterClassId, sourceVersion: parsed.sourceVersion }
  } catch {
    throw new LearningCoreError('invalid_command', '班级复盘自动化资格游标无效')
  }
}
