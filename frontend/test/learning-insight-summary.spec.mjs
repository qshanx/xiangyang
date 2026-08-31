import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { test } from 'node:test'
import {
  createAuthorizedLearningLearnerListResource,
  createBoundLearningLearnerListResource,
  createLearningInsightHttpAdapter,
  createLearningInsightPageResource,
  createGuardianWrongQuestionSummaryResource,
  createTeacherWorklistResource,
  describeBoundLearnerPresentation,
  summarizeLearningInsight,
} from '../src/modules/learning-insight.ts'
import { beginSessionTransition, invalidateSessionEpoch } from '../src/modules/auth-session.ts'
import { createParentReminderListResource } from '../src/modules/parent-reminders.ts'

test('家长错题摘要严格拒绝额外字段且失效后不回填旧响应', async () => {
  const adapter = createLearningInsightHttpAdapter(async () => ({ data: { child: { displayName: '小林' }, generatedAt: '2026-08-27T00:00:00.000Z', freshness: 'current', subjects: [], leakedId: 8 } }))
  await assert.rejects(() => adapter.readGuardianWrongQuestionSummary(8, '小林'))
  let resolve
  const resource = createGuardianWrongQuestionSummaryResource(() => new Promise(done => { resolve = done }))
  resource.refresh(); resource.invalidate(); resolve({ freshness: 'unavailable', subjects: [] }); await Promise.resolve()
  assert.deepEqual(resource.state.value, { status: 'failed' })
})

test('家长错题 HTTP DTO 对缺失、敏感、非法计数和时间字段全部拒绝', async () => {
  const current = {
    child: { displayName: '小林' }, generatedAt: '2026-08-27T00:00:00.000Z', freshness: 'current',
    subjects: [{ subject: '数学', totalWrong: 1, pendingCorrection: 1, corrected: 0, unclassifiedWrong: 0, updatedAt: '2026-08-27T00:00:00.000Z', knowledgePoints: [{ name: '方程', totalWrong: 1, pendingCorrection: 1, corrected: 0, updatedAt: '2026-08-27T00:00:00.000Z' }] }],
  }
  const variants = [
    { ...current, child: { displayName: '小林', learnerRef: 'student:8' } },
    { ...current, child: { displayName: '小周' } },
    { ...current, generatedAt: 'not-a-time' },
    { ...current, subjects: [{ ...current.subjects[0], totalWrong: 1.5 }] },
    { ...current, subjects: [{ ...current.subjects[0], pendingCorrection: -1 }] },
    { ...current, subjects: [{ ...current.subjects[0], knowledgePoints: [{ ...current.subjects[0].knowledgePoints[0], updatedAt: '2026-08-27' }] }] },
    { freshness: 'unavailable', subjects: [], child: { displayName: '小林' } },
  ]
  for (const data of variants) {
    const adapter = createLearningInsightHttpAdapter(async () => ({ data }))
    await assert.rejects(() => adapter.readGuardianWrongQuestionSummary(8, '小林'), /wrong_summary_/)
  }
})

test('家长错题资源在真实 transition 开始和会话失效时同步清空且不回填旧摘要', async () => {
  const runs = []
  const resource = createGuardianWrongQuestionSummaryResource(
    () => new Promise(resolve => runs.push(resolve)),
  )
  resource.refresh()
  runs[0]({ child: { displayName: '小林' }, generatedAt: '2026-08-27T00:00:00.000Z', freshness: 'current', subjects: [] })
  await Promise.resolve()
  assert.equal(resource.state.value.status, 'loaded')

  beginSessionTransition()
  assert.deepEqual(resource.state.value, { status: 'failed' })
  invalidateSessionEpoch()

  resource.refresh()
  resource.invalidate()
  assert.deepEqual(resource.state.value, { status: 'failed' })
  runs[1]({ freshness: 'unavailable', subjects: [] })
  await Promise.resolve()
  assert.deepEqual(resource.state.value, { status: 'failed' })

  resource.refresh()
  const currentRun = runs.length - 1
  beginSessionTransition()
  assert.deepEqual(resource.state.value, { status: 'failed' })
  runs[currentRun]({ freshness: 'unavailable', subjects: [] })
  await Promise.resolve()
  assert.deepEqual(resource.state.value, { status: 'failed' })
  invalidateSessionEpoch()
  resource.dispose()
})

