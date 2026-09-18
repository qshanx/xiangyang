<template>
  <main class="parent-report">
    <header class="report-heading"><PageHeader title="学习报告" description="了解孩子学了什么，以及错题处理到哪一步。" /><button class="refresh" :disabled="loading" @click="refresh">刷新报告</button></header>
    <p class="report-scope">错题学习按所选时段统计；词汇学习展示今天与近 7 天的完成情况。</p>
    <section class="date-panel" aria-label="报告时间范围">
      <div class="presets"><button v-for="n in [1, 7, 30]" :key="n" :class="{ selected: preset === n }" :aria-pressed="preset === n" @click="choose(n)">{{ n === 1 ? '今天' : `近 ${n} 天` }}</button></div>
      <details class="custom-range"><summary>自选日期</summary><form class="custom-dates" @submit.prevent="applyDates"><label>从<input v-model="draftFrom" type="date" aria-label="开始日期" :max="today" /></label><label>至<input v-model="draftTo" type="date" aria-label="结束日期" :max="today" /></label><button class="primary-button" type="submit">查看</button></form></details>
      <p v-if="dateError" class="error" role="alert">{{ dateError }}</p>
    </section>
    <p v-if="!isToday" class="period-caption">{{ from }} 至 {{ to }}</p>
    <p v-if="childState === 'loading'" role="status">正在读取账号信息…</p>
    <section v-else-if="childState === 'failed'" class="state-card" role="alert">账号授权信息加载失败。<button @click="childResource.refresh">重试</button></section>
    <section v-else-if="!children.length" class="state-card">当前没有可查看的学习记录账号。</section>
    <template v-else>
      <p v-if="children[0]?.accessMode === 'shared_self'" class="period-caption">当前查看：{{ children[0].name }} · 共用账号的学习记录</p>
      <label v-if="children.length > 1 || children[0]?.accessMode !== 'shared_self'" class="learner-select">查看孩子<select :value="selectedId ?? ''" @change="selectChild"><option value="">请选择孩子</option><option v-for="child in children" :key="child.id" :value="child.id">{{ child.name }}</option></select></label>
      <p v-if="loading" class="state-card" role="status">正在整理这段时间的学习记录…</p>
      <section v-else-if="failed" class="state-card" role="alert">报告加载失败，请稍后重试。<button @click="loadReport">重试</button></section>
      <template v-else-if="report">
        <p v-if="report.coverage === 'partial'" class="coverage" role="status">部分旧记录缺少时间。以下展示有时间依据的已确认数量，可能少于实际学习量；旧题当前状态单独列出，不算作本期新增成果。</p>
        <section class="overview" aria-label="学习概况"><p class="section-kicker">{{ isToday ? '今日错题' : '错题进展' }}</p>
          <h2 v-if="report.coverage === 'complete' && !periodItems.length">{{ isToday ? '今天' : '这段时间' }}暂无错题学习记录</h2>
          <h2 v-else-if="report.coverage === 'complete'">处理了 {{ report.summary.processed }} 道错题，完成 {{ report.summary.completed }} 道</h2>
          <h2 v-else-if="report.confirmedSummary">{{ report.confirmedSummary.processed }} 道已处理，{{ report.confirmedSummary.completed }} 道已完成</h2>
          <h2 v-else>部分历史记录待补充</h2>
          <dl class="metrics"><div><dt>上传</dt><dd>{{ report.summary.uploaded }}</dd></div><div><dt>{{ report.coverage === 'partial' ? '已确认处理' : '处理' }}</dt><dd>{{ periodCounts.processed ?? '—' }}</dd></div><div class="metric-complete"><dt>{{ report.coverage === 'partial' ? '已确认完成' : '完成' }}</dt><dd>{{ periodCounts.completed ?? '—' }}</dd></div><div><dt>{{ report.coverage === 'partial' ? '已确认仍在进行' : '待继续' }}</dt><dd>{{ periodCounts.unfinished ?? '—' }}</dd></div></dl>
          <section class="mastery-summary" aria-label="掌握情况">
            <h3>有时间依据的练习结果</h3>
            <div v-if="periodItems.length" class="mastery-distribution" aria-hidden="true">
              <template v-for="(_, result) in practiceLabels" :key="result"><span v-if="masteryCounts[result]" class="distribution-segment" :class="result" :style="{ flex: `${masteryCounts[result]} 1 0%` }" /></template>
            </div>
            <p v-else class="empty">本期暂未读取到有时间依据的练习记录。</p>
            <dl class="mastery-counts"><div v-for="(label, result) in practiceLabels" :key="result"><dt><span class="distribution-swatch" :class="result" aria-hidden="true" />{{ label }}</dt><dd :class="result">{{ masteryCounts[result] }}<span> 道</span></dd></div></dl>
            <details class="metric-detail"><summary>统计口径</summary><p>仅统计本期列出的 {{ periodItems.length }} 道错题，依据截至所选日期的练习结果；练习通过不等于长期掌握，证据不足显示待验证。</p></details>
          </section>
        </section>
        <section v-if="vocabularySummary" class="content-card vocabulary-summary" aria-label="词汇学习"><header><h2>词汇学习</h2><span>今天</span></header>
          <dl class="metrics"><div><dt>新学单词</dt><dd>{{ vocabularySummary.today.newWordCount }}</dd></div><div><dt>复习单词</dt><dd>{{ vocabularySummary.today.reviewWordCount }}</dd></div><div class="metric-complete"><dt>完成词数</dt><dd>{{ vocabularySummary.today.completedWordCount }}</dd></div><div><dt>待复习</dt><dd>{{ vocabularySummary.today.dueReviewCount }}</dd></div></dl>
          <p v-if="vocabularySummary.timing.status === 'ready'" class="metric-note">近 28 天的记录显示，孩子通常在 {{ vocabularySummary.timing.recommendedWindow }} 更容易完成词汇学习。该结论来自 {{ vocabularySummary.timing.sampleCount }} 次有效学习，不限制其他时间开始。</p><p v-else class="metric-note">正在了解更适合孩子的学习时段；满 28 天观察期且累计 14 个学习日后才会给出个人建议。</p>
          <ul class="vocabulary-days"><li v-for="day in vocabularySummary.recentDays" :key="day.localDate"><span>{{ day.localDate.slice(5).replace('-', '/') }}</span><span>新学 {{ day.newWordCount }}</span><span>复习 {{ day.reviewWordCount }}</span><strong>完成 {{ day.completedWordCount }}</strong></li></ul>
        </section>
        <details v-if="report.legacyItems.length" class="content-card legacy-evidence" aria-label="旧题当前状态">
          <summary><span>旧题当前状态</span><small>{{ report.legacyItems.length }} 道，时间不详</small></summary>
          <dl class="metrics"><div><dt>流程已完成</dt><dd>{{ legacyCounts.completed }}</dd></div><div><dt>练习已通过</dt><dd>{{ legacyCounts.passed }}</dd></div><div><dt>仍需巩固</dt><dd>{{ legacyCounts.needs_review }}</dd></div><div><dt>练习待验证</dt><dd>{{ legacyCounts.unverified }}</dd></div></dl>
          <p class="metric-note">当前状态不计入本期完成量；流程完成与练习通过可属于同一道题，不相加。</p>
          <details class="backlog"><summary>查看这 {{ report.legacyItems.length }} 道题的已有记录</summary><ul class="progress-list"><li v-for="item in report.legacyItems" :key="item.key"><div><h3>{{ item.subject }} · {{ item.knowledgePoint || '学习内容待补充' }}</h3><p v-if="item.knowledgePointSource === 'ai'" class="topic-source">AI 归纳 · 尚未匹配教材知识点</p><p class="practice-basis">依据：{{ practiceExplanation(item) }}</p></div><div class="item-status"><span class="stage" :class="{ complete: item.stage === 'complete' }">{{ progressLabels[item.stage] }}</span><span class="practice-result" :class="item.practiceResult">{{ practiceLabels[item.practiceResult] }}</span></div></li></ul></details>
        </details>
        <section class="content-card" aria-label="学了什么"><header><h2>学了什么</h2><span>按题目查看进展</span></header><p v-if="!periodItems.length" class="empty">{{ report.coverage === 'partial' ? '这段时间没有可确认的学习条目。' : '有了学习记录后，这里会显示具体内容。' }}</p>
          <ul class="progress-list"><li v-for="item in periodItems" :key="item.key"><div><p class="subject">{{ item.subject }}</p><h3>{{ item.knowledgePoint || '学习内容待补充' }}</h3><p v-if="item.knowledgePointSource === 'ai'" class="topic-source">AI 归纳 · 尚未匹配教材知识点</p><p class="activity">{{ item.uploadedInPeriod ? '本期上传' : '此前上传' }}<template v-if="item.lastActivityAt"> · {{ formatTime(item.lastActivityAt) }} 有学习记录</template></p><details class="item-detail"><summary>查看练习依据</summary><p class="practice-basis">{{ practiceExplanation(item) }}</p></details></div><div class="item-status"><span class="stage" :class="{ complete: item.stage === 'complete' }">{{ progressLabels[item.stage] }}</span><span class="practice-result" :class="item.practiceResult">{{ practiceLabels[item.practiceResult] }}</span></div></li></ul>
        </section>
        <section class="content-card" aria-label="需要关注"><header><h2>需要关注</h2></header>
          <ul v-if="attentionItems.length" class="attention-list"><li v-for="item in attentionItems.slice(0, 3)" :key="item.key"><strong>{{ item.subject }} · {{ item.knowledgePoint || '学习内容待补充' }}<span v-if="item.knowledgePointSource === 'ai'">（AI 归纳）</span></strong><p>{{ parentNextStep(item) }}</p></li></ul><p v-else-if="report.coverage === 'complete' && periodItems.length">本期涉及的错题流程均已完成，练习已有通过记录。</p><p v-else-if="report.coverage === 'complete'">暂无本期需要关注的错题。</p><p v-else>部分进度缺少历史依据，暂不能判断是否全部完成。</p>
          <p v-if="attentionItems.length > 3" class="muted">优先展示 3 道，其余请查看上方逐题状态。</p>
          <details v-if="report.backlog.length" class="backlog"><summary>此前还有 {{ report.backlog.length }} 道待继续</summary><p class="muted">这些题在所选时段没有继续处理，不计入本期学习量。</p><ul class="progress-list"><li v-for="item in report.backlog" :key="item.key"><span>{{ item.subject }} · {{ item.knowledgePoint || '学习内容待补充' }}<template v-if="item.knowledgePointSource === 'ai'">（AI 归纳）</template></span><span class="stage">{{ progressLabels[item.stage] }}</span></li></ul></details>
          <details v-if="report.unclassified.length && !report.legacyItems.length" class="backlog"><summary>{{ report.unclassified.length }} 道旧题的时段归属无法确认</summary><p class="muted">记录不足，未计为“此前待继续”。</p><ul class="progress-list"><li v-for="item in report.unclassified" :key="item.key"><span>{{ item.subject }} · {{ item.knowledgePoint || '学习内容待补充' }}<template v-if="item.knowledgePointSource === 'ai'">（AI 归纳）</template></span><span class="stage">{{ progressLabels[item.stage] }}</span></li></ul></details>
        </section>
      </template>
    </template>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import PageHeader from '@/components/PageHeader.vue'
