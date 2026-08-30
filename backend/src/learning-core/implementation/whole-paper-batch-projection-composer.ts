import { createHash } from 'node:crypto'
import { LearningCoreError } from '../public/v1/errors'
import { WholePaperBatchSafeResultReducer, type SafeConfirmedWholePaperResult } from './whole-paper-batch-safe-result-reducer'
import { WholePaperCommonQuestionReducer, type SafeWholePaperQuestionObservation } from './whole-paper-common-question-reducer'
import { WholePaperKnowledgePointObservationReducer, type SafeWholePaperKnowledgePointObservation } from './whole-paper-knowledge-point-observation-reducer'

type SafeReadableBatchItem = { itemRef: string; state?: unknown }

export type SafeWholePaperBatchProjectionInput = {
  batch: { batchRef: string; classRef: string; bindingRef: string; courseRef: string }
  fixedItemCount: number
  redactedItemCount: number
  readableItems: readonly SafeReadableBatchItem[]
  confirmedResults: readonly SafeConfirmedWholePaperResult[]
  questionObservations: readonly SafeWholePaperQuestionObservation[]
  knowledgePointObservations: readonly SafeWholePaperKnowledgePointObservation[]
  sourceVersion: { batchSnapshot: string; wholePaperResults: string; evidenceProof: string; questionSnapshotSetHash: string }
  accessAuditRef: string
  asOf: string
}

export type SafeWholePaperBatchProjection = {
  view: 'teacher_whole_paper_batch_result'
  scope: 'teacher_class_summary_without_private_answers'
  batch: { batchRef: string; classRef: string; bindingRef: string; courseRef: string; fixedItemCount: number }
  statusCounts: ReturnType<WholePaperBatchSafeResultReducer['reduce']>['statusCounts']
  resultCoverage: ReturnType<WholePaperBatchSafeResultReducer['reduce']>['resultCoverage']
  questions: { items: ReturnType<WholePaperCommonQuestionReducer['reduce']>; truncatedCount: number }
  knowledgePoints: ReturnType<WholePaperKnowledgePointObservationReducer['reduce']>
  learners: { availability: 'unavailable'; items: []; truncatedCount: 0 }
  completeness: 'partial'
  viewRevision: string
  sourceVersion: SafeWholePaperBatchProjectionInput['sourceVersion']
  asOf: string
  accessAuditRef: string
}

/**
 * Private #112 composition over pre-authorized, de-identified owner DTOs.
 * The current safe result reducer has no display-name projection, so learner
 * cards remain explicitly unavailable instead of exposing item refs as people.
 */
export class WholePaperBatchProjectionComposer {
  constructor(
    private readonly results = new WholePaperBatchSafeResultReducer(),
    private readonly questions = new WholePaperCommonQuestionReducer(),
    private readonly knowledgePoints = new WholePaperKnowledgePointObservationReducer(),
  ) {}

  compose(input: SafeWholePaperBatchProjectionInput): SafeWholePaperBatchProjection {
    this.assertInput(input)
    const results = this.results.reduce(input)
    const questions = this.questions.reduce({ observations: input.questionObservations })
    const projection: Omit<SafeWholePaperBatchProjection, 'viewRevision'> = {
      view: 'teacher_whole_paper_batch_result',
      scope: 'teacher_class_summary_without_private_answers',
      batch: { ...input.batch, fixedItemCount: results.fixedItemCount },
      statusCounts: results.statusCounts,
      resultCoverage: results.resultCoverage,
      questions: { items: questions.slice(0, 100), truncatedCount: questions.length - Math.min(questions.length, 100) },
      knowledgePoints: this.knowledgePoints.reduce({ observations: input.knowledgePointObservations }),
      learners: { availability: 'unavailable', items: [], truncatedCount: 0 },
      completeness: 'partial',
      sourceVersion: { ...input.sourceVersion },
      asOf: input.asOf,
      accessAuditRef: input.accessAuditRef,
    }
    return { ...projection, viewRevision: this.revision(projection) }
  }

