<template>
<div class="calendar-page">
    
    <div v-if="loading" class="loading">
<StudentPageHeader title="学习日历" description="查看学习热力图" />
加载中...</div>

    <template v-else-if="monthDays.length === 0">
      <div class="empty">
        <p>暂无学习记录</p>
        <router-link to="/student/courses" class="empty-btn">去课程页开始学习</router-link>
      </div>
    </template>

    <template v-else>
      <!-- Stats -->
      <div class="stats-row">
        <div class="stat-card"><span class="stat-num">{{ streakDays }}</span><span class="stat-label">连续学习(天)</span></div>
        <div class="stat-card"><span class="stat-num">{{ totalLearningDays }}</span><span class="stat-label">学习天数</span></div>
        <div class="stat-card"><span class="stat-num">{{ totalMinutes }}</span><span class="stat-label">学习时长(分钟)</span></div>
      </div>

      <!-- Legend -->
      <div class="legend">
        <span class="legend-item"><span class="legend-dot dot-none"></span>无记录</span>
        <span class="legend-item"><span class="legend-dot dot-lesson"></span>课时</span>
        <span class="legend-item"><span class="legend-dot dot-practice"></span>练习</span>
        <span class="legend-item"><span class="legend-dot dot-both"></span>课时+练习</span>
        <span class="legend-item legend-today">📌 今天</span>
      </div>

      <!-- Month navigation -->
      <div class="month-nav">
        <button class="month-arrow" @click="prevMonth">◀</button>
        <span class="month-title-text">{{ currentMonthText }}</span>
        <button class="month-arrow" :class="{ disabled: monthOffset >= 0 }" :disabled="monthOffset >= 0" @click="nextMonth">▶</button>
      </div>

      <!-- Calendar grid -->
      <div class="calendar-grid">
        <div class="day-header" v-for="h in ['一','二','三','四','五','六','日']" :key="h">{{ h }}</div>
        <div class="day-cell" v-for="(item, i) in monthDays" :key="item.date"
          :class="cellClass(item)"
          @click="onDayClick(item)">
          <span class="day-num">{{ item.date.slice(8) }}</span>
          <span v-if="getHoliday(item.date)" class="day-holiday">{{ getHoliday(item.date) }}</span>
          <div v-if="item.isToday" class="today-badge">今天</div>
          <div v-else-if="item.hasLesson || item.hasPractice" class="day-dot"
            :class="item.hasLesson && item.hasPractice ? 'dot-both' : item.hasLesson ? 'dot-lesson' : 'dot-practice'"></div>
        </div>
      </div>

      <!-- Day detail -->
      <div v-if="selectedDay" class="day-detail">
        <div class="detail-header">{{ formatDetailDate(selectedDay.date) }}</div>
        <div class="detail-summary">
          <span v-if="selectedDay.lessonCount > 0">📖 完成 {{ selectedDay.lessonCount }} 节课程</span>
          <span v-if="selectedDay.practiceCount > 0">✏️ 完成 {{ selectedDay.practiceCount }} 次练习</span>
          <span v-if="!selectedDay.hasLesson && !selectedDay.hasPractice" class="summary-none">暂无学习记录</span>
        </div>
        <div class="detail-row"><span>学习时长</span><span>{{ selectedDay.totalMinutes }}分钟</span></div>
        <div class="detail-row"><span>完成课时</span><span>{{ selectedDay.lessonCount }}课</span></div>
        <div class="detail-row"><span>练习次数</span><span>{{ selectedDay.practiceCount }}次</span></div>
        <div class="detail-row"><span>学习类型</span><span>{{ detailType(selectedDay) }}</span></div>
        <!-- TODO Phase2 -->
        <!-- 日期详情支持跳转课程 -->
        <!-- 支持继续学习 -->
        <!-- 支持查看当天课程列表 -->
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import StudentPageHeader from '@/components/StudentPageHeader.vue'
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import request from '@/api/request'
import { getHoliday } from '@/config/holidays'
import { ElMessage } from 'element-plus'

const router = useRouter()
const loading = ref(true)
const allDays = ref<any[]>([])
const rawDays = ref<any[]>([])
const monthOffset = ref(0)
const selectedDate = ref<string | null>(null)
const todayKey = computed(() => {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return y + '-' + m + '-' + dd
})

