<template>
  <div class="records-page">
    <StudentPageHeader title="学习足迹" description="查看你的学习、练习与日历记录" />
    <div class="filter-bar" role="tablist" aria-label="学习足迹视图">
      <button v-for="tab in tabs" :key="tab.id" class="filter-tag" :class="{ active: activeTab === tab.id }" role="tab" :aria-selected="activeTab === tab.id" @click="selectTab(tab.id)">{{ tab.label }}</button>
    </div>
    <div v-if="loading" class="loading">加载中...</div>
    <div v-else-if="error" class="empty"><p>{{ error }}</p></div>
    <template v-else-if="activeTab !== 'calendar'">
      <div v-if="timeline.length === 0" class="empty"><p>暂无学习足迹</p></div>
      <div v-else class="date-group">
        <button v-for="item in timeline" :key="item.activityRef" class="record-card" @click="openDetail(item.activityRef)">
          <div class="record-body"><div class="record-title">{{ item.title }}</div><div class="record-meta">{{ item.localDate }} · {{ item.summary }}</div></div>
          <time class="record-meta">{{ formatTime(item.occurredAt) }}</time>
        </button>
      </div>
    </template>
    <template v-else>
      <div class="summary-row"><div class="summary-card"><span class="summary-num">{{ calendar?.currentStreakDays || 0 }}</span><span class="summary-label">连续学习（天）</span></div><div class="summary-card"><span class="summary-num">{{ calendar?.monthActiveDays || 0 }}</span><span class="summary-label">本月活跃天数</span></div></div>
      <div v-if="calendar?.days.every(day => day.activities.length === 0)" class="empty"><p>本月暂无学习足迹</p></div>
      <div v-else class="date-group" v-for="day in calendar?.days" :key="day.localDate" v-show="day.activities.length">
        <div class="date-header"><span class="date-label">{{ day.localDate }}</span></div>
        <button v-for="item in day.activities" :key="item.activityRef" class="record-card" @click="openDetail(item.activityRef)"><div class="record-body"><div class="record-title">{{ item.title }}</div><div class="record-meta">{{ item.summary }}</div></div><time class="record-meta">{{ formatTime(item.occurredAt) }}</time></button>
      </div>
    </template>
    <div v-if="detail" class="summary-card"><button class="back-btn" @click="detail = undefined">关闭</button><div class="record-title">{{ detail.title }}</div><div class="record-meta">{{ detail.summary }}</div></div>
  </div>
</template>

<script setup lang="ts">
import StudentPageHeader from '@/components/StudentPageHeader.vue'
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getLearningActivityCalendar, getLearningActivityDetail, getLearningActivityTimeline, type LearningActivityCalendar, type LearningActivityItem } from '@/api/learning-activity'

type Tab = 'timeline' | 'practice' | 'calendar'
const tabs: Array<{ id: Tab; label: string }> = [{ id: 'timeline', label: '时间线' }, { id: 'practice', label: '练习' }, { id: 'calendar', label: '日历' }]
const route = useRoute()
const router = useRouter()
const activeTab = ref<Tab>('timeline')
const loading = ref(true)
const error = ref('')
const timeline = ref<LearningActivityItem[]>([])
const calendar = ref<LearningActivityCalendar>()
const detail = ref<LearningActivityItem>()
const currentMonth = computed(() => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
})

function tabFromRoute(value: unknown): Tab {
  return value === 'practice' || value === 'calendar' || value === 'timeline' ? value : 'timeline'
}

async function load() {
  loading.value = true
  error.value = ''
  detail.value = undefined
  try {
    if (activeTab.value === 'calendar') {
      calendar.value = await getLearningActivityCalendar(currentMonth.value)
    } else {
      const result = await getLearningActivityTimeline({ filter: activeTab.value === 'practice' ? 'practice' : 'all', limit: 20 })
      timeline.value = result.items
    }
  } catch {
    timeline.value = []
    calendar.value = undefined
    error.value = '学习足迹暂时不可用，请稍后重试'
  } finally {
    loading.value = false
  }
}

async function selectTab(tab: Tab) {
  if (activeTab.value !== tab) await router.replace({ name: 'StudentStudyRecords', query: tab === 'timeline' ? {} : { tab } })
}

async function openDetail(activityRef: string) {
  try {
    detail.value = (await getLearningActivityDetail(activityRef)).item
  } catch {
    error.value = '该学习足迹暂时不可读取'
  }
}

function formatTime(value: string) {
  return new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit' }).format(new Date(value))
}

watch(() => route.query.tab, value => {
  activeTab.value = tabFromRoute(value)
  void load()
})
onMounted(() => { activeTab.value = tabFromRoute(route.query.tab); void load() })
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
