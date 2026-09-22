<template>
  <main class="usage-page">
    <header class="usage-header">
      <div><p class="eyebrow">客户使用分析</p><h1>用户从哪里开始，又是否回来</h1><p>围绕 AI 教练与错题本，观察新增、首次使用与持续使用。</p></div>
      <div class="filters" aria-label="统计时间范围">
        <button v-for="option in [7, 30]" :key="option" :aria-pressed="activePreset === option" @click="chooseRecent(option)">最近 {{ option }} 天</button>
        <button @click="load()" :disabled="loading">刷新</button>
      </div>
    </header>
    <form class="date-range" @submit.prevent="load()" aria-label="自选统计时段">
      <label>开始日期<input v-model="draftStart" type="date" :min="earliestDate" :max="todayDate" required /></label>
      <span class="range-separator">至</span>
      <label>结束日期<input v-model="draftEnd" type="date" :min="draftStart || earliestDate" :max="todayDate" required /></label>
      <button type="submit" :disabled="loading">查询时段</button><span class="range-help">支持最近 90 天内任意日期区间，包含起止两天</span>
    </form>
    <section v-if="loading" class="state" role="status">正在读取使用数据…</section>
    <section v-else-if="error" class="state" role="alert"><h2>使用数据暂时不可用</h2><p>{{ error }}</p><button @click="load()">重新加载</button></section>
    <template v-else-if="data">
      <div class="data-note">统计时段 {{ data.startDate }} 至 {{ data.endDate }}（{{ data.days }} 天） · 上海时间<br />采集开始 {{ stamp(data.collectedAt) }} · 统计截止 {{ stamp(data.observedThrough) }} · 更新于 {{ stamp(data.asOf) }}</div>
      <section class="overview" aria-label="用户增长概览">
        <article class="metric"><span>新增学生账号</span><strong>{{ data.newUsers }}<small>人</small></strong><p>所选 {{ data.days }} 天内创建，包含后台建号</p></article>
        <article class="metric"><span>首次 24 小时激活率</span><strong>{{ percent(data.activation.rate) }}</strong><p>{{ data.activation.users }} / {{ data.activation.eligible }} 人 · {{ data.activation.pending }} 人观察中</p><p v-if="data.activation.uncovered">{{ data.activation.uncovered }} 人注册早于采集，未纳入</p></article>
        <article v-for="item in retentionCards" :key="item.label" class="metric"><span>{{ item.label }}</span><strong>{{ percent(item.value.rate) }}</strong><p>{{ item.value.users }} / {{ item.value.eligible }} 人 · {{ item.value.pending }} 人观察中</p></article>
      </section>
      <p v-if="!data.modules.some(item => item.actions || item.visits)" class="empty-notice">所选时间还没有采集到核心功能使用。学生开始使用后，刷新即可查看；这不代表采集前没有用户使用。</p>
      <section class="module-grid" aria-label="核心模块使用频次">
        <article v-for="item in data.modules" :key="item.module" class="module-card">
          <div class="module-heading"><div><p class="eyebrow">{{ item.module === 'ai_coach' ? '01 / AI COACH' : '02 / WRONG BOOK' }}</p><h2>{{ item.module === 'ai_coach' ? 'AI 教练' : '错题本' }}</h2></div><span class="badge">{{ item.newUsers }} 位新用户使用</span></div>
          <div class="module-numbers"><div><strong>{{ item.users }}</strong><span>使用人数</span></div><div><strong>{{ item.actions }}</strong><span>{{ item.module === 'ai_coach' ? '提问次数' : '操作次数' }}</span></div><div><strong>{{ decimal(item.averageDays) }}</strong><span>人均使用天数 / {{ data.days }} 天</span></div></div>
          <dl><div><dt>活跃使用时长（估算）</dt><dd>{{ duration(timingAvailable ? item.timing.seconds : null) }}</dd></div><div><dt>计时访问次数</dt><dd>{{ timingAvailable ? item.timing.visits : '—' }} 次</dd></div><div><dt>平均每次时长</dt><dd>{{ duration(item.timing.averageSeconds) }}</dd></div><div><dt>每位计时用户平均使用</dt><dd>{{ decimal(item.timing.visitsPerUser) }} 次 / {{ duration(item.timing.secondsPerUser) }}</dd></div><div><dt>页面访问</dt><dd>{{ item.visitors }} 人 / {{ item.visits }} 次</dd></div><div><dt>至少两天使用</dt><dd>{{ item.repeatUsers }} 人</dd></div><template v-if="item.module === 'wrong_book'"><div><dt>主动查看错题</dt><dd>{{ item.details }} 次</dd></div><div><dt>进入错题辅导</dt><dd>{{ item.coaching }} 次</dd></div><div><dt>成功上传错题</dt><dd>{{ item.uploads }} 道</dd></div></template></dl>
        </article>
      </section>
      <section class="trend-card">
        <div class="section-heading"><div><h2>所选时段的使用变化</h2><p>{{ data.startDate }} — {{ data.endDate }} · {{ chartTitle }}</p></div><div class="legend"><span class="ai-dot">AI 教练</span><span class="wrong-dot">错题本</span></div></div>
        <div class="filters"><button v-for="option in chartOptions" :key="option.value" :aria-pressed="chartMetric === option.value" @click="chartMetric = option.value">{{ option.label }}</button></div><p class="chart-help">点击或移动到日期查看数据；手机可左右滑动。未采集的日期不连线。</p>
        <div ref="chartContainer" class="trend-chart">
          <svg :width="chartWidth" height="240" role="group" :aria-label="`所选日期区间的${chartTitle}折线图`">
            <g v-for="tick in axisTicks" :key="tick"><line x1="44" :x2="chartWidth - 20" :y1="chartY(tick)" :y2="chartY(tick)" class="grid-line"/><text x="34" :y="chartY(tick) + 4" text-anchor="end" class="axis-label">{{ tick }}</text></g>
            <text x="8" y="13" class="axis-label">{{ chartUnit }}</text>
            <path v-for="(path, index) in aiPaths" :key="`ai-${index}`" :d="path" class="trend-line ai-line" />
            <path v-for="(path, index) in wrongPaths" :key="`wrong-${index}`" :d="path" class="trend-line wrong-line" />
            <line v-if="selectedPoint" :x1="chartX(selectedIndex)" :x2="chartX(selectedIndex)" y1="24" y2="198" class="selection-line"/>
            <g v-for="(point, index) in data.trend" :key="point.date" role="button" tabindex="0" :aria-label="pointLabel(point)" :aria-pressed="selectedIndex === index" @mouseenter="selectedIndex = index" @focus="selectedIndex = index" @click="selectedIndex = index" @keydown.enter.prevent="selectedIndex = index" @keydown.space.prevent="selectedIndex = index">
              <rect :x="chartX(index) - chartStep / 2" y="20" :width="chartStep" height="180" fill="transparent" class="chart-hit" />
              <template v-if="pointCovered(point)"><circle :cx="chartX(index)" :cy="chartY(pointValue(point, 'ai'))" r="3.5" class="ai-point"/><circle :cx="chartX(index)" :cy="chartY(pointValue(point, 'wrong'))" r="3.5" class="wrong-point"/></template>
              <text v-if="index % labelInterval === 0 || index === data.trend.length - 1" :x="chartX(index)" y="220" text-anchor="middle" class="axis-label">{{ point.date.slice(5) }}</text>
            </g>
          </svg>
        </div>
        <div v-if="selectedPoint" class="selected-day" aria-live="polite"><strong>{{ selectedPoint.date }}</strong><template v-if="pointCovered(selectedPoint)"><span class="ai-dot">AI 教练 <b>{{ pointValue(selectedPoint, 'ai').toFixed(chartMetric === 'seconds' ? 1 : 0) }}</b> {{ chartUnit }}</span><span class="wrong-dot">错题本 <b>{{ pointValue(selectedPoint, 'wrong').toFixed(chartMetric === 'seconds' ? 1 : 0) }}</b> {{ chartUnit }}</span><span>新增账号 {{ selectedPoint.newUsers }} 人</span></template><span v-else>该日尚未开始采集使用数据</span></div>
        <details><summary>查看时段内每日明细</summary><div class="table-scroll"><table><thead><tr><th>日期</th><th>新增账号</th><th>AI 教练</th><th>错题本</th><th>新用户使用</th><th>老用户使用</th></tr></thead><tbody><tr v-for="point in data.trend" :key="point.date"><th>{{ point.date }}</th><td>{{ point.newUsers }}</td><td>{{ point.covered ? point.aiUsers : '未采集' }}</td><td>{{ point.covered ? point.wrongUsers : '未采集' }}</td><td>{{ point.covered ? point.newActive : '未采集' }}</td><td>{{ point.covered ? point.existingActive : '未采集' }}</td></tr></tbody></table></div></details>
      </section>
      <ProductUsageUsers :start-date="data.startDate" :end-date="data.endDate" />
      <section class="definitions"><p>时长采集开始：{{ data.timingStartedAt ? stamp(data.timingStartedAt) : '尚未启用' }}。仅累计前台聚焦的活跃停留，60 秒无操作后暂停；计时访问与提问、查看等操作分别统计。页面关闭、网络中断可能少计，时长为估算值。采集前的时长无法补算。</p><h2>如何理解这些数据</h2><p>新增按学生账号创建时间统计；新老用户以所选区间开始时间区分。激活指注册后 24 小时内向 AI 教练提问，或主动查看、进入辅导、成功上传错题，尚未满 24 小时的账号仍在观察。</p><p>各项指标的观察截止所选结束日；包含今天时截止本次查询。次日 / 第 7 日留存：已激活的新用户，在注册后第 1 / 第 7 个自然日再次使用任一核心模块。只统计观察日已结束的用户；没有合格样本时显示「—」。</p><p>访问不等于使用，使用也不代表掌握知识或满意。提问及上传从仍保留的业务记录计算，删除原会话或错题会影响统计；浏览数据从采集开始记录，最多保留 90 天。渠道、收入和推荐暂未接入。</p></section>
    </template>
  </main>