import request from '@/api/request'
import { getParentTaskSummaryChildren, getParentVocabularySummary } from '@/api/parent'
import { createParentTaskSummaryChildrenResource } from '@/modules/parent-task-summary-children'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from '@/modules/auth-session'
import { dateRangeError, decodeProgressReport, previousDate, progressLabels, practiceLabels, practiceExplanation, parentNextStep, summarizePractice, summarizeLegacy, shanghaiToday, type ProgressReport } from '@/modules/parent-progress-report'

const today = ref(shanghaiToday()), from = ref(today.value), to = ref(today.value), draftFrom = ref(from.value), draftTo = ref(to.value)
const preset = ref<number | null>(1), dateError = ref(''), loading = ref(false), failed = ref(false), report = ref<ProgressReport | null>(null), vocabularySummary = ref<any>(null)
const childResource = createParentTaskSummaryChildrenResource(getParentTaskSummaryChildren)
const { children, selectedChildId: selectedId, state: childState } = childResource
const isToday = computed(() => from.value === today.value && to.value === today.value)
const periodItems = computed(() => {
  const legacyKeys = new Set(report.value?.legacyItems.map(i => i.key))
  return (report.value?.items || []).filter(i => i.processedInPeriod || !legacyKeys.has(i.key))
})
const attentionItems = computed(() => periodItems.value.filter(i => parentNextStep(i))
  .sort((a, b) => Number(b.practiceResult === 'needs_review') - Number(a.practiceResult === 'needs_review')))
