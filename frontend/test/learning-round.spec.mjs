import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { createLearningRoundResource, decodeLearningRoundStartMicroAssessmentAction } from '../src/modules/learning-round.ts'
import { isExplicitLearningRoundSurface } from '../src/config/learning-round-release.ts'
import { parseStudentAiEntryMode } from '../src/config/student-ai-entry-mode.ts'

test('国内生产构建显式启用 AI 教练学习轮次入口', () => {
  const target = readFileSync(new URL('../../deploy/targets/domestic-production.env', import.meta.url), 'utf8')
  const deploy = readFileSync(new URL('../../deploy/scripts/deploy-domestic.sh', import.meta.url), 'utf8')
  assert.match(target, /^VITE_AI_LEARNING_ROUND_SURFACE=true$/m)
  assert.match(target, /^AI_LEARNING_ROUND_ENABLED=true$/m)
  assert.match(deploy, /VITE_AI_LEARNING_ROUND_SURFACE="\$\{VITE_AI_LEARNING_ROUND_SURFACE:-false\}"[\s\\]+node "\$PROJECT_DIR\/scripts\/local-ci-build\.mjs" frontend/)
  assert.match(deploy, /export AI_LEARNING_ROUND_ENABLED="\$\{AI_LEARNING_ROUND_ENABLED:-false\}"/)
  assert.match(deploy, /ensure-learning-round-release-flag\.cjs/)
  assert.match(deploy, /AI_LEARNING_ROUND_ENABLED="\$AI_LEARNING_ROUND_ENABLED" pm2 restart "\$BACKEND_PM2_NAME" --update-env/)
  assert.match(deploy, /assert-pm2-learning-round-flag\.cjs/)
  const runtimeFlag = readFileSync(new URL('../../deploy/scripts/ensure-learning-round-release-flag.cjs', import.meta.url), 'utf8')
  assert.match(runtimeFlag, /AI_LEARNING_ROUND_ENABLED/)
  assert.match(runtimeFlag, /<true\|false>/)
  const backendEntry = readFileSync(new URL('../../backend/src/main.ts', import.meta.url), 'utf8')
  assert.match(backendEntry, /runtimeConfig\.parsed\?\.AI_LEARNING_ROUND_ENABLED === 'true'/)
  assert.match(backendEntry, /process\.env\.AI_LEARNING_ROUND_ENABLED = 'true'/)
})

test('无学习轮次上下文时，AI 教练直接提供课程、课时与知识点选择卡', () => {
  const teacher = readFileSync(new URL('../src/views/student/AiTeacher.vue', import.meta.url), 'utf8')
  assert.match(teacher, /选择本次学习范围/)
  assert.match(teacher, /1\. 选择课程/)
  assert.match(teacher, /2\. 选择课时/)
  assert.match(teacher, /3\. 选择知识点/)
  assert.match(teacher, /selectScopeCourse/)
  assert.match(teacher, /selectScopeLesson/)
  assert.match(teacher, /selectRoundKnowledgePoint/)
})

test('公共答题卡只消费服务端评测引用，并由 AI 对话的显式评测动作嵌入', () => {
  const card = readFileSync(new URL('../src/components/student/AssessmentAnswerCard.vue', import.meta.url), 'utf8')
  assert.match(card, /assessmentRef/)
  assert.match(card, /learningAssessmentApi\.read/)
  assert.match(card, /learningAssessmentApi\.saveDraft/)
  assert.match(card, /learningAssessmentApi\.submit/)
  assert.match(card, /class="question-card"/)
  assert.match(card, /class="option"/)
  assert.doesNotMatch(card, /createPreClass/)
  assert.doesNotMatch(card, /createPostClass/)
  assert.doesNotMatch(card, /knowledgePointRef/)
  assert.doesNotMatch(card, /learningRoundRef/)

  const workspace = readFileSync(new URL('../src/components/student/LearningAssessmentWorkspace.vue', import.meta.url), 'utf8')
  assert.match(workspace, /AssessmentAnswerCard/)
  assert.match(workspace, /createPreClass/)
  assert.match(workspace, /createPostClass/)

  const assessmentApi = readFileSync(new URL('../src/api/learning-assessment.ts', import.meta.url), 'utf8')
  assert.match(assessmentApi, /unwrapApiResponse/)
  assert.match(assessmentApi, /Object\.prototype\.hasOwnProperty\.call\(value, 'data'\)/)

  const teacher = readFileSync(new URL('../src/views/student/AiTeacher.vue', import.meta.url), 'utf8')
  assert.doesNotMatch(teacher, /isChatPracticePrompt/)
  assert.doesNotMatch(teacher, /openFormalPracticeCard/)
  assert.doesNotMatch(teacher, /进入可保存答题卡/)
  assert.match(teacher, /learnerCourseJourneyApi\.courses/)
  assert.match(teacher, /AssessmentAnswerCard/)
  assert.match(teacher, /startPreviousLessonAssessment/)
  assert.match(teacher, /assessmentCard:/)
  assert.match(teacher, /msg\.assessmentCard/)
  assert.match(teacher, /completion-action-label="msg\.assessmentCard\.continued \? undefined : '查看结果后开始学习'"/)
  assert.match(teacher, /continueAfterInlineAssessment/)
})

