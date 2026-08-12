<template>
<div class="records-page">
    
    <!-- Date filter -->
<StudentPageHeader title="学习记录" description="查看学习时长和练习记录" />

    <div class="filter-bar">
      <span class="filter-tag" :class="{ active: days === 7 }" @click="switchDays(7)">本周</span>
      <span class="filter-tag" :class="{ active: days === 30 }" @click="switchDays(30)">本月</span>
      <span class="filter-tag" :class="{ active: days === 0 }" @click="switchDays(0)">全部</span>
    </div>

    <div v-if="loading" class="loading">加载中...</div>

    <template v-else-if="records.length === 0">
      <div class="empty">
        <p>暂无学习记录</p>
        <router-link to="/student/courses" class="empty-btn">去课程页开始学习</router-link>
      </div>
    </template>

    <template v-else>
      <!-- Summary cards -->
      <div class="summary-row">
        <div class="summary-card">
          <span class="summary-num">{{ summary.totalMinutes }}</span>
          <span class="summary-label">学习时长（分钟）</span>
        </div>
        <div class="summary-card">
          <span class="summary-num">{{ summary.lessonCount }}</span>
          <span class="summary-label">完成课时</span>
        </div>
        <div class="summary-card">
          <span class="summary-num">{{ summary.practiceCount }}</span>
          <span class="summary-label">练习次数</span>
        </div>
      </div>

      <!-- Grouped by date -->
      <div class="date-group" v-for="(group, dateStr) in groupedRecords" :key="dateStr">
        <div class="date-header">
          <span class="date-label">{{ formatDate(dateStr) }}</span>
          <span class="date-total">{{ groupTotalMinutes(group) }}分钟</span>
        </div>

        <div class="record-card" v-for="r in group" :key="r.id">
          <div class="record-icon">
            <span v-if="r.activityType === 'lesson_complete'">📖</span>
            <span v-else>✏️</span>
          </div>
          <div class="record-body">
            <div class="record-title">{{ r.recordTime }} {{ r.courseName }} · {{ r.lessonTitle }}</div>
            <div class="record-meta">
              <span v-if="r.activityType === 'lesson_complete'">完成课时 · {{ r.durationMinutes }}分钟</span>
              <span v-else-if="r.activityType === 'practice'">课后练习 · {{ r.total }}题 / 正确{{ r.correct }}题 / 正确率{{ r.accuracy }}%</span>
              <span v-else>{{ r.activityType }}</span>
            </div>
          </div>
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

const days = ref(7)
const loading = ref(true)
const records = ref<any[]>([])
const summary = reactive({ totalMinutes: 0, lessonCount: 0, practiceCount: 0 })

const groupedRecords = computed(() => {
  const groups: Record<string, any[]> = {}
  for (const r of records.value) {
    const key = r.recordDate
    if (!groups[key]) groups[key] = []
    groups[key].push(r)
  }
  return groups
})

function groupTotalMinutes(group: any[]): number {
  return group.reduce((s: number, r: any) => s + (r.durationMinutes || 0), 0)
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr)
  const today = new Date()
  const yesterday = new Date(today.getTime() - 86400000)

  if (dateStr === today.toISOString().slice(0, 10)) return '今天'
  if (dateStr === yesterday.toISOString().slice(0, 10)) return '昨天'

  const month = d.getMonth() + 1
  const day = d.getDate()
  const weekdays = ['日', '一', '二', '三', '四', '五', '六']
  const weekday = weekdays[d.getDay()]
  return month + '月' + day + '日 周' + weekday
}

async function switchDays(val: number) {
  days.value = val
  await loadRecords()
}

async function loadRecords() {
  loading.value = true
  try {
    const params: any = {}
    if (days.value === 7) {
      params.period = 'week'
    } else if (days.value > 0) {
      params.days = days.value
    }
    const res = await request.get('/student/study-records', { params })
    const data = res?.data || res || {}
    records.value = data.records || []
    summary.totalMinutes = data.totalMinutes || 0
    summary.lessonCount = data.lessonCount || 0
    summary.practiceCount = data.practiceCount || 0
  } catch {
    records.value = []
    ElMessage.error('加载学习记录失败')
  }
  loading.value = false
}

function goBack() {
  if (window.history.length > 1) router.back()
  else router.push('/student/dashboard')
}

onMounted(() => { loadRecords() })
</script>

<style scoped>
.records-page { max-width: 900px; }
.page-header { margin-bottom: var(--space-md); display: flex; align-items: center; gap: var(--space-md); }
.page-header h2 { font-size: var(--font-size-xl); color: var(--color-text-primary); margin: 0; }
.back-btn { background: none; border: 1px solid var(--color-border); padding: 6px 14px; border-radius: var(--radius-md); font-size: 13px; cursor: pointer; color: var(--color-text-secondary); white-space: nowrap; transition: all var(--transition-fast); }
.back-btn:hover { border-color: var(--color-primary); color: var(--color-primary); }
.loading { text-align: center; padding: 60px; color: var(--color-text-secondary); }

.filter-bar { display: flex; gap: 0; margin-bottom: var(--space-lg); background: var(--color-bg-card); border-radius: var(--radius-md); padding: 3px; }
.filter-tag { flex: 1; text-align: center; padding: 8px 16px; border-radius: var(--radius-md); font-size: 13px; cursor: pointer; color: var(--color-text-secondary); transition: all 0.2s; }
.filter-tag.active { background: var(--color-primary); color: #fff; font-weight: 500; }

.summary-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--space-md); margin-bottom: var(--space-xl); }
.summary-card { background: var(--color-bg-card); border-radius: var(--radius-lg); padding: var(--space-lg); text-align: center; box-shadow: var(--shadow-sm); }
.summary-num { display: block; font-size: 28px; font-weight: bold; color: var(--color-primary); line-height: 1.2; }
.summary-label { font-size: 12px; color: var(--color-text-secondary); margin-top: 4px; }

.date-group { margin-bottom: var(--space-lg); }
.date-header { display: flex; justify-content: space-between; align-items: center; padding-bottom: 8px; margin-bottom: var(--space-sm); border-bottom: 1px solid var(--color-border-light); }
.date-label { font-size: 15px; font-weight: 600; color: var(--color-text-primary); }
.date-total { font-size: 13px; color: var(--color-text-secondary); }

.record-card { display: flex; gap: var(--space-md); align-items: flex-start; background: var(--color-bg-card); border-radius: var(--radius-lg); padding: var(--space-md) var(--space-lg); margin-bottom: var(--space-sm); box-shadow: var(--shadow-sm); }
.record-icon { font-size: 20px; flex-shrink: 0; margin-top: 2px; }
.record-body { flex: 1; min-width: 0; }
.record-title { font-size: 14px; font-weight: 500; color: var(--color-text-primary); margin-bottom: 2px; }
.record-meta { font-size: 12px; color: var(--color-text-secondary); }

.empty { text-align: center; padding: 80px 20px; color: var(--color-text-secondary); }
.empty p { font-size: 16px; margin-bottom: var(--space-md); }
.empty-btn { display: inline-block; padding: 8px 24px; background: var(--color-primary); color: #fff; border-radius: var(--radius-button); text-decoration: none; font-size: 14px; }
</style>
