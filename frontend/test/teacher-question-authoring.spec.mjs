import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { decodeTeacherQuestionDetail, decodeTeacherQuestionList, decodeTeacherQuestionScopePage } from '../src/modules/teacher-question-authoring.ts'

const bindingId = '11111111-1111-4111-8111-111111111111'
const scope = {
  bindingRef: `course-content-binding:${bindingId}`, bindingVersion: 1, contentRef: 'knowledge-base:9', contentTitle: '教材', courseRef: 'course:3', courseTitle: '数学',
  lessonRef: 'lesson:7', lessonTitle: '分数', documentRef: 'document:4', documentVersionRef: 'document-version:4:1', documentVersionGeneration: 1, documentTitle: '分数.pdf',
  subject: '数学', grade: null, textbook: null, knowledgePoints: [{ knowledgePointRef: 'knowledge-point:8', displayName: '分数意义' }],
}
const listItem = { questionRef: 'question:9', title: '分数的分母是？', type: 'fill_blank', difficulty: 2, origin: 'manual', sourceLabel: '教师手工录入', authoringState: 'draft', contentVersion: 1, placementVersion: 0, isOwner: true }

test('教师题库前端只接受严格的授权范围和题目投影', () => {
  assert.deepEqual(decodeTeacherQuestionScopePage({ items: [scope] }, 2), [{ classId: 2, courseId: 3, lessonId: 7, bindingId, label: '数学 / 分数 / 分数.pdf', knowledgePoints: [{ knowledgePointId: 8, displayName: '分数意义' }] }])
  assert.deepEqual(decodeTeacherQuestionList({ items: [listItem] }), { items: [{ questionId: 9, ...listItem }] })
  assert.throws(() => decodeTeacherQuestionList({ items: [{ ...listItem, content: {} }] }))
  assert.throws(() => decodeTeacherQuestionScopePage({ items: [{ ...scope, courseRef: 'course:03' }] }, 2))
  assert.throws(() => decodeTeacherQuestionScopePage({ items: [{ ...scope, knowledgePoints: [{ ...scope.knowledgePoints[0], answer: 'leak' }] }] }, 2))
  assert.match(readFileSync(new URL('../src/router/index.ts', import.meta.url), 'utf8'), /name: 'TeacherQuestions'.*workspace: 'teaching'/)
})

test('教师题库详情严格保留答案与解析字段，只用于本人草稿编辑', () => {
  const result = decodeTeacherQuestionDetail({ ...listItem, options: [], correctAnswer: '分母', analysis: '分母表示平均分成的份数。' })
  assert.equal(result.questionId, 9)
  assert.equal(result.correctAnswer, '分母')
  assert.throws(() => decodeTeacherQuestionDetail({ ...listItem, options: [], correctAnswer: '分母', analysis: '解析', auditLog: [] }))
})

test('教师题库只为本人已发布填空题显示复制和停用操作', () => {
  const page = readFileSync(new URL('../src/views/admin/Questions.vue', import.meta.url), 'utf8')
  assert.match(page, /复制为草稿/)
  assert.match(page, /停用题目/)
  assert.match(page, /历史作答与引用会保留/)
  assert.match(page, /item\.isOwner && item\.type === 'fill_blank'/)
  assert.match(page, /retireTeacherPublishedQuestion/)
})
