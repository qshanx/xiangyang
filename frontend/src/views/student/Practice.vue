<template>
<PageHeader title="练习中心" description="同步练习、专项突破与智能训练" />
  <section v-if="loading" class="page-state" aria-busy="true">练习数据加载中…</section>
  <section v-else-if="loadFailed" class="page-state page-state-failed" role="alert">
    <p>练习数据暂时无法加载，请稍后重试。</p>
    <button type="button" class="retry-button" @click="loadData">重新加载</button>
  </section>
  <div v-else class="practice-grid">
    <!-- ═══ 左侧主区域 ═══ -->
    <div class="practice-main">
      <!-- 今日练习概览 -->
      <div class="today-overview">
        <div class="to-left">
          <div class="to-stat">
            <span class="to-label">今日完成</span>
            <span class="to-value">{{ todayStats.completed }}<small> / {{ todayStats.goal }} 题</small></span>
            <span class="to-rate" :class="rateClass(todayStats.rate)">
              <template v-if="todayStats.goal > 0">完成率 {{ todayStats.rate }}%</template>
              <template v-else>暂无目标</template>
            </span>
          </div>
          <div class="to-divider"></div>
          <div class="to-stat">
            <span class="to-label">连续学习</span>
            <span class="to-value">{{ todayStats.streakDays }}<small> 天</small></span>
            <span class="to-rate">{{ dashboardLoadFailed ? '连续学习数据暂不可用' : `最近练习：${todayStats.lastPracticeTime || '暂无'}` }}</span>
          </div>
        </div>
        <div class="to-ring">
          <svg viewBox="0 0 56 56" width="56" height="56">
            <circle cx="28" cy="28" r="24" fill="none" stroke="#EAF4DA" stroke-width="4" />
            <circle cx="28" cy="28" r="24" fill="none" stroke="#FF9500" stroke-width="4"
              stroke-dasharray="150.8" :stroke-dashoffset="todayStats.goal > 0 ? 150.8 * (1 - Math.min(todayStats.completed/todayStats.goal, 1)) : 150.8"
              stroke-linecap="round" transform="rotate(-90 28 28)" />
            <text x="28" y="30" text-anchor="middle" fill="#FF9500" font-size="14" font-weight="700">{{ todayStats.goal > 0 ? todayStats.completed : '-' }}</text>
            <text x="28" y="40" text-anchor="middle" fill="var(--color-text-secondary)" font-size="7">题</text>
          </svg>
        </div>
      </div>

      <!-- ═══ 主入口：智能练习（大卡片） ═══ -->
      <button type="button" class="mode-primary" @click="startMode('smart')">
        <div class="mp-icon">🤖</div>
        <div class="mp-body">
          <h3>薄弱项智能练习</h3>
          <p>根据你的错题和薄弱知识点，推荐优先复习内容</p>
          <span v-if="smartInfo.reason" class="mp-reason">推荐理由：{{ smartInfo.reason }}</span>
        </div>
        <span class="mp-arrow">开始 →</span>
      </button>

      <!-- ═══ 次要入口：两列布局 ═══ -->
      <div class="mode-secondary">
        <button type="button" class="mode-card" @click="startMode('sync')">
          <div class="mc-icon mc-icon-sync">📖</div>
          <div class="mc-body">
            <h4>同步练习</h4>
            <p>紧跟教材进度，巩固课堂所学</p>
          </div>
          <span class="mc-arrow">→</span>
        </button>
        <button type="button" class="mode-card" @click="startMode('special')">
          <div class="mc-icon mc-icon-special">🎯</div>
          <div class="mc-body">
            <h4>专项突破</h4>
            <p>针对薄弱知识点集中训练</p>
          </div>
          <span class="mc-arrow">→</span>
        </button>
      </div>

      <!-- ═══ 累计练习记录 ═══ -->
      <div v-if="records.length > 0" class="records-section">
        <h3 class="section-title">📊 累计练习记录</h3>
        <div class="record-list">
          <div class="record-item" v-for="r in records" :key="r.id">
            <span class="rec-subject" :style="{ color: r.color }">{{ r.subject }}</span>
            <span class="rec-count">{{ r.totalQuestions }}题</span>
            <span class="rec-rate" :class="rateClass(r.rate)">{{ r.rate }}%</span>
            <div class="rec-bar"><div class="rec-fill" :style="{ width: r.rate+'%', background: r.color }"></div></div>
          </div>
        </div>
      </div>
    </div>

    <!-- ═══ 右侧辅助区域 ═══ -->
    <div class="practice-sidebar">
      <!-- 今日建议 -->
      <div class="sidebar-card">
        <div class="sc-header"><span class="sc-icon">💡</span><span class="sc-title">今日建议</span></div>
        <div v-if="smartInfo.reason" class="sc-body">
          <div class="sc-row">
            <span class="sc-l">推荐学科</span>
            <span class="sc-v">{{ smartInfo.subject || '暂无' }}</span>
          </div>
          <div class="sc-row">
            <span class="sc-l">推荐原因</span>
            <span class="sc-v">{{ smartInfo.reason }}</span>
          </div>
          <div class="sc-row">
            <span class="sc-l">预计题数</span>
            <span class="sc-v">{{ smartInfo.questionCount > 0 ? '约 ' + smartInfo.questionCount + ' 题（基于错题数估算）' : '暂无' }}</span>
          </div>
          <div class="sc-row">
            <span class="sc-l">预计时长</span>
            <span class="sc-v">{{ smartInfo.estimateMinutes > 0 ? '约 ' + smartInfo.estimateMinutes + ' 分钟（估算）' : '暂无' }}</span>
          </div>
          <div class="sc-btn-wrap">
            <button class="sc-btn" @click="startMode('smart')">开始薄弱项练习 →</button>
          </div>
        </div>
        <div v-else class="sc-body sc-empty">
          <p class="sc-empty-text">{{ recommendationLoadFailed ? '推荐暂不可用' : '暂无推荐' }}</p>
          <p class="sc-empty-sub">{{ recommendationLoadFailed ? '推荐服务暂时没有响应，请稍后重试。' : '完成更多练习后，将根据你的薄弱知识点推荐复习内容' }}</p>
        </div>
      </div>

      <!-- 薄弱提醒 -->
      <div class="sidebar-card" v-if="weakPoints.length > 0">
        <div class="sc-header"><span class="sc-icon">📌</span><span class="sc-title">薄弱提醒</span></div>
        <div class="sc-body">
          <div class="wp-item" v-for="wp in weakPoints" :key="wp.subject">
            <span class="wp-label" :style="{ color: subjectColor(wp.subject) }">{{ wp.subject }}</span>
            <span class="wp-tag">{{ wp.badgeText || wp.wrongCount + '道待复习' }}</span>
          </div>
          <div class="sc-btn-wrap">
            <router-link to="/student/special-practice" class="sc-btn sc-btn-outline">去专项突破 →</router-link>
          </div>
        </div>
      </div>

      <!-- 快捷跳转 -->
      <div class="sidebar-card">
        <div class="sc-header"><span class="sc-icon">🔗</span><span class="sc-title">快速跳转</span></div>
        <div class="sc-body sc-links">
          <router-link to="/student/wrong-book" class="sc-link">📕 错题本</router-link>
          <router-link to="/student/study-records?tab=practice" class="sc-link">📋 练习历史</router-link>
          <router-link to="/student/study-analysis" class="sc-link">📊 学习分析</router-link>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import PageHeader from '@/components/PageHeader.vue'
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { subjectColor } from '@/config/subjectColors'
import request from '@/api/request'