test('开始选择课程必须进入课程—课时—知识点学习旅程', () => {
  const router = readFileSync(new URL('../src/router/index.ts', import.meta.url), 'utf8')
  assert.match(router, /path: 'learning-courses', name: 'StudentLearningCourses', component: \(\) => import\('@\/views\/student\/LearningCourses\.vue'\)/)
  const courseDetail = readFileSync(new URL('../src/views/student/LearningCourseDetail.vue', import.meta.url), 'utf8')
  assert.match(courseDetail, /name: 'StudentLesson', params: \{ id: lessonRef\.split/)
})

test('开始学习后先呈现苏格拉底式问题，而不是要求口令触发', () => {
  const teacher = readFileSync(new URL('../src/views/student/AiTeacher.vue', import.meta.url), 'utf8')
  assert.match(teacher, /aria-label="苏格拉底式引导"/)
  assert.match(teacher, /先不急着看结论/)
  assert.match(teacher, /写下我的想法/)
  assert.match(teacher, /focusCoachComposer/)
  assert.doesNotMatch(teacher, /我们开始学习吧/)
})

const target = {
  contract: 'goal-contract.v1', kind: 'knowledge_point', source: 'self_lesson', lessonRef: 'lesson:21', courseRef: 'course:3',
  lessonTitle: '分数的意义', knowledgePointRef: 'knowledge-point:7', knowledgePointTitle: '分数表示的意义',
  contentRefs: ['knowledge-base:4'], completionPath: ['explanation', 'micro_assessment', 'teachback', 'spaced_retest'],
}
const round = {
  roundRef: 'learning-round:6', target, goalVersion: 'a'.repeat(64), roundVersion: 2,
  state: 'active', phase: 'explanation', primaryAction: { code: 'continue_explanation' },
  recoveryAction: { code: 'return_to_lesson', lessonRef: 'lesson:21' }, correlationId: 'cycle-1',
}
const preview = {
  view: 'learning_round_preview', target, goalVersion: 'a'.repeat(64),
  entryAssessment: { kind: 'previous_learning_review_available', previousLessonRef: 'lesson:20', previousKnowledgePointRef: 'knowledge-point:6', prompt: '是否要进行昨日内容小测？' },
  recommendedKnowledgePointRef: 'knowledge-point:7',
  knowledgePointCandidates: [{ knowledgePointRef: 'knowledge-point:7', title: '分数表示的意义', revision: 'rev-7' }],
  primaryAction: { code: 'start_learning' }, recoveryAction: { code: 'return_to_lesson', lessonRef: 'lesson:21' },
}

test('学习轮次 resource 只接收服务端权威预览和轮次字段', async () => {
  const calls = []
  const resource = createLearningRoundResource({
    current: async (lessonRef, signal) => { calls.push(['current', lessonRef, signal]); return { data: { view: 'learning_round', round: null } } },
    preview: async (lessonRef, knowledgePointRef, signal) => { calls.push(['preview', lessonRef, knowledgePointRef, signal]); return { data: preview } },
    start: async (input, idempotencyKey, signal) => { calls.push(['start', input, idempotencyKey, signal]); return { data: round } },
    pause: async () => ({ data: round }),
    resume: async () => ({ data: round }),
  })

  await resource.loadCurrent('lesson:21')
  await resource.loadPreview('lesson:21', 'knowledge-point:7')
  assert.equal(resource.state.value.status, 'ready')
  assert.equal(resource.state.value.preview?.target.knowledgePointRef, 'knowledge-point:7')
  assert.deepEqual(resource.state.value.preview?.entryAssessment, {
    kind: 'previous_learning_review_available', previousLessonRef: 'lesson:20', previousKnowledgePointRef: 'knowledge-point:6', prompt: '是否要进行昨日内容小测？',
  })
  await resource.start({ lessonRef: 'lesson:21', knowledgePointRef: 'knowledge-point:7', expectedGoalVersion: preview.goalVersion })
  assert.equal(resource.state.value.round?.roundRef, 'learning-round:6')
  assert.equal(JSON.stringify(resource.state.value).includes('userId'), false)
  assert.equal(calls[2][1].confirmSwitch, undefined)
  assert.equal(typeof calls[2][2], 'string')
  assert.deepEqual(calls[0].slice(0, 2), ['current', 'lesson:21'])
  assert.deepEqual(calls[1].slice(0, 3), ['preview', 'lesson:21', 'knowledge-point:7'])
})

test('学习轮次预览只接受服务端签发的首次、非昨日或上一课复习入口，并由 AI 教练呈现两个选择', async () => {
  const resource = createLearningRoundResource({
    current: async () => ({ data: { view: 'learning_round', round: null } }),
    preview: async () => ({ data: {
      ...preview,
      entryAssessment: { kind: 'first_learning' },
    } }),
    start: async () => ({ data: round }),
    pause: async () => ({ data: round }), resume: async () => ({ data: round }),
  })

  await resource.loadPreview('lesson:21', 'knowledge-point:7')
  assert.deepEqual(resource.state.value.preview?.entryAssessment, { kind: 'first_learning' })

  const nonYesterday = createLearningRoundResource({
    current: async () => ({ data: { view: 'learning_round', round: null } }),
    preview: async () => ({ data: { ...preview, entryAssessment: { kind: 'previous_learning_review_unavailable' } } }),
    start: async () => ({ data: round }), pause: async () => ({ data: round }), resume: async () => ({ data: round }),
  })
  await nonYesterday.loadPreview('lesson:21', 'knowledge-point:7')
  assert.deepEqual(nonYesterday.state.value.preview?.entryAssessment, { kind: 'previous_learning_review_unavailable' })

  const teacher = readFileSync(new URL('../src/views/student/AiTeacher.vue', import.meta.url), 'utf8')
  assert.match(teacher, /entryAssessment\.kind === 'previous_learning_review_available'/)
  assert.match(teacher, /跳过，开始本节学习/)
  assert.match(teacher, /进行昨日内容小测/)
  assert.match(teacher, /startPreviousLessonAssessment/)
  assert.doesNotMatch(teacher, /startPreviousLessonMicroAssessment/)
  resource.dispose()
  nonYesterday.dispose()
})

test('教师任务和到期复测共用 task source，即使与当前课时目标相同仍交由服务端开始', async () => {
  const calls = []
  const teacherTarget = { ...target, source: 'teacher_task' }
  const teacherPreview = { ...preview, target: teacherTarget }
  const teacherRound = { ...round, target: teacherTarget }
  const resource = createLearningRoundResource({
    current: async (lessonRef, signal) => {
      calls.push(['current', lessonRef, signal])
      return { data: { view: 'learning_round', round } }
    },
    preview: async () => ({ data: preview }),
    previewTask: async (taskRef, signal) => {
      calls.push(['preview-task', taskRef, signal])
      return { data: teacherPreview }
    },
    start: async () => ({ data: round }),
    startTask: async (input, idempotencyKey, signal) => {
      calls.push(['start-task', input, idempotencyKey, signal])
      return { data: teacherRound }
    },
    pause: async () => ({ data: round }),
    resume: async () => ({ data: round }),
  })

  await resource.loadCurrent()
  await resource.loadTaskPreview('daily-task:41')
  await resource.startTask({ taskRef: 'daily-task:41', expectedGoalVersion: preview.goalVersion })

  assert.deepEqual(calls.map(call => call[0]), ['current', 'preview-task', 'start-task'])
  assert.deepEqual(calls[2][1], { taskRef: 'daily-task:41', expectedGoalVersion: preview.goalVersion })
  assert.equal(typeof calls[2][2], 'string')
  assert.equal(resource.state.value.round?.target.source, 'teacher_task')
  const teacher = readFileSync(new URL('../src/views/student/AiTeacher.vue', import.meta.url), 'utf8')
  assert.match(teacher, /\(roundTaskRef\.value \|\| roundWrongQuestionRef\.value\) && !suggestedGoalCandidate\.value\) return true/)
  resource.dispose()
})

