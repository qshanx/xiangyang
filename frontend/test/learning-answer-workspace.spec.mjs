import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { decodeLearningAnswerWorkspace, decodeLearningAnswerWorkspaceLocator, decodeLearningRoundAssessmentFeedback, decodeTargetedPracticeWorkspace, isTargetedChoiceType, LEARNING_ANSWER_WORKSPACE_FILL_BLANK_MAX_LENGTH, resolveLearningAnswerWorkspaceLocator, targetedPracticeAnswers, targetedPracticeSubmissionKey, workspaceAnswers, workspaceSubmissionKey } from '../src/modules/learning-answer-workspace.ts'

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
  assert.deepEqual(decodeLearningAnswerWorkspaceLocator({ workspaceKind: 'targeted_practice', ownerRef: 'daily-task:7' }), {
    workspaceKind: 'targeted_practice', ownerRef: 'daily-task:7',
  })
  assert.equal(decodeLearningAnswerWorkspaceLocator({ workspaceKind: 'targeted_practice', ownerRef: 'learning-round:7' }), null)
  assert.equal(decodeLearningAnswerWorkspaceLocator({ workspaceKind: 'micro_assessment', ownerRef: 'daily-task:7' }), null)
  assert.equal(decodeLearningAnswerWorkspaceLocator({ workspaceKind: 'targeted_practice', ownerRef: 'practice:7' }), null)
  assert.equal(decodeLearningAnswerWorkspaceLocator({ workspaceKind: 'micro_assessment', ownerRef: '7' }), null)
  assert.equal(decodeLearningAnswerWorkspaceLocator({ workspaceKind: 'micro_assessment', ownerRef: 'learning-round:7', lessonId: '7' }), null)
  const router = readFileSync(new URL('../src/router/index.ts', import.meta.url), 'utf8')
  assert.match(router, /path: 'answer-workspace\/:workspaceKind\/:ownerRef', name: 'StudentLearningAnswerWorkspace'/)
})

const targetedResponse = {
  view: 'task_bound_targeted_practice',
  taskRef: 'daily-task:72',
  selectionRef: `question-selection:${'a'.repeat(40)}`,
  sourceRevision: `targeted-practice.v1:${'b'.repeat(64)}`,
  stage: 'first_five',
  questions: [1, 2, 3, 4, 5].map(id => ({
    questionRef: `question:${id}`,
    type: 'choice',
    stem: `第 ${id} 题`,
    options: [{ label: 'A', content: '甲' }, { label: 'B', content: '乙' }],
  })),
}

test('强化工作台只解码 task-bound 安全题面，并提交已有的单字符串答案', () => {
  const workspace = decodeTargetedPracticeWorkspace(targetedResponse)
  assert.equal(workspace.stage, 'first_five')
  assert.deepEqual(targetedPracticeAnswers(workspace, {
    'question:1': 'A', 'question:2': 'B', 'question:3': 'A', 'question:4': 'B', 'question:5': 'A',
  }), [
    { questionRef: 'question:1', answer: 'A' }, { questionRef: 'question:2', answer: 'B' }, { questionRef: 'question:3', answer: 'A' }, { questionRef: 'question:4', answer: 'B' }, { questionRef: 'question:5', answer: 'A' },
  ])
})

test('强化提交键固定短且同时区分 task ref 与 source revision', () => {
  const longest = {
    locator: { workspaceKind: 'targeted_practice', ownerRef: 'daily-task:9007199254740991' },
    sourceRevision: `targeted-practice.v1:${'b'.repeat(64)}`,
  }
  const key = targetedPracticeSubmissionKey(longest)

  assert.ok(key.length <= 100)
  assert.match(key, /^targeted-practice-v1:[a-f0-9]{16}$/)
  assert.equal(targetedPracticeSubmissionKey(longest), key)
  assert.notEqual(targetedPracticeSubmissionKey({ ...longest, locator: { ...longest.locator, ownerRef: 'daily-task:9007199254740990' } }), key)
  assert.notEqual(targetedPracticeSubmissionKey({ ...longest, sourceRevision: `targeted-practice.v1:${'c'.repeat(64)}` }), key)
})

test('强化工作台保留后端合法题型，并仅为可安全序列化的单选题生成答案', () => {
  const types = ['choice', 'single_choice', 'multiple_choice', 'true_false', 'fill_blank']
  const workspace = decodeTargetedPracticeWorkspace({
    ...targetedResponse,
    questions: types.map((type, index) => ({
      questionRef: `question:${index + 1}`,
      type,
      stem: `第 ${index + 1} 题`,
      options: type === 'fill_blank' ? [] : [{ label: 'A', content: '甲' }, { label: 'B', content: '乙' }],
    })),
  })
  assert.deepEqual(workspace.questions.map(question => question.type), types)
  assert.equal(isTargetedChoiceType('choice'), true)
  assert.equal(isTargetedChoiceType('single_choice'), true)
  assert.equal(isTargetedChoiceType('true_false'), true)
  assert.equal(isTargetedChoiceType('multiple_choice'), false)
  assert.equal(isTargetedChoiceType('fill_blank'), false)
  assert.throws(() => decodeTargetedPracticeWorkspace({
    ...targetedResponse,
    questions: [{ ...targetedResponse.questions[0], type: 'multiple_choice', options: [] }, ...targetedResponse.questions.slice(1)],
  }))
  assert.throws(() => targetedPracticeAnswers(workspace, {
    'question:1': 'A', 'question:2': 'A', 'question:3': 'A', 'question:4': 'A', 'question:5': 'A',
  }))
})

test('强化工作台严格限制阶段题数和公开字段，不猜测不支持题型的答案协议', () => {
  assert.throws(() => decodeTargetedPracticeWorkspace({ ...targetedResponse, internal: true }))
  assert.throws(() => decodeTargetedPracticeWorkspace({ ...targetedResponse, stage: 'awaiting_recheck' }))
  assert.throws(() => decodeTargetedPracticeWorkspace({ ...targetedResponse, questions: targetedResponse.questions.slice(0, 4) }))
  assert.throws(() => decodeTargetedPracticeWorkspace({ ...targetedResponse, questions: [{ ...targetedResponse.questions[0], correctAnswer: 'A' }, ...targetedResponse.questions.slice(1) ] }))
  assert.throws(() => targetedPracticeAnswers(decodeTargetedPracticeWorkspace(targetedResponse), {
    'question:1': 'A', 'question:2': 'B', 'question:3': 'A', 'question:4': 'B', 'question:5': 'C',
  }))
  const waiting = decodeTargetedPracticeWorkspace({ ...targetedResponse, stage: 'awaiting_recheck', questions: [] })
  assert.deepEqual(targetedPracticeAnswers(waiting, {}), [])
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

test('微测提交只展示服务端签发的分数与下一步，不接收错题答案或证据字段', () => {
  assert.deepEqual(decodeLearningRoundAssessmentFeedback({
    accepted: true,
    assessmentFeedback: { total: 3, correct: 1, score: 33, nextAction: 'correction' },
  }), { total: 3, correct: 1, score: 33, nextAction: 'correction' })
  assert.throws(() => decodeLearningRoundAssessmentFeedback({
    accepted: true,
    assessmentFeedback: { total: 3, correct: 1, score: 33, nextAction: 'correction', wrongQuestionRefs: ['wrong-question:1'] },
  }))
})
