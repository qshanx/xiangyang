<template>
  <main class="practice-report">
    <header class="report-heading">
      <div><p class="eyebrow">每一点进步，都值得看见</p><h1>孩子的学习报告</h1><p class="subtitle">最近 7 天 · 看看错题练习的真实结果</p></div>
      <button class="refresh" :disabled="loading" @click="refresh">{{ loading ? '正在更新…' : '刷新报告' }}</button>
    </header>
    <section v-if="children.state.value === 'failed'" class="empty" role="status">暂时无法读取学习信息，请刷新重试。</section>
    <section v-else-if="children.state.value === 'loaded' && !children.children.value.length" class="empty">当前账号还没有可查看的学习记录。</section>
    <template v-else>
      <label v-if="canSelect" class="picker">查看报告
        <select :value="children.selectedChildId.value ?? ''" @change="selectChild"><option value="" disabled>选择孩子</option><option v-for="child in children.children.value" :key="child.id" :value="child.id">{{ child.name }}</option></select>
      </label>
      <section v-if="loading" class="empty" role="status">正在整理练习记录…</section>
      <section v-else-if="failed" class="empty" role="alert">练习记录暂时没有加载出来，请刷新重试。</section>
      <template v-else-if="report">
        <p class="period">{{ date(report.period.from) }} — {{ date(report.period.until) }}<span>更新于 {{ time(report.generatedAt) }}</span></p>
        <p v-if="report.coverage === 'partial'" class="coverage" role="status">部分练习来源暂未接入，以下仅展示已读取的记录，暂不能代表全部练习。</p>
        <section class="numbers" aria-label="最近七天练习结果">
          <div><strong>{{ report.summary.practiced }}</strong><span>练过的错题</span></div>
          <div><strong>{{ report.summary.corrected }}</strong><span>原题订正正确</span></div>
          <div><strong>{{ report.summary.needsPractice }}</strong><span>原题还需练习</span></div>
        </section>
        <p class="note">原题以这 7 天内最后一次订正为准，订正正确不等于已经掌握。<template v-if="report.summary.variantOnly">另有 {{ report.summary.variantOnly }} 道仅记录了变式练习。</template></p>
        <section class="records">
          <h2>最近练了什么</h2>
          <div v-if="!report.items.length" class="empty">这 7 天还没有读取到已提交的错题练习。<p>孩子提交订正或变式练习后，结果会出现在这里。</p></div>
          <article v-for="(item, index) in report.items" :key="index" class="record">
            <div class="record-heading"><h3>{{ item.subject }} · {{ item.knowledgePoint || '知识点待补充' }}</h3><span class="badge" :class="item.correction">{{ correctionLabel[item.correction] }}</span></div>
            <p v-if="item.variant.answered">变式练习提交 {{ item.variant.answered }} 次，其中 {{ item.variant.correct }} 次答对。</p>
            <p v-else>暂时没有后续变式练习结果。</p>
            <time>最近练习：{{ date(item.lastPracticedAt) }} {{ time(item.lastPracticedAt) }}</time>
          </article>
        </section>
        <section class="guidance" aria-label="给家长的话">
          <p class="eyebrow">陪孩子，往前走一点</p><h2>给家长的一句话</h2>
          <template v-if="guidance"><p>{{ guidance.focus }} {{ guidance.supportAction }}</p><blockquote v-if="guidance.communicationScript">“{{ guidance.communicationScript }}”</blockquote><small>AI 支持建议 · 依据上方练习摘要生成，仅供参考</small></template>
          <template v-else><p>{{ report.summary.practiced ? '可以请孩子说说：这次哪一步弄明白了，哪一步还想再试试？先听孩子说，再一起决定下一步。' : '暂时还没有足够的练习结果。可以和孩子聊聊最近在学什么，等有提交记录后再一起回顾。' }}</p><small>{{ guidanceLoading ? 'AI 正在整理建议，练习结果可先查看。' : '通用陪伴提示 · 不代表对孩子学习表现的判断' }}</small></template>
        </section>
      </template>
    </template>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import request from '@/api/request'
