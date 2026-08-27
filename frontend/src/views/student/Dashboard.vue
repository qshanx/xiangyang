<template>
<div class="student-dashboard" v-loading="loading">
  <div v-if="error" class="error-state">
    <p>{{ error }}</p>
    <el-button type="primary" @click="loadDashboard">重新加载</el-button>
  </div>

  <template v-else-if="data">
    <StudentLearningReminders />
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
          <router-link to="/student/courses" class="hero-btn-primary">▶ 继续今日闭环</router-link>
          <router-link to="/student/practice" class="hero-btn-ghost">去练习</router-link>
        </div>
      </div>
      <div class="score-card">
        <div class="score-ring" :style="{ background: `conic-gradient(var(--color-secondary) 0 ${ringPct}%, #EAF4DA ${ringPct}% 100%)` }">
          <i>{{ data.summary.learningIndex }}</i>
        </div>
        <div class="score-info">
          <span class="score-label">学习指数</span>
          <h4>{{ data.summary.learningIndexText }}</h4>
          <p v-if="data.summary.totalPracticeQuestions > 0">累计练习 <b>{{ data.summary.totalPracticeQuestions }}</b> 题<br>正确率 {{ data.summary.accuracy }}%</p>
          <p v-else>完成学习后将生成<br>你的专属学习指数</p>
        </div>
      </div>
    </div>

    <!-- ═══ 四个统计卡片：标签 + 大数字 + 渐变进度条 ═══ -->
    <div class="stats-row">
      <div class="stat-card" @click="router.push('/student/study-records')">
        <div class="stat-k">本周学习</div>
        <div class="stat-v">{{ weekStudyHours }}<small>h</small></div>
        <div class="stat-bar"><i :style="{ width: barPcts.week + '%', background: 'linear-gradient(90deg,#FFB400,#FF7A00)' }"></i></div>
      </div>
      <div class="stat-card" @click="router.push('/student/practice-history')">
        <div class="stat-k">累计练习</div>
        <div class="stat-v">{{ data.summary.totalPracticeQuestions }}<small>题</small></div>
        <div class="stat-bar"><i :style="{ width: barPcts.practice + '%', background: 'linear-gradient(90deg,#1E9BE0,#1778C7)' }"></i></div>
      </div>
      <div class="stat-card" @click="router.push('/student/study-analysis')">
        <div class="stat-k">正确率</div>
        <div class="stat-v">{{ data.summary.accuracy }}<small>%</small></div>
        <div class="stat-bar"><i :style="{ width: barPcts.accuracy + '%', background: 'linear-gradient(90deg,#8CC63F,#5E9A0E)' }"></i></div>
      </div>
      <div class="stat-card" @click="router.push('/student/study-calendar')">
        <div class="stat-k">连续学习</div>
        <div class="stat-v">{{ data.summary.streakDays }}<small>天</small></div>
        <div class="stat-bar"><i :style="{ width: barPcts.streak + '%', background: 'linear-gradient(90deg,#8CC63F,#7CB518)' }"></i></div>
      </div>
    </div>

    <!-- ═══ 老师布置的任务（提醒卡：橙描边） ═══ -->
    <template v-if="teacherTasks.length > 0">
      <div class="section-header"><h3 class="section-title">老师布置的任务</h3><span class="section-note">围绕已有任务的有限支持</span></div>
      <div class="teacher-task-list">
        <article v-for="task in teacherTasks" :key="task.id" class="teacher-task-card">
          <div class="teacher-task-main">
            <div class="teacher-task-title">{{ task.title }}</div>
            <p v-if="task.guidance?.reason" class="teacher-task-reason">{{ task.guidance.reason }}</p>
            <p v-if="task.guidance?.completionCriteria" class="teacher-task-criterion">完成标准：{{ task.guidance.completionCriteria }}</p>
            <p v-if="task.teacherFeedback?.length" class="teacher-task-feedback">教师反馈：{{ task.teacherFeedback[task.teacherFeedback.length - 1]?.message }}</p>
          </div>
          <div class="teacher-task-actions">
            <button class="teacher-task-btn" type="button" @click="enterTeacherTask(task)">
              {{ task.status === 'completed' ? '继续复习' : '进入学习' }}
            </button>
            <button
              v-if="task.status !== 'completed'"
              class="teacher-task-complete-btn"
              type="button"
              :disabled="completingTaskId === task.id"
              @click="completeTeacherTask(task)"
            >{{ completingTaskId === task.id ? '提交中…' : '完成任务' }}</button>
          </div>
        </article>
      </div>
    </template>

    <!-- ═══ 巩固与复测：间隔复测任务 + 费曼阐述入口（真实数据驱动） ═══ -->
    <template v-if="retestTasks.length > 0 || teachbackCount > 0">
      <div class="section-header">
        <h3 class="section-title">巩固与复测</h3>
        <span class="section-note">第 3—7 天记忆窗口 · 讲出来才算真的学会</span>
      </div>
      <div class="teacher-task-list">
        <article v-for="task in retestTasks" :key="task.id" class="teacher-task-card retest-card">
          <div class="task-dot retest-dot">🔁</div>
          <div class="teacher-task-main">
            <div class="teacher-task-title">
              <span class="tag tag-blue">间隔复测</span> {{ task.title }}
            </div>
            <p class="teacher-task-reason">{{ task.description || '距初步掌握已进入记忆关键窗口，今天复测巩固效果最好。' }}</p>
          </div>
          <div class="teacher-task-actions">
            <button class="teacher-task-btn" type="button" @click="enterTeacherTask(task)">
              {{ task.status === 'completed' ? '再测一次' : '开始复测' }}
            </button>
            <button
              v-if="task.status !== 'completed'"
              class="teacher-task-complete-btn"
              type="button"
              :disabled="completingTaskId === task.id"
              @click="completeTeacherTask(task)"
            >{{ completingTaskId === task.id ? '提交中…' : '完成任务' }}</button>
          </div>
        </article>
        <article v-if="teachbackCount > 0" class="teacher-task-card teachback-card">
          <div class="task-dot teachback-dot">🗣️</div>
          <div class="teacher-task-main">
            <div class="teacher-task-title">
              <span class="tag tag-sun">讲一讲</span> 有 {{ teachbackCount }} 个知识点等你阐述思路
            </div>
            <p class="teacher-task-reason">用费曼技巧把解题思路讲给 AI 老师听，讲清楚了才会记入「稳定掌握」。</p>
          </div>
          <div class="teacher-task-actions">
            <button class="teacher-task-btn" type="button" @click="router.push('/student/ai-teacher')">去阐述 →</button>
          </div>
        </article>
      </div>
    </template>

    <!-- ═══ 今日学习闭环 ═══ -->
    <div class="section-header">
      <h3 class="section-title">今日学习闭环</h3>
      <span class="section-note">学一学 → 测一测 → 讲一讲 → 下一步</span>
      <router-link to="/student/courses" class="section-more">查看全部 →</router-link>
    </div>
    <div v-if="data.todayPlan.items.length > 0" class="plan-cards">
      <div class="plan-card" v-for="(item, idx) in data.todayPlan.items" :key="idx" @click="router.push(item.route)">
        <div class="plan-icon" :class="'plan-icon-' + item.type">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#fff" stroke-width="2">
            <circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>
          </svg>
        </div>
        <div class="plan-body">
          <div class="plan-title">{{ item.title }}</div>
          <div class="plan-meta">{{ item.desc }}</div>
        </div>
        <button class="plan-btn plan-btn-primary">开始</button>
      </div>
    </div>
    <div v-else class="empty-section">
      <p class="empty-text">{{ data.todayPlan.emptyText }}</p>
      <router-link to="/student/courses" class="empty-btn">浏览课程</router-link>
    </div>

    <!-- ═══ 快捷入口 ═══ -->
    <div class="section-header"><h3 class="section-title">快捷入口</h3></div>
    <div class="quick-grid">
      <router-link to="/student/courses" class="quick-card">
        <span class="quick-icon quick-icon-course"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 19.5A2.5 2.5 0 016.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z"/></svg></span>
        <span class="quick-label">我的课程</span>
        <span class="quick-badge">{{ data.quickEntries.courses.count > 0 ? data.quickEntries.courses.count + '门' : data.quickEntries.courses.badge }}</span>
      </router-link>
      <router-link to="/student/practice" class="quick-card">
        <span class="quick-icon quick-icon-practice"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/></svg></span>
        <span class="quick-label">练习中心</span>
        <span class="quick-badge">{{ data.quickEntries.practice.badge }}</span>
      </router-link>
      <router-link to="/student/ai-teacher" class="quick-card">
        <span class="quick-icon quick-icon-ai"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 2a4 4 0 014 4c0 2-2 3-2 3H8s-2-1-2-3a4 4 0 016-4z"/><ellipse cx="12" cy="14" rx="6" ry="3"/><circle cx="12" cy="17" r="4"/></svg></span>
        <span class="quick-label">老师对话</span>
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
          <div class="recent-course" v-for="c in data.recentCourses" :key="c.courseId" @click="$router.push('/student/courses/'+c.courseId)">
            <div class="course-color-bar" :style="{ background: subjectColor(c.subject) }"></div>
            <div class="course-body">
              <div class="course-name">{{ c.name }}</div>
              <div class="course-chapter">{{ c.completedLessons }}/{{ c.totalLessons }} 课</div>
              <div class="course-bar">
                <div class="progress-bar"><div class="progress-fill" :style="{ width: c.progress+'%', background: subjectColor(c.subject) }"></div></div>
                <span class="progress-text">{{ c.progress }}%</span>
              </div>
            </div>
            <button class="course-btn" :style="{ color: subjectColor(c.subject), borderColor: subjectColor(c.subject) }">继续</button>
          </div>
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
import { completeDailyTask, getDailyTasks, getStudentDashboard } from '@/api/student'
import { learningInsightHttpAdapter } from '@/api/learning-insight'
import { createLearningInsightPageResource } from '@/modules/learning-insight'
import { ElMessage } from 'element-plus'
import LearningInsightCard from '@/components/LearningInsightCard.vue'
import StudentLearningReminders from '@/components/StudentLearningReminders.vue'

