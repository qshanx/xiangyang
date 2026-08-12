<template>
<div class="analysis-page">
    
    <div v-if="loading" class="loading">
<StudentPageHeader title="学习分析" description="深入分析学习数据" />
加载中...</div>

    <template v-else>
      <div class="stats-row">
        <div class="stat-card"><span class="stat-num">{{ stats.totalMinutes }}</span><span class="stat-label">学习时长(分钟)</span></div>
        <div class="stat-card"><span class="stat-num">{{ stats.lessonCount }}</span><span class="stat-label">完成课时</span></div>
        <div class="stat-card"><span class="stat-num">{{ stats.completionRate }}%</span><span class="stat-label">课程完成率</span></div>
        <div class="stat-card"><span class="stat-num">{{ stats.accuracy }}%</span><span class="stat-label">平均正确率</span></div>
      </div>

      <div class="section">
        <h3 class="section-title">📊 正确率趋势（最近7天）</h3>
        <div class="trend-card">
          <svg viewBox="0 0 340 160" class="trend-svg">
            <line x1="40" y1="10" x2="40" y2="130" stroke="#E0E0E0" stroke-width="1"/>
            <line x1="40" y1="130" x2="330" y2="130" stroke="#E0E0E0" stroke-width="1"/>
            <line v-for="gy in [100,70,40]" :key="'gy'+gy" x1="40" :y1="chartY(gy)" x2="330" :y2="chartY(gy)" stroke="#F0F0F0" stroke-width="1" stroke-dasharray="4,4"/>
            <text x="34" :y="chartY(100)+4" font-size="9" fill="#909399" text-anchor="end">100%</text>
            <text x="34" :y="chartY(70)+4" font-size="9" fill="#909399" text-anchor="end">70%</text>
            <text x="34" :y="chartY(40)+4" font-size="9" fill="#909399" text-anchor="end">40%</text>
            <text x="34" :y="chartY(0)+4" font-size="9" fill="#909399" text-anchor="end">0%</text>
            <polyline v-if="trendPoints.length >= 2" :points="trendPoints" :stroke="trendColor" stroke-width="2.5" fill="none" stroke-linejoin="round" stroke-linecap="round"/>
            <polygon v-if="trendArea.length >= 2" :points="trendArea" :fill="trendColor" fill-opacity="0.08"/>
            <template v-for="(item, ti) in accuracyTrend" :key="'d'+ti">
              <circle v-if="hasValidAcc(item)" :cx="chartX(ti)" :cy="chartY(item.accuracy)" r="4" :fill="trendColor" stroke="#fff" stroke-width="1.5"/>
            </template>
            <template v-for="(item, ti) in accuracyTrend" :key="'l'+ti">
              <text v-if="item && item.date" :x="chartX(ti)" y="146" text-anchor="middle" font-size="10" fill="#909399">{{ item.date.slice(5) }}</text>
            </template>
            <template v-for="(item, ti) in accuracyTrend" :key="'v'+ti">
              <text v-if="hasValidAcc(item)" :x="chartX(ti)" :y="chartY(item.accuracy) - 8" text-anchor="middle" font-size="10"
                :fill="item.accuracy >= 60 ? '#52B87A' : '#F56C6C'" font-weight="600">{{ item.accuracy }}%</text>
            </template>
          </svg>
        </div>
      </div>

      <div class="section">
        <h3 class="section-title">📚 课程完成率</h3>
        <div class="course-card" v-for="c in courseProgress" :key="c.courseId">
          <div class="course-card-body">
            <div class="course-card-header">
              <span class="course-name">{{ c.courseName }}</span>
              <span class="course-pct">{{ c.percent }}%</span>
            </div>
            <div class="progress-bar"><div class="progress-fill" :style="{ width: c.percent + '%' }"></div></div>
            <div class="course-meta">{{ c.completed }}/{{ c.total }} 课</div>
          </div>
          <button class="course-btn" @click="goCourse(c.courseId)">继续学习 →</button>
        </div>
        <div v-if="courseProgress.length === 0" class="empty-minor">暂无课程数据</div>
      </div>

      <div class="section">
        <h3 class="section-title">📌 薄弱知识</h3>
        <div v-if="sortedWeak.length > 0" class="weak-list">
          <div class="weak-card" v-for="w in sortedWeak" :key="w.subject" @click="goWrongBook(w.subject)">
            <div class="weak-card-body">
              <span class="weak-subj">📕 {{ w.subject }}</span>
              <span class="weak-count">{{ w.count }}道错题</span>
            </div>
            <span class="weak-arrow">立即复习 →</span>
          </div>
        </div>
        <div v-else class="empty-minor">暂无薄弱知识</div>
      </div>

      <div class="section">
        <h3 class="section-title">💡 学习建议</h3>
        <div class="suggestion-list">
          <div class="suggestion-card" v-for="(s, i) in suggs" :key="i">
            <div class="sugg-icon">{{ s.icon }}</div>
            <div class="sugg-body">
              <div class="sugg-title">{{ s.title }}</div>
              <div class="sugg-reason">{{ s.reason }}</div>
              <button v-if="s.action" class="sugg-btn" @click="s.action.handler">{{ s.action.label }} →</button>
            </div>
          </div>
          <div v-if="suggs.length === 0" class="empty-minor">暂无建议</div>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import StudentPageHeader from '@/components/StudentPageHeader.vue'