import { getParentTaskSummaryChildren } from '@/api/parent'
import { createParentTaskSummaryChildrenResource } from '@/modules/parent-task-summary-children'
import { decodePracticeReport, unwrap, type PracticeReport } from '@/modules/parent-practice-report'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from '@/modules/auth-session'
const children = createParentTaskSummaryChildrenResource(getParentTaskSummaryChildren)
const report = ref<PracticeReport | null>(null)
const failed = ref(false), fetching = ref(false), guidanceLoading = ref(false)
const guidance = ref<{ focus: string; supportAction: string; communicationScript: string | null } | null>(null)
const loading = computed(() => children.state.value === 'loading' || fetching.value)
const canSelect = computed(() => children.children.value.length > 0 && children.children.value.every(child => child.accessMode === 'guardian_binding'))
let controller: AbortController | undefined, run = 0
function clear() { ++run; controller?.abort(); report.value = null; guidance.value = null; failed.value = false; fetching.value = false; guidanceLoading.value = false }
async function load(id: number | null) {
  clear(); if (!id) return
  const current = run, epoch = captureSessionEpoch()
  controller = new AbortController(); const signal = controller.signal
  const valid = () => current === run && isSessionEpochCurrent(epoch)
  fetching.value = true
  try {
    const result = decodePracticeReport(await request.get(`/parent/children/${id}/practice-report`, { signal, timeout: 20000 }))
    if (!valid()) return
    report.value = result; fetching.value = false
    if (!result.summary.practiced || result.coverage !== 'complete') return
    guidanceLoading.value = true
    try {
      const value = unwrap(await request.get(`/parent/children/${id}/practice-report-guidance`, { signal, timeout: 15000 }))
      if (valid() && value?.status === 'ready' && typeof value.focus === 'string' && value.focus.length <= 200
        && typeof value.supportAction === 'string' && value.supportAction.length <= 200
        && (value.communicationScript === null || typeof value.communicationScript === 'string' && value.communicationScript.length <= 300)) {
        guidance.value = { focus: value.focus, supportAction: value.supportAction, communicationScript: value.communicationScript }
      }
    } catch { /* Facts remain readable when advice is unavailable. */ }
  } catch { if (valid()) failed.value = true }
  finally { if (valid()) { fetching.value = false; guidanceLoading.value = false } }
}
function refresh() { clear(); children.refresh() }
function selectChild(event: Event) { children.select(Number((event.target as HTMLSelectElement).value)) }
watch(() => children.selectedChildId.value, id => void load(id))
const unsubscribe = subscribeSessionEpoch(clear)
onMounted(refresh)
onUnmounted(() => { clear(); children.dispose(); unsubscribe() })
const correctionLabel = { correct: '原题订正正确', incorrect: '原题还需练习', unrecorded: '原题结果未记录' }
const date = (s: string) => new Date(s).toLocaleDateString('zh-CN', { timeZone: 'Asia/Shanghai', month: 'numeric', day: 'numeric' })
const time = (s: string) => new Date(s).toLocaleTimeString('zh-CN', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hour12: false })
</script>

<style scoped>
.practice-report{max-width:820px;margin:0 auto;padding:12px 0 40px;color:var(--color-text-primary)}
.report-heading{display:flex;justify-content:space-between;align-items:center;gap:18px;margin-bottom:28px}.eyebrow{font-size:12px;color:var(--color-text-secondary);letter-spacing:.06em;margin:0 0 10px}h1{font-size:28px;line-height:1.3;margin:0;font-weight:700}h2{font-size:19px;margin:0 0 18px}h3{font-size:16px;margin:0;overflow-wrap:anywhere}.subtitle,.period,.note,.record p,.empty,.guidance p{color:var(--color-text-secondary);line-height:1.8}.subtitle{margin:10px 0 0;font-size:14px}.refresh,select{border:1px solid var(--color-border);border-radius:10px;background:var(--color-bg-card);padding:10px 16px;color:inherit;font:inherit;cursor:pointer}.refresh:disabled{opacity:.6;cursor:wait}.period{display:flex;justify-content:space-between;font-size:12px;gap:12px}.numbers{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));border-radius:18px;background:var(--color-bg-card);padding:26px 12px;border:1px solid var(--color-border-light)}.numbers div{text-align:center;border-right:1px solid var(--color-border-light)}.numbers div:last-child{border:0}.numbers strong{display:block;font-size:36px;font-weight:600;color:var(--color-primary-dark)}.numbers span{display:block;font-size:13px;margin-top:8px}.note{font-size:12px;margin:12px 0 30px}.record{background:var(--color-bg-card);border:1px solid var(--color-border-light);border-radius:14px;padding:20px;margin-bottom:12px}.record-heading{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}.badge{font-size:12px;white-space:nowrap;padding:4px 8px;border-radius:6px;background:var(--color-secondary-bg);color:var(--color-secondary-dark)}.badge.correct{background:var(--el-color-success-light-9);color:var(--color-success)}.badge.incorrect{background:var(--color-primary-bg);color:var(--color-warning)}.record p{font-size:14px;margin:14px 0 8px}.record time{font-size:12px;color:var(--color-text-secondary)}.guidance{margin-top:28px;padding:24px;border-radius:16px;background:var(--color-secondary-bg);border:1px solid var(--color-border-light)}.guidance p{font-size:15px}.guidance blockquote{margin:16px 0;border-left:3px solid var(--color-secondary-light);padding-left:14px;line-height:1.8}.guidance small{font-size:12px;color:var(--color-text-secondary)}.empty{padding:30px 20px;background:var(--color-bg-card);border-radius:14px;font-size:14px}.empty p{margin-bottom:0}.coverage{padding:12px 16px;background:var(--color-primary-bg);color:var(--color-warning);font-size:13px;line-height:1.7;border-radius:10px}.picker{display:flex;gap:12px;align-items:center;margin:0 0 20px;font-size:14px}button:focus-visible,select:focus-visible{outline:2px solid var(--color-focus-ring);outline-offset:3px}
@media(max-width:600px){h1{font-size:23px}.practice-report{padding-top:0}.report-heading{gap:10px;align-items:flex-start}.refresh{font-size:12px;padding:9px;white-space:nowrap}.record-heading{flex-direction:column;gap:10px}.numbers{padding:20px 5px}.numbers strong{font-size:30px}.numbers span{font-size:11px}.period{flex-direction:column;gap:0}.guidance,.record{padding:18px}.subtitle{font-size:12px}}
</style>