const router = useRouter()
const loading = ref(true)
const error = ref('')
const data = ref<any>(null)
const allTasks = ref<any[]>([])
const teacherTasks = computed(() =>
  allTasks.value.filter(task => task?.taskOrigin?.kind === 'teacher' && task.status !== 'skipped'))
const retestTasks = computed(() =>
  allTasks.value.filter(task => task?.taskType === 'review' && task?.taskOrigin?.kind !== 'teacher' && task.status !== 'skipped'))
const completingTaskId = ref<number | null>(null)

/** 费曼阐述入口：待阐述知识点计数（来自 learner_insight 画像分组） */
const teachbackCount = computed(() => {
  const state = insightState.value
  if (state.status !== 'loaded') return 0
  return state.summary.groups.find(g => g.stage === 'awaiting_teachback')?.count ?? 0
})
const {
  state: insightState,
  load: loadDashboardWithInsight,
} = createLearningInsightPageResource(() => learningInsightHttpAdapter.read({ role: 'student' }))

async function loadDashboard() {
  loading.value = true
  error.value = ''
  try {
    data.value = await loadDashboardWithInsight(async () => {
      const response = await getStudentDashboard()
      return response.data ?? response
    })
    await loadTeacherTasks()
  } catch (e: any) {
    if (e?.response?.status === 401) return
    error.value = '加载学习数据失败'
    ElMessage.error('加载学习数据失败')
  }
  loading.value = false
}