const masteryCounts = computed(() => summarizePractice(periodItems.value))
const periodCounts = computed(() => report.value?.coverage === 'partial' && report.value.confirmedSummary ? report.value.confirmedSummary : report.value?.summary || { processed: null, completed: null, unfinished: null })
const legacyCounts = computed(() => summarizeLegacy(report.value?.legacyItems || []))
let run = 0, controller: AbortController | undefined
function clear() { ++run; controller?.abort(); report.value = null; vocabularySummary.value = null; loading.value = false; failed.value = false }
const unsubscribe = subscribeSessionEpoch(clear)
function selectChild(event: Event) { childResource.select(Number((event.target as HTMLSelectElement).value) || null) }
function choose(days: number) {
  today.value = shanghaiToday(); preset.value = days; dateError.value = ''
  draftFrom.value = previousDate(today.value, days - 1); draftTo.value = today.value
  from.value = draftFrom.value; to.value = draftTo.value
}
function applyDates() {
  today.value = shanghaiToday(); dateError.value = dateRangeError(draftFrom.value, draftTo.value, today.value)
  if (dateError.value) return
  preset.value = null; from.value = draftFrom.value; to.value = draftTo.value
}
async function loadReport() {
  clear()
  const id = selectedId.value
  if (!id) return
  const current = run, epoch = captureSessionEpoch(), start = from.value, end = to.value
  controller = new AbortController(); loading.value = true
  try {
    const [progressResult, vocabularyResult] = await Promise.allSettled([request.get(`/parent/children/${id}/progress-report`, { params: { from: start, to: end }, signal: controller.signal }), getParentVocabularySummary(id)])
    if (current !== run || !isSessionEpochCurrent(epoch)) return
    if (progressResult.status === 'rejected') throw progressResult.reason
    report.value = decodeProgressReport(progressResult.value, start, end)
    if (vocabularyResult.status === 'fulfilled') vocabularySummary.value = vocabularyResult.value?.data ?? vocabularyResult.value
  } catch { if (current === run && isSessionEpochCurrent(epoch)) failed.value = true }
  finally { if (current === run) loading.value = false }
}
function refresh() { if (childState.value !== 'loaded') childResource.refresh(); else if (preset.value && to.value !== shanghaiToday()) choose(preset.value); else void loadReport() }
function formatTime(value: string) { return new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(value)) }
watch([selectedId, from, to], loadReport)
onMounted(childResource.refresh)
onUnmounted(() => { clear(); childResource.dispose(); unsubscribe() })
</script>

