import { isDeepStrictEqual } from 'node:util'
import type { LearningEvidenceReader, LearningEvidenceRecord } from '../../evidence/public/v1'
import type { LearningEvidenceRecordedEvent } from '../../events/public/v1'
import type {
  LearnerInsightReader,
  LearnerInsightSnapshot,
} from '../public/v1'
import { LearningCoreError } from '../../public/v1'
import {
  deriveLearnerInsightFromEvidence,
  emptyLearnerInsightState,
} from './reduce-learner-insight'
import type { LearnerInsightState, LearnerInsightStore } from './learner-insight-store'
import { readCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import { requireCanonicalNumericLearningRef } from '../../implementation/require-command-learning-ref'

class InsightConsumptionConflict extends Error {}

export class LearnerInsightHandler implements LearnerInsightReader {
  constructor(
    private readonly store: LearnerInsightStore,
    private readonly evidence: LearningEvidenceReader,
    private readonly rebuildPageSize = 500,
  ) {}

  async consume(event: LearningEvidenceRecordedEvent): Promise<{
    status: 'applied' | 'duplicate'
    snapshot: LearnerInsightSnapshot
  }> {
    const learnerRef = event.payload.learnerRef
    this.validateLearnerRef(learnerRef)
    for (let attempt = 0; attempt < 3; attempt++) {
      const expected = await this.store.read(learnerRef)
      const intent = await this.evidence.querySnapshot({
        learnerRef,
        evidenceRefs: [event.payload.evidenceRef],
        limit: 2,
      })
      if (!intent.sourceVersion || intent.records.length !== 1 || !this.matchesEvent(intent.records[0], event)) {
        throw new LearningCoreError('dependency_unavailable', '学习画像无法重建提交的学习事实')
      }
      const records = await this.readEvidenceSnapshot(learnerRef, intent.sourceVersion)
      const derived = deriveLearnerInsightFromEvidence({
        learnerRef,
        records,
        throughSourceVersion: intent.sourceVersion,
      })
      try {
        const result = await this.store.apply(event.eventId, learnerRef, current => {
          // Compare the snapshot under the store's learner lock, not opaque
          // Evidence tokens or mastery scores. A conflict rolls back the receipt.
          if (!isDeepStrictEqual(current, expected)) throw new InsightConsumptionConflict()
          return derived
        })
        return { status: result.status, snapshot: this.toSnapshot(result.state) }
      } catch (error) {
        if (!(error instanceof InsightConsumptionConflict)) throw error
      }
    }
    throw new Error('learner_insight_consume_conflict')
  }

  async snapshot(query: { learnerRef: string }): Promise<LearnerInsightSnapshot> {
    this.validateLearnerRef(query.learnerRef)
    const state = await this.store.read(query.learnerRef)
      || emptyLearnerInsightState(query.learnerRef)
    return this.toSnapshot(state)
  }

  async rebuild(query: { learnerRef: string }): Promise<LearnerInsightSnapshot> {
    this.validateLearnerRef(query.learnerRef)
    for (let attempt = 0; attempt < 3; attempt++) {
      const expectedSourceVersion = (await this.store.read(query.learnerRef))?.sourceVersion || 0
      const firstPage = await this.evidence.querySnapshot({
        learnerRef: query.learnerRef,
        limit: this.rebuildPageSize,
      })
      if (!firstPage.sourceVersion) {
        throw new LearningCoreError('dependency_unavailable', '学习画像重建缺少事实版本围栏')
      }
      const records = await this.readEvidenceSnapshot(
        query.learnerRef,
        firstPage.sourceVersion,
        firstPage,
      )
      const state = deriveLearnerInsightFromEvidence({
        learnerRef: query.learnerRef,
        records,
        throughSourceVersion: firstPage.sourceVersion,
      })
      const eventIds = records.map(record => this.recordedEvent(record).eventId)
      const rebuilt = await this.store.replace(
        query.learnerRef,
        state,
        eventIds,
        expectedSourceVersion,
      )
      if (rebuilt.status === 'replaced') return this.toSnapshot(rebuilt.state)
    }
    throw new Error('learner_insight_rebuild_conflict')
  }

  private toSnapshot(state: LearnerInsightState): LearnerInsightSnapshot {
    const observed = state.knowledgePoints.some(item => item.stage !== 'insufficient_data')
    return {
      insightRef: `learner-insight:${state.learnerRef}`,
      learnerRef: state.learnerRef,
      status: observed ? 'observed' : 'insufficient_data',
      sourceVersion: state.sourceVersion,
      ...(state.masteryThroughSourceVersion ? {
        masteryThroughSourceVersion: state.masteryThroughSourceVersion,
        masteryAlgorithmVersion: state.masteryAlgorithmVersion || 1,
      } : {}),
      evidenceCount: state.sourceVersion,
      ...(state.asOf ? { asOf: state.asOf } : {}),
      ...(state.correlationId ? { correlationId: state.correlationId } : {}),
      recentEvidenceRefs: state.recentEvidence.map(item => item.evidenceRef),
      activity: state.activity,
      knowledgePoints: state.knowledgePoints.map(({ stageEventKey: _stageEventKey, ...item }) => item),
    }
  }

  private validateLearnerRef(learnerRef: string) {
    requireCanonicalNumericLearningRef(learnerRef, 'student')
  }

  private recordedEvent(record: LearningEvidenceRecord): LearningEvidenceRecordedEvent {
    const evidenceId = readCanonicalNumericLearningRef(
      record.evidenceRef,
      'learning-evidence',
    )
    if (evidenceId === null) {
      throw new LearningCoreError('invalid_state', '学习画像重建读到无效的证据引用')
    }
    return {
      eventId: `learning-evidence-recorded:${evidenceId}`,
      eventType: 'learning-evidence.recorded.v1',
      aggregateRef: record.evidenceRef,
      stateVersion: record.result.stateVersion || 1,
      correlationId: record.correlationId,
      ...(record.causationId ? { causationId: record.causationId } : {}),
      occurredAt: record.occurredAt,
      payload: {
        evidenceRef: record.evidenceRef,
        learnerRef: record.learnerRef,
        behaviorType: record.behaviorType,
        source: record.source,
        contentRefs: record.contentRefs,
        knowledgePointRefs: record.knowledgePointRefs,
        result: record.result,
      },
    } as LearningEvidenceRecordedEvent
  }

  private async readEvidenceSnapshot(
    learnerRef: string,
    throughSourceVersion: string,
    initial?: { records: LearningEvidenceRecord[]; nextCursor?: string; sourceVersion?: string },
  ): Promise<LearningEvidenceRecord[]> {
    const records: LearningEvidenceRecord[] = []
    let page = initial || await this.evidence.querySnapshot({
      learnerRef,
      limit: this.rebuildPageSize,
      throughSourceVersion,
    })
    do {
      if (page.sourceVersion !== throughSourceVersion || !Array.isArray(page.records)) {
        throw new LearningCoreError('dependency_unavailable', '学习画像事实分页版本不一致')
      }
      records.push(...page.records)
      if (!page.nextCursor) break
      page = await this.evidence.querySnapshot({
        learnerRef,
        limit: this.rebuildPageSize,
        cursor: page.nextCursor,
        throughSourceVersion,
      })
    } while (true)
    return records
  }

  private matchesEvent(record: LearningEvidenceRecord, event: LearningEvidenceRecordedEvent): boolean {
    return record.evidenceRef === event.payload.evidenceRef
      && record.learnerRef === event.payload.learnerRef
      && record.behaviorType === event.payload.behaviorType
      && this.sameInstant(record.occurredAt, event.occurredAt)
      && record.correlationId === event.correlationId
      && record.causationId === event.causationId
      && isDeepStrictEqual(record.source, event.payload.source)
      && JSON.stringify(record.contentRefs) === JSON.stringify(event.payload.contentRefs)
      && JSON.stringify(record.knowledgePointRefs) === JSON.stringify(event.payload.knowledgePointRefs)
      && isDeepStrictEqual(record.result, event.payload.result)
  }

  private sameInstant(left: string, right: string): boolean {
    const leftTime = Date.parse(left)
    const rightTime = Date.parse(right)
    return Number.isFinite(leftTime) && leftTime === rightTime
  }
}