test('家长错题页以 activeRole、transition、孩子显示名和学科选项卡约束旧响应与导航', () => {
  const source = readFileSync(new URL('../src/views/parent/WrongBook.vue', import.meta.url), 'utf8')
  assert.match(source, /readGuardianWrongQuestionSummary\(selectedId\.value, child\.displayName\)/)
  assert.match(source, /watch\(\(\) => auth\.activeRole, role => \{ if \(role !== 'parent'\) summary\.invalidate\(\) \}\)/)
  assert.match(source, /onBeforeUnmount\(\(\) => summary\.dispose\(\)\)/)
  assert.doesNotMatch(source, /setInterval\(/)
  assert.match(source, /<nav class="subjects" aria-label="选择学科">/)
  assert.match(source, /<article v-if="activeSubject" class="subject">/)
  assert.doesNotMatch(source, /v-for="subject in summaryState\.result\.subjects"[^>]*><article/)
  assert.match(source, /async function goStudent\(\) \{ summary\.invalidate\(\); try \{ await auth\.switchActiveRole\('student'\); await router\.push\('\/student\/wrong-book'\) \} catch \{ summary\.invalidate\(\) \} \}/)
})

test('学生首页把同一学习投影归纳为可解释的阶段摘要', () => {
  const summary = summarizeLearningInsight({
    status: 'observed',
    freshness: 'current',
    sourceVersion: 7,
    asOf: '2026-08-25T03:00:00.000Z',
    knowledgePoints: [
      { stage: 'initial_mastery' },
      { stage: 'stable_mastery' },
      { stage: 'needs_reinforcement' },
      { stage: 'awaiting_teachback' },
      { stage: 'needs_reinforcement' },
      { stage: 'insufficient_data' },
    ],
  })

  assert.deepEqual(summary, {
    state: 'observed',
    title: '学习画像',
    description: '依据已记录的作答、订正和思路阐述更新',
    freshnessLabel: null,
    groups: [
      { stage: 'needs_reinforcement', label: '需要强化', count: 2 },
      { stage: 'awaiting_teachback', label: '等待思路阐述', count: 1 },
      { stage: 'initial_mastery', label: '初步掌握', count: 1 },
      { stage: 'stable_mastery', label: '稳定掌握', count: 1 },
      { stage: 'insufficient_data', label: '证据积累中', count: 1 },
    ],
  })
})

test('证据不足或投影落后时不伪造学习结论', () => {
  assert.deepEqual(summarizeLearningInsight({
    status: 'insufficient_data',
    freshness: 'updating',
    sourceVersion: 0,
    asOf: null,
    knowledgePoints: [],
  }), {
    state: 'insufficient_data',
    title: '学习画像正在积累',
    description: '完成微测、订正或思路阐述后，这里会显示有证据的学习状态',
    freshnessLabel: '画像更新中',
    groups: [],
  })
})

test('掌握事实更新而重建未完成时不显示旧分组，并说明评分证据边界', () => {
  const rebuilding = summarizeLearningInsight({
    status: 'observed',
    freshness: 'updating',
    masteryStatus: 'rebuild_required',
    knowledgePoints: [{ stage: 'stable_mastery', masteryIndex: 90, masteryBand: 'stable_mastery' }],
  })
  assert.equal(rebuilding.title, '学习画像正在更新')
  assert.deepEqual(rebuilding.groups, [])

  const current = summarizeLearningInsight({
    status: 'observed',
    freshness: 'current',
    masteryStatus: 'current',
    knowledgePoints: [{ stage: 'initial_mastery', masteryIndex: 75, masteryBand: 'initial_mastery' }],
  })
  assert.equal(current.evidenceNote, '掌握判断仅依据作答、讲解和延迟复测；聊天内容不会直接计分。')
})

test('画像一直未完成时深 Module 仍先返回主页数据', async () => {
  const resource = createLearningInsightPageResource(
    () => new Promise(() => {}),
  )

  const page = await resource.load(async () => ({ page: 'analysis' }))

  assert.deepEqual(page, { page: 'analysis' })
  assert.deepEqual(resource.state.value, { status: 'loading' })
})

test('画像异步失败被收敛为局部降级状态', async () => {
  const resource = createLearningInsightPageResource(
    async () => { throw new Error('projection unavailable') },
  )

  const page = await resource.load(async () => ({ page: 'analysis' }))
  await Promise.resolve()

  assert.deepEqual(page, { page: 'analysis' })
  assert.deepEqual(resource.state.value, { status: 'failed' })
})

test('重试后较旧的画像响应不得覆盖新结果', async () => {
  const resolvers = []
  const resource = createLearningInsightPageResource(
    () => new Promise(resolve => resolvers.push(resolve)),
  )

  await resource.load(async () => ({ run: 1 }))
  await resource.load(async () => ({ run: 2 }))
  resolvers[1]({
    status: 'observed',
    freshness: 'current',
    knowledgePoints: [{ stage: 'initial_mastery' }],
  })
  await Promise.resolve()
  resolvers[0]({
    status: 'insufficient_data',
    freshness: 'updating',
    knowledgePoints: [],
  })
  await Promise.resolve()

  assert.equal(resource.state.value.status, 'loaded')
  assert.equal(resource.state.value.summary.title, '学习画像')
  assert.deepEqual(resource.state.value.summary.groups, [
    { stage: 'initial_mastery', label: '初步掌握', count: 1 },
  ])
})

test('画像 Adapter 同步抛错也只降级局部状态', async () => {
  const resource = createLearningInsightPageResource(() => {
    throw new Error('adapter failed before returning a promise')
  })

  const page = await resource.load(async () => ({ page: 'analysis' }))

  assert.deepEqual(page, { page: 'analysis' })
  assert.deepEqual(resource.state.value, { status: 'failed' })
})

test('教师学情页可独立刷新画像而不伪造页面主请求', async () => {
  const resource = createLearningInsightPageResource(async () => ({
    status: 'observed',
    freshness: 'current',
    knowledgePoints: [{ stage: 'initial_mastery' }],
  }))

  resource.refresh()
  await Promise.resolve()

  assert.deepEqual(resource.state.value, {
    status: 'loaded',
    summary: {
      state: 'observed',
      title: '学习画像',
      description: '依据已记录的作答、订正和思路阐述更新',
      freshnessLabel: null,
      groups: [{ stage: 'initial_mastery', label: '初步掌握', count: 1 }],
    },
  })
})

test('三端画像 HTTP Adapter 通过同一 Interface 选择角色路径并解包投影', async () => {
  const paths = []
  const projection = {
    learnerRef: 'student:12',
    status: 'insufficient_data',
    freshness: 'current',
    knowledgePoints: [],
  }
  const adapter = createLearningInsightHttpAdapter(async path => {
    paths.push(path)
    if (path === '/teacher/learning-students') {
      return {
        data: {
          learners: [{
            learnerRef: 'student:12',
            displayName: '小林',
            assignments: [{ classRef: 'class:5', className: '五年级一班' }],
          }],
          auditRef: 'learning-access-audit:51',
        },
      }
    }
    if (path === '/teacher/authorized-classes') {
      return {
        data: {
          classes: [{
            classRef: 'class:5',
            displayName: '五年级一班',
            learnerCount: 1,
            accessScope: { role: 'head_teacher', coverage: 'class_summary' },
          }],
          auditRef: 'learning-access-audit:52',
        },
      }
    }
    return { data: projection }
  })

  assert.deepEqual(await adapter.read({ role: 'student' }), projection)
  assert.deepEqual(await adapter.read({ role: 'parent', learnerId: 12 }), projection)
  assert.deepEqual(await adapter.read({ role: 'teacher', learnerId: 12 }), projection)
  assert.deepEqual(await adapter.listAuthorizedLearners(), {
    learners: [{
      learnerRef: 'student:12',
      displayName: '小林',
      assignments: [{ classRef: 'class:5', className: '五年级一班' }],
    }],
    auditRef: 'learning-access-audit:51',
  })
  assert.deepEqual(await adapter.listAuthorizedClasses(), {
    classes: [{
      classRef: 'class:5',
      displayName: '五年级一班',
      learnerCount: 1,
      accessScope: { role: 'head_teacher', coverage: 'class_summary' },
    }],
    auditRef: 'learning-access-audit:52',
  })
  assert.deepEqual(paths, [
    '/student/learning-insight',
    '/parent/children/12/learning-insight',
    '/teacher/students/12/learning-insight',
    '/teacher/learning-students',
    '/teacher/authorized-classes',
  ])
})

test('教师和家长画像 Adapter 校验后端返回的学生身份', async () => {
  const adapter = createLearningInsightHttpAdapter(async () => ({
    data: {
      learnerRef: 'student:99',
      status: 'insufficient_data',
      freshness: 'current',
      knowledgePoints: [],
    },
  }))

  await assert.rejects(
    () => adapter.read({ role: 'teacher', learnerId: 12 }),
    /learning_insight_learner_mismatch/,
  )
  await assert.rejects(
    () => adapter.read({ role: 'parent', learnerId: 12 }),
    /learning_insight_learner_mismatch/,
  )
})

test('家长绑定孩子 Adapter 只接受授权名单并忽略额外个人字段', async () => {
  const paths = []
  const adapter = createLearningInsightHttpAdapter(async path => {
    paths.push(path)
    return {
      data: {
        learners: [{
          learnerRef: 'student:8',
          displayName: '小林',
          accessMode: 'guardian_binding',
          privateConversation: 'must_not_reach_the_page',
        }],
        auditRef: 'learning-access-audit:81',
      },
    }
  })

  assert.deepEqual(await adapter.listBoundLearners(), {
    learners: [{
      learnerRef: 'student:8',
      displayName: '小林',
      accessMode: 'guardian_binding',
    }],
    auditRef: 'learning-access-audit:81',
  })
  assert.deepEqual(paths, ['/parent/learning-children'])
})

test('共享账号家长端只呈现本人摘要，独立家长仍可选择多个已绑定孩子', () => {
  assert.deepEqual(describeBoundLearnerPresentation([{
    learnerRef: 'student:8',
    displayName: '小林',
    accessMode: 'shared_self',
  }]), {
    kind: 'shared_self',
    canSelectLearner: false,
    learnerRef: 'student:8',
  })

  assert.deepEqual(describeBoundLearnerPresentation([
    { learnerRef: 'student:8', displayName: '小林', accessMode: 'guardian_binding' },
    { learnerRef: 'student:9', displayName: '小周', accessMode: 'guardian_binding' },
  ]), {
    kind: 'guardian_binding',
    canSelectLearner: true,
    learnerRef: null,
  })
})

test('家长绑定孩子资源忽略较旧的名单响应', async () => {
  const runs = []
  const resource = createBoundLearningLearnerListResource(
    () => new Promise(resolve => runs.push(resolve)),
  )

  resource.refresh()
  resource.refresh()
  runs[1]({
    learners: [{
      learnerRef: 'student:8',
      displayName: '小林',
      accessMode: 'guardian_binding',
    }],
    auditRef: 'learning-access-audit:82',
  })
  await Promise.resolve()
  runs[0]({
    learners: [{
      learnerRef: 'student:9',
      displayName: '已解绑孩子',
      accessMode: 'guardian_binding',
    }],
    auditRef: 'learning-access-audit:83',
  })
  await Promise.resolve()

  assert.deepEqual(resource.state.value, {
    status: 'loaded',
    result: {
      learners: [{
        learnerRef: 'student:8',
        displayName: '小林',
        accessMode: 'guardian_binding',
      }],
      auditRef: 'learning-access-audit:82',
    },
  })
})

test('会话失效后，家长孩子清单和画像的旧异步响应不得回填', async () => {
  const learnerRuns = []
  const insightRuns = []
  const learners = createBoundLearningLearnerListResource(
    () => new Promise(resolve => learnerRuns.push(resolve)),
  )
  const insight = createLearningInsightPageResource(
    () => new Promise(resolve => insightRuns.push(resolve)),
  )

  learners.refresh()
  insight.refresh()
  invalidateSessionEpoch()

  learnerRuns[0]({
    learners: [{ learnerRef: 'student:8', displayName: '旧会话', accessMode: 'shared_self' }],
    auditRef: 'learning-access-audit:old',
  })
  insightRuns[0]({
    learnerRef: 'student:8',
    status: 'observed',
    freshness: 'current',
    knowledgePoints: [{ stage: 'stable_mastery' }],
  })
  await Promise.resolve()

  assert.deepEqual(learners.state.value, { status: 'loading' })
  assert.deepEqual(insight.state.value, { status: 'loading' })
})

test('会话切换或失效后，家长提醒与孩子回复的旧响应不得回填', async () => {
  const runs = []
  const reminders = createParentReminderListResource(
    () => new Promise((resolve, reject) => runs.push({ resolve, reject })),
  )

  reminders.refresh()
  beginSessionTransition()
  runs[0].resolve({ reminders: [{ supportRef: 'support:old', taskTitle: '旧任务', reply: '旧回复' }] })
  await Promise.resolve()

  assert.deepEqual(reminders.state.value, { status: 'loading' })

  reminders.refresh()
  invalidateSessionEpoch()
  runs[1].reject(new Error('old role failure'))
  await Promise.resolve()

  assert.deepEqual(reminders.state.value, { status: 'loading' })
})

test('画像摘要转换异常也收敛为局部失败', async () => {
  const resource = createLearningInsightPageResource(async () => ({
    learnerRef: 'student:8',
    status: 'observed',
    freshness: 'current',
    knowledgePoints: null,
  }))

  resource.refresh()
  await Promise.resolve()
  await Promise.resolve()

  assert.deepEqual(resource.state.value, { status: 'failed' })
})

test('教师授权清单丢弃较旧响应', async () => {
  const runs = []
  const resource = createAuthorizedLearningLearnerListResource(
    () => new Promise((resolve, reject) => runs.push({ resolve, reject })),
  )

  resource.refresh()
  resource.refresh()
  runs[1].reject(new Error('latest request failed'))
  await Promise.resolve()
  runs[0].resolve({
    learners: [{
      learnerRef: 'student:8',
      displayName: '已撤销学生',
      assignments: [{ classRef: 'class:5', className: '五年级一班' }],
    }],
    auditRef: 'learning-access-audit:51',
  })
  await Promise.resolve()

  assert.deepEqual(resource.state.value, { status: 'failed' })
})

test('教师工作清单 Adapter 只读取指定班级的聚合投影并丢弃私密字段', async () => {
  const paths = []
  const adapter = createLearningInsightHttpAdapter(async path => {
    paths.push(path)
    return {
      data: {
        view: 'teacher_worklist',
        scope: 'instructor_summary',
        classRef: 'class:5',
        className: '五年级一班',
        accessAuditRef: 'learning-access-audit:51',
        learners: [{
          learnerRef: 'student:8',
          displayName: '小林',
          attention: 'needs_reinforcement',
          freshness: 'current',
          asOf: '2026-08-25T03:00:00.000Z',
          stages: {
            needsReinforcement: 2,
            awaitingTeachback: 0,
            initialMastery: 1,
            stableMastery: 0,
          },
          evidenceRefs: ['must_not_reach_the_page'],
        }],
      },
    }
  })

  const worklist = await adapter.readTeacherWorklist(5)

  assert.deepEqual(paths, ['/teacher/classes/5/learning-worklist'])
  assert.deepEqual(worklist, {
    classRef: 'class:5',
    className: '五年级一班',
    learners: [{
      learnerRef: 'student:8',
      displayName: '小林',
      attention: 'needs_reinforcement',
      freshness: 'current',
      asOf: '2026-08-25T03:00:00.000Z',
      stages: {
        needsReinforcement: 2,
        awaitingTeachback: 0,
        initialMastery: 1,
        stableMastery: 0,
      },
    }],
  })
})

test('教师工作清单资源忽略较旧的班级响应', async () => {
  const runs = []
  const resource = createTeacherWorklistResource(
    () => new Promise(resolve => runs.push(resolve)),
  )

  resource.refresh()
  resource.refresh()
  runs[1]({ classRef: 'class:5', className: '新班级', learners: [] })
  await Promise.resolve()
  runs[0]({ classRef: 'class:5', className: '旧班级', learners: [] })
  await Promise.resolve()

  assert.deepEqual(resource.state.value, {
    status: 'loaded',
    result: { classRef: 'class:5', className: '新班级', learners: [] },
  })
})

test('画像 HTTP Adapter 拒绝畸形投影和授权清单', async () => {
  const malformedProjection = createLearningInsightHttpAdapter(async () => ({
    data: {
      learnerRef: 'student:8',
      status: 'observed',
      freshness: 'current',
      knowledgePoints: null,
    },
  }))
  await assert.rejects(
    () => malformedProjection.read({ role: 'teacher', learnerId: 8 }),
    /learning_insight_invalid_response/,
  )

  const malformedRoster = createLearningInsightHttpAdapter(async () => ({
    data: { learners: null, auditRef: 'learning-access-audit:51' },
  }))
  await assert.rejects(
    () => malformedRoster.listAuthorizedLearners(),
    /learning_insight_invalid_response/,
  )

  const malformedClassList = createLearningInsightHttpAdapter(async () => ({
    data: { classes: [{ classRef: 'class:5', displayName: '五年级一班', learnerCount: 1, accessScope: { role: 'assistant', coverage: 'class_summary' } }], auditRef: 'learning-access-audit:53' },
  }))
  await assert.rejects(
    () => malformedClassList.listAuthorizedClasses(),
    /learning_insight_invalid_response/,
  )

  const classesWithAllowedScope = createLearningInsightHttpAdapter(async () => ({
    data: { classes: [{ classRef: 'class:5', displayName: '五年级一班', learnerCount: 1, accessScope: { role: 'head_teacher', coverage: 'class_summary' } }], auditRef: 'learning-access-audit:54' },
  }))
  assert.deepEqual(await classesWithAllowedScope.listAuthorizedClasses(), {
    classes: [{ classRef: 'class:5', displayName: '五年级一班', learnerCount: 1, accessScope: { role: 'head_teacher', coverage: 'class_summary' } }],
    auditRef: 'learning-access-audit:54',
  })

  const malformedBoundLearner = createLearningInsightHttpAdapter(async () => ({
    data: {
      learners: [{ learnerRef: 'student:8', displayName: '小林', accessMode: 'unverified' }],
      auditRef: 'learning-access-audit:52',
    },
  }))
  await assert.rejects(
    () => malformedBoundLearner.listBoundLearners(),
    /learning_insight_invalid_response/,
  )
})

test('学生成长档案只通过共享画像 Module 表达掌握阶段', () => {
  const source = readFileSync(
    new URL('../src/views/student/Report.vue', import.meta.url),
    'utf8',
  )

  assert.match(source, /<LearningInsightCard :state="insightState" \/>/)
  assert.match(source, /createLearningInsightPageResource\(\(\) => learningInsightHttpAdapter\.read\(\{ role: 'student' \}\)\)/)
  assert.match(source, /loadReportWithInsight\(async \(\) =>/)
  assert.doesNotMatch(source, /\babilityChanges\b/)
  assert.equal(source.match(/learningInsightHttpAdapter\.read/g)?.length, 1)
})

test('教师学情页通过工作清单 Module 呈现班级优先级，而不在页面推断学习状态', () => {
  const source = readFileSync(
    new URL('../src/views/teacher/Analytics.vue', import.meta.url),
    'utf8',
  )

  assert.match(source, /createTeacherWorklistResource/)
  assert.match(source, /learningInsightHttpAdapter\.readTeacherWorklist/)
  assert.match(source, /createTeacherWorkspaceContextResource/)
  assert.match(source, /rosterKeyword/)
  assert.match(source, /studentId: String\(learnerId\)/)
  assert.doesNotMatch(source, /createAuthorizedLearningLearnerListResource|createAuthorizedTeachingClassListResource|assignments|classRoster/)
  assert.doesNotMatch(source, /knowledgePoints\.filter/)
})

test('教师工作台把当前授权班级作为只读名册与学情入口', () => {
  const source = readFileSync(
    new URL('../src/views/teacher/Dashboard.vue', import.meta.url),
    'utf8',
  )

  assert.match(source, /class="card current-class-card"/)
  assert.match(source, /currentClassLearnerCount/)
  assert.match(source, /assignment\.classRef === `class:\$\{current\.id\}`/)
  assert.match(source, /查看班级学情/)
  assert.match(source, /`\/teacher\/analytics\?classId=\$\{c\.id\}`/)
})

test('教师工作台只展示班级教学复盘的安全聚合计数和已结束周期', () => {
  const source = readFileSync(
    new URL('../src/views/teacher/Dashboard.vue', import.meta.url),
    'utf8',
  )

  assert.match(source, /class="card teaching-review-card"/)
  assert.match(source, /completedSevenDayPeriod/)
  assert.match(source, /\/teacher\/classes\/\$\{current\.id\}\/teaching-review/)
  assert.match(source, /const response = await request\.post\(`\/teacher\/classes\/\$\{current\.id\}\/teaching-review`, reviewPeriod\.value\)/)
  assert.match(source, /isRecord\(response\) \? response\.data : undefined/)
  assert.match(source, /coveredLearnerCount/)
  assert.match(source, /insufficientDataCount/)
  assert.match(source, /activityCount/)
  assert.doesNotMatch(source, /teachingReviewState\.result\.(?:displayName|learnerRef|learner|student)/)
})

test('教师工作台用已授权班级工作清单提供只读备课概览', () => {
  const source = readFileSync(
    new URL('../src/views/teacher/Dashboard.vue', import.meta.url),
    'utf8',
  )

  assert.match(source, /当前班级备课工作区/)
  assert.match(source, /v-if="worklistLoaded" class="preparation-summary"/)
  assert.match(source, /attentionCounts\.reinforcement/)
  assert.match(source, /attentionCounts\.teachback/)
  assert.match(source, /stageTotals\.stableMastery/)
  assert.match(source, /查看班级学情与备课概览/)
  assert.doesNotMatch(source, /\/courses-admin/)
  assert.doesNotMatch(source, /assignable-learning-scopes/)
  assert.doesNotMatch(source, /learning-tasks\/worklist/)
})

test('家长学习报告只通过授权孩子清单和共享画像 Module 展示学习状态', () => {
  const source = readFileSync(
    new URL('../src/views/parent/Report.vue', import.meta.url),
    'utf8',
  )

  assert.match(source, /createBoundLearningLearnerListResource/)
  assert.match(source, /learningInsightHttpAdapter\.listBoundLearners/)
  assert.match(source, /learningInsightHttpAdapter\.read\(\{ role: 'parent', learnerId:/)
  assert.match(source, /<LearningInsightCard[^>]+:state="insightState"/)
  assert.doesNotMatch(source, /knowledgePoints\.filter/)
})

test('家长 Dashboard 和 Report 按 accessMode 隐藏共享账号的孩子选择语义', () => {
  const report = readFileSync(new URL('../src/views/parent/Report.vue', import.meta.url), 'utf8')
  const dashboard = readFileSync(new URL('../src/views/parent/Dashboard.vue', import.meta.url), 'utf8')

  assert.match(report, /describeBoundLearnerPresentation/)
  assert.match(report, /presentation\?\.canSelectLearner/)
  assert.match(dashboard, /describeBoundLearnerPresentation/)
  assert.match(dashboard, /presentation\.canSelectLearner/)
})

test('学生成长档案只保留路由对外的单一页面 Module', () => {
  const routerSource = readFileSync(
    new URL('../src/router/index.ts', import.meta.url),
    'utf8',
  )
  const reportPages = readdirSync(
    new URL('../src/views/student/', import.meta.url),
    { recursive: true },
  ).filter(path => String(path).endsWith('Report.vue'))

  assert.deepEqual(reportPages, ['Report.vue'])
  assert.equal(routerSource.match(/name:\s*['"]StudentReport['"]/g)?.length, 1)
  assert.equal(
    routerSource.match(/import\(\s*['"]@\/views\/student\/Report\.vue['"]\s*\)/g)?.length,
    1,
  )
})

test('正式学生成长档案不依赖报告 Mock Module', () => {
  const sourceRoot = new URL('../src/', import.meta.url)
  const sourceFiles = readdirSync(sourceRoot, { recursive: true }).map(path => String(path))
  const productionSourceFiles = sourceFiles.filter(path => /\.(?:[cm]?[jt]sx?|vue)$/.test(path))

  for (const path of productionSourceFiles) {
    const source = readFileSync(new URL(path, sourceRoot), 'utf8')
    assert.doesNotMatch(source, /reportMock/, `${path} 不得依赖报告 Mock Module`)
  }
  assert.equal(
    sourceFiles.some(path => path.split(/[\\/]/).at(-1) === 'reportMock.ts'),
    false,
  )
})
