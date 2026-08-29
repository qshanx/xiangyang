import { createHash } from 'node:crypto'
import { LearningCoreError } from '../../public/v1/errors'
import { isCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import type { LearningEvidenceRecord } from '../../public/v1'
import type { TeachingReviewRosterCapture } from '../../access/implementation/teaching-review-roster-source'
import type { PeriodicSummaryEvidenceReader } from './periodic-summary-ports'

export const CLASS_TEACHING_REVIEW_LEARNER_INPUT_SOURCE = Symbol('CLASS_TEACHING_REVIEW_LEARNER_INPUT_SOURCE')

export type ClassTeachingReviewLearnerInputQuery = {
  roster: Readonly<TeachingReviewRosterCapture>
  occurredFrom: string
  occurredBefore: string
}

/** Aggregate-only: no learner or evidence reference can reach a review read path. */
export type ClassTeachingReviewLearnerInputManifest = {
  schemaVersion: 1
  rosterRevision: string
  sourceFenceVersion: string
  inputSetHash: string
  learnerCount: number
  coveredLearnerCount: number
  insufficientDataCount: number
  activityCount: number
  behaviorCounts: Readonly<Record<string, number>>
  contentCoverageCount: number
  knowledgePointCoverageCount: number
}

export interface ClassTeachingReviewLearnerInputSource {
  capture(query: ClassTeachingReviewLearnerInputQuery): Promise<ClassTeachingReviewLearnerInputManifest>
}

type ClassTeachingReviewEvidenceReader = Pick<PeriodicSummaryEvidenceReader, 'querySnapshot'>

type FrozenLearnerInput = {
  learnerRef: `student:${number}`
  sourceVersion: string
  evidenceSetHash: string
  activityCount: number
  behaviorCounts: Record<string, number>
  contentRefs: string[]
  knowledgePointRefs: string[]
}

/** PeriodicSummary-owned EvidenceReader adapter. Callers must first hold #179's roster capture. */
export class PeriodicSummaryClassTeachingReviewLearnerInputSource implements ClassTeachingReviewLearnerInputSource {
  constructor(private readonly evidence: ClassTeachingReviewEvidenceReader) {}

  async capture(query: ClassTeachingReviewLearnerInputQuery): Promise<ClassTeachingReviewLearnerInputManifest> {
    this.validate(query)
    const inputs: FrozenLearnerInput[] = []
    for (const learnerRef of query.roster.learnerRefs) inputs.push(await this.readFrozenLearner(learnerRef, query.occurredFrom, query.occurredBefore))
    return this.manifest(query, inputs)
  }

  private async readFrozenLearner(learnerRef: `student:${number}`, occurredFrom: string, occurredBefore: string): Promise<FrozenLearnerInput> {
    let cursor: string | undefined
    let sourceVersion: string | undefined
    const records: LearningEvidenceRecord[] = []
    const evidenceRefs = new Set<string>()
    const cursors = new Set<string>()
    do {
      if (cursor) cursors.add(cursor)
      const page = await this.evidence.querySnapshot({ learnerRef, occurredFrom, occurredBefore, ...(sourceVersion ? { throughSourceVersion: sourceVersion } : {}), ...(cursor ? { cursor } : {}) })
      if (!Array.isArray(page.records) || !isVersion(page.sourceVersion) || (sourceVersion && page.sourceVersion !== sourceVersion)) throw new LearningCoreError('dependency_unavailable', '班级复盘学习输入快照不可用')
      sourceVersion = page.sourceVersion
      for (const record of page.records) {
        if (record.learnerRef !== learnerRef || !isCanonicalUtc(record.occurredAt) || record.occurredAt < occurredFrom || record.occurredAt >= occurredBefore || !isEvidenceRef(record.evidenceRef) || evidenceRefs.has(record.evidenceRef)) {
          throw new LearningCoreError('dependency_unavailable', '班级复盘学习输入快照无效')
        }
        evidenceRefs.add(record.evidenceRef)
        records.push(record)
      }
      if (page.nextCursor !== undefined && (!isCursor(page.nextCursor) || cursors.has(page.nextCursor))) throw new LearningCoreError('dependency_unavailable', '班级复盘学习输入分页无效')
      cursor = page.nextCursor
    } while (cursor)
    if (!sourceVersion) throw new LearningCoreError('dependency_unavailable', '班级复盘学习输入快照不可用')
    const behaviorCounts: Record<string, number> = {}
    const contentRefs = new Set<string>()
    const knowledgePointRefs = new Set<string>()
    for (const record of records) {
      behaviorCounts[record.behaviorType] = (behaviorCounts[record.behaviorType] ?? 0) + 1
      record.contentRefs.forEach(ref => contentRefs.add(ref))
      record.knowledgePointRefs.forEach(ref => knowledgePointRefs.add(ref))
    }
    return { learnerRef, sourceVersion, evidenceSetHash: digest(records.map(record => record.evidenceRef).sort()), activityCount: records.length, behaviorCounts, contentRefs: [...contentRefs].sort(), knowledgePointRefs: [...knowledgePointRefs].sort() }
  }

  private manifest(query: ClassTeachingReviewLearnerInputQuery, inputs: FrozenLearnerInput[]): ClassTeachingReviewLearnerInputManifest {
    const behaviorCounts: Record<string, number> = {}
    const contentRefs = new Set<string>()
    const knowledgePointRefs = new Set<string>()
    let activityCount = 0
    let coveredLearnerCount = 0
    for (const input of inputs) {
      activityCount += input.activityCount
      if (input.activityCount > 0) coveredLearnerCount += 1
      for (const [behavior, count] of Object.entries(input.behaviorCounts)) behaviorCounts[behavior] = (behaviorCounts[behavior] ?? 0) + count
      input.contentRefs.forEach(ref => contentRefs.add(ref))
      input.knowledgePointRefs.forEach(ref => knowledgePointRefs.add(ref))
    }
    const ordered = [...inputs].sort((left, right) => left.learnerRef.localeCompare(right.learnerRef))
    const sourceFenceVersion = digest(['class-teaching-review-learner-fence:v1', query.roster.classRef, query.roster.rosterRevision, ...ordered.map(input => `${input.learnerRef}\u0000${input.sourceVersion}`)])
    const inputSetHash = digest(['class-teaching-review-learner-inputs:v1', 'schema:1', query.roster.classRef, query.occurredFrom, query.occurredBefore, query.roster.rosterRevision, sourceFenceVersion, ...ordered.map(input => `${input.learnerRef}\u0000${input.sourceVersion}\u0000${input.evidenceSetHash}`)])
    return { schemaVersion: 1, rosterRevision: query.roster.rosterRevision, sourceFenceVersion, inputSetHash, learnerCount: inputs.length, coveredLearnerCount, insufficientDataCount: inputs.length - coveredLearnerCount, activityCount, behaviorCounts: Object.fromEntries(Object.entries(behaviorCounts).sort(([left], [right]) => left.localeCompare(right))), contentCoverageCount: contentRefs.size, knowledgePointCoverageCount: knowledgePointRefs.size }
  }

  private validate(query: ClassTeachingReviewLearnerInputQuery): void {
    const roster = query?.roster
    if (!isCanonicalNumericLearningRef(roster?.classRef, 'class') || !Array.isArray(roster.learnerRefs) || roster.learnerRefs.some(ref => !isCanonicalNumericLearningRef(ref, 'student')) || new Set(roster.learnerRefs).size !== roster.learnerRefs.length || roster.learnerRefs.some((ref, index) => index > 0 && roster.learnerRefs[index - 1] >= ref) || !/^[a-f0-9]{64}$/.test(roster.rosterRevision) || !isCanonicalUtc(query.occurredFrom) || !isCanonicalUtc(query.occurredBefore) || query.occurredFrom >= query.occurredBefore) throw new LearningCoreError('invalid_command', '班级复盘学习输入请求无效')
  }
}

function digest(parts: string[]): string { return createHash('sha256').update(parts.map(part => `${Buffer.byteLength(part, 'utf8')}:${part}`).join('\n'), 'utf8').digest('hex') }
function isVersion(value: unknown): value is string { return typeof value === 'string' && value.length > 0 && value.length <= 200 }
function isCanonicalUtc(value: unknown): value is string { return typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(Date.parse(value)).toISOString() === value }
function isCursor(value: unknown): value is string { return typeof value === 'string' && value.length > 0 && value.length <= 500 }
function isEvidenceRef(value: unknown): value is string { return typeof value === 'string' && /^learning-evidence:[1-9]\d*$/.test(value) }
