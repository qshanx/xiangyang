import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { AiGeneratedQuestionBank } from '../src/learning-core/content/implementation/ai-generated-question-bank'
import { InMemoryQuestionSupply } from '../src/learning-core/content/adapters/in-memory-question-supply'

test('教材绑定的 AI 题目经校验后进入课程题库，并可被后续微测选择', async () => {
  const store = new DemoQuestionStore()
  const owner = new AiGeneratedQuestionBank(store as never)

  const created = await owner.ingest({
    requesterRef: 'student:8', courseRef: 'course:21', lessonRef: 'lesson:41', knowledgePointRef: 'knowledge-point:12',
    source: { bindingRef: 'course-content-binding:9a5e01a8-2b8f-4b95-aabf-112233445566', documentVersionRef: 'document-version:467:1', chunkRefs: ['chunk:701'] },
    modelRef: 'model:9', promptVersion: 'ai-question-bank.v1', generatedAt: '2026-09-02T10:00:00.000Z',
    questions: [{ type: 'choice' as const, stem: '直角三角形两直角边长为 3 和 4，斜边长是？', difficulty: 1 as const, options: [{ label: 'A', content: '5' }, { label: 'B', content: '7' }], correctAnswer: 'A', analysis: '由勾股定理，斜边平方等于两直角边平方和。' }],
  })

  assert.deepEqual(created, [{ questionRef: 'question:1' }])
  assert.equal(store.questions[0].origin, 'ai_generated')
  assert.equal(store.questions[0].reviewStatus, 'approved')
  assert.equal(store.questions[0].authoringState, 'published_ready')
  assert.match(store.questions[0].contentHash, /^[a-f0-9]{64}$/)
  assert.deepEqual(store.questions[0].content.provenance.source, { bindingRef: 'course-content-binding:9a5e01a8-2b8f-4b95-aabf-112233445566', documentVersionRef: 'document-version:467:1', chunkRefs: ['chunk:701'] })
  const supply = new InMemoryQuestionSupply([{ questionRef: 'question:1', chapterRef: 'chapter:41', primaryKnowledgePointRef: 'knowledge-point:12', sourceLabel: store.questions[0].sourceLabel, type: store.questions[0].type, difficulty: store.questions[0].difficulty, stem: store.questions[0].title, options: store.questions[0].options.create, correctAnswer: store.questions[0].correctAnswer, analysis: store.questions[0].analysis, origin: store.questions[0].origin, reviewStatus: store.questions[0].reviewStatus, reviewVersion: store.questions[0].reviewVersion }])
  const selected = await supply.select({ requesterRef: 'student:8', learnerRef: 'student:8', chapterRef: 'chapter:41', knowledgePointRef: 'knowledge-point:12', targetDifficulty: 1, count: 1, purpose: 'targeted_practice', selectionBusinessKey: 'ai-demo-follow-up' })
  assert.deepEqual(selected.status === 'ready' ? selected.items.map(item => item.questionRef) : [], ['question:1'])
})

test('缺少有效教材锚点或题目结构不完整时拒绝入库', async () => {
  const store = new DemoQuestionStore()
  const owner = new AiGeneratedQuestionBank(store as never)
  const command = {
    requesterRef: 'student:8', courseRef: 'course:21', lessonRef: 'lesson:41', knowledgePointRef: 'knowledge-point:12',
    source: { bindingRef: 'course-content-binding:9a5e01a8-2b8f-4b95-aabf-112233445566', documentVersionRef: 'document-version:467:1', chunkRefs: [] },
    modelRef: 'model:9', promptVersion: 'ai-question-bank.v1', generatedAt: '2026-09-02T10:00:00.000Z',
    questions: [{ type: 'choice' as const, stem: '题目', difficulty: 1 as const, options: [{ label: 'A', content: '甲' }], correctAnswer: 'A', analysis: '解析' }],
  }
  await assert.rejects(() => owner.ingest(command), /AI_GENERATED_QUESTION_INVALID/)
  assert.equal(store.questions.length, 0)
})

class DemoQuestionStore {
  questions: any[] = []
  courseContentScopeBinding = { findFirst: async () => ({ lessonId: 41, documentVersion: { versionRef: 'document-version:467:1' }, lesson: { courseId: 21 } }) }
  knowledgePoint = { findFirst: async () => ({ id: 12 }) }
  questionBank = { findUnique: async () => ({ id: 3 }) }
  question = { create: async ({ data }: any) => {
    const row = { id: this.questions.length + 1, ...data }
    this.questions.push(row)
    return row
  } }
}