import { ref, reactive, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import request from '@/api/request'
import { ElMessage } from 'element-plus'

const router = useRouter()
const loading = ref(true)
const stats = reactive({ totalMinutes: 0, lessonCount: 0, completionRate: 0, accuracy: 0 })
const accuracyTrend = ref<any[]>([])
const courseProgress = ref<any[]>([])
const weakKnowledge = ref<any[]>([])

function goBack() {
  if (window.history.length > 1) router.back()
  else router.push('/student/dashboard')
}
function goCourse(id: number) { router.push('/student/courses/' + id) }
function goWrongBook(subject: string) { router.push('/student/wrong-book?subject=' + encodeURIComponent(subject)) }

// ---- Trend chart ----
const CHART_BOT = 130, CHART_LEFT = 40, CHART_RIGHT = 330
function chartY(v: number) { return CHART_BOT - (v / 100) * 120 }
function hasValidAcc(item: any) { return item && item.accuracy !== undefined && item.accuracy >= 0 }
function chartX(i: number) {
  const len = accuracyTrend.value.length
  return len <= 1 ? 185 : CHART_LEFT + (i / (len - 1)) * (CHART_RIGHT - CHART_LEFT)
}
const chartData = computed(() => accuracyTrend.value.filter((d: any) => d.accuracy >= 0))
const trendPoints = computed(() => chartData.value.map((d: any) => chartX(accuracyTrend.value.indexOf(d)) + ',' + chartY(d.accuracy)).join(' '))
const trendArea = computed(() => {
  const pts = trendPoints.value
  if (!pts) return ''
  const parts = pts.split(' ')
  return pts + ' ' + parts[parts.length - 1].split(',')[0] + ',' + CHART_BOT + ' ' + parts[0].split(',')[0] + ',' + CHART_BOT
})
const trendColor = computed(() => {
  const avg = chartData.value.reduce((s: number, d: any) => s + d.accuracy, 0) / Math.max(chartData.value.length, 1)
  return avg >= 60 ? '#52B87A' : '#F56C6C'
})

// ---- Weak knowledge sorted ----
const sortedWeak = computed(() => [...weakKnowledge.value].sort((a, b) => b.count - a.count))

// ---- Actionable suggestions ----
const suggs = computed(() => {
  const list: any[] = []
  if (stats.accuracy > 0 && stats.accuracy < 60) {
    list.push({
      icon: '📖', title: '加强练习巩固基础',
      reason: '当前正确率仅 ' + stats.accuracy + '%，建议重点复习错误较多的课时再做练习。',
      action: { label: '去练习', handler: () => router.push('/student/courses') },
    })
  }
  const hasRecent = accuracyTrend.value.some((d: any) => d.accuracy >= 0)
  if (!hasRecent && courseProgress.value.length > 0) {
    const c = courseProgress.value[0]
    list.push({
      icon: '🔥', title: '恢复学习连续性',
      reason: '最近7天没有学习记录，学习需要持续积累。',
      action: { label: '继续学习', handler: () => router.push('/student/courses/' + c.courseId) },
    })
  }
  for (const c of courseProgress.value) {
    if (c.percent > 0 && c.percent < 100) {
      list.push({
        icon: '📚', title: '继续学习 ' + c.courseName,
        reason: '已完成 ' + c.completed + '/' + c.total + ' 课（' + c.percent + '%），剩余 ' + (c.total - c.completed) + ' 课。',
        action: { label: '继续学习', handler: () => router.push('/student/courses/' + c.courseId) },
      })
      break
    }
  }
  if (sortedWeak.value.length > 0) {
    const w = sortedWeak.value[0]
    list.push({
      icon: '📕', title: w.subject + ' 错题较多',
      reason: '共 ' + w.count + ' 道错题待复习，建议优先巩固该科目。',
      action: { label: '立即复习', handler: () => goWrongBook(w.subject) },
    })
  }
  if (list.length === 0) {
    list.push({ icon: '🎉', title: '学习状态良好', reason: '继续保持当前学习节奏，持续积累就是最好的进步！' })
  }
  return list
})

async function loadAnalysis() {
  loading.value = true
  try {
    const res = await request.get('/student/study-analysis')
    const data = res?.data || res || {}
    Object.assign(stats, data.stats || {})
    accuracyTrend.value = (data.accuracyTrend || []).map((d: any) => ({ ...d, accuracy: d.accuracy < 0 ? 0 : d.accuracy }))
    courseProgress.value = data.courseProgress || []
    weakKnowledge.value = data.weakKnowledge || []
  } catch { ElMessage.error('加载分析失败') }
  loading.value = false
}

onMounted(() => { loadAnalysis() })
</script>

<style scoped>
.analysis-page { max-width: 900px; }
.page-header { margin-bottom: var(--space-md); display: flex; align-items: center; gap: var(--space-md); }
.page-header h2 { font-size: var(--font-size-xl); margin: 0; }
.back-btn { background: none; border: 1px solid var(--color-border); padding: 6px 14px; border-radius: var(--radius-md); font-size: 13px; cursor: pointer; color: var(--color-text-secondary); white-space: nowrap; }
.back-btn:hover { border-color: var(--color-primary); color: var(--color-primary); }
.loading { text-align: center; padding: 60px; color: var(--color-text-secondary); }

.stats-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: var(--space-md); margin-bottom: var(--space-xl); }
.stat-card { background: var(--color-bg-card); border-radius: var(--radius-lg); padding: var(--space-lg); text-align: center; box-shadow: var(--shadow-sm); }
.stat-num { display: block; font-size: 26px; font-weight: bold; color: var(--color-primary); line-height: 1.2; }
.stat-label { font-size: 12px; color: var(--color-text-secondary); margin-top: 4px; }

