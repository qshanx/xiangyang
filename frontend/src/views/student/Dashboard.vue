<template>
<div class="student-dashboard" v-loading="loading">
  <div v-if="error" class="error-state">
    <p>{{ error }}</p>
    <el-button type="primary" @click="loadDashboard">重新加载</el-button>
  </div>

  <template v-else-if="data">
    <!-- ═══ 晨光田野 HERO：问候 + 学习指数（对齐 style-meadow 原型） ═══ -->
    <div class="hero">
      <div class="hero-sun"></div>
      <div class="hero-field"></div>
      <div class="hero-text">
        <p class="hero-date">{{ todayText }}</p>
        <h2 class="greeting">{{ data.profile.name }}，<em>向阳而生</em>。</h2>
        <p class="greeting-sub">
          {{ data.profile.greeting }} · {{ data.profile.gradeName || '未设置年级' }} · {{ data.profile.learningGoal || '今天先完成一个学习闭环，把它变成你的新掌握点。' }}
        </p>
        <div class="hero-cta">
          <button type="button" class="hero-btn-primary" :disabled="heroPrimaryDisabled" @click="startHeroAction">{{ heroPrimaryLabel }}</button>
          <router-link to="/student/learn" class="hero-btn-ghost">去自主学习</router-link>
        </div>
      </div>

    </div>

    <!-- ═══ 今日学习（LearningPlan 唯一入口：一个主行动 + 次行动列表） ═══ -->
    <div class="section-header">
      <h3 class="section-title">今日学习</h3>
      <span class="section-note">系统按优先级为你排好的今天</span>
    </div>
    <div v-if="todayPlanState.status === 'loading'" class="empty-section">
      <p class="empty-text">今日学习加载中…</p>
    </div>
    <div v-else-if="todayPlanState.status === 'failed'" class="empty-section">
      <p class="empty-text">今日学习暂时没有加载出来</p>
      <button type="button" class="empty-btn" @click="refreshTodayPlan">重试</button>
    </div>
    <template v-else-if="todayPlan && todayPlan.mainItem">
      <div
        class="plan-main-card"
        :class="{ 'plan-retest-card': todayPlan.mainItem.sourceType === 'spaced_retest', 'plan-teacher-task-card': todayPlan.mainItem.sourceType === 'teacher_assignment' }"
      >
        <div class="plan-icon" :class="planItemIconClass(todayPlan.mainItem)">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#fff" stroke-width="2">
            <circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>
          </svg>
        </div>
        <div class="plan-body">
          <div class="plan-title">
            <span v-if="todayPlan.mainItem.sourceType === 'spaced_retest'" class="tag tag-blue">间隔复测</span>
            <span v-else-if="todayPlan.mainItem.sourceType === 'teacher_assignment'" class="tag tag-sun">老师任务</span>
            {{ todayPlan.mainItem.title }}
          </div>
          <div class="plan-meta">
            {{ todayPlan.mainItem.priorityReason }}
            <template v-if="todayPlan.mainItem.description"> · {{ todayPlan.mainItem.description }}</template>
          </div>
          <p v-if="todayPlan.mainItem.sourceType === 'teacher_assignment'" class="plan-task-flow">复习方法 → 完成题卡 → 说明思路</p>
        </div>
        <button type="button" class="plan-btn plan-btn-primary" :disabled="startingItemRef !== null" @click="startPlanItem(todayPlan.mainItem)">
          {{ startingItemRef === todayPlan.mainItem.itemRef ? '提交中…' : (todayPlan.mainItem.sourceType === 'teacher_assignment' ? '进入任务' : (todayPlan.mainItem.taskRef ? '进入学习' : '开始今日学习')) }}
        </button>
      </div>
      <div v-if="todayPlan.optionalItems.length > 0" class="plan-cards">
        <div
          :class="['plan-card', { 'plan-retest-card': item.sourceType === 'spaced_retest', 'plan-teacher-task-card': item.sourceType === 'teacher_assignment' }]"
          v-for="item in todayPlan.optionalItems"
          :key="item.itemRef"
        >
          <div class="plan-icon" :class="planItemIconClass(item)">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#fff" stroke-width="2">
              <circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>
            </svg>
          </div>
          <div class="plan-body">
            <div class="plan-title">
              <span v-if="item.sourceType === 'spaced_retest'" class="tag tag-blue">间隔复测</span>
              <span v-else-if="item.sourceType === 'teacher_assignment'" class="tag tag-sun">老师任务</span>
              {{ item.title }}
            </div>
          <div class="plan-meta">{{ item.priorityReason }}</div>
          <p v-if="item.sourceType === 'teacher_assignment'" class="plan-task-flow">复习方法 → 完成题卡 → 说明思路</p>
          </div>
          <button type="button" class="plan-btn plan-btn-primary" :disabled="startingItemRef !== null" @click="startPlanItem(item)">
            {{ startingItemRef === item.itemRef ? '提交中…' : (item.sourceType === 'teacher_assignment' ? '进入任务' : (item.taskRef ? '进入学习' : '开始这项学习')) }}
          </button>
          <button v-if="item.sourceType !== 'student_choice'" class="plan-choice-btn" @click.stop="choosePlanItem(item)">自主选择</button>
        </div>
      </div>
    </template>
    <div v-else class="empty-section">
      <p class="empty-text">今天还没有学习安排，去课程里看看吧</p>
      <router-link to="/student/courses" class="empty-btn">浏览课程</router-link>
    </div>

    <section v-if="vocabularyToday" class="vocabulary-today-card" :class="{ recommended: vocabularyToday.isRecommendedNow }" aria-label="今日词汇学习">
      <div><span class="tag tag-blue">词汇学习</span><h4>{{ vocabularyToday.isRecommendedNow ? '现在是你通常更容易完成词汇学习的时段' : '背教材单词，复习优先' }}</h4><p>{{ vocabularyToday.timing?.status === 'ready' ? `你的记录显示 ${vocabularyToday.timing.recommendedWindow} 通常更容易完成词汇学习；也可以随时开始。` : '默认从当前课时顺序学习 5 个新词，到期复习优先。' }}</p></div>
      <button class="plan-btn plan-btn-primary" type="button" @click="router.push('/student/ai-teacher/vocabulary')">开始背单词</button>
    </section>

    <section v-if="todayPlan?.coachAction" class="coach-action-card" aria-label="行动与追踪">
      <div class="coach-action-copy">
        <span class="tag tag-sun">行动与追踪</span>
        <h4>{{ todayPlan.coachAction.title }}</h4>
        <p>{{ todayPlan.coachAction.description }}</p>
        <p class="coach-action-date">计划开始：{{ todayPlan.coachAction.scheduledForLocalDate }}</p>
        <p v-if="todayPlan.coachAction.reminder" class="coach-action-reminder" role="status">{{ todayPlan.coachAction.reminder }}</p>
      </div>
      <button
        type="button"
        class="plan-btn plan-btn-primary"
        :disabled="completingCoachActionRef !== null"
        @click="completeCoachAction(todayPlan.coachAction.actionRef)"
      >{{ completingCoachActionRef === todayPlan.coachAction.actionRef ? '记录中…' : '我已执行' }}</button>
    </section>

    <template v-if="teachbackCount > 0">
      <div class="section-header">
        <h3 class="section-title">巩固与复测</h3>
        <span class="section-note">间隔复测已在今日学习中标识 · 讲出来才算真的学会</span>
      </div>
      <article class="teachback-card">
        <div class="task-dot teachback-dot">🗣️</div>
        <div class="teachback-body">
          <div class="plan-title"><span class="tag tag-sun">讲一讲</span>有 {{ teachbackCount }} 个知识点，试着讲讲你的理解</div>
          <p>用自己的话，把解题思路讲给 AI 学习教练听。</p>
        </div>
        <button class="plan-btn plan-btn-primary" type="button" @click="router.push('/student/ai-teacher')">讲讲我的思路</button>
      </article>
    </template>

    <div class="section-header"><h3 class="section-title">学习概况</h3></div>
    <p v-if="!hasLearningIndex" class="score-empty" role="status">学习活跃度待生成 · 完成练习后查看</p>
      <div v-if="hasLearningIndex" class="score-card">
        <div class="score-ring" :style="{ background: `conic-gradient(var(--color-secondary) 0 ${ringPct}%, var(--color-bg-secondary) ${ringPct}% 100%)` }">
          <i>{{ data.summary.learningIndex }}</i>
        </div>
        <div class="score-info">
          <span class="score-label">学习活跃度</span>
          <h4>{{ data.summary.learningIndexText }}</h4>
          <p>累计练习 <b>{{ data.summary.totalPracticeQuestions }}</b> 题<br>正确率 {{ data.summary.accuracy }}%</p>
        </div>
      </div>

    <!-- ═══ 四个统计卡片：标签 + 大数字 + 渐变进度条 ═══ -->
    <div class="stats-row">
      <router-link to="/student/study-records" class="stat-card">
        <div class="stat-k">本周学习</div>
        <div class="stat-v">{{ weekStudyHours }}<small>h</small></div>
        <div class="stat-bar"><i :style="{ width: barPcts.week + '%', background: 'linear-gradient(90deg,#FFB400,#FF7A00)' }"></i></div>
      </router-link>
      <router-link to="/student/study-records?tab=practice" class="stat-card">
        <div class="stat-k">累计练习</div>
        <div class="stat-v">{{ data.summary.totalPracticeQuestions }}<small>题</small></div>
        <div class="stat-bar"><i :style="{ width: barPcts.practice + '%', background: 'linear-gradient(90deg,#1E9BE0,#1778C7)' }"></i></div>
      </router-link>
      <router-link to="/student/study-analysis" class="stat-card">
        <div class="stat-k">正确率</div>
        <div class="stat-v">{{ data.summary.accuracy }}<small>%</small></div>
        <div class="stat-bar"><i :style="{ width: barPcts.accuracy + '%', background: 'linear-gradient(90deg,#8CC63F,#5E9A0E)' }"></i></div>
      </router-link>
      <router-link to="/student/study-records?tab=calendar" class="stat-card">
        <div class="stat-k">连续学习</div>
        <div class="stat-v">{{ data.summary.streakDays }}<small>天</small></div>
        <div class="stat-bar"><i :style="{ width: barPcts.streak + '%', background: 'linear-gradient(90deg,#8CC63F,#7CB518)' }"></i></div>
      </router-link>
    </div>

    <StudentFamilyAgreements />

    <!-- ═══ 快捷入口 ═══ -->
    <div class="section-header"><h3 class="section-title">快捷入口</h3></div>
    <div class="quick-grid">
      <router-link to="/student/courses" class="quick-card">
        <span class="quick-icon quick-icon-course"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 19.5A2.5 2.5 0 016.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z"/></svg></span>
        <span class="quick-label">我的课程</span>
        <span class="quick-badge">{{ data.quickEntries.courses.count > 0 ? data.quickEntries.courses.count + '门' : data.quickEntries.courses.badge }}</span>
      </router-link>
      <router-link to="/student/learn" class="quick-card">
        <span class="quick-icon quick-icon-practice"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/></svg></span>
        <span class="quick-label">自主学习</span>
        <span class="quick-badge">{{ data.quickEntries.practice.badge }}</span>
      </router-link>
      <router-link to="/student/ai-teacher" class="quick-card">
        <span class="quick-icon quick-icon-ai"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 2a4 4 0 014 4c0 2-2 3-2 3H8s-2-1-2-3a4 4 0 016-4z"/><ellipse cx="12" cy="14" rx="6" ry="3"/><circle cx="12" cy="17" r="4"/></svg></span>
        <span class="quick-label">AI 学习教练</span>
        <span class="quick-badge">{{ data.quickEntries.teacherChat.count > 0 ? data.quickEntries.teacherChat.badge : '随时提问' }}</span>
      </router-link>
      <router-link to="/student/wrong-book" class="quick-card">
        <span class="quick-icon quick-icon-wrong"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="9" y1="15" x2="15" y2="15"/></svg></span>
        <span class="quick-label">错题本</span>
        <span class="quick-badge quick-badge-warn">{{ data.quickEntries.wrongBook.count > 0 ? data.quickEntries.wrongBook.badge : '暂无错题' }}</span>
      </router-link>
      <router-link to="/student/report" class="quick-card">
        <span class="quick-icon quick-icon-report"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 20V10"/><path d="M18 20V5"/><path d="M6 20v-4"/></svg></span>
        <span class="quick-label">成长档案</span>
        <span class="quick-badge quick-badge-green">查看数据</span>
      </router-link>
      <router-link to="/student/profile" class="quick-card">
        <span class="quick-icon quick-icon-profile"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-4.4 3.6-8 8-8s8 3.6 8 8"/></svg></span>
        <span class="quick-label">个人中心</span>
        <span class="quick-badge">{{ data.quickEntries.profile.completionRate < 100 ? '资料' + data.quickEntries.profile.completionRate + '%' : '资料已完善' }}</span>
      </router-link>
    </div>

    <!-- ═══ 底部两栏：最近课程 + 授权学习画像 ═══ -->
    <div class="bottom-row">
      <div class="bottom-col">
        <div class="section-header"><h3 class="section-title">最近课程</h3><router-link to="/student/courses" class="section-more">更多 →</router-link></div>
        <div v-if="data.recentCourses.length > 0" class="recent-courses">
          <router-link class="recent-course" v-for="c in data.recentCourses" :key="c.courseId" :to="'/student/courses/' + c.courseId">
            <div class="course-color-bar" :style="{ background: subjectColor(c.subject) }"></div>
            <div class="course-body">
              <div class="course-name">{{ c.name }}</div>
              <div class="course-chapter">{{ c.completedLessons }}/{{ c.totalLessons }} 课</div>
              <div class="course-bar">
                <div class="progress-bar"><div class="progress-fill" :style="{ width: c.progress+'%', background: subjectColor(c.subject) }"></div></div>
                <span class="progress-text">{{ c.progress }}%</span>
              </div>
            </div>
            <span class="course-btn" :style="{ color: subjectColor(c.subject), borderColor: subjectColor(c.subject) }">继续</span>
          </router-link>
        </div>
        <div v-else class="empty-section">
          <p class="empty-text">暂无最近课程</p>
          <router-link to="/student/courses" class="empty-btn">浏览课程</router-link>
        </div>
      </div>
      <div class="bottom-col">
        <LearningInsightCard :state="insightState" />
      </div>
    </div>
  </template>
