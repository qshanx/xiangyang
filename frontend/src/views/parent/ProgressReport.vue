<template>
  <main class="parent-report">
    <header class="report-heading"><div><p class="eyebrow">每一点进步，都看得见</p><h1>学习报告</h1><p>了解孩子学了什么，以及错题处理到哪一步。</p></div><button class="refresh" :disabled="loading" @click="refresh">刷新报告</button></header>
    <section class="date-panel" aria-label="报告时间范围">
      <div class="presets"><button v-for="n in [1, 7, 30]" :key="n" :class="{ selected: preset === n }" :aria-pressed="preset === n" @click="choose(n)">{{ n === 1 ? '今天' : `近 ${n} 天` }}</button></div>
      <form class="custom-dates" @submit.prevent="applyDates"><label>从<input v-model="draftFrom" type="date" aria-label="开始日期" :max="today" /></label><label>至<input v-model="draftTo" type="date" aria-label="结束日期" :max="today" /></label><button type="submit">查看</button></form>
      <p v-if="dateError" class="error" role="alert">{{ dateError }}</p>
    </section>
    <p class="period-caption">{{ from }} 至 {{ to }} · 北京时间 · 最长可查看 90 天</p>
    <p v-if="childState === 'loading'" role="status">正在读取账号信息…</p>
    <section v-else-if="childState === 'failed'" class="state-card" role="alert">账号授权信息加载失败。<button @click="childResource.refresh">重试</button></section>
    <section v-else-if="!children.length" class="state-card">当前没有可查看的学习记录账号。</section>
    <template v-else>
      <label v-if="children.length > 1 || children[0]?.accessMode !== 'shared_self'" class="learner-select">查看孩子<select :value="selectedId ?? ''" @change="selectChild"><option value="">请选择孩子</option><option v-for="child in children" :key="child.id" :value="child.id">{{ child.name }}</option></select></label>
      <p v-if="loading" class="state-card" role="status">正在整理这段时间的学习记录…</p>
      <section v-else-if="failed" class="state-card" role="alert">报告加载失败，请稍后重试。<button @click="loadReport">重试</button></section>
      <template v-else-if="report">
        <p v-if="report.coverage === 'partial'" class="coverage" role="status">部分旧记录未保存完整时间，无法准确还原这一时段的全部进展。缺少依据的数字显示为“—”。</p>
        <section class="overview" aria-label="学习概况"><p class="section-kicker">{{ isToday ? '今天' : '所选时段' }}的错题进展</p>
          <h2 v-if="report.coverage === 'complete' && !report.items.length">{{ isToday ? '今天' : '这段时间' }}暂无错题学习记录</h2>
          <h2 v-else-if="report.coverage === 'complete'">处理了 {{ report.summary.processed }} 道错题，完成 {{ report.summary.completed }} 道</h2>
          <h2 v-else>已有学习进展，部分历史记录待补充</h2>
          <div class="metrics"><div><strong>{{ report.summary.uploaded }}</strong><span>新上传</span></div><div><strong>{{ report.summary.processed ?? '—' }}</strong><span>实际处理</span></div><div><strong>{{ report.summary.completed ?? '—' }}</strong><span>流程完成</span></div><div><strong>{{ report.summary.unfinished ?? '—' }}</strong><span>本期仍在进行</span></div></div>
          <p class="metric-note">单位：道。同一道题重复作答只算一道；完成的题可能来自此前上传。</p>
        </section>
        <section class="content-card" aria-label="学了什么"><header><h2>学了什么</h2><span>按题目查看进展</span></header><p v-if="!report.items.length" class="empty">{{ report.coverage === 'partial' ? '这段时间没有可确认的学习条目。' : '有了学习记录后，这里会显示具体内容。' }}</p>
          <ul class="progress-list"><li v-for="item in report.items" :key="item.key"><div><p class="subject">{{ item.subject }}</p><h3>{{ item.knowledgePoint || '知识点暂未关联' }}</h3><p class="activity">{{ item.uploadedInPeriod ? '本期上传' : '此前上传' }}<template v-if="item.lastActivityAt"> · {{ formatTime(item.lastActivityAt) }} 有学习记录</template></p></div><span class="stage" :class="{ complete: item.stage === 'complete' }">{{ progressLabels[item.stage] }}</span></li></ul>
        </section>
        <section class="content-card" aria-label="需要关注"><header><h2>需要关注</h2></header>
          <p v-if="pending.length">本期有 {{ pending.length }} 道错题仍在进行，可以了解一下孩子下一步准备做什么。</p><p v-else-if="report.coverage === 'complete' && report.items.length">本期涉及的错题流程均已完成。</p><p v-else-if="report.coverage === 'complete'">暂无本期需要关注的错题。</p><p v-else>部分进度缺少历史依据，暂不能判断是否全部完成。</p>
          <details v-if="report.backlog.length" class="backlog"><summary>此前还有 {{ report.backlog.length }} 道待继续</summary><p class="muted">这些题在所选时段没有继续处理，不计入本期学习量。</p><ul class="progress-list"><li v-for="item in report.backlog" :key="item.key"><span>{{ item.subject }} · {{ item.knowledgePoint || '知识点暂未关联' }}</span><span class="stage">{{ progressLabels[item.stage] }}</span></li></ul></details>
          <details v-if="report.unclassified.length" class="backlog"><summary>{{ report.unclassified.length }} 道旧题的时段归属无法确认</summary><p class="muted">记录不足，未计为“此前待继续”。</p><ul class="progress-list"><li v-for="item in report.unclassified" :key="item.key"><span>{{ item.subject }} · {{ item.knowledgePoint || '知识点暂未关联' }}</span><span class="stage">{{ progressLabels[item.stage] }}</span></li></ul></details>
        </section>
        <footer>进度截至 {{ formatTime(report.period.asOf) }} · 流程完成表示本轮学习已完成，不等同于长期掌握。</footer>
      </template>
    </template>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import request from '@/api/request'