test('读取已完成教师任务轮次区分无记录、无权、无效响应和过期响应', async () => {
  const teacherRound = {
    ...round, target: { ...target, source: 'teacher_task' }, state: 'completed', phase: 'completed',
    primaryAction: { code: 'view_spaced_retest' }, roundVersion: 5,
  }
  const current = round => ({ data: { view: 'learning_round', round } })
  const requests = []
  const resource = createLearningRoundResource({
    readCompletedTask: (taskRef, signal) => new Promise((resolve, reject) => {
      requests.push({ taskRef, signal, resolve, reject })
    }),
  })

  try {
    const oldTask = resource.loadCompletedTask('daily-task:41')
    const newTask = resource.loadCompletedTask('daily-task:42')
    assert.equal(requests[0].signal.aborted, true)
    requests[0].resolve(current(null))
    assert.equal(await oldTask, undefined)
    assert.equal(resource.state.value.status, 'loading')

    requests[1].resolve(current(teacherRound))
    assert.notEqual(await newTask, undefined)
    assert.equal(resource.state.value.round?.roundRef, teacherRound.roundRef)
    assert.equal(resource.state.value.round?.roundVersion, 5)
    assert.equal(resource.state.value.preview, null)

    const denied = resource.loadCompletedTask('daily-task:43')
    requests[2].reject({ response: { status: 403 } })
    assert.equal(await denied, undefined)
    assert.equal(resource.state.value.status, 'failed')
    assert.equal(resource.state.value.round, null)

    const empty = resource.loadCompletedTask('daily-task:44')
    requests[3].resolve(current(null))
    assert.notEqual(await empty, undefined)
    assert.equal(resource.state.value.status, 'ready')
    assert.equal(resource.state.value.round, null)

    const otherSource = resource.loadCompletedTask('daily-task:45')
    requests[4].resolve(current({ ...teacherRound, target }))
    assert.equal(await otherSource, undefined)
    assert.equal(resource.state.value.status, 'failed')

    const stillActive = resource.loadCompletedTask('daily-task:46')
    requests[5].resolve(current({ ...round, target: teacherRound.target }))
    assert.equal(await stillActive, undefined)
    assert.equal(resource.state.value.status, 'failed')

    assert.deepEqual(requests.map(({ taskRef }) => taskRef), [41, 42, 43, 44, 45, 46].map(id => `daily-task:${id}`))
  } finally {
    resource.dispose()
  }
})