/** 计算当前查看的月份范围 */
const viewRange = computed(() => {
  const now = new Date()
  const target = new Date(now.getFullYear(), now.getMonth() + monthOffset.value, 1)
  const year = target.getFullYear()
  const month = target.getMonth()
  const start = new Date(year, month, 1)
  const end = new Date(year, month + 1, 0)
  // 用于 API 的参数：从今天到目标月结束的天数，再+一些余量
  const msPerDay = 86400000
  const daysFromToday = Math.ceil((now.getTime() - start.getTime()) / msPerDay) + 31
  return { year, month, start, end, apiDays: Math.max(31, daysFromToday) }
})

const currentMonthText = computed(() => {
  const r = viewRange.value
  return r.year + '年' + (r.month + 1) + '月'
})

/** 当前显示的月份中所有天 */
const monthDays = computed(() => {
  const r = viewRange.value
  const startKey = toDateKey(r.start)
  const endKey = toDateKey(r.end)
  return rawDays.value.filter((d: any) => d.date >= startKey && d.date <= endKey)
})

// 统计仅基于当前月份
const streakDays = computed(() => {
  let streak = 0
  const items = monthDays.value
  for (let i = items.length - 1; i >= 0; i--) {
    if (items[i].hasLesson || items[i].hasPractice) streak++
    else break
  }
  return streak
})

const totalLearningDays = computed(() => monthDays.value.filter((d: any) => d.hasLesson || d.hasPractice).length)
const totalMinutes = computed(() => monthDays.value.reduce((s: number, d: any) => s + d.totalMinutes, 0))

const selectedDay = computed(() => {
  if (!selectedDate.value) return null
  return rawDays.value.find((d: any) => d.date === selectedDate.value) || null
})

function toDateKey(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return y + '-' + m + '-' + dd
}

function goBack() {
  if (window.history.length > 1) router.back()
  else router.push('/student/dashboard')
}

function cellClass(item: any) {
  const cls: string[] = []
  if (item.hasLesson && item.hasPractice) cls.push('cell-both')
  else if (item.hasLesson) cls.push('cell-lesson')
  else if (item.hasPractice) cls.push('cell-practice')
  // 选中态（不与今天的角标冲突）
  if (selectedDate.value === item.date && !item.isToday) cls.push('cell-selected')
  return cls.join(' ')
}

function onDayClick(item: any) {
  selectedDate.value = selectedDate.value === item.date ? null : item.date
}

function detailType(item: any): string {
  if (item.hasLesson && item.hasPractice) return '📖 课时学习 + ✏️ 练习'
  if (item.hasLesson) return '📖 课时学习'
  if (item.hasPractice) return '✏️ 练习'
  return '—'
}

function formatDetailDate(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00')
  const weekdays = ['日', '一', '二', '三', '四', '五', '六']
  return dateStr + ' 周' + weekdays[d.getDay()]
}

function prevMonth() {
  monthOffset.value--
  selectedDate.value = null
  loadCalendar()
}

function nextMonth() {
  if (monthOffset.value < 0) {
    monthOffset.value++
    selectedDate.value = null
    loadCalendar()
  }
}

async function loadCalendar() {
  loading.value = true
  try {
    const apiDays = viewRange.value.apiDays
    const res = await request.get('/student/study-calendar', { params: { days: apiDays } })
    const data = res?.data || res || {}
    allDays.value = data.days || []
    // 标记今天
    rawDays.value = (data.days || []).map((d: any) => ({
      ...d,
      isToday: d.date === todayKey.value,
    }))
    // 如果在当前月份且有今天的数据，默认展开
    if (monthOffset.value === 0) {
      const todayItem = rawDays.value.find((d: any) => d.date === todayKey.value)
      if (todayItem && (todayItem.hasLesson || todayItem.hasPractice)) {
        selectedDate.value = todayKey.value
      }
    }
  } catch { ElMessage.error('加载失败') }
  loading.value = false
}

onMounted(() => { loadCalendar() })
</script>

<style scoped>
.calendar-page { max-width: 900px; }
.page-header { margin-bottom: var(--space-md); display: flex; align-items: center; gap: var(--space-md); }
.page-header h2 { font-size: var(--font-size-xl); margin: 0; }
.back-btn { background: none; border: 1px solid var(--color-border); padding: 6px 14px; border-radius: var(--radius-md); font-size: 13px; cursor: pointer; color: var(--color-text-secondary); white-space: nowrap; transition: all var(--transition-fast); }
.back-btn:hover { border-color: var(--color-primary); color: var(--color-primary); }
.loading { text-align: center; padding: 60px; color: var(--color-text-secondary); }