</div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { subjectColor } from '@/config/subjectColors'
import { getStudentDashboard, vocabularyApi } from '@/api/student'
import { learningInsightHttpAdapter } from '@/api/learning-insight'
import { learningPlanHttpAdapter, newIdempotencyKey } from '@/api/learning-plan'
import { learningCoachActionHttpAdapter } from '@/api/learning-coach-action'
import { createLearningInsightPageResource } from '@/modules/learning-insight'
import {
  createTodayPlanResource,
  type TodayPlanItem,
} from '@/modules/learning-plan'
import { ElMessage } from 'element-plus'
import LearningInsightCard from '@/components/LearningInsightCard.vue'
import StudentFamilyAgreements from '@/components/StudentFamilyAgreements.vue'

const router = useRouter()
const loading = ref(true)
const error = ref('')
const data = ref<any>(null)
const vocabularyToday = ref<any>(null)
const startingItemRef = ref<string | null>(null)
const completingCoachActionRef = ref<string | null>(null)
const {
  state: insightState,
  load: loadDashboardWithInsight,
} = createLearningInsightPageResource(() => learningInsightHttpAdapter.read({ role: 'student' }))
const {
  state: todayPlanState,
  refresh: refreshTodayPlan,
} = createTodayPlanResource(() => learningPlanHttpAdapter.readTodayPlan())

