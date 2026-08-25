import type { LearningEvidenceReader, LearningEvidenceRecord } from '../../evidence/public/v1'
import type { LearningEvidenceRecordedEvent } from '../../events/public/v1'
import type {
  LearnerInsightReader,
  LearnerInsightSnapshot,
} from '../public/v1'
import { LearningCoreError } from '../../public/v1'
import { emptyLearnerInsightState, reduceLearnerInsight } from './reduce-learner-insight'
import type { LearnerInsightState, LearnerInsightStore } from './learner-insight-store'
import { readCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import { requireCanonicalNumericLearningRef } from '../../implementation/require-command-learning-ref'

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
    const result = await this.store.apply(
      event.eventId,
      learnerRef,
      current => reduceLearnerInsight(current, event),
    )
    return { status: result.status, snapshot: this.toSnapshot(result.state) }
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
      let cursor: string | undefined
      let state: LearnerInsightState | undefined
      const eventIds: string[] = []
      do {
        const page = await this.evidence.query({
          learnerRef: query.learnerRef,
          limit: this.rebuildPageSize,
          ...(cursor ? { cursor } : {}),
        })
        for (const record of page.records) {
          const event = this.recordedEvent(record)
          state = reduceLearnerInsight(state, event)
          eventIds.push(event.eventId)
        }
        cursor = page.nextCursor
      } while (cursor)
      const rebuilt = await this.store.replace(
        query.learnerRef,
        state || emptyLearnerInsightState(query.learnerRef),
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
}
