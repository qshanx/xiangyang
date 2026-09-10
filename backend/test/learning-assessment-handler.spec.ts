import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { InMemoryLearningAssessmentStore, LearningAssessmentHandler } from '../src/learning-core/assessment/implementation/learning-assessment-handler'

const selection = {
  async selectForLessonPostClass() { throw new Error('unexpected lesson-wide selection') },
  async selectForLearningAssessment() {
    return {
      selectionRef: 'learning-assessment-selection:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      items: [
        { questionRef: 'question:11', snapshotRef: 'question-snapshot:11:1', snapshotHash: 'a'.repeat(64), chapterRef: 'chapter:7', primaryKnowledgePointRef: 'knowledge-point:9', sourceLabel: '教材', type: 'choice', difficulty: 2 as const, stem: '选择题', options: [{ label: 'A', content: '答案 A' }, { label: 'B', content: '答案 B' }] },
        { questionRef: 'question:12', snapshotRef: 'question-snapshot:12:1', snapshotHash: 'b'.repeat(64), chapterRef: 'chapter:7', primaryKnowledgePointRef: 'knowledge-point:9', sourceLabel: '教材', type: 'written_response', difficulty: 2 as const, stem: '解答题', options: [] },
      ],
      gradingSnapshot: [
        { questionRef: 'question:11', kind: 'objective' as const, correctAnswer: 'A' },
        { questionRef: 'question:12', kind: 'written_response' as const, correctAnswer: '参考过程', scoringRubric: [{ criterion: '写出公式', points: 2 }] },
      ],
    }
  },
}

test('assessment freezes a server-owned question snapshot and never exposes grading material', async () => {
  const handler = new LearningAssessmentHandler(new InMemoryLearningAssessmentStore(), selection)
  const created = await handler.create({ learnerRef: 'student:8', lessonRef: 'lesson:7', knowledgePointRef: 'knowledge-point:9', courseRef: 'course:3', kind: 'post_class', learningRoundRef: 'learning-round:21' })
  assert.equal(created.state, 'in_progress')
  assert.equal(created.questions.length, 2)
  assert.equal(JSON.stringify(created).includes('参考过程'), false)
  const replay = await handler.create({ learnerRef: 'student:8', lessonRef: 'lesson:7', knowledgePointRef: 'knowledge-point:9', courseRef: 'course:3', kind: 'post_class', learningRoundRef: 'learning-round:21' })
  assert.equal(replay.assessmentRef, created.assessmentRef)
})

test('assessment grades objective items, preserves written responses for rubric review, and rejects altered answer sets', async () => {
  const handler = new LearningAssessmentHandler(new InMemoryLearningAssessmentStore(), selection)
  const created = await handler.create({ learnerRef: 'student:8', lessonRef: 'lesson:7', knowledgePointRef: 'knowledge-point:9', courseRef: 'course:3', kind: 'post_class', learningRoundRef: 'learning-round:21' })
  await assert.rejects(
    () => handler.submit({ learnerRef: 'student:8', assessmentRef: created.assessmentRef, answers: [{ questionRef: 'question:11', answer: 'A' }] }),
    /作答不完整/,
  )
  const result = await handler.submit({ learnerRef: 'student:8', assessmentRef: created.assessmentRef, answers: [{ questionRef: 'question:11', answer: ' A ' }, { questionRef: 'question:12', answer: '先写公式，再计算。' }] })
  assert.equal(result.state, 'completed')
  assert.deepEqual(result.items.map(item => item.status), ['correct', 'pending_rubric_review'])
  assert.equal(result.objectiveScore, '1/1')
  assert.equal(result.writtenReviewRequired, true)
})

test('assessment saves a partial draft and restores it from the independent assessment record', async () => {
  const handler = new LearningAssessmentHandler(new InMemoryLearningAssessmentStore(), selection)
  const created = await handler.create({ learnerRef: 'student:8', lessonRef: 'lesson:7', knowledgePointRef: 'knowledge-point:9', courseRef: 'course:3', kind: 'post_class', learningRoundRef: 'learning-round:21' })
  const saved = await handler.saveDraft({ learnerRef: 'student:8', assessmentRef: created.assessmentRef, answers: [{ questionRef: 'question:12', answer: '先列公式。' }] })
  assert.deepEqual(saved.answers, [{ questionRef: 'question:12', answer: '先列公式。' }])
  const restored = await handler.read({ learnerRef: 'student:8', assessmentRef: created.assessmentRef })
  assert.deepEqual(restored.answers, [{ questionRef: 'question:12', answer: '先列公式。' }])
  await assert.rejects(
    () => handler.saveDraft({ learnerRef: 'student:8', assessmentRef: created.assessmentRef, answers: [{ questionRef: 'question:99', answer: '不属于本次测试' }] }),
    /作答与题目不匹配/,
  )
})