test('教师任务只接受题库签发的五题卡片，不把参考答案交给学生端', async () => {
  const teacherTarget = { ...target, source: 'teacher_task' }
  const teacherRound = {
    ...round,
    target: teacherTarget,
    microAssessment: {
      selectionRef: `question-selection:${'a'.repeat(40)}`,
      questions: [1, 2, 3, 4, 5].map(ordinal => ({ ordinal, type: 'single_choice', stem: `题卡 ${ordinal}`, options: [{ label: 'A', content: '选项 A' }, { label: 'B', content: '选项 B' }] })),
    },
  }
  const resource = createLearningRoundResource({
    current: async () => ({ data: { view: 'learning_round', round: teacherRound } }),
    preview: async () => ({ data: preview }), start: async () => ({ data: round }), pause: async () => ({ data: round }), resume: async () => ({ data: round }),
  })
  await resource.loadCurrent()
  assert.equal(resource.state.value.round?.microAssessment?.questions.length, 5)
  assert.equal(JSON.stringify(resource.state.value.round).includes('correctAnswer'), false)
  resource.dispose()
})

test('到期复测只接收服务端的固定选择和 source-specific 再教阶段，拒绝未知 target 字段与答案', async () => {
  const retestTarget = { ...target, source: 'spaced_retest_task' }
  const retestRound = {
    ...round,
    target: retestTarget,
    phase: 'micro_assessment',
    primaryAction: { code: 'submit_micro_assessment' },
    microAssessment: {
      selectionRef: `spaced-retest:daily-task:41:${'b'.repeat(64)}`,
      questions: [1, 2, 3].map(ordinal => ({ ordinal, type: 'single_choice', stem: `复测题 ${ordinal}`, options: [{ label: 'A', content: '正确' }] })),
    },
  }
  const resource = createLearningRoundResource({
    current: async () => ({ data: { view: 'learning_round', round: retestRound } }),
    preview: async () => ({ data: preview }), start: async () => ({ data: retestRound }),
    pause: async () => ({ data: retestRound }), resume: async () => ({ data: retestRound }),
  })
  await resource.loadCurrent('lesson:21')
  assert.equal(resource.state.value.round?.target.source, 'spaced_retest_task')
  assert.equal(resource.state.value.round?.microAssessment?.selectionRef, retestRound.microAssessment.selectionRef)

  const reteach = { ...retestRound, phase: 'spaced_retest_reteach', primaryAction: { code: 'continue_explanation' }, microAssessment: undefined }
  const reteachResource = createLearningRoundResource({
    current: async () => ({ data: { view: 'learning_round', round: reteach } }),
    preview: async () => ({ data: preview }), start: async () => ({ data: reteach }),
    pause: async () => ({ data: reteach }), resume: async () => ({ data: reteach }),
  })
  await reteachResource.loadCurrent('lesson:21')
  assert.equal(reteachResource.state.value.round?.phase, 'spaced_retest_reteach')

  for (const malformed of [
    { ...retestRound, target: { ...retestTarget, source: 'unknown_task' } },
    { ...retestRound, target: { ...retestTarget, taskRef: 'daily-task:41' } },
    { ...retestRound, microAssessment: { ...retestRound.microAssessment, questions: retestRound.microAssessment.questions.map(question => ({ ...question, answer: 'A' })) } },
  ]) {
    const invalid = createLearningRoundResource({
      current: async () => ({ data: { view: 'learning_round', round: malformed } }),
      preview: async () => ({ data: preview }), start: async () => ({ data: retestRound }),
      pause: async () => ({ data: retestRound }), resume: async () => ({ data: retestRound }),
    })
    await invalid.loadCurrent('lesson:21')
    assert.equal(invalid.state.value.status, 'failed')
  }
})