const router = useRouter()
const loading = ref(true)
const loadFailed = ref(false)
const dashboardLoadFailed = ref(false)
const recommendationLoadFailed = ref(false)

const todayStats = ref({
  completed: 0,
  goal: 0,
  rate: 0,
  streakDays: 0,
  lastPracticeTime: '',
})

const records = ref<any[]>([])
const subjectColors: Record<string, string> = {
  '数学':'#9a6c20', '英语':'#397B3E', '语文':'#4f7863',
  '物理':'#b8751e', '化学':'#B4423B', '生物':'#397B3E', '地理':'var(--color-text-secondary)',
}

const smartInfo = ref({
  subject: '',
  reason: '',
  questionCount: 0,
  estimateMinutes: 0,
})

const weakPoints = ref<any[]>([])

function rateClass(rate: number): string {
  return rate >= 80 ? 'good' : rate >= 60 ? 'mid' : 'low'
}

async function loadData() {
  loading.value = true
  loadFailed.value = false
  dashboardLoadFailed.value = false
  recommendationLoadFailed.value = false
  try {
    // 练习统计
    const statsRes: any = await request.get('/student/practice-stats')
    const sd = statsRes.data || statsRes
    const completed = sd.todayCount || 0
    const goal = sd.dailyGoal || 0
    todayStats.value.completed = completed
    todayStats.value.goal = goal
    todayStats.value.rate = goal > 0 ? Math.round(completed / goal * 100) : 0

    // 学科记录
    const rawSubjects = sd.subjects || []
    const subjectMap = new Map(rawSubjects.map((s: any) => [s.subject, s]))
    const allSubjects = ['数学', '语文', '英语', '化学', '生物', '物理', '地理']
    records.value = allSubjects.map(subj => {
      const s: any = subjectMap.get(subj) || {}
      return {
        id: subj,
        subject: subj,
        totalQuestions: s.totalQuestions || 0,
        rate: s.accuracy || 0,
        color: subjectColors[subj] || 'var(--color-text-secondary)',
      }
    }).filter(r => r.totalQuestions > 0)

    // dashbaord 获取连续天数和错题
    try {
      const dashRes: any = await request.get('/student/dashboard')
      const dd = dashRes.data || dashRes
      todayStats.value.streakDays = dd.summary?.streakDays || 0
      weakPoints.value = dd.weakPoints || []
    } catch {
      dashboardLoadFailed.value = true
    }

    // 今日建议 — 来自后端推荐接口
    try {
      const recRes: any = await request.get('/student/practice-recommendation')
      const rec = recRes.data || recRes
      if (rec && rec.recommendedSubject) {
        smartInfo.value.subject = rec.recommendedSubject
        smartInfo.value.reason = rec.reason
        // 当前为后端基于 wrongCount 的规则估算，非 AI 推荐结果
        // 后续目标：接入知识图谱 + StudyTask 任务数据后替换为真实推荐字段
        smartInfo.value.questionCount = rec.questionCount || 0
        // 当前为后端基于 questionCount 的简单折算（每题 2 分钟），非真实时长模型
        // 后续目标：接入真实练习时长统计后替换为平均耗时字段
        smartInfo.value.estimateMinutes = rec.estimateMinutes || 0
      }
    } catch {
      recommendationLoadFailed.value = true
    }

  } catch {
    loadFailed.value = true
  }
  loading.value = false
}