.section { margin-bottom: var(--space-xl); }
.section-title { font-size: 16px; font-weight: 600; color: var(--color-text-primary); margin-bottom: var(--space-md); }

/* Trend chart */
.trend-card { background: var(--color-bg-card); border-radius: var(--radius-lg); padding: var(--space-md); box-shadow: var(--shadow-sm); }
.trend-svg { width: 100%; height: auto; display: block; }

/* Course cards */
.course-card { display: flex; align-items: center; gap: var(--space-md); background: var(--color-bg-card); border-radius: var(--radius-lg); padding: var(--space-md) var(--space-lg); margin-bottom: var(--space-sm); box-shadow: var(--shadow-sm); }
.course-card-body { flex: 1; min-width: 0; }
.course-card-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; }
.course-name { font-size: 14px; font-weight: 500; color: var(--color-text-primary); }
.course-pct { font-size: 14px; font-weight: 600; color: var(--color-primary); }
.progress-bar { height: 5px; background: #F0F0F0; border-radius: 3px; overflow: hidden; margin-bottom: 4px; }
.progress-fill { height: 100%; border-radius: 3px; background: var(--color-primary); transition: width 0.5s; }
.course-meta { font-size: 12px; color: var(--color-text-secondary); }
.course-btn { padding: 7px 16px; border: none; border-radius: var(--radius-md); background: var(--color-primary); color: #fff; font-size: 13px; cursor: pointer; white-space: nowrap; transition: all var(--transition-fast); }
.course-btn:hover { background: var(--color-primary-dark); transform: translateY(-1px); }

/* Weak knowledge */
.weak-list { display: flex; flex-direction: column; gap: var(--space-sm); }
.weak-card { display: flex; align-items: center; justify-content: space-between; background: var(--color-bg-card); border-radius: var(--radius-lg); padding: 14px 18px; box-shadow: var(--shadow-sm); cursor: pointer; transition: all var(--transition-fast); }
.weak-card:hover { transform: translateX(3px); box-shadow: var(--shadow-md); }
.weak-card-body { display: flex; align-items: center; gap: 10px; }
.weak-subj { font-size: 15px; font-weight: 600; color: var(--color-text-primary); }
.weak-count { font-size: 13px; color: var(--color-danger); }
.weak-arrow { font-size: 13px; color: var(--color-primary); font-weight: 500; }

/* Suggestions */
.suggestion-list { display: flex; flex-direction: column; gap: var(--space-sm); }
.suggestion-card { display: flex; gap: var(--space-md); background: var(--color-bg-card); border-radius: var(--radius-lg); padding: 16px 18px; box-shadow: var(--shadow-sm); }
.sugg-icon { font-size: 24px; flex-shrink: 0; margin-top: 2px; }
.sugg-body { flex: 1; }
.sugg-title { font-size: 15px; font-weight: 600; color: var(--color-text-primary); margin-bottom: 4px; }
.sugg-reason { font-size: 13px; color: var(--color-text-secondary); line-height: 1.6; margin-bottom: 10px; }
.sugg-btn { padding: 6px 16px; border: none; border-radius: var(--radius-md); background: var(--color-primary); color: #fff; font-size: 13px; cursor: pointer; transition: all var(--transition-fast); }
.sugg-btn:hover { background: var(--color-primary-dark); transform: translateY(-1px); }

.empty-minor { color: var(--color-text-secondary); font-size: 14px; padding: var(--space-md); text-align: center; }
</style>