const todayPlan = computed(() => (
  todayPlanState.value.status === 'loaded' ? todayPlanState.value.plan : null
))
const heroPrimaryDisabled = computed(() => todayPlanState.value.status === 'loading' || startingItemRef.value !== null)
const heroPrimaryLabel = computed(() => {
  if (todayPlanState.value.status === 'loading') return '正在加载今日学习…'
  if (todayPlanState.value.status === 'failed') return '重试加载今日学习'
  if (!todayPlan.value?.mainItem) return '去自主学习'
  if (startingItemRef.value) return '进入学习中…'
  return todayPlan.value.mainItem.action.kind === 'commit_plan_item' ? '开始今日学习' : '继续今日学习'
})

/** 费曼阐述入口只读统一 LearningInsight，不写任务状态。 */
const teachbackCount = computed(() => {
  const state = insightState.value
  if (state.status !== 'loaded') return 0
  return state.summary.groups.find(group => group.stage === 'awaiting_teachback')?.count ?? 0
})

function planItemIconClass(item: TodayPlanItem) {
  if (item.sourceType === 'course_next_lesson') return 'plan-icon-course'
  if (item.sourceType === 'teacher_assignment') return 'plan-icon-practice'
  return 'plan-icon-review'
}

function startHeroAction() {
  if (todayPlanState.value.status === 'failed') {
    refreshTodayPlan()
    return
  }
  if (todayPlan.value?.mainItem) {
    void startPlanItem(todayPlan.value.mainItem)
    return
  }
  if (todayPlanState.value.status === 'loaded') void router.push('/student/learn')
}

