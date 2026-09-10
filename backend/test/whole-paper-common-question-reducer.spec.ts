import * as assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { WholePaperCommonQuestionReducer } from '../src/learning-core/implementation/whole-paper-common-question-reducer'

const amount = (minorUnits: string) => ({ minorUnits, scale: 2 as const })
const snapshot = (id: number, version: number, contentHash: string) => ({
  questionRef: `question:${id}`,
  snapshotRef: `question-snapshot:${id}:${version}`,
  snapshotVersion: version,
  contentHash,
})

describe('WholePaperCommonQuestionReducer', () => {
  it('returns only common follow-up snapshots with separate loss and follow-up learner counts', () => {
    const result = new WholePaperCommonQuestionReducer().reduce({
      observations: [
        { snapshot: snapshot(2, 1, 'b'.repeat(64)), followUpDisposition: 'follow_up', earned: amount('80'), maximum: amount('100') },
        { snapshot: snapshot(1, 2, 'a'.repeat(64)), followUpDisposition: 'score_only', earned: amount('50'), maximum: amount('100') },
        { snapshot: snapshot(2, 1, 'b'.repeat(64)), followUpDisposition: 'follow_up', earned: amount('60'), maximum: amount('100') },
      ],
    })

    assert.deepStrictEqual(result, [
      {
        snapshot: snapshot(2, 1, 'b'.repeat(64)), observedLearnerCount: 2,
        lostPointLearnerCount: 2, followUpLearnerCount: 2,
        earned: amount('140'), maximum: amount('200'),
      },
    ])
    assert.doesNotMatch(JSON.stringify(result), /child|answer|ocr|evidence|knowledge.?point/i)
  })

  it('does not merge changed immutable identity and orders common items by follow-up, loss, observed, question, and version', () => {
    const reducer = new WholePaperCommonQuestionReducer()
    assert.deepStrictEqual(reducer.reduce({ observations: [
      { snapshot: snapshot(3, 1, 'c'.repeat(64)), followUpDisposition: 'follow_up', earned: amount('1'), maximum: amount('2') },
      { snapshot: snapshot(3, 1, 'c'.repeat(64)), followUpDisposition: 'follow_up', earned: amount('2'), maximum: amount('2') },
      { snapshot: snapshot(3, 2, 'd'.repeat(64)), followUpDisposition: 'follow_up', earned: amount('1'), maximum: amount('2') },
      { snapshot: snapshot(3, 2, 'd'.repeat(64)), followUpDisposition: 'follow_up', earned: amount('1'), maximum: amount('2') },
      { snapshot: snapshot(3, 2, 'e'.repeat(64)), followUpDisposition: 'follow_up', earned: amount('1'), maximum: amount('2') },
      { snapshot: snapshot(3, 2, 'e'.repeat(64)), followUpDisposition: 'follow_up', earned: amount('1'), maximum: amount('2') },
      { snapshot: snapshot(2, 2, 'a'.repeat(64)), followUpDisposition: 'follow_up', earned: amount('1'), maximum: amount('2') },
      { snapshot: snapshot(2, 2, 'a'.repeat(64)), followUpDisposition: 'follow_up', earned: amount('1'), maximum: amount('2') },
      { snapshot: snapshot(2, 1, 'b'.repeat(64)), followUpDisposition: 'follow_up', earned: amount('1'), maximum: amount('2') },
      { snapshot: snapshot(2, 1, 'b'.repeat(64)), followUpDisposition: 'follow_up', earned: amount('1'), maximum: amount('2') },
    ] }).map(value => value.snapshot.contentHash), ['b'.repeat(64), 'a'.repeat(64), 'd'.repeat(64), 'e'.repeat(64), 'c'.repeat(64)])

    assert.throws(() => reducer.reduce({ observations: [{
      snapshot: snapshot(3, 1, 'c'.repeat(64)), followUpDisposition: 'follow_up', earned: amount('1'), maximum: amount('2'), learnerRef: 'student:1',
    } as any] }), new RegExp("整卷共性题安全归约输入不一致"))
    assert.throws(() => reducer.reduce({ observations: [{
      snapshot: snapshot(Number.MAX_SAFE_INTEGER + 1, 1, 'c'.repeat(64)), followUpDisposition: 'follow_up', earned: amount('1'), maximum: amount('2'),
    }] }), new RegExp("整卷共性题安全归约输入不一致"))
  })
})