  private assertInput(value: unknown): asserts value is SafeWholePaperBatchProjectionInput {
    if (!this.isRecord(value) || !this.hasOnly(value, [
      'batch', 'fixedItemCount', 'redactedItemCount', 'readableItems', 'confirmedResults', 'questionObservations', 'knowledgePointObservations',
      'sourceVersion', 'accessAuditRef', 'asOf',
    ]) || !this.isBatch(value.batch) || !this.isReadableItems(value.readableItems) || !this.isResults(value.confirmedResults)
      || !Array.isArray(value.questionObservations) || !Array.isArray(value.knowledgePointObservations)
      || !this.isSourceVersion(value.sourceVersion) || !this.isAccessAuditRef(value.accessAuditRef) || !this.isUtc(value.asOf)) this.invalid()
  }

  private isBatch(value: unknown): boolean {
    return this.isRecord(value) && this.hasOnly(value, ['batchRef', 'classRef', 'bindingRef', 'courseRef'])
      && typeof value.batchRef === 'string' && /^paper-assessment-batch:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value.batchRef)
      && this.isCanonicalNumericRef(value.classRef, 'class')
      && typeof value.bindingRef === 'string' && /^course-content-binding:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value.bindingRef)
      && this.isCanonicalNumericRef(value.courseRef, 'course')
  }

  private isReadableItems(value: unknown): value is SafeReadableBatchItem[] {
    return Array.isArray(value) && value.every(item => this.isRecord(item)
      && this.hasOnly(item, Object.prototype.hasOwnProperty.call(item, 'state') ? ['itemRef', 'state'] : ['itemRef'])
      && typeof item.itemRef === 'string')
  }

  private isResults(value: unknown): value is SafeConfirmedWholePaperResult[] {
    return Array.isArray(value) && value.every(item => this.isRecord(item) && this.hasOnly(item, ['itemRef', 'earned', 'maximum'])
      && typeof item.itemRef === 'string' && this.isAmount(item.earned) && this.isAmount(item.maximum))
  }

  private isAmount(value: unknown): boolean {
    return this.isRecord(value) && this.hasOnly(value, ['minorUnits', 'scale'])
      && typeof value.minorUnits === 'string' && value.scale === 2
  }

  private isSourceVersion(value: unknown): boolean {
    return this.isRecord(value) && this.hasOnly(value, ['batchSnapshot', 'wholePaperResults', 'evidenceProof', 'questionSnapshotSetHash'])
      && Object.values(value).every(token => typeof token === 'string' && /^[a-f0-9]{64}$/.test(token))
  }

  private isAccessAuditRef(value: unknown): boolean {
    return this.isCanonicalNumericRef(value, 'learning-access-audit')
  }

  private isCanonicalNumericRef(value: unknown, prefix: string): boolean {
    if (typeof value !== 'string' || !new RegExp(`^${prefix}:([1-9]\\d*)$`).test(value)) return false
    const id = Number(value.slice(prefix.length + 1))
    return Number.isSafeInteger(id) && id > 0
  }

  private isUtc(value: unknown): value is string {
    if (typeof value !== 'string') return false
    const date = new Date(value)
    return Number.isFinite(date.getTime()) && date.toISOString() === value
  }

  private revision(value: Omit<SafeWholePaperBatchProjection, 'viewRevision'>): string {
    return createHash('sha256').update(canonicalJson(value)).digest('hex')
  }

  private hasOnly(value: Record<string, unknown>, keys: string[]): boolean {
    const actual = Object.keys(value)
    return actual.length === keys.length && actual.every(key => keys.includes(key))
  }

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
  }

  private invalid(): never {
    throw new LearningCoreError('dependency_unavailable', '整卷批次安全投影输入不一致')
  }
}

function canonicalJson(value: unknown): string {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value)
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error('whole_paper_projection_invalid')
    return JSON.stringify(value)
  }
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>
    return `{${Object.keys(record).sort().map(key => `${JSON.stringify(key)}:${canonicalJson(record[key])}`).join(',')}}`
  }
  throw new Error('whole_paper_projection_invalid')
}