test('自主课时从 preview、start、服务端微测提议到微测和阐述完成只消费服务端轮次结果', async () => {
  const assessment = {
    selectionRef: `learning-round-selection:${'a'.repeat(40)}`,
    questions: [1, 2, 3].map(ordinal => ({
      ordinal, type: 'single_choice', stem: `题目 ${ordinal}`,
      options: [{ label: 'A', content: '正确' }, { label: 'B', content: '错误' }],
    })),
  }
  const explaining = { ...round, roundVersion: 2, microAssessment: assessment }
  const teachback = { ...explaining, roundVersion: 4, phase: 'teachback', primaryAction: { code: 'explain_reasoning' } }
  const completed = { ...teachback, roundVersion: 6, state: 'completed', phase: 'completed', primaryAction: { code: 'view_spaced_retest' } }
  let current = explaining
  const resource = createLearningRoundResource({
    current: async () => ({ data: { view: 'learning_round', round: current } }),
    preview: async () => ({ data: preview }),
    start: async () => ({ data: explaining }),
    pause: async () => ({ data: explaining }), resume: async () => ({ data: explaining }),
    submitMicroAssessment: async () => {
      current = teachback
      return { data: { accepted: true } }
    },
    submitTeachback: async () => {
      current = completed
      return { data: { accepted: true } }
    },
  })

  await resource.loadCurrent('lesson:21')
  await resource.loadPreview('lesson:21', 'knowledge-point:7')
  await resource.start({ lessonRef: 'lesson:21', knowledgePointRef: 'knowledge-point:7', expectedGoalVersion: preview.goalVersion })
  assert.deepEqual(decodeLearningRoundStartMicroAssessmentAction({
    contract: 'coach-action.v1', code: 'start_micro_assessment', roundRef: 'learning-round:6', expectedRoundVersion: 2, phase: 'explanation',
  }), {
    contract: 'coach-action.v1', code: 'start_micro_assessment', roundRef: 'learning-round:6', expectedRoundVersion: 2, phase: 'explanation',
  })
  await resource.submitMicroAssessment(6, 2, assessment.selectionRef, ['正确', '正确', '正确'])
  assert.equal(resource.state.value.round?.phase, 'teachback')
  await resource.submitTeachback(6, 4, '我能解释这节课的重点。')
  assert.equal(resource.state.value.round?.state, 'completed')
  const teacher = readFileSync(new URL('../src/views/student/AiTeacher.vue', import.meta.url), 'utf8')
  assert.match(teacher, /requestLearningRoundMicroAssessment/)
  assert.match(teacher, /coachIntent:\s*'start_micro_assessment'/)
  assert.match(teacher, /expectedRoundVersion:\s*current\.roundVersion/)
  resource.dispose()
})

test('学习轮次允许服务端签发填空题，并从 AI 教练进入安全答题工作区', async () => {
  const fillBlankAssessment = {
    selectionRef: `learning-round-selection:${'b'.repeat(40)}`,
    questions: [1, 2, 3].map(ordinal => ({ ordinal, type: 'fill_blank', stem: `填空题 ${ordinal}`, options: [] })),
  }
  const resource = createLearningRoundResource({
    current: async () => ({ data: { view: 'learning_round', round: { ...round, microAssessment: fillBlankAssessment } } }),
    preview: async () => ({ data: preview }), start: async () => ({ data: round }),
    pause: async () => ({ data: round }), resume: async () => ({ data: round }),
  })

  await resource.loadCurrent('lesson:21')
  assert.equal(resource.state.value.status, 'ready')
  assert.equal(resource.state.value.round?.microAssessment?.questions[0].options.length, 0)

  const teacher = readFileSync(new URL('../src/views/student/AiTeacher.vue', import.meta.url), 'utf8')
  assert.match(teacher, /name:\s*'StudentLearningAnswerWorkspace'/)
  assert.match(teacher, /openLearningRoundWorkspace\('micro_assessment'\)/)
  assert.match(teacher, /openLearningRoundWorkspace\('correction'\)/)
  assert.match(teacher, /openLearningRoundWorkspace\('variant_practice'\)/)
  assert.doesNotMatch(teacher, /@submit\.prevent="submitLearningRoundMicroAssessment"/)
  resource.dispose()
})