<style scoped>
.parent-report {
  max-width: 1120px;
  width: 100%;
  margin: 0 auto;
  color: var(--color-text-primary);
  font-size: var(--font-size-md);
}
.report-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: 20px; margin-bottom: 12px; }
.report-heading :deep(.page-header) { min-width: 0; margin-bottom: 0; }
.topic-source, .practice-basis { color: var(--color-text-secondary); font-size: var(--font-size-sm); line-height: 1.7; margin: 6px 0 0; }
.practice-basis { max-width: 65ch; }
.attention-list { list-style: none; margin: 8px 0 0; padding: 0; }
.attention-list li { padding: 12px 0; border-bottom: 1px solid var(--color-border-light); overflow-wrap: anywhere; }
.attention-list li:last-child { border-bottom: 0; padding-bottom: 0; }
.attention-list strong { font-size: var(--font-size-md); font-weight: var(--font-weight-semibold); }
.attention-list p { margin: 4px 0 0; color: var(--color-text-regular); font-size: var(--font-size-sm); line-height: 1.7; }
h2, h3 { text-wrap: balance; }
button, input, select { font: inherit; }
button {
  cursor: pointer;
  border: 1px solid var(--color-control-border);
  border-radius: var(--radius-button);
  background: var(--color-bg-card);
  padding: 9px 16px;
  color: var(--color-text-primary);
  min-height: 44px;
  transition: background-color var(--transition-fast), border-color var(--transition-fast);
}
button:hover:not(:disabled) { background: var(--color-secondary-bg); border-color: var(--color-brand-ink); }
button:active:not(:disabled) { background: var(--color-bg-secondary); }
button:disabled { opacity: .6; cursor: wait; }
button:focus-visible, input:focus-visible, select:focus-visible, summary:focus-visible { outline: 3px solid var(--color-focus-ring); outline-offset: 3px; }
.refresh { white-space: nowrap; flex-shrink: 0; }
.date-panel { display: flex; align-items: center; gap: 12px 16px; flex-wrap: wrap; }
.presets { display: flex; gap: 6px; }
.presets .selected, .primary-button { background: var(--gradient-sun); color: var(--color-text-on-bright); border-color: transparent; font-weight: var(--font-weight-bold); }
.presets .selected:hover, .primary-button:hover:not(:disabled) { background: var(--gradient-sun); border-color: var(--color-focus-ring); }
.custom-range { margin-left: auto; }
.custom-range summary, .metric-detail summary, .item-detail summary { cursor: pointer; color: var(--color-text-secondary); font-size: var(--font-size-sm); line-height: 1.5; }
.custom-range summary:hover, .metric-detail summary:hover, .item-detail summary:hover { color: var(--color-brand-ink); }
.custom-dates { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
.custom-range .custom-dates { margin-top: 10px; }
.custom-dates label { display: flex; align-items: center; gap: 8px; color: var(--color-text-regular); font-size: var(--font-size-sm); }
input, select { min-width: 0; border: 1px solid var(--color-control-border); border-radius: var(--radius-md); padding: 8px; background: var(--color-bg-card); color: var(--color-text-primary); min-height: 44px; box-sizing: border-box; }
input:hover, select:hover { border-color: var(--color-brand-ink); }
.period-caption, .metric-note, .muted, footer { font-size: var(--font-size-sm); color: var(--color-text-secondary); line-height: 1.7; }
.period-caption { margin: 8px 0 16px; }
.learner-select { display: flex; gap: 12px; align-items: center; margin-bottom: 16px; }
.state-card, .content-card, .overview { border: 1px solid var(--color-border); border-radius: var(--radius-lg); background: var(--color-bg-card); padding: 24px; margin-bottom: 20px; }
.section-kicker { display: flex; align-items: center; gap: 8px; font-size: var(--font-size-md); color: var(--color-text-regular); margin: 0 0 10px; }
.overview h2 { font-size: var(--font-size-2xl); font-weight: var(--font-weight-extrabold); line-height: 1.5; margin: 0 0 20px; }
.metrics { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); margin: 0; padding: 20px 0 0; border-top: 1px solid var(--color-border-light); }
.metrics > div { display: flex; flex-direction: column; gap: 8px; padding: 0 20px; border-left: 1px solid var(--color-border-light); }
.metrics > div:first-child { padding-left: 0; border-left: 0; }
.metrics dt { font-size: var(--font-size-sm); color: var(--color-text-secondary); }
.metrics dd { font-size: var(--font-size-3xl); font-weight: var(--font-weight-extrabold); font-variant-numeric: tabular-nums; line-height: 1.2; margin: 0; }
.metric-complete dd { color: var(--color-brand-ink); }
.metric-note { margin: 18px 0 0; }
.mastery-summary { border-top: 1px solid var(--color-border-light); margin-top: 20px; padding-top: 20px; }
.mastery-summary h3 { font-size: var(--font-size-lg); margin: 0 0 12px; }
.mastery-distribution { display: flex; height: 16px; overflow: hidden; border-radius: var(--radius-sm); margin-bottom: 14px; }
.distribution-segment { min-width: 0; }
.distribution-swatch { display: inline-block; width: 8px; height: 8px; border-radius: 2px; margin-right: 6px; }
.distribution-segment.passed, .distribution-swatch.passed { background: var(--color-secondary); }
.distribution-segment.needs_review, .distribution-swatch.needs_review { background: var(--color-primary); }
.distribution-segment.unverified, .distribution-swatch.unverified { background: var(--color-control-border); }
.mastery-counts { display: flex; flex-wrap: wrap; gap: 12px 16px; margin: 0; }
.mastery-counts > div { display: flex; align-items: baseline; gap: 8px; }
.mastery-counts dt, .mastery-counts dd span { font-size: var(--font-size-sm); color: var(--color-text-secondary); font-weight: var(--font-weight-regular); }
.mastery-counts dd { font-size: var(--font-size-lg); font-weight: var(--font-weight-bold); margin: 0; font-variant-numeric: tabular-nums; }
.metric-detail { margin-top: 14px; }
.metric-detail p { margin: 8px 0 0; color: var(--color-text-secondary); font-size: var(--font-size-sm); line-height: 1.7; }
.item-status { display: flex; align-items: flex-end; flex-direction: column; gap: 8px; flex-shrink: 0; max-width: 130px; }
.practice-result { font-size: var(--font-size-sm); line-height: 1.5; color: var(--color-text-secondary); }
.passed { color: var(--color-brand-ink); }
.needs_review { color: var(--color-focus-ring); }
.content-card header { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.content-card h2 { font-size: var(--font-size-xl); margin: 0; }
.vocabulary-days { display: flex; flex-wrap: wrap; gap: 8px; list-style: none; margin: 18px 0 0; padding: 0; }
.vocabulary-days li { display: grid; gap: 3px; min-width: 110px; padding: 10px; border: 1px solid var(--color-border-light); border-radius: var(--radius-md); color: var(--color-text-secondary); font-size: var(--font-size-sm); }
.vocabulary-days strong { color: var(--color-text-primary); }
.content-card header span { font-size: var(--font-size-sm); color: var(--color-text-secondary); }
.legacy-evidence { padding: 0; }
.legacy-evidence > summary { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; padding: 20px 24px; cursor: pointer; list-style: none; }
.legacy-evidence > summary::-webkit-details-marker { display: none; }
.legacy-evidence > summary::after { content: '+'; color: var(--color-text-secondary); font-size: var(--font-size-lg); line-height: 1; }
.legacy-evidence[open] > summary { border-bottom: 1px solid var(--color-border-light); }
.legacy-evidence[open] > summary::after { content: '×'; }
.legacy-evidence > summary span { color: var(--color-text-primary); font-size: var(--font-size-lg); font-weight: var(--font-weight-semibold); }
.legacy-evidence > summary small { color: var(--color-text-secondary); font-size: var(--font-size-sm); }
.legacy-evidence > .metrics, .legacy-evidence > .backlog { margin-left: 24px; margin-right: 24px; }
.progress-list { list-style: none; margin: 4px 0 0; padding: 0; }
.progress-list li { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 16px 0; border-bottom: 1px solid var(--color-border-light); }
.progress-list li:last-child { border-bottom: 0; padding-bottom: 0; }
.progress-list li > div, .backlog .progress-list li > span:first-child { min-width: 0; overflow-wrap: anywhere; }
.subject { display: inline-block; font-size: var(--font-size-sm); color: color-mix(in oklch, var(--color-brand-blue-dark) 85%, black); background: var(--color-brand-blue-bg); border-radius: var(--radius-sm); padding: 2px 7px; margin: 0 0 6px; }
.progress-list h3 { font-size: var(--font-size-lg); color: var(--color-text-primary); margin: 0; font-weight: var(--font-weight-semibold); overflow-wrap: anywhere; }
.activity { font-size: var(--font-size-sm); line-height: 1.6; color: var(--color-text-secondary); margin: 6px 0 0; }
.item-detail { margin-top: 8px; }
.item-detail .practice-basis { margin-top: 6px; }
.stage { font-size: var(--font-size-sm); line-height: 1.5; background: var(--color-primary-bg); color: var(--color-focus-ring); padding: 5px 10px; border-radius: var(--radius-sm); flex-shrink: 0; }
.stage.complete { background: var(--color-secondary-bg); color: var(--color-brand-ink); }
.content-card > p { line-height: 1.7; font-size: var(--font-size-md); }
.backlog { border-top: 1px solid var(--color-border-light); margin-top: 16px; padding-top: 10px; }
.backlog summary { cursor: pointer; font-size: var(--font-size-md); padding: 12px 0; line-height: 1.5; }
.backlog summary:hover { color: var(--color-brand-ink); }
.backlog .progress-list li { font-size: var(--font-size-sm); }
.coverage { border: 1px solid var(--color-control-border); border-radius: var(--radius-md); background: var(--color-primary-bg); padding: 12px 16px; color: var(--color-focus-ring); font-size: var(--font-size-sm); line-height: 1.7; }
.error { color: color-mix(in oklch, var(--color-danger) 60%, black); font-size: var(--font-size-sm); margin: 0; width: 100%; }
.empty { color: var(--color-text-secondary); }
footer { margin-top: 24px; }
footer p { margin: 4px 0; }
.state-card button { margin-left: 12px; }
/* 按内容区宽度折行，兼顾窄桌面展开侧栏的情况。 */
@container (max-width: 680px) {
  .report-heading { gap: 12px; margin-bottom: 20px; }
  .refresh { font-size: var(--font-size-sm); padding: 8px 12px; }
  .date-panel { display: block; }
  .presets { margin-bottom: 12px; }
  .custom-range { margin-left: 0; }
  .custom-range[open] { margin-top: 12px; }
  .custom-dates { gap: 8px; }
  .custom-dates label { flex: 1; min-width: 130px; gap: 6px; }
  .custom-dates input { width: 100%; padding: 8px 4px; font-size: var(--font-size-sm); }
  .custom-dates button { padding: 8px 16px; }
  .state-card, .content-card, .overview { padding: 20px 16px; }
  .overview h2 { font-size: var(--font-size-xl); }
  .metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); row-gap: 20px; }
  .metrics > div { padding: 0 16px; }
  .metrics > div:nth-child(odd) { padding-left: 0; border-left: 0; }
  .metrics dd { font-size: var(--font-size-2xl); }
  .progress-list li { align-items: flex-start; gap: 10px; }
  .stage { padding: 5px 7px; max-width: 100px; white-space: normal; }
  .content-card header { align-items: baseline; flex-wrap: wrap; gap: 4px 12px; }
  .legacy-evidence > summary { padding: 16px; }
  .legacy-evidence > .metrics, .legacy-evidence > .backlog { margin-left: 16px; margin-right: 16px; }
}
@media (prefers-reduced-motion: reduce) { button { transition: none; } }
</style>