function startMode(id: string) {
  if (id === 'sync') { router.push('/student/sync-practice'); return }
  if (id === 'special') { router.push('/student/special-practice'); return }
  if (id === 'smart') { router.push('/student/smart-practice'); return }
}

onMounted(() => { loadData() })
</script>

<style scoped>
/* ═══ 两列布局 ═══ */
.practice-grid { display: flex; gap: 24px; align-items: flex-start; max-width: 1200px; }
.practice-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 20px; }
.practice-sidebar { width: 300px; flex-shrink: 0; display: flex; flex-direction: column; gap: 16px; position: sticky; top: 16px; }
.page-state { max-width: 1200px; padding: 40px 24px; border: 1px solid var(--color-border); border-radius: var(--radius-lg); background: var(--color-bg-card); color: var(--color-text-secondary); text-align: center; }
.page-state-failed { color: var(--color-danger); }
.retry-button { margin-top: 12px; padding: 8px 16px; border: 0; border-radius: var(--radius-button); background: var(--gradient-sun); color: #fff; cursor: pointer; }

/* ═══ 今日概览 ═══ */
.today-overview { display: flex; justify-content: space-between; align-items: center; background: var(--color-bg-card); border-radius: var(--radius-lg); padding: 20px 24px; box-shadow: var(--shadow-sm); }
.to-left { display: flex; gap: 24px; align-items: center; }
.to-stat { min-width: 0; }
.to-label { font-size: 12px; color: var(--color-text-secondary); display: block; margin-bottom: 4px; }
.to-value { font-size: 24px; font-weight: 700; color: var(--color-text-primary); display: block; }
.to-value small { font-size: 14px; font-weight: 400; color: var(--color-text-secondary); }
.to-rate { font-size: 12px; color: var(--color-text-secondary); margin-top: 4px; display: block; }
.to-rate.good { color: var(--color-success); }
.to-rate.mid { color: var(--color-warning); }
.to-rate.low { color: var(--color-danger); }
.to-divider { width: 1px; height: 44px; background: var(--color-border-light); }
.to-ring { flex-shrink: 0; position: relative; }

/* ═══ 主入口卡片（智能练习） ═══ */
.mode-primary { display: flex; width: 100%; align-items: center; gap: 20px; font: inherit; text-align: left; background: var(--color-primary-bg); border: 2px solid var(--color-secondary-light); border-radius: var(--radius-lg); padding: 24px; cursor: pointer; transition: all var(--transition-normal); box-shadow: var(--shadow-sm); }
.mode-primary:hover { box-shadow: var(--shadow-card-hover); transform: translateY(-2px); border-color: var(--color-primary); }
.mp-icon { width: 64px; height: 64px; border-radius: var(--radius-md); background: var(--color-primary); color: #fff; display: flex; align-items: center; justify-content: center; font-size: 32px; flex-shrink: 0; box-shadow: 0 4px 12px rgb(57 123 62 / .22); }
.mp-body { flex: 1; }
.mp-body h3 { font-size: 18px; font-weight: 700; color: var(--color-text-primary); margin: 0 0 6px; }
.mp-body p { font-size: 13px; color: var(--color-text-secondary); margin: 0 0 6px; }
.mp-reason { font-size: 12px; color: var(--color-brand-blue-dark); display: block; }
.mp-arrow { font-size: 15px; font-weight: 600; color: var(--color-primary); white-space: nowrap; }

/* ═══ 次要入口 ═══ */
.mode-secondary { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.mode-card { display: flex; width: 100%; align-items: center; gap: 14px; font: inherit; text-align: left; background: var(--color-bg-card); border: 0; border-radius: var(--radius-lg); padding: 16px; cursor: pointer; box-shadow: var(--shadow-sm); transition: all var(--transition-normal); }
.mode-card:hover { box-shadow: var(--shadow-card-hover); transform: translateY(-2px); }
.mc-icon { width: 44px; height: 44px; border-radius: var(--radius-md); display: flex; align-items: center; justify-content: center; font-size: 20px; flex-shrink: 0; }
.mc-icon-sync { background: #FFF6E0; }
.mc-icon-special { background: #F0F7E4; }
.mc-body { flex: 1; }
.mc-body h4 { font-size: var(--font-size-sm); font-weight: var(--font-weight-semibold); margin: 0 0 2px; }
.mc-body p { font-size: var(--font-size-xs); color: var(--color-text-secondary); margin: 0; }
.mc-arrow { color: var(--color-text-placeholder); font-size: 14px; }

/* ═══ 累计记录 ═══ */
.records-section { margin-top: 4px; }
.section-title { font-size: var(--font-size-md); font-weight: var(--font-weight-semibold); margin-bottom: var(--space-md); }
.record-list { background: var(--color-bg-card); border-radius: var(--radius-lg); padding: var(--space-md); box-shadow: var(--shadow-sm); }
.record-item { display: flex; align-items: center; gap: var(--space-md); padding: var(--space-sm) 0; }
.record-item + .record-item { border-top: 1px solid var(--color-border-light); }
.rec-subject { width: 50px; font-size: var(--font-size-sm); font-weight: var(--font-weight-medium); }
.rec-count { width: 40px; font-size: var(--font-size-xs); color: var(--color-text-secondary); }
.rec-rate { width: 36px; font-size: var(--font-size-xs); font-weight: var(--font-weight-medium); }
.rec-rate.good { color: var(--color-success); } .rec-rate.mid { color: var(--color-warning); } .rec-rate.low { color: var(--color-danger); }
.rec-bar { flex: 1; height: 6px; background: #EAF4DA; border-radius: 3px; overflow: hidden; }
.rec-fill { height: 100%; border-radius: 3px; }

/* ═══ 侧边栏卡片 ═══ */
.sidebar-card { background: var(--color-bg-card); border-radius: var(--radius-lg); padding: 16px; box-shadow: var(--shadow-sm); }
.sc-header { display: flex; align-items: center; gap: 6px; margin-bottom: 12px; }
.sc-icon { font-size: 16px; }
.sc-title { font-size: 14px; font-weight: 600; color: var(--color-text-primary); }
.sc-body { font-size: 13px; }
.sc-row { display: flex; padding: 5px 0; gap: 8px; }
.sc-l { color: var(--color-text-secondary); width: 56px; flex-shrink: 0; font-size: 12px; }
.sc-v { color: var(--color-text-primary); flex: 1; word-break: break-word; }
.sc-empty { text-align: center; padding: 16px 0; }
.sc-empty-text { font-size: 14px; color: var(--color-text-secondary); margin-bottom: 6px; }
.sc-empty-sub { font-size: 12px; color: var(--color-text-placeholder); line-height: 1.5; }
.sc-btn-wrap { margin-top: 12px; }
.sc-btn { display: inline-block; padding: 8px 20px; background: var(--color-primary); color: #fff; border: none; border-radius: var(--radius-button); font-size: 13px; cursor: pointer; text-decoration: none; transition: all var(--transition-fast); }
.sc-btn:hover { opacity: 0.85; }
.sc-btn-outline { background: transparent; color: var(--color-primary); border: 1px solid var(--color-primary); padding: 6px 16px; font-size: 12px; }
.sc-btn-outline:hover { background: var(--color-primary-bg); }

.wp-item { display: flex; justify-content: space-between; align-items: center; padding: 6px 0; }
.wp-item + .wp-item { border-top: 1px solid var(--color-border-light); }
.wp-label { font-size: 13px; font-weight: 500; }
.wp-tag { font-size: 11px; color: var(--color-text-secondary); background: var(--color-bg); padding: 2px 8px; border-radius: 10px; }

.sc-links { display: flex; flex-direction: column; gap: 6px; }
.sc-link { display: block; padding: 6px 10px; border-radius: 6px; font-size: 13px; color: var(--color-text-regular); text-decoration: none; transition: all var(--transition-fast); }
.sc-link:hover { background: var(--color-primary-bg); color: var(--color-primary); }

@media (max-width: 900px) {
  .practice-grid { flex-direction: column; }
  .practice-sidebar { width: 100%; position: static; }
  .mode-secondary { grid-template-columns: 1fr; }
}
@container (max-width: 900px) {
  .practice-grid { flex-direction: column; }
  .practice-sidebar { width: 100%; position: static; }
  .mode-secondary { grid-template-columns: 1fr; }
}
</style>