test('轮次命令失败或解码失败时清空旧预览和轮次，并以同一持久 key 重试未知结果', async () => {
  const keys = []
  let attempts = 0
  const resource = createLearningRoundResource({
    current: async () => ({ data: { view: 'learning_round', round } }),
    preview: async () => ({ data: preview }),
    start: async (_input, idempotencyKey) => {
      keys.push(idempotencyKey)
      attempts += 1
      if (attempts === 1) throw { response: { status: 503, data: { errorCode: 'dependency_unavailable' } } }
      return { data: round }
    },
    pause: async () => ({ data: round }), resume: async () => ({ data: round }),
  })
  await resource.loadCurrent('lesson:21')
  await resource.loadPreview('lesson:21', 'knowledge-point:7')
  await resource.start({ lessonRef: 'lesson:21', knowledgePointRef: 'knowledge-point:7', expectedGoalVersion: preview.goalVersion })
  assert.deepEqual(resource.state.value, { status: 'failed', round: null, preview: null, confirmation: null, recoveryAction: null })
  await resource.start({ lessonRef: 'lesson:21', knowledgePointRef: 'knowledge-point:7', expectedGoalVersion: preview.goalVersion })
  assert.equal(resource.state.value.round?.roundRef, 'learning-round:6')
  assert.equal(keys.length, 2)
  assert.equal(keys[0], keys[1])
})

test('服务端切换确认而非本地 confirm 决定下一步，并携带 active round 的版本绑定', async () => {
  const calls = []
  const confirmation = {
    view: 'learning_round_switch_confirmation',
    activeRound: round,
    action: { code: 'confirm_switch', activeRoundRef: 'learning-round:6', expectedRoundVersion: 2 },
  }
  const resource = createLearningRoundResource({
    current: async () => ({ data: { view: 'learning_round', round } }), preview: async () => ({ data: preview }),
    start: async (input, key) => { calls.push([input, key]); return { data: calls.length === 1 ? confirmation : round } },
    pause: async () => ({ data: round }), resume: async () => ({ data: round }),
  })
  await resource.start({ lessonRef: 'lesson:21', expectedGoalVersion: preview.goalVersion })
  assert.equal(resource.state.value.confirmation?.action.expectedRoundVersion, 2)
  await resource.start({
    lessonRef: 'lesson:21', expectedGoalVersion: preview.goalVersion,
    confirmSwitch: { activeRoundRef: 'learning-round:6', expectedRoundVersion: 2 },
  })
  assert.equal(calls[1][0].confirmSwitch.activeRoundRef, 'learning-round:6')
  assert.equal(resource.state.value.confirmation, null)
})

test('轮次资源实际执行知识点切换、暂停、恢复和服务端 recovery，而非推导本地状态', async () => {
  const calls = []
  const paused = { ...round, state: 'paused', roundVersion: 3, primaryAction: { code: 'resume_learning' } }
  const resumed = { ...round, state: 'active', roundVersion: 4, primaryAction: { code: 'continue_explanation' } }
  const recovery = { code: 'invalid_state', details: { recoveryAction: { code: 'return_to_lesson', lessonRef: 'lesson:21' } } }
  const resource = createLearningRoundResource({
    current: async () => ({ data: { view: 'learning_round', round } }),
    preview: async (lessonRef, knowledgePointRef) => {
      calls.push(['preview', lessonRef, knowledgePointRef])
      return { data: { ...preview, recommendedKnowledgePointRef: 'knowledge-point:8', target: { ...target, knowledgePointRef: 'knowledge-point:8', knowledgePointTitle: '分子与分母' }, knowledgePointCandidates: [
        preview.knowledgePointCandidates[0], { knowledgePointRef: 'knowledge-point:8', title: '分子与分母' },
      ] } }
    },
    start: async (input) => { calls.push(['start', input]); return { data: round } },
    pause: async (roundId, version) => { calls.push(['pause', roundId, version]); return { data: paused } },
    resume: async (roundId, version) => { calls.push(['resume', roundId, version]); return { data: resumed } },
  })
  await resource.loadPreview('lesson:21', 'knowledge-point:8')
  await resource.start({ lessonRef: 'lesson:21', knowledgePointRef: 'knowledge-point:8', expectedGoalVersion: preview.goalVersion })
  await resource.pause(6, 2)
  await resource.resume(6, 3)
  assert.deepEqual(calls.map(call => call[0]), ['preview', 'start', 'pause', 'resume'])
  await resource.loadCurrent('lesson:21')
  await resource.loadPreview('lesson:21', 'knowledge-point:8')
  const failing = createLearningRoundResource({
    current: async () => { throw { response: { status: 409, data: recovery } } },
    preview: async () => ({ data: preview }), start: async () => ({ data: round }), pause: async () => ({ data: round }), resume: async () => ({ data: round }),
  })
  await failing.loadCurrent('lesson:21')
  assert.equal(failing.state.value.status, 'failed')
  assert.deepEqual(failing.state.value.recoveryAction, { code: 'return_to_lesson', lessonRef: 'lesson:21' })
})