async function loadDashboard() {
  loading.value = true
  error.value = ''
  try {
    data.value = await loadDashboardWithInsight(async () => {
      const response = await getStudentDashboard()
      return response.data ?? response
    })
  } catch (e: any) {
    if (e?.response?.status === 401) return
    error.value = '加载学习数据失败'
    ElMessage.error('加载学习数据失败')
  }
  loading.value = false
  try { const response = await vocabularyApi.timing(); vocabularyToday.value = response.data ?? response } catch { vocabularyToday.value = { timing: { status: 'collecting' }, isRecommendedNow: false } }
}

/** 计划项只携带领域 target；本页面把 target 映射到已存在的学生流程。 */
async function startPlanItem(item: TodayPlanItem) {
  if (startingItemRef.value) return
  startingItemRef.value = item.itemRef
  try {
    if (item.action.kind === 'enter_task') {
      enterPlanTarget(item.action.target, item.taskRef)
      return
    }
    if (item.action.kind !== 'commit_plan_item' || item.taskRef) {
      throw new Error('today_plan_unknown_action')
    }
    const committed = await learningPlanHttpAdapter.commitPlanItem(
      item.itemRef,
      newIdempotencyKey('plan-item-commit'),
    )
    enterPlanTarget(item.action.target, committed.taskRef)
  } catch (cause: any) {
    ElMessage.error(cause?.response?.data?.message || '提交学习计划失败，请稍后重试')
  } finally {
    startingItemRef.value = null
  }
}

async function choosePlanItem(item: TodayPlanItem) {
  if (startingItemRef.value) return
  startingItemRef.value = item.itemRef
  try {
    await learningPlanHttpAdapter.selectPlanCandidate(item.candidateKey, newIdempotencyKey('student-choice'))
    await refreshTodayPlan()
  } catch (cause: any) {
    ElMessage.error(cause?.response?.data?.message || '自主选择暂时没有保存，请重试')
  } finally { startingItemRef.value = null }
}

async function completeCoachAction(actionRef: string) {
  if (completingCoachActionRef.value) return
  completingCoachActionRef.value = actionRef
  try {
    await learningCoachActionHttpAdapter.completeAction(actionRef, newIdempotencyKey('coach-action-complete'))
    await refreshTodayPlan()
  } catch (cause: any) {
    ElMessage.error(cause?.response?.data?.message || '行动完成状态暂时没有保存，请重试')
  } finally {
    completingCoachActionRef.value = null
  }
}

