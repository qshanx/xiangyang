import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { decodeLearningAnswerWorkspace, decodeLearningAnswerWorkspaceLocator, LEARNING_ANSWER_WORKSPACE_FILL_BLANK_MAX_LENGTH, resolveLearningAnswerWorkspaceLocator, workspaceAnswers, workspaceSubmissionKey } from '../src/modules/learning-answer-workspace.ts'

const option = (value) => `answer-option:${value.repeat(40)}`
const blank = `answer-blank:${'d'.repeat(40)}`
const response = {
  schemaVersion: 1,
  locator: { workspaceKind: 'micro_assessment', ownerRef: 'learning-round:7' },
  workspaceKind: 'micro_assessment', workspaceState: 'answering',
  ownerVersion: { kind: 'learning_round', roundStateVersion: 4 }, title: '课时微测', progress: { current: 1, total: 3 },
  questions: [
    { ordinal: 1, inputKind: 'single_choice', prompt: '题一', options: [{ optionRef: option('a'), label: 'A', content: '甲' }, { optionRef: option('b'), label: 'B', content: '乙' }], required: true },
    { ordinal: 2, inputKind: 'multiple_choice', prompt: '题二', options: [{ optionRef: option('c'), label: 'A', content: '甲' }, { optionRef: option('d'), label: 'B', content: '乙' }], required: true, minSelections: 1, maxSelections: 2 },
    { ordinal: 3, inputKind: 'fill_blank', prompt: '题三', blanks: [{ blankRef: blank, label: '答案', maxLength: LEARNING_ANSWER_WORKSPACE_FILL_BLANK_MAX_LENGTH }], required: true },
  ], primaryAction: { type: 'submit_micro_assessment' }, secondaryAction: { type: 'return_to_learn' },
}

test('答题工作台只把服务端固定 locator 转为类型化提交', () => {
  const workspace = decodeLearningAnswerWorkspace(response)
  assert.deepEqual(workspaceAnswers(workspace, { 1: option('a'), 2: [option('c'), option('d')], 3: '填空回答' }), [
    { ordinal: 1, inputKind: 'single_choice', optionRef: option('a') },
    { ordinal: 2, inputKind: 'multiple_choice', optionRefs: [option('c'), option('d')] },
    { ordinal: 3, inputKind: 'fill_blank', values: [{ blankRef: blank, value: '填空回答' }] },
  ])
})

test('订正工作台复用同一 opaque answer union，不接收题目数字身份', () => {
  const correction = {
    ...response,
    locator: { workspaceKind: 'correction', ownerRef: 'learning-round:7' }, workspaceKind: 'correction',
    questions: [response.questions[0]], progress: { current: 1, total: 1 }, primaryAction: { type: 'submit_correction' },
  }
  const workspace = decodeLearningAnswerWorkspace(correction)
  assert.deepEqual(workspaceAnswers(workspace, { 1: option('a') }), [{ ordinal: 1, inputKind: 'single_choice', optionRef: option('a') }])
  assert.notEqual(workspaceSubmissionKey(workspace), workspaceSubmissionKey(decodeLearningAnswerWorkspace(response)))
})

test('间隔复测沿用 task-bound round 的安全工作台，不降级为数字 task 身份', () => {
  const retest = {
    ...response,
    locator: { workspaceKind: 'spaced_retest', ownerRef: 'learning-round:7' }, workspaceKind: 'spaced_retest',
    primaryAction: { type: 'submit_spaced_retest' },
  }
  const workspace = decodeLearningAnswerWorkspace(retest)
  assert.equal(workspace.workspaceKind, 'spaced_retest')
  assert.match(workspaceSubmissionKey(workspace), /^lesson-practice-spaced_retest-learning-round:7-4$/)
})

test('答题工作台拒绝未知输入联合，绝不猜测题型', () => {
  assert.throws(() => decodeLearningAnswerWorkspace({ ...response, questions: [{ ...response.questions[0], inputKind: 'essay' }] }))
  assert.throws(() => decodeLearningAnswerWorkspace({ ...response, questions: [{ ...response.questions[0], correctAnswer: 'A' }] }))
  assert.throws(() => decodeLearningAnswerWorkspace({ ...response, questions: [{ ...response.questions[0], prompt: 'x'.repeat(4001) }] }))
  assert.throws(() => workspaceAnswers(decodeLearningAnswerWorkspace(response), { 1: option('a'), 2: [option('c')], 3: 'x'.repeat(LEARNING_ANSWER_WORKSPACE_FILL_BLANK_MAX_LENGTH + 1) }))
})

test('规范工作台路由只接受服务端签发的 round locator，不回退数字课时身份', () => {
  assert.deepEqual(decodeLearningAnswerWorkspaceLocator({ workspaceKind: 'micro_assessment', ownerRef: 'learning-round:7' }), {
    workspaceKind: 'micro_assessment', ownerRef: 'learning-round:7',
  })
  assert.equal(decodeLearningAnswerWorkspaceLocator({ workspaceKind: 'targeted_practice', ownerRef: 'practice:7' }), null)
  assert.equal(decodeLearningAnswerWorkspaceLocator({ workspaceKind: 'micro_assessment', ownerRef: '7' }), null)
  assert.equal(decodeLearningAnswerWorkspaceLocator({ workspaceKind: 'micro_assessment', ownerRef: 'learning-round:7', lessonId: '7' }), null)
  const router = readFileSync(new URL('../src/router/index.ts', import.meta.url), 'utf8')
  assert.match(router, /path: 'answer-workspace\/:workspaceKind\/:ownerRef', name: 'StudentLearningAnswerWorkspace'/)
})

test('规范工作台路由的畸形 params 不得借用旧 query locator', () => {
  assert.equal(resolveLearningAnswerWorkspaceLocator({
    routeName: 'StudentLearningAnswerWorkspace',
    params: { workspaceKind: 'micro_assessment', ownerRef: '7' },
    query: { workspaceKind: 'micro_assessment', roundRef: 'learning-round:7' },
  }), null)
  assert.deepEqual(resolveLearningAnswerWorkspaceLocator({
    routeName: 'StudentLessonPractice',
    params: { id: '7' },
    query: { workspaceKind: 'micro_assessment', roundRef: 'learning-round:7' },
  }), { workspaceKind: 'micro_assessment', ownerRef: 'learning-round:7' })
})