.stats-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--space-md); margin-bottom: var(--space-md); }
.stat-card { background: var(--color-bg-card); border-radius: var(--radius-lg); padding: var(--space-lg); text-align: center; box-shadow: var(--shadow-sm); }
.stat-num { display: block; font-size: 26px; font-weight: bold; color: var(--color-primary); line-height: 1.2; }
.stat-label { font-size: 12px; color: var(--color-text-secondary); margin-top: 4px; }

.legend { display: flex; gap: var(--space-md); margin-bottom: var(--space-sm); padding: 10px 16px; background: var(--color-bg-card); border-radius: var(--radius-md); font-size: 12px; flex-wrap: wrap; }
.legend-item { display: flex; align-items: center; gap: 6px; color: var(--color-text-secondary); }
.legend-today { color: var(--color-primary); font-weight: 500; }
.legend-dot { width: 10px; height: 10px; border-radius: 50%; }
.dot-none { background: #F0F0F0; }
.dot-lesson { background: #1E9BE0; }
.dot-practice { background: #E6A23C; }
.dot-both { background: #5E9A0E; }

/* Month nav */
.month-nav { display: flex; align-items: center; justify-content: center; gap: var(--space-lg); margin-bottom: var(--space-sm); padding: 8px 0; }
.month-arrow { background: none; border: 1px solid var(--color-border); border-radius: var(--radius-md); padding: 4px 12px; font-size: 14px; cursor: pointer; color: var(--color-text-regular); transition: all var(--transition-fast); }
.month-arrow:hover { border-color: var(--color-primary); color: var(--color-primary); }
.month-arrow.disabled { opacity: 0.35; cursor: not-allowed; }
.month-arrow.disabled:hover { border-color: var(--color-border); color: var(--color-text-regular); }
.month-title-text { font-size: 16px; font-weight: 600; color: var(--color-text-primary); min-width: 120px; text-align: center; }

.calendar-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 4px; background: var(--color-bg-card); border-radius: var(--radius-lg); padding: var(--space-md); box-shadow: var(--shadow-sm); }
.day-header { text-align: center; font-size: 12px; color: var(--color-text-secondary); padding: 6px 0; font-weight: 500; border-bottom: 1px solid var(--color-border-light); margin-bottom: 4px; }

.day-cell { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px; padding: 6px 4px; border-radius: var(--radius-md); cursor: pointer; transition: all 0.2s ease; min-height: 52px; border: 2px solid transparent; position: relative; }
.day-cell:hover { background: var(--color-bg); transform: scale(1.04); box-shadow: var(--shadow-sm); }
.day-cell.cell-both { background: #F0F7E4; border-color: #5E9A0E; }
.day-cell.cell-lesson { background: #E8F5FD; border-color: #1E9BE0; }
.day-cell.cell-practice { background: #FFF6E0; border-color: #E6A23C; }
.day-cell.cell-today { /* 保留背景色，取消额外边框 — 仅靠角标标识今天 */ }
.day-cell.cell-selected { box-shadow: 0 0 0 2px var(--color-primary); }
.day-num { font-size: 13px; color: var(--color-text-primary); font-weight: 500; }
.day-holiday { font-size: 11px; color: #F56C6C; font-weight: 500; line-height: 1.1; margin-top: -1px; }
.today-badge { position: absolute; top: 1px; right: 3px; font-size: 8px; color: #FF8C00; font-weight: 700; }
.day-dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }

.day-detail { margin-top: var(--space-md); background: var(--color-bg-card); border-radius: var(--radius-lg); padding: var(--space-md) var(--space-lg); box-shadow: var(--shadow-sm); animation: fadeIn 0.2s ease; }
@keyframes fadeIn { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: translateY(0); } }
.detail-header { font-size: 15px; font-weight: 600; color: var(--color-text-primary); margin-bottom: var(--space-sm); }
.detail-summary { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: var(--space-sm); padding: 8px 12px; background: var(--color-primary-bg); border-radius: var(--radius-md); font-size: 13px; color: var(--color-text-regular); line-height: 1.6; }
.summary-none { color: var(--color-text-secondary); }
.detail-row { display: flex; justify-content: space-between; padding: 6px 0; font-size: 13px; color: var(--color-text-regular); border-bottom: 1px solid var(--color-border-light); }
.detail-row:last-child { border-bottom: none; }

.empty { text-align: center; padding: 80px 20px; color: var(--color-text-secondary); }
.empty p { font-size: 16px; margin-bottom: var(--space-md); }
.empty-btn { display: inline-block; padding: 8px 24px; background: var(--color-primary); color: #fff; border-radius: var(--radius-button); text-decoration: none; font-size: 14px; }
</style>