import { getParentTaskSummaryChildren } from '@/api/parent'
import { createParentTaskSummaryChildrenResource } from '@/modules/parent-task-summary-children'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from '@/modules/auth-session'
import { dateRangeError, decodeProgressReport, previousDate, progressLabels, shanghaiToday, type ProgressReport } from '@/modules/parent-progress-report'

const today = ref(shanghaiToday()), from = ref(today.value), to = ref(today.value), draftFrom = ref(from.value), draftTo = ref(to.value)
const preset = ref<number | null>(1), dateError = ref(''), loading = ref(false), failed = ref(false), report = ref<ProgressReport | null>(null)
const childResource = createParentTaskSummaryChildrenResource(getParentTaskSummaryChildren)
const { children, selectedChildId: selectedId, state: childState } = childResource
const isToday = computed(() => from.value === today.value && to.value === today.value)
const pending = computed(() => report.value?.items.filter(i => !['complete', 'unknown'].includes(i.stage)) || [])
let run = 0, controller: AbortController | undefined
function clear() { ++run; controller?.abort(); report.value = null; loading.value = false; failed.value = false }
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
    const value = await request.get(`/parent/children/${id}/progress-report`, { params: { from: start, to: end }, signal: controller.signal })
    if (current !== run || !isSessionEpochCurrent(epoch)) return
    report.value = decodeProgressReport(value, start, end)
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
.parent-report{max-width:1060px;margin:0 auto;padding:28px 28px 44px;color:#31452f}.report-heading{display:flex;align-items:center;justify-content:space-between;gap:20px;margin-bottom:24px}.eyebrow,.section-kicker{font-size:13px;color:#61764c;margin:0 0 8px}.report-heading h1{font-size:28px;line-height:1.3;margin:0 0 8px}.report-heading p:not(.eyebrow){font-size:14px;color:#667461;margin:0}button,input,select{font:inherit}button{cursor:pointer;border:1px solid #cdd8c7;border-radius:8px;background:white;padding:9px 15px;color:#345030;min-height:42px}button:disabled{opacity:.6;cursor:wait}button:focus-visible,input:focus-visible,select:focus-visible,summary:focus-visible{outline:2px solid #4c792d;outline-offset:3px}.refresh{white-space:nowrap}.date-panel{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}.presets{display:flex;gap:6px}.presets .selected{background:#3e632f;color:white;border-color:#3e632f}.custom-dates{display:flex;gap:10px;align-items:center}.custom-dates label{display:flex;align-items:center;gap:6px;color:#667461;font-size:13px}input,select{min-width:0;border:1px solid #cdd8c7;border-radius:8px;padding:9px;background:white;color:#31452f;min-height:42px;box-sizing:border-box}.period-caption,.metric-note,.muted,footer{font-size:12px;color:#6d7968;line-height:1.7}.period-caption{margin:12px 0 22px}.learner-select{display:flex;gap:12px;align-items:center;margin-bottom:16px}.state-card,.content-card,.overview{border:1px solid #e0e7da;border-radius:16px;background:#fff;padding:24px;margin-bottom:18px}.overview{background:#f2f6ec}.overview h2{font-size:21px;line-height:1.5;margin:0 0 24px}.metrics{display:grid;grid-template-columns:repeat(4,1fr);gap:18px}.metrics>div{display:flex;flex-direction:column;gap:6px}.metrics strong{font-size:34px;font-variant-numeric:tabular-nums;line-height:1.2}.metrics span{font-size:13px;color:#667461}.metric-note{margin:20px 0 0}.content-card header{display:flex;align-items:center;justify-content:space-between;gap:12px}.content-card h2{font-size:18px;margin:0}.content-card header span{font-size:12px;color:#6d7968}.progress-list{list-style:none;margin:6px 0 0;padding:0}.progress-list li{display:flex;align-items:center;justify-content:space-between;gap:18px;padding:18px 0;border-bottom:1px solid #eef1ea}.progress-list li:last-child{border:0;padding-bottom:0}.subject{font-size:12px;color:#6d7968;margin:0 0 4px}.progress-list h3{font-size:16px;margin:0;font-weight:600;overflow-wrap:anywhere}.activity{font-size:12px;color:#778171;margin:7px 0 0}.stage{font-size:12px;background:#f4f1e8;color:#766333;padding:6px 10px;border-radius:6px;flex-shrink:0}.stage.complete{background:#edf4e6;color:#41682f}.content-card>p{line-height:1.7;font-size:14px}.backlog{border-top:1px solid #e9eee3;margin-top:18px;padding-top:16px}.backlog summary{cursor:pointer;font-size:14px;padding:4px 0}.backlog .progress-list li{font-size:13px}.coverage{border-left:3px solid #b69e5a;background:#faf6e9;padding:12px 16px;color:#736443;font-size:13px;line-height:1.7}.error{color:#a74438;font-size:13px;margin:0;width:100%}.empty{color:#75816e}footer{text-align:center;margin-top:22px}.state-card button{margin-left:12px}
@media(max-width:680px){.parent-report{padding:20px 14px 32px}.report-heading{align-items:flex-start;gap:10px}.report-heading h1{font-size:24px}.report-heading p:not(.eyebrow){max-width:230px;font-size:13px}.refresh{font-size:12px;padding:7px 10px}.date-panel{display:block}.presets{margin-bottom:12px}.custom-dates{gap:6px;flex-wrap:wrap}.custom-dates label{flex:1;min-width:125px;gap:4px}.custom-dates input{width:100%;padding:8px 4px;font-size:12px}.custom-dates button{padding:8px 12px}.state-card,.content-card,.overview{padding:18px 16px;border-radius:12px}.overview h2{font-size:18px}.metrics{grid-template-columns:repeat(2,1fr);gap:22px}.metrics strong{font-size:30px}.progress-list li{align-items:flex-start;gap:10px}.stage{font-size:11px;padding:5px 7px;max-width:105px;white-space:normal}.content-card header span{font-size:11px}.backlog .progress-list li>span:first-child{min-width:0;overflow-wrap:anywhere}}
</style>
