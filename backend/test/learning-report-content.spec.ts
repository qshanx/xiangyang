import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { parseReportContent, assertCovered } from '../src/learning-core/learning-report/implementation/report-content'

const valid = () => ({
  schemaVersion: 1, title: '数学学习报告', learnerName: '学生',
  scope: { sessionId: 7, cutoffSequence: 30, subjects: ['数学'], from: null, to: null },
  sections: [
    { id: 'diagnosis', title: '学情诊断', kind: 'diagnosis', subject: '数学', items: [
      { id: 'observation', title: '分数计算', blocks: [{ kind: 'paragraph', content: [{ kind: 'text', text: '第 1 题经提示后完成' }] }], basis: 'observed', evidenceRefs: ['chat-message:1'], questionIds: [], answerFor: [] },
    ] },
    { id: 'practice', title: '变式训练', kind: 'practice', subject: '数学', items: [
      { id: 'practice-1', title: '练习 1', blocks: [{ kind: 'paragraph', content: [{ kind: 'text', text: '1/2 + 1/3 = ?' }] }], basis: 'suggested', evidenceRefs: [], questionIds: ['q1'], answerFor: [] },
    ] },
    { id: 'answers', title: '参考答案', kind: 'answers', subject: '数学', items: [
      { id: 'answer-1', title: '练习 1 答案', blocks: [{ kind: 'paragraph', content: [{ kind: 'text', text: '5/6' }] }], basis: 'suggested', evidenceRefs: [], questionIds: [], answerFor: ['q1'] },
    ] },
  ], limitations: [],
})

test('rejects malformed content rather than displaying arbitrary HTML', () => {
  assert.throws(() => parseReportContent({ schemaVersion: 1, sections: '<script>1</script>' }))
  assert.throws(() => parseReportContent({ ...valid(), extraHtml: '<script>1</script>' }))
  assert.throws(() => parseReportContent({ ...valid(), title: '<script>1</script>' }))
})

test('requires all collected message IDs in the coverage manifest', () => {
  const ids = Array.from({ length: 30 }, (_, i) => i + 1)
  assert.throws(() => assertCovered(ids, ids.slice(-12)), /source_coverage_incomplete/)
  assert.doesNotThrow(() => assertCovered(ids, ids))
})

test('accepts a structured report with a traceable observation and matched answer', () => {
  assert.deepEqual(parseReportContent(valid()), valid())
})

test('rejects untraceable observations and dangling or repeated practice IDs', () => {
  const report = valid()
  report.sections[0].items[0].evidenceRefs = ['not-a-reference']
  assert.throws(() => parseReportContent(report), /report_content_invalid/)
  const dangling = valid()
  dangling.sections[2].items[0].answerFor = ['missing']
  assert.throws(() => parseReportContent(dangling), /report_content_invalid/)
  const repeated = valid()
  repeated.sections[1].items[0].questionIds = ['q1', 'q1']
  assert.throws(() => parseReportContent(repeated), /report_content_invalid/)
})