test('AllExceptionsFilter feature_disabled envelope also fails closed and clears stale state', async () => {
  const resource = createLearningRoundResource({
    current: async () => ({ data: { view: 'learning_round', round } }),
    preview: async () => { throw { response: { status: 404, data: { errorCode: 'feature_disabled' } } } },
    start: async () => ({ data: round }), pause: async () => ({ data: round }), resume: async () => ({ data: round }),
  })
  await resource.loadCurrent('lesson:21')
  await resource.loadPreview('lesson:21')
  assert.deepEqual(resource.state.value, { status: 'disabled', round: null, preview: null, confirmation: null, recoveryAction: null })
})

test('AI 教练轮次 release surface 默认关闭，只有显式构建 true 才启用', () => {
  assert.equal(isExplicitLearningRoundSurface(undefined), false)
  assert.equal(isExplicitLearningRoundSurface(''), false)
  assert.equal(isExplicitLearningRoundSurface('false'), false)
  assert.equal(isExplicitLearningRoundSurface('TRUE'), false)
  assert.equal(isExplicitLearningRoundSurface('true'), true)
})

test('轮次客户端严格拒绝状态动作不一致、重复教材、非安全引用和脱离候选的目标', async () => {
  const malformedCurrentRounds = [
    { ...round, state: 'active', primaryAction: { code: 'resume_learning' } },
    { ...round, target: { ...target, contentRefs: ['knowledge-base:4', 'knowledge-base:4'] } },
    { ...round, roundRef: 'learning-round:9007199254740992' },
  ]
  for (const malformedRound of malformedCurrentRounds) {
    const resource = createLearningRoundResource({
      current: async () => ({ data: { view: 'learning_round', round: malformedRound } }),
      preview: async () => ({ data: preview }), start: async () => ({ data: round }),
      pause: async () => ({ data: round }), resume: async () => ({ data: round }),
    })
    await resource.loadCurrent('lesson:21')
    assert.deepEqual(resource.state.value, { status: 'failed', round: null, preview: null, confirmation: null, recoveryAction: null })
  }
  for (const malformedPreview of [
    { ...preview, recommendedKnowledgePointRef: 'knowledge-point:99' },
    { ...preview, target: { ...target, knowledgePointRef: 'knowledge-point:99' } },
    { ...preview, knowledgePointCandidates: [preview.knowledgePointCandidates[0], preview.knowledgePointCandidates[0]] },
  ]) {
    const resource = createLearningRoundResource({
      current: async () => ({ data: { view: 'learning_round', round: null } }),
      preview: async () => ({ data: malformedPreview }), start: async () => ({ data: round }),
      pause: async () => ({ data: round }), resume: async () => ({ data: round }),
    })
    await resource.loadPreview('lesson:21', 'knowledge-point:7')
    assert.deepEqual(resource.state.value, { status: 'failed', round: null, preview: null, confirmation: null, recoveryAction: null })
  }
})

test('新请求会 abort 旧请求，并且旧响应不能覆盖当前状态', async () => {
  const pending = []
  const resource = createLearningRoundResource({
    current: (_lessonRef, signal) => new Promise(resolve => {
      signal.addEventListener('abort', () => pending.push({ aborted: true }))
      pending.push({ resolve })
    }),
    preview: async () => ({ data: preview }), start: async () => ({ data: round }),
    pause: async () => ({ data: round }), resume: async () => ({ data: round }),
  })
  const first = resource.loadCurrent('lesson:21')
  const second = resource.loadCurrent('lesson:22')
  assert.equal(pending.some(item => item.aborted), true)
  pending.find(item => item.resolve)?.resolve({ data: { view: 'learning_round', round } })
  await tick()
  assert.equal(resource.state.value.status, 'loading')
  pending.filter(item => item.resolve)[1].resolve({ data: { view: 'learning_round', round: null } })
  await second
  await first
  assert.equal(resource.state.value.round, null)
  assert.equal(resource.state.value.status, 'ready')
  resource.dispose()
})

