import * as assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { assertObjectSubset } from './support/assert-object-subset'
import { WholePaperKnowledgePointObservationReducer } from '../src/learning-core/implementation/whole-paper-knowledge-point-observation-reducer'

const snapshot = (id: number, version: number, contentHash: string) => ({
  questionRef: `question:${id}`,
  snapshotRef: `question-snapshot:${id}:${version}`,
  snapshotVersion: version,
  contentHash,
})

describe('WholePaperKnowledgePointObservationReducer', () => {
  it('counts every KP independently and de-duplicates a learner with multiple responses to one KP', () => {
    const result = new WholePaperKnowledgePointObservationReducer().reduce({
      observations: [
        { snapshot: snapshot(1, 1, 'a'.repeat(64)), kpRefs: ['knowledge-point:8', 'knowledge-point:2'], learnerOrdinal: 1, followUp: true, lostPoint: true },
        { snapshot: snapshot(2, 1, 'b'.repeat(64)), kpRefs: ['knowledge-point:2'], learnerOrdinal: 1, followUp: false, lostPoint: false },
        { snapshot: snapshot(3, 1, 'c'.repeat(64)), kpRefs: ['knowledge-point:8'], learnerOrdinal: 2, followUp: true, lostPoint: true },
      ],
    })

    assert.deepStrictEqual(result, {
      items: [
        { kpRef: 'knowledge-point:8', observedLearnerCount: 2, lostPointLearnerCount: 2, followUpLearnerCount: 2, observedResponseCount: 2 },
        { kpRef: 'knowledge-point:2', observedLearnerCount: 1, lostPointLearnerCount: 1, followUpLearnerCount: 1, observedResponseCount: 2 },
      ],
      truncatedCount: 0,
    })
    assert.strictEqual((JSON.stringify(result)).includes('learnerOrdinal'), false)
  })

  it('fails closed for unsafe fields and caps the ordered response at 200 knowledge points', () => {
    const reducer = new WholePaperKnowledgePointObservationReducer()
    assert.throws(() => reducer.reduce({ observations: [{
      snapshot: snapshot(1, 1, 'a'.repeat(64)), kpRefs: ['knowledge-point:1'], learnerOrdinal: 1, followUp: true, lostPoint: true, learnerRef: 'student:1',
    } as any] }), new RegExp("整卷知识点安全归约输入不一致"))
    assertObjectSubset(reducer.reduce({ observations: Array.from({ length: 201 }, (_, index) => ({
      snapshot: snapshot(1, 1, 'a'.repeat(64)), kpRefs: [`knowledge-point:${index + 1}`], learnerOrdinal: index + 1, followUp: false, lostPoint: false,
    })) }), { items: Array(200), truncatedCount: 1 })
  })
})
