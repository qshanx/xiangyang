<template>
<div class="student-dashboard" v-loading="loading">
  <div v-if="error" class="error-state">
    <p>{{ error }}</p>
    <el-button type="primary" @click="loadDashboard">重新加载</el-button>
  </div>

  <template v-else-if="data">
    <StudentLearningReminders />
    <!-- ═══ 日出 HERO：问候 + 学习指数 ═══ -->
    <div class="hero">
      <div class="hero-sun"></div>
      <div class="hero-field"></div>
      <div class="hero-text">
        <p class="hero-date">{{ todayText }}</p>
        <h2 class="greeting">{{ data.profile.greeting }}，<em>{{ data.profile.name }}</em> 同学。</h2>
        <p class="greeting-sub">
          {{ data.profile.gradeName || '未设置年级' }}
          <template v-if="data.profile.gradeName && data.profile.learningGoal"> · </template>
          {{ data.profile.learningGoal || '开始你的学习计划' }}
        </p>
        <div class="hero-cta">
          <router-link to="/student/courses" class="hero-btn-primary">▶ 继续今日学习</router-link>
          <router-link to="/student/practice" class="hero-btn-ghost">去练习</router-link>
        </div>
      </div>
      <div class="sunshine-card">
        <div class="sunshine-ring">
          <svg viewBox="0 0 120 120" width="100" height="100">
            <circle cx="60" cy="60" r="50" fill="none" stroke="#EAF4DA" stroke-width="10" />
            <circle cx="60" cy="60" r="50" fill="none" stroke="#FF9500" stroke-width="10"
              :stroke-dashoffset="314 - 314 * Math.min(data.summary.learningIndex, 100) / 100"
              stroke-linecap="round" transform="rotate(-90 60 60)" />
            <text x="60" y="54" text-anchor="middle" fill="#FF7A00" font-size="28" font-weight="700">{{ data.summary.learningIndex }}</text>
            <text x="60" y="72" text-anchor="middle" fill="#93A98A" font-size="10">学习活跃度</text>
          </svg>
        </div>
        <div class="sunshine-info">
          <p class="sunshine-status">{{ data.summary.learningIndexText }}</p>
          <p v-if="data.summary.learningIndex > 0" class="sunshine-tip">
            {{ data.summary.totalPracticeQuestions > 0 ? '已完成 ' + data.summary.totalPracticeQuestions + ' 题练习' : '开始练习，发现你的学习潜力！' }}
          </p>
          <p v-else class="sunshine-tip">完成学习后将生成你的专属学习指数</p>
        </div>
      </div>
    </div>

    <!-- ═══ 四个统计卡片 ═══ -->
    <div class="stats-row">
      <div class="stat-card stat-card-click" @click="router.push('/student/study-records')">
        <div class="stat-icon stat-icon-time"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg></div>
        <div class="stat-info"><span class="stat-value">{{ formatStudyDuration(data.summary.weekStudyMinutes) }}</span><span class="stat-label">本周学习</span></div>
      </div>
      <div class="stat-card stat-card-click" @click="router.push('/student/practice-history')">
        <div class="stat-icon stat-icon-practice"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z"/></svg></div>
        <div class="stat-info"><span class="stat-value">{{ data.summary.totalPracticeQuestions }} 题</span><span class="stat-label">累计练习</span></div>
      </div>
      <div class="stat-card stat-card-click" @click="router.push('/student/study-analysis')">
        <div class="stat-icon stat-icon-accuracy"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 11-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg></div>
        <div class="stat-info"><span class="stat-value">{{ data.summary.accuracy }}%</span><span class="stat-label">正确率</span></div>
      </div>
      <div class="stat-card stat-card-click" @click="router.push('/student/study-calendar')">
        <div class="stat-icon stat-icon-streak"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/></svg></div>
        <div class="stat-info"><span class="stat-value">{{ data.summary.streakDays }} 天</span><span class="stat-label">连续学习</span></div>
      </div>
    </div>

    <!-- ═══ 今日学习计划 ═══ -->
    <template v-if="teacherTasks.length > 0">
      <div class="section-header"><h3 class="section-title">🎯 老师布置的任务</h3></div>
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
    <div class="section-header"><h3 class="section-title">📋 今日学习计划</h3><router-link to="/student/courses" class="section-more">查看全部 →</router-link></div>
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
    <div class="section-header"><h3 class="section-title">⚡ 快捷入口</h3></div>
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
      <router-link to="/student/ai-teacher" class="quick-card quick-card-accent">
        <span class="quick-icon quick-icon-ai"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 2a4 4 0 014 4c0 2-2 3-2 3H8s-2-1-2-3a4 4 0 016-4z"/><ellipse cx="12" cy="14" rx="6" ry="3"/><circle cx="12" cy="17" r="4"/></svg></span>
        <span class="quick-label">老师对话</span>
        <span class="quick-badge">{{ data.quickEntries.teacherChat.count > 0 ? data.quickEntries.teacherChat.badge : '随时提问' }}</span>
      </router-link>
      <router-link to="/student/wrong-book" class="quick-card">
        <span class="quick-icon quick-icon-wrong"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="9" y1="15" x2="15" y2="15"/></svg></span>
        <span class="quick-label">错题本</span>
        <span class="quick-badge quick-badge-warn">{{ data.quickEntries.wrongBook.count > 0 ? data.quickEntries.wrongBook.badge : '暂无错题' }}</span>
      </router-link>
      <router-link to="/student/report" class="quick-card quick-card-growth">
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
        <div class="section-header"><h3 class="section-title">📚 最近课程</h3><router-link to="/student/courses" class="section-more">更多 →</router-link></div>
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
const teacherTasks = ref<any[]>([])
const completingTaskId = ref<number | null>(null)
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
    teacherTasks.value = Array.isArray(tasks)
      ? tasks.filter(task => task?.taskOrigin?.kind === 'teacher' && task.status !== 'skipped')
      : []
  } catch {
    teacherTasks.value = []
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

/** 格式化学习时长：接收分钟数，< 60 显示 X分钟，>= 60 显示 X.Xh */function formatStudyDuration(minutes: number | null | undefined): string {
  const m = minutes ?? 0
  if (m < 60) {
    return m + '分钟'
  }
  return (m / 60).toFixed(1) + 'h'
}

onMounted(() => { loadDashboard() })
</script>

<style scoped>
.student-dashboard { max-width: 1200px; }
.hero { position: relative; display: flex; justify-content: space-between; align-items: center; gap: var(--space-xl); margin-bottom: var(--space-xl); padding: var(--space-xl) var(--space-xxl); border-radius: 22px; border: 1px solid var(--color-border); background: linear-gradient(165deg, #E8F5FD 0%, #F0F9DF 45%, #DDF0C2 100%); overflow: hidden; }
.hero-sun { position: absolute; top: -70px; right: 180px; width: 220px; height: 220px; border-radius: 50%; background: radial-gradient(circle, rgba(255,149,0,.35), rgba(255,180,0,.12) 60%, transparent 75%); pointer-events: none; }
.hero-field { position: absolute; left: 0; right: 0; bottom: -40px; height: 110px; background: radial-gradient(ellipse at 50% 100%, rgba(124,181,24,.22), transparent 70%); pointer-events: none; }
.hero-text { position: relative; z-index: 1; min-width: 0; }
.hero-date { font-size: var(--font-size-xs); color: var(--color-text-regular); margin: 0 0 var(--space-xs); letter-spacing: .5px; }
.greeting { font-size: 34px; font-weight: 900; color: var(--color-brand-navy); margin: 0; line-height: 1.25; }
.greeting em { font-style: normal; color: var(--color-secondary-dark); }
.greeting-sub { font-size: var(--font-size-sm); color: var(--color-text-regular); margin-top: var(--space-sm); }
.hero-cta { display: flex; gap: var(--space-md); margin-top: var(--space-lg); }
.hero-btn-primary { display: inline-flex; align-items: center; padding: 10px 22px; border-radius: var(--radius-button); background: linear-gradient(120deg, var(--color-primary), var(--color-primary-dark)); color: #fff; font-size: var(--font-size-sm); font-weight: var(--font-weight-semibold); text-decoration: none; box-shadow: var(--shadow-primary); transition: all var(--transition-normal); }
.hero-btn-primary:hover { transform: translateY(-2px); box-shadow: 0 8px 22px rgba(255,149,0,.36); }
.hero-btn-ghost { display: inline-flex; align-items: center; padding: 10px 22px; border-radius: var(--radius-button); border: 1.5px solid var(--color-secondary); color: var(--color-secondary-dark); font-size: var(--font-size-sm); font-weight: var(--font-weight-semibold); text-decoration: none; background: rgba(255,255,255,.6); transition: all var(--transition-normal); }
.hero-btn-ghost:hover { background: var(--color-secondary-bg); }
.sunshine-card { position: relative; z-index: 1; display: flex; align-items: center; gap: var(--space-md); background: rgba(255,255,255,.92); backdrop-filter: blur(6px); border: 1px solid rgba(255,255,255,.7); border-radius: var(--radius-lg); padding: var(--space-md) var(--space-lg); flex-shrink: 0; box-shadow: var(--shadow-md); }
.sunshine-status { font-size: var(--font-size-sm); font-weight: var(--font-weight-semibold); color: var(--color-primary-dark); margin-bottom: 2px; }
.sunshine-tip { font-size: var(--font-size-xs); color: var(--color-text-regular); }

.stats-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: var(--space-md); margin-bottom: var(--space-xl); }
.stat-card { display: flex; align-items: center; gap: var(--space-md); background: var(--color-bg-card); border-radius: var(--radius-lg); padding: var(--space-md) var(--space-lg); box-shadow: var(--shadow-sm); transition: all var(--transition-normal); }
.stat-card-click { cursor: pointer; }
.stat-card-click:hover { box-shadow: var(--shadow-md); transform: translateY(-2px); }
.stat-icon { width: 44px; height: 44px; border-radius: var(--radius-md); display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.stat-icon-time { background: var(--color-primary-bg); color: var(--color-primary-dark); } .stat-icon-practice { background: var(--color-secondary-bg); color: var(--color-secondary-dark); }
.stat-icon-accuracy { background: var(--color-primary-bg); color: var(--color-primary-dark); } .stat-icon-streak { background: var(--color-brand-blue-bg); color: var(--color-brand-blue); }
.stat-info { display: flex; flex-direction: column; gap: 2px; }
.stat-value { font-size: var(--font-size-lg); font-weight: var(--font-weight-bold); color: var(--color-text-primary); line-height: 1.2; }
.stat-label { font-size: var(--font-size-xs); color: var(--color-text-secondary); }

.section-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: var(--space-md); }
.section-title { font-size: var(--font-size-md); font-weight: var(--font-weight-semibold); color: var(--color-text-primary); margin: 0; }
.section-more { font-size: var(--font-size-xs); color: var(--color-text-secondary); text-decoration: none; }
.section-more:hover { color: var(--color-primary); }

.teacher-task-list { display: flex; flex-direction: column; gap: var(--space-sm); margin-bottom: var(--space-xl); }
.teacher-task-card { display: flex; align-items: center; gap: var(--space-lg); background: var(--color-primary-bg); border: 1px solid #FFDFA8; border-radius: var(--radius-lg); padding: var(--space-md) var(--space-lg); }
.teacher-task-main { flex: 1; min-width: 0; }
.teacher-task-title { color: var(--color-text-primary); font-size: var(--font-size-md); font-weight: var(--font-weight-semibold); }
.teacher-task-reason, .teacher-task-criterion, .teacher-task-feedback { margin: 4px 0 0; color: var(--color-text-regular); font-size: var(--font-size-xs); }
.teacher-task-feedback { color: var(--color-primary-dark); }
.teacher-task-actions { display: flex; flex-direction: column; gap: var(--space-xs); flex-shrink: 0; }
.teacher-task-btn { flex-shrink: 0; border: 0; border-radius: var(--radius-md); background: linear-gradient(120deg, var(--color-primary), var(--color-primary-dark)); color: #fff; cursor: pointer; font-size: var(--font-size-sm); padding: 8px 14px; box-shadow: var(--shadow-primary); }
.teacher-task-btn:hover { opacity: .92; }
.teacher-task-complete-btn { border: 1px solid var(--color-secondary); border-radius: var(--radius-md); background: #fff; color: var(--color-secondary-dark); cursor: pointer; font-size: var(--font-size-xs); padding: 6px 12px; }
.teacher-task-complete-btn:disabled { cursor: wait; opacity: .65; }

.plan-cards { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--space-md); margin-bottom: var(--space-xl); }
.plan-card { background: var(--color-bg-card); border-radius: var(--radius-lg); padding: var(--space-md); display: flex; gap: var(--space-md); align-items: center; box-shadow: var(--shadow-sm); cursor: pointer; transition: all var(--transition-normal); }
.plan-card:hover { box-shadow: var(--shadow-card-hover); transform: translateY(-2px); }
.plan-icon { width: 42px; height: 42px; border-radius: var(--radius-md); display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.plan-icon-course { background: var(--color-primary); }
.plan-icon-review { background: var(--color-brand-blue); }
.plan-icon-practice { background: var(--color-secondary); }
.plan-body { flex: 1; min-width: 0; }
.plan-title { font-size: var(--font-size-sm); font-weight: var(--font-weight-semibold); color: var(--color-text-primary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.plan-meta { font-size: var(--font-size-xs); color: var(--color-text-secondary); }
.plan-btn { padding: 6px 16px; border: none; border-radius: var(--radius-md); color: #fff; font-size: var(--font-size-xs); cursor: pointer; transition: all var(--transition-fast); flex-shrink: 0; }
.plan-btn:hover { opacity: 0.85; transform: scale(1.05); }
.plan-btn-primary { background: var(--color-primary); }

.quick-grid { display: grid; grid-template-columns: repeat(6, 1fr); gap: var(--space-md); margin-bottom: var(--space-xl); }
.quick-card { background: var(--color-bg-card); border-radius: var(--radius-lg); padding: var(--space-lg) var(--space-md); text-align: center; text-decoration: none; box-shadow: var(--shadow-sm); transition: all var(--transition-normal); display: flex; flex-direction: column; align-items: center; gap: var(--space-sm); }
.quick-card:hover { box-shadow: var(--shadow-card-hover); transform: translateY(-3px); }
.quick-icon { width: 48px; height: 48px; border-radius: var(--radius-md); display: flex; align-items: center; justify-content: center; }
.quick-icon-course { background: var(--color-primary-bg); color: var(--color-primary-dark); } .quick-icon-practice { background: var(--color-secondary-bg); color: var(--color-secondary-dark); }
.quick-icon-ai { background: linear-gradient(135deg, var(--color-primary-bg), var(--color-secondary-bg)); color: var(--color-primary); } .quick-icon-wrong { background: #FFF0F0; color: #F56C6C; }
.quick-icon-report { background: var(--color-brand-blue-bg); color: var(--color-brand-blue); } .quick-icon-profile { background: var(--color-bg-secondary); color: var(--color-text-regular); }
.quick-label { font-size: var(--font-size-sm); font-weight: var(--font-weight-medium); color: var(--color-text-primary); }
.quick-badge { font-size: var(--font-size-xs); color: var(--color-text-regular); background: var(--color-bg-secondary); padding: 2px 8px; border-radius: 10px; }
.quick-badge-warn { color: #F56C6C !important; background: #FFF0F0 !important; }
.quick-badge-green { color: var(--color-secondary-dark) !important; background: var(--color-secondary-bg) !important; }

.bottom-row { display: grid; grid-template-columns: 1.2fr 1fr; gap: var(--space-xl); }
.bottom-col { min-width: 0; }
.recent-courses { display: flex; flex-direction: column; gap: var(--space-sm); }
.recent-course { display: flex; align-items: center; gap: var(--space-md); background: var(--color-bg-card); border-radius: var(--radius-lg); padding: var(--space-md); box-shadow: var(--shadow-sm); cursor: pointer; transition: all var(--transition-normal); }
.recent-course:hover { box-shadow: var(--shadow-md); transform: translateX(3px); }
.course-color-bar { width: 4px; height: 44px; border-radius: 2px; flex-shrink: 0; }
.course-body { flex: 1; min-width: 0; }
.course-name { font-size: var(--font-size-sm); font-weight: var(--font-weight-semibold); color: var(--color-text-primary); }
.course-chapter { font-size: var(--font-size-xs); color: var(--color-text-secondary); margin-bottom: var(--space-xs); }
.course-bar { display: flex; align-items: center; gap: var(--space-sm); }
.course-btn { padding: 4px 14px; border: 1px solid; border-radius: var(--radius-md); background: transparent; font-size: var(--font-size-xs); cursor: pointer; transition: all var(--transition-fast); flex-shrink: 0; }

.progress-bar { flex: 1; height: 6px; background: var(--color-border-light); border-radius: 3px; overflow: hidden; }
.progress-fill { height: 100%; border-radius: 3px; transition: width var(--transition-normal); }
.progress-text { font-size: var(--font-size-xs); color: var(--color-text-secondary); min-width: 30px; text-align: right; }

.empty-section { background: var(--color-bg-card); border-radius: var(--radius-lg); padding: var(--space-xl); text-align: center; box-shadow: var(--shadow-sm); }
.empty-text { color: var(--color-text-secondary); font-size: var(--font-size-sm); margin-bottom: var(--space-md); }
.empty-btn { display: inline-block; padding: 8px 24px; background: var(--color-primary); color: #fff; border-radius: var(--radius-button); text-decoration: none; font-size: var(--font-size-sm); }

.error-state { text-align: center; padding: 80px 20px; }
.error-state p { color: var(--color-danger); margin-bottom: 16px; }

@media (max-width: 768px) { .hero { flex-direction: column; align-items: flex-start; padding: var(--space-lg); } .greeting { font-size: 26px; } .sunshine-card { width: 100%; } .stats-row { grid-template-columns: repeat(2,1fr); } .quick-grid { grid-template-columns: repeat(3,1fr); } .plan-cards { grid-template-columns: 1fr; } .bottom-row { grid-template-columns: 1fr; } .teacher-task-card { align-items: flex-start; flex-direction: column; gap: var(--space-sm); } .teacher-task-actions { flex-direction: row; } }
</style>