</template>
<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import request from '@/api/request'
import ProductUsageUsers from './ProductUsageUsers.vue'
import { captureSessionEpoch, isSessionEpochCurrent } from '@/modules/auth-session'
type Rate = { users: number; eligible: number; pending: number; rate: number | null }
type Timing = { seconds: number; visits: number; averageSeconds: number | null; secondsPerUser: number | null; visitsPerUser: number | null }
type ModuleStats = { timing: Timing; module: string; users: number; newUsers: number; actions: number; averageDays: number | null; repeatUsers: number; visits: number; visitors: number; details: number; coaching: number; uploads: number }
type Trend = { timingCovered: boolean; aiSeconds: number; wrongSeconds: number; aiVisits: number; wrongVisits: number; date: string; covered: boolean; newUsers: number; aiUsers: number; wrongUsers: number; newActive: number; existingActive: number }
type Dashboard = { timingStartedAt: string | null; days: number; startDate: string; endDate: string; observedThrough: string; newUsers: number; collectedAt: string; asOf: string; activation: Rate & { uncovered: number }; retention: { day1: Rate; day7: Rate }; modules: ModuleStats[]; trend: Trend[] }
const data = ref<Dashboard | null>(null), loading = ref(true), error = ref('')
const dayMs = 86_400_000
const localDate = (date: Date) => new Date(date.getTime() + 8 * 3600_000).toISOString().slice(0, 10)
const todayDate = localDate(new Date())
const earlierDate = (days: number) => localDate(new Date(new Date(`${todayDate}T00:00:00+08:00`).getTime() - days * dayMs))
const earliestDate = earlierDate(89), draftStart = ref(earlierDate(6)), draftEnd = ref(todayDate)
const activePreset = computed(() => data.value?.endDate === todayDate && [7, 30].includes(data.value.days) ? data.value.days : null)
const timingAvailable = computed(() => !!data.value?.timingStartedAt && data.value.observedThrough > data.value.timingStartedAt)
const selectedIndex = ref(0)
const chartContainer = ref<HTMLElement | null>(null), chartAvailableWidth = ref(640)
watch(chartContainer, (element, _previous, onCleanup) => {
  if (!element) return
  const observer = new ResizeObserver(() => { chartAvailableWidth.value = element.clientWidth })
  observer.observe(element)
  onCleanup(() => observer.disconnect())
})
const selectedPoint = computed(() => data.value?.trend[selectedIndex.value])
function chooseRecent(days: number) { draftStart.value = earlierDate(days - 1); draftEnd.value = todayDate; void load() }
let sequence = 0
onUnmounted(() => sequence++)
const retentionCards = computed(() => data.value ? [{ label: '次日留存率', value: data.value.retention.day1 }, { label: '第 7 日留存率', value: data.value.retention.day7 }] : [])
const chartOptions = [{ value: 'users', label: '使用人数' }, { value: 'visits', label: '计时访问次数' }, { value: 'seconds', label: '活跃使用时长' }] as const
const chartMetric = ref<'users' | 'visits' | 'seconds'>('users')
const chartTitle = computed(() => chartOptions.find(item => item.value === chartMetric.value)!.label)
const chartUnit = computed(() => chartMetric.value === 'users' ? '人' : chartMetric.value === 'visits' ? '次' : '分钟')
const pointCovered = (point: Trend) => chartMetric.value === 'users' ? point.covered : point.timingCovered
const pointValue = (point: Trend, module: 'ai' | 'wrong') => chartMetric.value === 'users' ? point[`${module}Users`] : chartMetric.value === 'visits' ? point[`${module}Visits`] : point[`${module}Seconds`] / 60
const maxUsers = computed(() => Math.max(1, ...(data.value?.trend.flatMap(point => [pointValue(point, 'ai'), pointValue(point, 'wrong')]) || [])))
const axisStep = computed(() => Math.max(1, Math.ceil(maxUsers.value / 4)))
const axisTicks = computed(() => Array.from({ length: Math.ceil(maxUsers.value / axisStep.value) + 1 }, (_, i) => i * axisStep.value))
const chartWidth = computed(() => Math.max(640, chartAvailableWidth.value, (data.value?.trend.length || 1) * 22 + 90))
const chartStep = computed(() => (chartWidth.value - 100) / Math.max(1, (data.value?.trend.length || 1) - 1))
const chartX = (index: number) => data.value?.trend.length === 1 ? chartWidth.value / 2 : 60 + index * chartStep.value
const chartY = (value: number) => 198 - value / axisTicks.value[axisTicks.value.length - 1] * 170
const labelInterval = computed(() => Math.max(1, Math.ceil(65 / chartStep.value)))
function pathsFor(key: 'ai' | 'wrong') {
  const paths: string[] = []
  let segment = ''
  data.value?.trend.forEach((point, index) => {
    if (!pointCovered(point)) { if (segment) paths.push(segment); segment = ''; return }
    segment += `${segment ? ' L' : 'M'} ${chartX(index)} ${chartY(pointValue(point, key))}`
  })
  if (segment) paths.push(segment)
  return paths
}
const aiPaths = computed(() => pathsFor('ai')), wrongPaths = computed(() => pathsFor('wrong'))
const pointLabel = (point: Trend) => `${point.date}：${pointCovered(point) ? `AI 教练 ${pointValue(point, 'ai').toFixed(1)} ${chartUnit.value}，错题本 ${pointValue(point, 'wrong').toFixed(1)} ${chartUnit.value}` : '尚未采集'}`
const duration = (seconds: number | null) => seconds === null ? '—' : seconds < 60 ? `${Math.round(seconds)} 秒` : `${(seconds / 60).toFixed(1)} 分钟`
const percent = (value: number | null) => value === null ? '—' : `${(value * 100).toFixed(1)}%`
const decimal = (value: number | null) => value === null ? '—' : value.toFixed(1)
const stamp = (value: string) => new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(value))
async function load() {
  const startDate = draftStart.value, endDate = draftEnd.value
  const current = ++sequence, epoch = captureSessionEpoch()
  loading.value = true; error.value = ''; data.value = null
  try {
    const response: any = await request.get('/product-analytics/dashboard', { params: { startDate, endDate }, timeout: 25000 })
    if (current !== sequence || !isSessionEpochCurrent(epoch)) return
    data.value = response.data || response
    selectedIndex.value = Math.max(0, (data.value?.trend.length || 1) - 1)
  } catch (cause: any) {
    if (current !== sequence || !isSessionEpochCurrent(epoch)) return
    error.value = cause?.response?.status === 400 ? '日期范围无效，请选择最近 90 天内的起止日期。' : cause?.response?.status === 403 ? '当前身份没有查看权限，请联系超级管理员。' : '请稍后重试，暂时无法确认使用数据。'
  } finally { if (current === sequence && isSessionEpochCurrent(epoch)) loading.value = false }
}
onMounted(() => load())
</script>
<style scoped>
.usage-page{max-width:1240px;margin:auto;padding:8px 0 36px;color:var(--color-text-primary,#243c32)}.usage-header,.section-heading,.module-heading{display:flex;justify-content:space-between;align-items:center;gap:20px}.usage-header{align-items:flex-start;margin-bottom:24px}.eyebrow{font-size:11px;letter-spacing:1.4px;color:#587967;margin:0 0 9px}.usage-page h1{font-size:26px;line-height:1.4;margin:0 0 8px}.usage-page h2{font-size:18px;margin:0 0 8px}.usage-page p{font-size:13px;line-height:1.8;color:#63736b}.usage-header p{margin:0}.filters{display:flex;flex-wrap:wrap;gap:7px;flex-shrink:0}.usage-page button{cursor:pointer;border:1px solid #d9e3dc;background:var(--color-bg-card,#fff);color:inherit;border-radius:8px;padding:9px 13px;font:inherit;font-size:13px}.filters button[aria-pressed=true]{background:#244c3a;color:white;border-color:#244c3a}.usage-page button:focus-visible,summary:focus-visible{outline:3px solid #94bba7;outline-offset:3px}.data-note{font-size:12px;color:#6b7d72;margin-bottom:16px}.overview{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}.metric,.module-card,.trend-card{border:1px solid var(--color-border,#e0e6df);border-radius:14px;background:var(--color-bg-card,#fff)}.metric{padding:20px}.metric>span{font-size:13px;color:#63736b}.metric strong{display:block;font-size:32px;font-weight:600;font-variant-numeric:tabular-nums;margin:14px 0}.metric small{font-size:13px;font-weight:400;margin-left:7px}.metric p{font-size:11px;margin:0}.module-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;margin:24px 0}.module-card{padding:24px}.badge{font-size:11px;background:#eff5ee;color:#52714c;padding:6px 9px;border-radius:20px}.module-numbers{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;padding:20px 0;border-bottom:1px solid #e8ede8}.module-numbers strong{display:block;font-size:29px;font-weight:600;font-variant-numeric:tabular-nums}.module-numbers span{display:block;font-size:12px;color:#63736b;margin-top:6px}.module-card dl{margin:15px 0 0}.module-card dl>div{display:flex;justify-content:space-between;gap:12px;font-size:13px;padding:6px 0}.module-card dt{color:#63736b}.module-card dd{margin:0}.trend-card{padding:24px}.section-heading p{margin:0}.legend{display:flex;gap:16px;font-size:12px;white-space:nowrap}.legend span:before{content:'';display:inline-block;width:8px;height:8px;margin-right:5px;border-radius:3px}.ai-dot:before,.ai-bar{background:#397553}.wrong-dot:before,.wrong-bar{background:#d0a557}.trend-chart{overflow-x:auto;margin:16px 0 10px;max-width:100%}.trend-chart svg{display:block}.grid-line{stroke:#e3e9e3;stroke-dasharray:3 4}.axis-label{fill:#738178;font-size:11px}.trend-line{fill:none;stroke-width:2.5;stroke-linejoin:round;stroke-linecap:round}.ai-line{stroke:#397553}.wrong-line{stroke:#d0a557}.ai-point{fill:#397553;stroke:white;stroke-width:1}.wrong-point{fill:#d0a557;stroke:white;stroke-width:1}.selection-line{stroke:#acbcb0;stroke-dasharray:4 4}.chart-hit{cursor:pointer}.trend-chart g[role=button]:focus{outline:none}.trend-chart g[role=button]:focus .chart-hit{fill:#39755312;stroke:#397553;stroke-width:1}.selected-day{display:flex;flex-wrap:wrap;gap:10px 22px;background:#f4f7f2;border-radius:9px;padding:13px;font-size:13px}.selected-day strong{font-variant-numeric:tabular-nums}.chart-help{font-size:12px!important}.date-range{display:flex;align-items:flex-end;flex-wrap:wrap;gap:12px;background:var(--color-bg-card,#fff);padding:16px;border:1px solid var(--color-border,#e0e6df);border-radius:12px;margin-bottom:18px}.date-range label{display:flex;flex-direction:column;gap:7px;font-size:12px;color:#63736b}.date-range input{font:inherit;font-size:14px;min-width:0;border:1px solid #d9e3dc;border-radius:7px;padding:8px;background:white;color:#243c32}.date-range input:focus-visible{outline:2px solid #94bba7}.range-separator{padding-bottom:9px;font-size:13px;color:#738178}.range-help{font-size:11px;color:#738178;align-self:center}.date-range button[type=submit]{background:#244c3a;color:white}summary{cursor:pointer;font-size:13px;padding:12px 0}.table-scroll{overflow:auto}table{width:100%;border-collapse:collapse;font-size:12px;white-space:nowrap}th,td{text-align:right;padding:10px;border-bottom:1px solid #e8ede8}th:first-child{text-align:left}.definitions{margin-top:24px;padding:0 4px}.definitions h2{font-size:14px}.definitions p{font-size:12px;margin:7px 0}.state,.empty-notice{padding:24px;border:1px dashed #cbd9cf;border-radius:12px}.state{margin:24px 0}.empty-notice{background:#f4f7ef}@media(max-width:1000px){.overview{grid-template-columns:repeat(2,minmax(0,1fr))}.usage-header{flex-direction:column}}@media(max-width:600px){.date-range{gap:10px}.date-range label{flex:1;min-width:125px}.range-separator{display:none}.range-help{width:100%}.usage-page h1{font-size:22px}.module-grid{grid-template-columns:1fr}.metric{padding:15px}.metric strong{font-size:27px}.module-card,.trend-card{padding:17px}.section-heading{align-items:flex-start;flex-direction:column;gap:8px}.module-heading{gap:8px}.module-numbers strong{font-size:25px}.badge{font-size:10px}.data-note{line-height:1.8}}
</style>