test('AI 教练页从课时投影进入，并提供可访问的轮次控制而不写入聊天消息', () => {
  const teacher = readFileSync(new URL('../src/views/student/AiTeacher.vue', import.meta.url), 'utf8')
  const lesson = readFileSync(new URL('../src/views/student/LearningLesson.vue', import.meta.url), 'utf8')
  const release = readFileSync(new URL('../src/config/learning-round-release.ts', import.meta.url), 'utf8')
  assert.match(teacher, /createLearningRoundResource/)
  assert.match(teacher, /aria-live="polite"/)
  assert.match(teacher, /startLearningRound|startRound/)
  assert.match(teacher, /pauseLearningRound|pauseRound/)
  assert.match(teacher, /resumeLearningRound|resumeRound/)
  assert.doesNotMatch(teacher, /window\.confirm/)
  assert.match(teacher, /role="dialog"/)
  assert.match(teacher, /@keydown="onLearningRoundDialogKeydown"/)
  assert.match(teacher, /<Teleport to="body">/)
  assert.match(teacher, /:inert="Boolean\(roundState\.confirmation\)"/)
  assert.match(teacher, /trigger\?\.isConnected/)
  assert.match(teacher, /learningRoundPanel\.value\?\.focus\(\)/)
  assert.match(teacher, /学习路线：/)
  assert.match(teacher, /返回错题本或课时/)
  assert.match(teacher, /开始学习/)
  assert.match(release, /isExplicitLearningRoundSurface\(/)
  assert.match(release, /VITE_AI_LEARNING_ROUND_SURFACE/)
  assert.match(lesson, /isLearningRoundReleased/)
  assert.match(lesson, /StudentAiTeacher/)
  assert.match(lesson, /跟 AI 学这一课/)
  assert.match(lesson, /lessonRef/)
  assert.match(teacher, /loadCurrent\(lessonRef\)/)
  assert.match(teacher, /loadPreview\(lessonRef/)
  assert.match(teacher, /if \(!lessonRef\) \{\s*await learningRound\.loadCurrent\(\)\s*return\s*\}/)
  assert.match(teacher, /router\.push\(\{ name: 'StudentLearningLesson', params: \{ lessonRef/)
  assert.match(lesson, /router\.push\(\{ name: 'StudentAiTeacher', query: \{ lessonRef/)
})

test('轮次失败时 recovery 操作与重试互斥，preview-only 仍显示服务端学习路线', () => {
  const teacher = readFileSync(new URL('../src/views/student/AiTeacher.vue', import.meta.url), 'utf8')
  assert.match(teacher, /v-if="!roundState\.recoveryAction"[^>]*@click="initializeLearningRound"/)
  assert.match(teacher, /v-else-if="roundState\.preview"[\s\S]*roundState\.preview\.target\.completionPath/)
})

test('AI 学习教练只以 canonical lessonRef 接收轮次上下文，入口模式控制导航兼容面', () => {
  const teacher = readFileSync(new URL('../src/views/student/AiTeacher.vue', import.meta.url), 'utf8')
  const layout = readFileSync(new URL('../src/layout/StudentLayout.vue', import.meta.url), 'utf8')
  const v2 = readFileSync(new URL('../src/views/student/AiTeacherV2.vue', import.meta.url), 'utf8')
  const legacyLesson = readFileSync(new URL('../src/views/student/LessonReading.vue', import.meta.url), 'utf8')
  assert.match(teacher, /route\.query\.lessonRef/)
  assert.doesNotMatch(teacher, /route\.query\.lessonId/)
  assert.doesNotMatch(teacher, /route\.query\.taskId/)
  assert.equal(parseStudentAiEntryMode(undefined), 'v1')
  assert.equal(parseStudentAiEntryMode(''), 'v1')
  assert.equal(parseStudentAiEntryMode('invalid'), 'v1')
  assert.equal(parseStudentAiEntryMode('dual'), 'dual')
  assert.equal(parseStudentAiEntryMode('v1'), 'v1')
  assert.match(layout, /学习教练/)
  assert.match(layout, /isStudentAiV1EntryMode/)
  assert.match(layout, /AI对话新版/)
  assert.match(v2, /openCanonicalCoach/)
  assert.match(v2, /router\.push\(\{ name: 'StudentAiTeacher' \}\)/)
  assert.match(v2, /handleNewChat/)
  assert.match(v2, /deleteSession/)
  assert.match(legacyLesson, /lesson\.lessonRef/)
  assert.match(legacyLesson, /query: \{ lessonRef: lesson\.lessonRef \}/)
  assert.doesNotMatch(legacyLesson, /query: \{ lessonId:/)
})

function tick() { return new Promise(resolve => setImmediate(resolve)) }
