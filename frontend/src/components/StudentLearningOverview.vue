<template>
  <section class="garden-learning-overview" aria-label="学习统计与趋势">
    <p v-if="status === 'loading'" class="overview-state" role="status">正在整理学习数据…</p>
    <div v-else-if="status === 'failed'" class="overview-state" role="status">学习统计暂时无法加载。<button type="button" @click="load">重试</button></div>
    <template v-else-if="data">
      <dl class="overview-stats">
        <div><dt>累计学习时长</dt><dd>{{ (data.stats.totalMinutes / 60).toFixed(1) }}<small>小时</small></dd></div>
        <div><dt>完成课时</dt><dd>{{ data.stats.lessonCount }}<small>课</small></dd></div>
        <div><dt>课程完成率</dt><dd>{{ data.stats.completionRate }}<small>%</small></dd></div>
        <div><dt>平均正确率</dt><dd>{{ data.stats.accuracy }}<small>%</small></dd></div>
      </dl>
      <section class="overview-trend" aria-labelledby="overview-trend-title">
        <header><h2 id="overview-trend-title">正确率趋势</h2><span>最近 7 天</span></header>
        <ol v-if="data.accuracyTrend.length" class="overview-chart" aria-label="每日正确率">
          <li v-for="day in data.accuracyTrend" :key="day.date"><div class="overview-bar-area"><span class="overview-bar" :style="{ height: `${day.accuracy === null ? 0 : day.accuracy}%` }"><strong>{{ day.accuracy === null ? '暂无记录' : `${day.accuracy}%` }}</strong></span></div><time :datetime="day.date">{{ day.date.slice(5).replace('-', '/') }}</time></li>
        </ol>
        <p v-else class="overview-empty">完成练习后，在这里看见每天的进步。</p>
      </section>
    </template>
  </section>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { getStudyAnalysis } from '@/api/student'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from '@/modules/auth-session'

type Overview = { stats: { totalMinutes: number; lessonCount: number; completionRate: number; accuracy: number }; accuracyTrend: { date: string; accuracy: number | null }[] }
const data = ref<Overview | null>(null)
const status = ref<'loading' | 'loaded' | 'failed'>('loading')
let sequence = 0
function clear() { sequence++; data.value = null; status.value = 'loading' }
const unsubscribe = subscribeSessionEpoch(clear)
async function load() {
  const request = ++sequence
  const epoch = captureSessionEpoch()
  status.value = 'loading'
  data.value = null
  try {
    const response = await getStudyAnalysis()
    const body = response.data ?? response
    const stats = body?.stats
    if (!stats || !['totalMinutes', 'lessonCount', 'completionRate', 'accuracy'].every(key => Number.isFinite(stats[key]) && stats[key] >= 0)
      || stats.completionRate > 100 || stats.accuracy > 100 || !Array.isArray(body.accuracyTrend)) throw new Error('invalid_statistics')
    const trend = body.accuracyTrend.map((day: { date: string; accuracy: number }) => {
      if (typeof day?.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day.date) || !Number.isFinite(day.accuracy) || day.accuracy > 100) throw new Error('invalid_trend')
      return { date: day.date, accuracy: day.accuracy < 0 ? null : day.accuracy }
    }).sort((a: { date: string }, b: { date: string }) => a.date.localeCompare(b.date)).slice(-7)
    if (request !== sequence || !isSessionEpochCurrent(epoch)) return
    data.value = { stats, accuracyTrend: trend }; status.value = 'loaded'
  } catch {
    if (request === sequence && isSessionEpochCurrent(epoch)) status.value = 'failed'
  }
}
onMounted(load)
onUnmounted(() => { clear(); unsubscribe() })
</script>

<style scoped>
.garden-learning-overview { margin-bottom: 22px; }
.overview-stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; margin: 0 0 18px; }
.overview-stats > div { padding: 20px; background: white; border: 1px solid var(--color-border-light); border-radius: 10px; box-shadow: var(--shadow-sm); }
.overview-stats dt { font-size: 12px; color: var(--color-text-secondary); }
.overview-stats dd { margin: 8px 0 0; font-size: 28px; font-weight: 600; color: var(--color-text-primary); }
.overview-stats small { margin-left: 5px; font-size: 12px; color: var(--color-text-secondary); font-weight: 400; }
.overview-trend { padding: 22px; background: white; border: 1px solid var(--color-border-light); border-radius: 12px; box-shadow: var(--shadow-sm); }
.overview-trend header { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
.overview-trend h2 { margin: 0; font-size: 16px; }
.overview-trend header > span { font-size: 12px; color: var(--color-text-secondary); }
.overview-chart { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 18px; margin: 30px 0 0; padding: 0; list-style: none; }
.overview-chart li { text-align: center; min-width: 0; }
.overview-bar-area { height: 130px; display: flex; align-items: flex-end; justify-content: center; border-bottom: 1px solid var(--color-border); }
.overview-bar { position: relative; display: block; width: 30px; max-width: 70%; border-radius: 4px 4px 0 0; background: #bed7b2; }
.overview-chart li:last-child .overview-bar { background: #52874a; }
.overview-bar strong { position: absolute; bottom: calc(100% + 5px); left: 50%; transform: translateX(-50%); white-space: nowrap; color: #405c40; font-size: 11px; font-weight: 500; }
.overview-chart time { display: block; margin-top: 10px; font-size: 11px; color: var(--color-text-secondary); }
.overview-state, .overview-empty { padding: 20px 0; color: var(--color-text-secondary); font-size: 13px; }
.overview-state button { border: 0; background: transparent; color: var(--color-primary); font: inherit; cursor: pointer; text-decoration: underline; }
@media (max-width: 600px) { .overview-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }.overview-stats > div { padding: 16px; }.overview-trend { padding: 18px 12px; }.overview-chart { gap: 8px; }.overview-bar strong { font-size: 10px; } }
</style>