function enterPlanTarget(target: TodayPlanItem['action']['target'], planTaskRef?: string) {
  if (target.kind === 'teacher_task') {
    router.push({ path: '/student/ai-teacher', query: { taskRef: target.taskRef } })
    return
  }
  if (target.kind === 'spaced_retest') {
    router.push({ path: '/student/ai-teacher', query: { taskRef: target.taskRef } })
    return
  }
  if (target.kind === 'reinforcement_practice') {
    if (!planTaskRef) throw new Error('reinforcement_plan_task_missing')
    router.push({ path: `/student/answer-workspace/targeted_practice/${planTaskRef}` })
    return
  }
  if (target.kind === 'course_lesson') {
    const lessonId = target.lessonRef.replace(/^lesson:/, '')
    router.push({
      path: `/student/lesson/${lessonId}`,
      ...(planTaskRef ? { query: { planTaskRef } } : {}),
    })
    return
  }
  throw new Error('today_plan_unknown_target')
}

/** 今日日期文案：8月26日 · 星期三 · 上午好 */
const todayText = computed(() => {
  const now = new Date()
  const week = ['日', '一', '二', '三', '四', '五', '六'][now.getDay()]
  const h = now.getHours()
  const period = h < 6 ? '凌晨好' : h < 12 ? '上午好' : h < 14 ? '中午好' : h < 18 ? '下午好' : '晚上好'
  return `${now.getMonth() + 1}月${now.getDate()}日 · 星期${week} · ${period}`
})

// 只消费服务端练习事实，不把无记录时的兼容默认分数呈现为评价。
const hasLearningIndex = computed(() => {
  const summary = data.value?.summary
  return Number.isFinite(summary?.totalPracticeQuestions) && summary.totalPracticeQuestions > 0
    && Number.isFinite(summary?.learningIndex)
})

/** 学习指数圆环百分比（0-100） */
const ringPct = computed(() => Math.min(Math.max(data.value?.summary?.learningIndex ?? 0, 0), 100))

/** 本周学习小时数 */
const weekStudyHours = computed(() => ((data.value?.summary?.weekStudyMinutes ?? 0) / 60).toFixed(1))

/** 四条渐变进度条的宽度（装饰性进度，按合理上限截断） */
const barPcts = computed(() => {
  const s = data.value?.summary ?? {}
  return {
    week: Math.min(((s.weekStudyMinutes ?? 0) / 600) * 100, 100),
    practice: Math.min(((s.totalPracticeQuestions ?? 0) / 650) * 100, 100),
    accuracy: Math.min(s.accuracy ?? 0, 100),
    streak: Math.min(((s.streakDays ?? 0) / 30) * 100, 100),
  }
})

onMounted(() => { loadDashboard(); refreshTodayPlan() })
</script>

<style scoped>
.student-dashboard { max-width: 1200px; min-width: 0; }