async function loadTeacherTasks() {
  try {
    const response: any = await getDailyTasks()
    const tasks = response?.data ?? response
    allTasks.value = Array.isArray(tasks) ? tasks : []
  } catch {
    allTasks.value = []
  }
}

function enterTeacherTask(task: { id: number }) {
  router.push({ path: '/student/ai-teacher', query: { taskId: String(task.id) } })
}

async function completeTeacherTask(task: { id: number }) {
  completingTaskId.value = task.id
  try {
    await completeDailyTask(task.id)
    ElMessage.success('任务已完成，学习记录正在更新')
    await loadDashboard()
  } catch (error: any) {
    ElMessage.error(error?.response?.data?.message || '任务完成失败，请稍后重试')
  } finally {
    completingTaskId.value = null
  }
}

/** 今日日期文案：8月26日 · 星期三 · 上午好 */
const todayText = computed(() => {
  const now = new Date()
  const week = ['日', '一', '二', '三', '四', '五', '六'][now.getDay()]
  const h = now.getHours()
  const period = h < 6 ? '凌晨好' : h < 12 ? '上午好' : h < 14 ? '中午好' : h < 18 ? '下午好' : '晚上好'
  return `${now.getMonth() + 1}月${now.getDate()}日 · 星期${week} · ${period}`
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

onMounted(() => { loadDashboard() })
</script>

<style scoped>
.student-dashboard { max-width: 1200px; }

/* ═══ 晨光田野 HERO（对齐 style-meadow 原型 .hero） ═══ */
.hero { position: relative; display: flex; justify-content: space-between; align-items: center; gap: 38px; margin-bottom: 20px; padding: 38px 42px; border-radius: 22px; border: 1px solid var(--color-border); background: linear-gradient(160deg, #FFF6E0 0%, #F0F9DF 45%, #DDF0C2 100%); overflow: hidden; flex-wrap: wrap; }
.hero-sun { position: absolute; top: -60px; right: 230px; width: 190px; height: 190px; border-radius: 50%; background: radial-gradient(circle at 40% 35%, #FFD76E, #FFB400 55%, #FF8A00); opacity: .32; pointer-events: none; }
.hero-field { position: absolute; left: 0; right: 0; bottom: 0; height: 74px; background: radial-gradient(60% 130% at 30% 130%, rgba(124,181,24,.35), transparent 70%), radial-gradient(55% 120% at 75% 130%, rgba(140,198,63,.4), transparent 70%); pointer-events: none; }
.hero-text { position: relative; z-index: 1; flex: 1; min-width: 300px; }
.hero-date { font-size: 12px; letter-spacing: .22em; color: var(--color-primary-dark); font-weight: 700; margin: 0; }
.greeting { font-size: var(--font-size-4xl); font-weight: var(--font-weight-black); color: var(--color-brand-ink); margin: 12px 0 14px; line-height: 1.25; }
.greeting em { font-style: normal; color: var(--color-secondary-dark); }
.greeting-sub { font-size: 14px; color: var(--color-text-regular); line-height: 1.9; max-width: 460px; margin: 0; }
.hero-cta { display: flex; gap: 12px; margin-top: 24px; }
.hero-btn-primary { display: inline-flex; align-items: center; padding: 11px 22px; border-radius: 12px; background: linear-gradient(135deg, var(--color-primary-light), var(--color-primary-dark)); color: #fff; font-size: 14px; font-weight: 700; text-decoration: none; box-shadow: 0 8px 20px rgba(255,138,0,.3); transition: all var(--transition-normal); }
.hero-btn-primary:hover { transform: translateY(-2px); box-shadow: 0 10px 24px rgba(255,138,0,.4); }
.hero-btn-ghost { display: inline-flex; align-items: center; padding: 11px 22px; border-radius: 12px; border: 1.5px solid var(--color-border); color: var(--color-text-primary); font-size: 14px; font-weight: 700; text-decoration: none; background: #fff; transition: all var(--transition-normal); }
.hero-btn-ghost:hover { border-color: var(--color-secondary); color: var(--color-secondary-dark); }

/* 学习指数卡：锥形渐变圆环（对齐原型 .score-card / .ring） */
.score-card { position: relative; z-index: 1; display: flex; align-items: center; gap: 18px; background: rgba(255,255,255,.92); border: 1px solid var(--color-border); border-radius: 18px; padding: 18px 26px; flex-shrink: 0; box-shadow: 0 14px 34px rgba(124,181,24,.18); }
.score-ring { width: 84px; height: 84px; border-radius: 50%; display: grid; place-items: center; flex-shrink: 0; }
.score-ring i { width: 64px; height: 64px; border-radius: 50%; background: #fff; display: grid; place-items: center; font-style: normal; font-size: 23px; font-weight: 800; color: var(--color-secondary-dark); }
.score-label { font-size: 10px; color: var(--color-text-placeholder); }
.score-info h4 { font-size: 15px; margin: 4px 0 6px; color: var(--color-brand-ink); }
.score-info p { font-size: 12px; color: var(--color-text-regular); line-height: 1.7; margin: 0; }
.score-info p b { color: var(--color-secondary-dark); }

/* ═══ 统计卡：标签 + 大数字 + 渐变进度条（对齐原型 .stat） ═══ */
.stats-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; margin-bottom: 8px; }
.stat-card { background: var(--color-bg-card); border: 1px solid var(--color-border); border-radius: 16px; padding: 20px 22px; cursor: pointer; transition: all var(--transition-normal); }
.stat-card:hover { box-shadow: 0 14px 34px rgba(124,181,24,.14); transform: translateY(-2px); }
.stat-k { font-size: 12px; color: var(--color-text-regular); }
.stat-v { font-size: 32px; font-weight: var(--font-weight-extrabold); margin-top: 8px; font-variant-numeric: tabular-nums; color: var(--color-brand-ink); line-height: 1.15; }
.stat-v small { font-size: 13px; font-weight: 500; color: var(--color-text-placeholder); margin-left: 2px; }
.stat-bar { height: 6px; border-radius: 99px; background: var(--color-bg-secondary); margin-top: 12px; overflow: hidden; }
.stat-bar i { display: block; height: 100%; border-radius: 99px; transition: width var(--transition-normal); }

/* ═══ 小节标题（对齐原型 .sec-title：🌱 前缀 + 深绿标题） ═══ */
.section-header { display: flex; align-items: baseline; gap: 12px; margin: 26px 0 16px; }
.section-title { font-size: var(--font-size-xl); font-weight: var(--font-weight-bold); color: var(--color-brand-ink); margin: 0; display: flex; align-items: center; }
.section-title::before { content: "🌱"; margin-right: 8px; font-size: 15px; }
.section-note { font-size: 12px; color: var(--color-text-placeholder); }
.section-more { margin-left: auto; font-size: 13px; color: var(--color-secondary-dark); text-decoration: none; font-weight: 600; }
.section-more:hover { color: var(--color-secondary); }

/* 教师任务卡：白底 + 橙描边提醒卡（对齐原型 .remind） */
.teacher-task-list { display: flex; flex-direction: column; gap: 12px; }
.teacher-task-card { display: flex; align-items: center; gap: var(--space-lg); background: var(--color-bg-card); border: 1px solid rgba(255,149,0,.35); border-radius: 16px; padding: 20px 26px; }
.teacher-task-main { flex: 1; min-width: 0; }
.teacher-task-title { color: var(--color-text-primary); font-size: 15px; font-weight: 700; }
.teacher-task-title b, .teacher-task-feedback { color: var(--color-primary-dark); }
.teacher-task-reason, .teacher-task-criterion, .teacher-task-feedback { margin: 4px 0 0; color: var(--color-text-regular); font-size: 12px; }
.teacher-task-actions { display: flex; gap: 10px; flex-shrink: 0; }
.teacher-task-btn { flex-shrink: 0; border: 0; border-radius: 12px; background: linear-gradient(135deg, #8CC63F, var(--color-secondary-dark)); color: #fff; cursor: pointer; font-size: 13px; font-weight: 700; padding: 8px 16px; box-shadow: 0 8px 20px rgba(124,181,24,.3); }
.teacher-task-btn:hover { opacity: .92; }
.teacher-task-complete-btn { border: 1.5px solid var(--color-border); border-radius: 12px; background: #fff; color: var(--color-text-primary); cursor: pointer; font-size: 13px; font-weight: 700; padding: 8px 16px; }
.teacher-task-complete-btn:disabled { cursor: wait; opacity: .65; }

/* 巩固与复测：间隔复测（书本蓝）+ 费曼阐述（朝阳橙描边，原型 .remind 语言） */
.task-dot { width: 38px; height: 38px; border-radius: 12px; display: grid; place-items: center; font-size: 15px; flex-shrink: 0; }
.retest-card { border-color: rgba(30,155,224,.35); }
.retest-dot { background: var(--color-brand-blue-bg); }
.teachback-card { border-color: rgba(255,149,0,.35); }
.teachback-dot { background: rgba(255,149,0,.12); }
.tag { display: inline-block; font-size: 11px; padding: 2px 10px; border-radius: 999px; font-weight: 700; margin-right: 4px; }
.tag-blue { background: var(--color-brand-blue-bg); color: var(--color-brand-blue-dark); }
.tag-sun { background: rgba(255,149,0,.12); color: var(--color-primary-dark); }

/* 闭环计划卡：白卡 + 1px 绿描边（原型 .card 语言） */
.plan-cards { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; }
.plan-card { background: var(--color-bg-card); border: 1px solid var(--color-border); border-radius: 16px; padding: 18px 20px; display: flex; gap: var(--space-md); align-items: center; cursor: pointer; transition: all var(--transition-normal); }
.plan-card:hover { box-shadow: 0 14px 34px rgba(124,181,24,.14); transform: translateY(-2px); }
.plan-icon { width: 48px; height: 48px; border-radius: 14px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; box-shadow: 0 8px 20px rgba(124,181,24,.25); }
.plan-icon-course { background: linear-gradient(135deg, var(--color-primary-light), var(--color-primary-dark)); box-shadow: 0 8px 20px rgba(255,138,0,.3); }
.plan-icon-review { background: linear-gradient(135deg, var(--color-brand-blue), var(--color-brand-blue-dark)); box-shadow: 0 8px 20px rgba(30,155,224,.3); }
.plan-icon-practice { background: linear-gradient(135deg, #8CC63F, var(--color-secondary-dark)); }
.plan-body { flex: 1; min-width: 0; }
.plan-title { font-size: 14px; font-weight: 700; color: var(--color-brand-ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.plan-meta { font-size: 12px; color: var(--color-text-placeholder); margin-top: 2px; }
.plan-btn { padding: 8px 16px; border: none; border-radius: 12px; color: #fff; font-size: 13px; font-weight: 700; cursor: pointer; transition: all var(--transition-fast); flex-shrink: 0; }
.plan-btn:hover { opacity: 0.9; }
.plan-btn-primary { background: linear-gradient(135deg, #8CC63F, var(--color-secondary-dark)); box-shadow: 0 8px 20px rgba(124,181,24,.3); }

/* 快捷入口：白卡描边语言 */
.quick-grid { display: grid; grid-template-columns: repeat(6, 1fr); gap: 16px; }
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
.recent-course { display: flex; align-items: center; gap: var(--space-md); background: var(--color-bg-card); border: 1px solid var(--color-border); border-radius: 16px; padding: 16px 18px; cursor: pointer; transition: all var(--transition-normal); }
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

@media (max-width: 768px) { .hero { flex-direction: column; align-items: flex-start; padding: var(--space-lg); } .greeting { font-size: 26px; } .score-card { width: 100%; } .stats-row { grid-template-columns: repeat(2,1fr); } .quick-grid { grid-template-columns: repeat(3,1fr); } .plan-cards { grid-template-columns: 1fr; } .bottom-row { grid-template-columns: 1fr; } .teacher-task-card { align-items: flex-start; flex-direction: column; gap: var(--space-sm); } }
</style>