/* ═══ 晨光田野 HERO（对齐 style-meadow 原型 .hero） ═══ */
.hero { position: relative; display: flex; justify-content: space-between; align-items: center; gap: 24px; margin-bottom: 20px; padding: 24px 28px; border-radius: 22px; border: 1px solid var(--color-border); background: linear-gradient(160deg, #FFF6E0 0%, #F0F9DF 45%, #DDF0C2 100%); overflow: hidden; flex-wrap: wrap; }
.hero-sun { position: absolute; top: -60px; right: 230px; width: 190px; height: 190px; border-radius: 50%; background: radial-gradient(circle at 40% 35%, #FFD76E, #FFB400 55%, #FF8A00); opacity: .32; pointer-events: none; }
.hero-field { position: absolute; left: 0; right: 0; bottom: 0; height: 74px; background: radial-gradient(60% 130% at 30% 130%, rgba(124,181,24,.35), transparent 70%), radial-gradient(55% 120% at 75% 130%, rgba(140,198,63,.4), transparent 70%); pointer-events: none; }
.hero-text { position: relative; z-index: 1; flex: 1; min-width: 0; }
.hero-date { font-size: 13px; letter-spacing: .04em; color: var(--color-text-secondary); font-weight: 700; margin: 0; }
.greeting { font-size: var(--font-size-3xl); font-weight: var(--font-weight-bold); color: var(--color-brand-ink); margin: 8px 0; line-height: 1.25; }
.greeting em { font-style: normal; color: var(--color-secondary-dark); }
.greeting-sub { font-size: 14px; color: var(--color-text-regular); line-height: 1.9; max-width: 680px; margin: 0; }
.hero-cta { display: flex; gap: 12px; margin-top: 16px; }
.hero-btn-primary { display: inline-flex; align-items: center; padding: 11px 22px; border: 0; border-radius: 12px; background: linear-gradient(135deg, var(--color-primary-light), var(--color-primary-dark)); color: var(--color-text-on-bright); font: inherit; font-size: 14px; font-weight: 700; text-decoration: none; box-shadow: 0 8px 20px rgba(255,138,0,.3); cursor: pointer; transition: all var(--transition-normal); }
.hero-btn-primary:hover { transform: translateY(-2px); box-shadow: 0 10px 24px rgba(255,138,0,.4); }
.hero-btn-primary:disabled { cursor: wait; opacity: .68; transform: none; box-shadow: none; }
.hero-btn-ghost { display: inline-flex; align-items: center; padding: 11px 22px; border-radius: 12px; border: 1.5px solid var(--color-border); color: var(--color-text-primary); font-size: 14px; font-weight: 700; text-decoration: none; background: #fff; transition: all var(--transition-normal); }
.hero-btn-ghost:hover { border-color: var(--color-secondary); color: var(--color-secondary-dark); }

/* 学习指数卡：锥形渐变圆环（对齐原型 .score-card / .ring） */
.score-card { position: relative; z-index: 1; display: flex; align-items: center; gap: 18px; background: rgba(255,255,255,.92); border: 1px solid var(--color-border); border-radius: 12px; padding: 14px 18px; margin-bottom: 12px; flex-shrink: 0; }
.score-ring { width: 60px; height: 60px; border-radius: 50%; display: grid; place-items: center; flex-shrink: 0; }
.score-ring i { width: 46px; height: 46px; border-radius: 50%; background: #fff; display: grid; place-items: center; font-style: normal; font-size: 23px; font-weight: 800; color: var(--color-secondary-dark); }
.score-label { font-size: 13px; color: var(--color-text-placeholder); }
.score-info h4 { font-size: 15px; margin: 4px 0 6px; color: var(--color-brand-ink); }
.score-info p { font-size: 12px; color: var(--color-text-regular); line-height: 1.7; margin: 0; }
.score-info p b { color: var(--color-secondary-dark); }

/* ═══ 统计卡：标签 + 大数字 + 渐变进度条（对齐原型 .stat） ═══ */
.score-empty { margin: 16px 0 0; color: var(--color-text-secondary); font-size: 13px; }
.stats-row { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-bottom: 8px; }
.stat-card { display: block; min-width: 0; background: var(--color-bg-card); border: 1px solid var(--color-border); border-radius: 12px; padding: 14px 18px; color: inherit; text-decoration: none; cursor: pointer; transition: all var(--transition-normal); }
.stat-card:hover { box-shadow: 0 14px 34px rgba(124,181,24,.14); transform: translateY(-2px); }
.stat-k { font-size: 12px; color: var(--color-text-regular); }
.stat-v { font-size: 26px; font-weight: var(--font-weight-extrabold); margin-top: 8px; font-variant-numeric: tabular-nums; color: var(--color-brand-ink); line-height: 1.15; }
.stat-v small { font-size: 13px; font-weight: 500; color: var(--color-text-placeholder); margin-left: 2px; }
.stat-bar { height: 6px; border-radius: 99px; background: var(--color-bg-secondary); margin-top: 12px; overflow: hidden; }
.stat-bar i { display: block; height: 100%; border-radius: 99px; transition: width var(--transition-normal); }

/* ═══ 小节标题（对齐原型 .sec-title：🌱 前缀 + 深绿标题） ═══ */
.section-header { display: flex; align-items: baseline; gap: 12px; margin: 26px 0 16px; }
.section-title { font-size: var(--font-size-xl); font-weight: var(--font-weight-bold); color: var(--color-brand-ink); margin: 0; display: flex; align-items: center; }
.section-title::before { content: "🌱"; margin-right: 8px; font-size: 15px; }
.section-note { font-size: 13px; color: var(--color-text-placeholder); }
.section-more { margin-left: auto; font-size: 13px; color: var(--color-secondary-dark); text-decoration: none; font-weight: 600; }
.section-more:hover { color: var(--color-secondary); }

.task-dot { width: 38px; height: 38px; border-radius: 12px; display: grid; place-items: center; font-size: 15px; flex-shrink: 0; }
.teachback-dot { background: rgba(255,149,0,.12); }
.tag { display: inline-block; font-size: 11px; padding: 2px 10px; border-radius: 999px; font-weight: 700; margin-right: 4px; }
.tag-blue { background: var(--color-brand-blue-bg); color: var(--color-brand-blue-dark); }
.tag-sun { background: rgba(255,149,0,.12); color: var(--color-primary-dark); }
/* 闭环计划卡：白卡 + 1px 绿描边（原型 .card 语言） */
.plan-main-card { background: var(--color-bg-card); border: 1px solid var(--color-secondary); border-radius: 16px; padding: 22px 26px; display: flex; gap: var(--space-md); align-items: center; transition: all var(--transition-normal); margin-bottom: 16px; box-shadow: 0 10px 26px rgba(124,181,24,.16); }
.plan-main-card:hover { box-shadow: 0 16px 38px rgba(124,181,24,.2); transform: translateY(-2px); }
.plan-main-card .plan-title { font-size: 16px; }
.plan-retest-card { border-color: rgba(30,155,224,.48); }
.plan-teacher-task-card { border-color: rgba(255,149,0,.48); box-shadow: 0 10px 26px rgba(255,149,0,.12); }
.plan-cards { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; }
.plan-card { min-width: 0; background: var(--color-bg-card); border: 1px solid var(--color-border); border-radius: 16px; padding: 18px 20px; display: flex; gap: var(--space-md); align-items: center; transition: all var(--transition-normal); }
.plan-card:hover { box-shadow: 0 14px 34px rgba(124,181,24,.14); transform: translateY(-2px); }
.plan-icon { width: 48px; height: 48px; border-radius: 14px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; box-shadow: 0 8px 20px rgba(124,181,24,.25); }
.plan-icon-course { background: linear-gradient(135deg, var(--color-primary-light), var(--color-primary-dark)); box-shadow: 0 8px 20px rgba(255,138,0,.3); }
.plan-icon-review { background: linear-gradient(135deg, var(--color-brand-blue), var(--color-brand-blue-dark)); box-shadow: 0 8px 20px rgba(30,155,224,.3); }
.plan-icon-practice { background: linear-gradient(135deg, #8CC63F, var(--color-secondary-dark)); }
.plan-body { flex: 1; min-width: 0; }
.plan-title { font-size: 15px; font-weight: 700; color: var(--color-brand-ink); white-space: normal; overflow-wrap: anywhere; }
.plan-meta { font-size: 14px; line-height: 1.6; color: var(--color-text-placeholder); margin-top: 2px; }
.plan-task-flow { margin: 7px 0 0; color: var(--color-primary-dark); font-size: 12px; font-weight: 650; }
.plan-btn { min-height: 44px; padding: 8px 16px; border: none; border-radius: 12px; color: #fff; font-size: 13px; font-weight: 700; cursor: pointer; transition: all var(--transition-fast); flex-shrink: 0; }
.plan-btn:hover { opacity: 0.9; }
.plan-btn-primary { color: var(--color-text-on-bright); background: var(--gradient-sun); box-shadow: var(--shadow-primary); }
.plan-choice-btn { min-height: 44px; border: 1px solid var(--color-border); background: #fff; color: var(--color-text-regular); border-radius: 10px; padding: 7px 10px; font-size: 12px; cursor: pointer; flex-shrink: 0; }
.coach-action-card { display: flex; align-items: center; justify-content: space-between; gap: var(--space-md); margin-top: 16px; padding: 18px 20px; border: 1px solid rgba(255,149,0,.35); border-radius: 16px; background: #fffaf0; }.coach-action-copy { min-width: 0; }.coach-action-copy h4 { margin: 6px 0 4px; color: var(--color-brand-ink); font-size: 15px; }.coach-action-copy p { margin: 0; color: var(--color-text-regular); font-size: 13px; line-height: 1.6; }.coach-action-copy .coach-action-date { margin-top: 4px; color: var(--color-text-placeholder); font-size: 12px; }.coach-action-copy .coach-action-reminder { margin-top: 6px; color: var(--color-danger); font-weight: 700; }
.vocabulary-today-card { display:flex; align-items:center; justify-content:space-between; gap:var(--space-md); margin-top:16px; padding:18px 20px; border:1px solid var(--color-border); border-radius:16px; background:var(--color-bg-card); }.vocabulary-today-card.recommended { border-color:var(--color-secondary); background:var(--color-secondary-bg); }.vocabulary-today-card h4 { margin:6px 0 4px; color:var(--color-brand-ink); font-size:15px; }.vocabulary-today-card p { margin:0; color:var(--color-text-regular); font-size:13px; line-height:1.6; }
.teachback-card { display: flex; align-items: center; gap: var(--space-md); background: var(--color-bg-card); border: 1px solid rgba(255,149,0,.35); border-radius: 16px; padding: 18px 20px; }
.teachback-body { flex: 1; min-width: 0; }
.teachback-body p { margin: 4px 0 0; color: var(--color-text-regular); font-size: 14px; line-height: 1.6; }

/* 快捷入口：白卡描边语言 */
.quick-grid { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 16px; }
.quick-card { background: var(--color-bg-card); border: 1px solid var(--color-border); border-radius: 16px; padding: var(--space-lg) var(--space-md); text-align: center; text-decoration: none; transition: all var(--transition-normal); display: flex; flex-direction: column; align-items: center; gap: var(--space-sm); }
.quick-card:hover { box-shadow: 0 14px 34px rgba(124,181,24,.14); transform: translateY(-3px); }
.quick-icon { width: 48px; height: 48px; border-radius: 14px; display: flex; align-items: center; justify-content: center; }
.quick-icon-course { background: var(--color-primary-bg); color: var(--color-primary-dark); } .quick-icon-practice { background: var(--color-secondary-bg); color: var(--color-secondary-dark); }
.quick-icon-ai { background: linear-gradient(135deg, var(--color-primary-bg), var(--color-secondary-bg)); color: var(--color-primary); } .quick-icon-wrong { background: #FFF0F0; color: #F56C6C; }
.quick-icon-report { background: var(--color-brand-blue-bg); color: var(--color-brand-blue); } .quick-icon-profile { background: var(--color-bg-secondary); color: var(--color-text-regular); }
.quick-label { font-size: 14px; font-weight: 600; color: var(--color-text-primary); }
.quick-badge { font-size: 11px; color: var(--color-primary-dark); background: rgba(255,149,0,.12); padding: 1px 8px; border-radius: 999px; font-weight: 700; }
.quick-badge-warn { color: #F56C6C !important; background: #FFF0F0 !important; }
.quick-badge-green { color: var(--color-secondary-dark) !important; background: var(--color-secondary-bg) !important; }

/* 底部两栏 */
.bottom-row { display: grid; grid-template-columns: 1.2fr 1fr; gap: 24px; margin-top: 8px; }
.bottom-col { min-width: 0; }
.recent-courses { display: flex; flex-direction: column; gap: 12px; }
.recent-course { display: flex; align-items: center; gap: var(--space-md); background: var(--color-bg-card); border: 1px solid var(--color-border); border-radius: 16px; padding: 16px 18px; color: inherit; text-decoration: none; cursor: pointer; transition: all var(--transition-normal); }
.recent-course:hover { box-shadow: 0 14px 34px rgba(124,181,24,.14); transform: translateX(3px); }
.course-color-bar { width: 4px; height: 44px; border-radius: 2px; flex-shrink: 0; }
.course-body { flex: 1; min-width: 0; }
.course-name { font-size: 14px; font-weight: 700; color: var(--color-brand-ink); }
.course-chapter { font-size: 12px; color: var(--color-text-placeholder); margin-bottom: var(--space-xs); }
.course-bar { display: flex; align-items: center; gap: var(--space-sm); }
.course-btn { padding: 4px 14px; border: 1px solid; border-radius: 12px; background: transparent; font-size: 12px; cursor: pointer; transition: all var(--transition-fast); flex-shrink: 0; }

.progress-bar { flex: 1; height: 6px; background: var(--color-bg-secondary); border-radius: 99px; overflow: hidden; }
.progress-fill { height: 100%; border-radius: 99px; transition: width var(--transition-normal); }
.progress-text { font-size: 12px; color: var(--color-text-placeholder); min-width: 30px; text-align: right; }

.empty-section { background: var(--color-bg-card); border: 1px solid var(--color-border); border-radius: 16px; padding: var(--space-xl); text-align: center; }
.empty-text { color: var(--color-text-regular); font-size: 14px; margin-bottom: var(--space-md); }
.empty-btn { display: inline-block; padding: 10px 24px; background: linear-gradient(135deg, var(--color-primary-light), var(--color-primary-dark)); color: #fff; border-radius: 12px; text-decoration: none; font-size: 14px; font-weight: 700; box-shadow: 0 8px 20px rgba(255,138,0,.3); }

.error-state { text-align: center; padding: 80px 20px; }
.error-state p { color: var(--color-danger); margin-bottom: 16px; }

@container (max-width: 980px) { .hero { flex-direction: column; align-items: flex-start; padding: var(--space-lg); } .hero-cta { flex-wrap: wrap; } .score-card { width: 100%; box-sizing: border-box; } .stats-row { grid-template-columns: repeat(2, minmax(0,1fr)); } .quick-grid { grid-template-columns: repeat(3, minmax(0,1fr)); } .plan-cards, .bottom-row { grid-template-columns: 1fr; } .plan-main-card, .coach-action-card, .vocabulary-today-card { align-items: flex-start; flex-direction: column; gap: var(--space-sm); } .coach-action-card .plan-btn, .vocabulary-today-card .plan-btn { width: 100%; } }
@container (max-width: 560px) { .greeting { font-size: 26px; } .stats-row { grid-template-columns: repeat(2, minmax(0, 1fr)); } .quick-grid { grid-template-columns: repeat(2, minmax(0,1fr)); } .plan-main-card, .plan-card { padding: 18px; } .plan-card { align-items: flex-start; flex-wrap: wrap; } .plan-card .plan-btn { margin-left: 64px; } .plan-choice-btn { margin-left: 64px; } }

@container (max-width: 560px) {
  .hero { padding: 20px; gap: 16px; border-radius: 16px; }
  .hero-cta { margin-top: 16px; gap: 8px; }
  .hero-btn-primary, .hero-btn-ghost { padding: 11px 14px; }
  .score-card { padding: 12px; gap: 12px; border-radius: 12px; box-shadow: none; }
  .score-ring { width: 56px; height: 56px; }
  .score-ring i { width: 42px; height: 42px; font-size: 18px; }
  .stat-card { padding: 14px; }
  .stat-v { font-size: 26px; }
  .section-header { flex-wrap: wrap; gap: 4px 12px; }
  .plan-main-card .plan-body { width: 100%; }
  .plan-main-card .plan-title { white-space: normal; overflow-wrap: anywhere; }
  .plan-main-card .plan-btn { width: 100%; min-height: 44px; }
}
.hero-btn-primary:focus-visible, .hero-btn-ghost:focus-visible, .plan-btn:focus-visible {
  outline: 3px solid var(--color-focus-ring);
  outline-offset: 3px;
}

@container (max-width: 560px) {
  .teachback-card { flex-wrap: wrap; }
  .teachback-card .plan-btn { width: 100%; }
}
</style>
