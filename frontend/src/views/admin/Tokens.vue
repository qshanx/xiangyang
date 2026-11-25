<template>
  <div class="teacher-page ai-statistics">
    <div class="filters">
      <label>时间范围<select v-model="days" @change="load"><option :value="1">最近 24 小时</option><option :value="7">最近 7 天</option><option :value="30">最近 30 天</option></select></label>
      <label>用途<select v-model="operation" @change="load"><option value="">全部用途</option><option v-for="item in operations" :key="item" :value="item">{{ operationLabel(item) }}</option></select></label>
      <label>模型<select v-model="model" @change="load"><option value="">全部模型</option><option v-for="item in models" :key="item" :value="item">{{ sampleLabel(item) }}</option></select></label>
      <label>请求编号<input v-model="traceId" placeholder="粘贴关联编号" maxlength="36" @keyup.enter="load" /></label>
      <el-button :loading="loading" @click="load">刷新</el-button>
    </div>
    <p class="explanation">当前记录错题、拍题学习及普通 AI 教练调用；上下文准备单独统计，不计作模型请求。每次模型选择尝试单独计数，包含失败与重试；旧版辅导的格式修复包含在同次尝试内。模型耗时不含上传、上下文准备及浏览器渲染；上下文准备包含历史消息、指令和教材检索。首次正文只统计实际收到正文的流式调用。历史未记录的数据不补算。</p>
    <p class="explanation">错题、拍题学习和 AI 教练浏览器耗时另计，不计作模型调用；AI 教练从点击发送起算，首次可见帧是页面更新后的绘制机会近似值。服务端详情中的时间点均从接收请求起算，保存耗时为累计用时，不要相加；模型读取区间包含流式保存造成的等待。请求编号可关联记录；客户端数据为上报值，缺失不补零。</p>
    <div v-if="error" role="alert" class="error">{{ error }} <button @click="load">重试</button></div>
    <p v-else-if="loading" role="status">正在读取统计…</p>
    <template v-else-if="data">
      <p v-if="!data.groups.length" class="empty" role="status">此筛选范围内暂无调用记录。启用统计后，新调用会自动记录。</p>
      <template v-else>
        <h2>调用概览</h2>
        <p class="explanation">最多展示 200 个分组。完整耗时的平均与 P95 包含失败、超时和中断；首帧 P95 仅统计成功且有首帧记录的浏览器样本。</p>
        <div class="table-scroll" tabindex="0" aria-label="调用概览，可左右滚动">
          <table><thead><tr><th>用途 / 模型</th><th>通道</th><th>调用数</th><th>成功率</th><th>平均耗时</th><th>P95 耗时</th><th>平均首次正文 / P95</th><th>首帧 P95</th><th>失败 / 超时 / 中断</th></tr></thead>
            <tbody><tr v-for="(row, index) in data.groups" :key="index"><td>{{ operationLabel(row.operation) }}<small>{{ sampleLabel(row.modelCode) }}</small></td><td>{{ row.operation === 'coach_client_chat' || row.operation.startsWith('wrongbook_client_') || row.operation.startsWith('photo_client_') ? '浏览器' : row.provider === 'internal' ? '应用服务' : routeLabel(row.route) }}<small>{{ row.streaming ? '流式' : '非流式' }}</small></td><td>{{ row.count }}</td><td>{{ (row.succeeded / row.count * 100).toFixed(1) }}%</td><td>{{ duration(row.averageMs) }}</td><td>{{ duration(row.p95Ms) }}</td><td>{{ duration(row.firstContentMs) }} / {{ duration(row.firstContentP95Ms) }}<small>{{ row.firstContentSamples }} 个样本</small></td><td>{{ duration(row.firstFrameP95Ms) }}<small v-if="row.firstFrameSamples">{{ row.firstFrameSamples }} 个成功样本</small></td><td>{{ failureCounts(row) }}</td></tr></tbody>
          </table>
        </div>
        <h2>最近 50 次调用</h2>
        <div class="table-scroll" tabindex="0" aria-label="最近调用，可左右滚动">
          <table><thead><tr><th>记录时间</th><th>用途 / 模型</th><th>状态</th><th>完整耗时</th><th>首次正文</th><th>分段详情 / 关联请求</th></tr></thead><tbody><tr v-for="row in data.recent" :key="row.id"><td>{{ new Date(row.createdAt).toLocaleString('zh-CN') }}</td><td>{{ operationLabel(row.operation) }}<small>{{ sampleLabel(row.modelCode) }}</small></td><td>{{ outcomeLabel(row) }}</td><td>{{ duration(row.elapsedMs) }}</td><td>{{ duration(row.firstContentMs) }}</td><td><template v-if="row.details"><small v-for="line in latencyDetails(row.details, row.operation)" :key="line">{{ line }}</small><button v-if="row.details.traceId" @click="traceId=String(row.details.traceId);operation='';model='';load()">{{ row.details.traceId }}</button></template><span v-else>—</span></td></tr></tbody></table>
        </div>
      </template>
      <p class="explanation">统计截至 {{ new Date(data.asOf).toLocaleString('zh-CN') }} · — 表示未记录或不适用。</p>
    </template>
  </div>
</template>
<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import request from '@/api/request'
interface Group { provider: string; operation: string; modelCode: string; route: string; streaming: boolean; count: number; succeeded: number; failed: number; timedOut?: number; cancelled: number; averageMs: number; p95Ms: number; firstContentMs: number | null; firstContentSamples: number; firstContentP95Ms: number | null; firstFrameP95Ms: number | null; firstFrameSamples: number }
interface Recent { details?: Record<string, unknown> | null; id: number; operation: string; modelCode: string; outcome: string; timedOut?: boolean; elapsedMs: number; firstContentMs: number | null; createdAt: string }
interface Statistics { asOf: string; groups: Group[]; recent: Recent[]; options: Array<{ operation: string; modelCode: string }> }
const days = ref(7), operation = ref(''), model = ref(''), traceId = ref(''), loading = ref(false), error = ref('')
const data = ref<Statistics | null>(null), options = ref<Statistics['options']>([])
const operations = computed(() => [...new Set(options.value.map(item => item.operation))])
const models = computed(() => [...new Set(options.value.map(item => item.modelCode))])
const sampleLabel = (value: string) => ({acknowledgement:'短确认',card_answer:'题卡作答',short_message:'其他短消息',long_message:'长消息',other:'其他',ordinary:'普通对话',learning:'学习模式'}[value]||value)
const duration = (value: number | null) => value == null ? '—' : `${(value / 1000).toFixed(2)} 秒`
const operationLabel = (value: string) => value.startsWith('wrongbook_') ? `${value.includes('_client_')?'错题浏览器':'错题服务端'} · ${{guide:'学习地图',explain:'费曼',practice:'变式',review:'反思'}[value.split('_').at(-1)!]||'其他'}` : ({ analysis: '错题分析', llm_chat: '模型问答', coach_chat: 'AI 教练对话', coach_client_chat: 'AI 教练浏览器等待', coach_server_chat: 'AI 教练服务端等待', coach_recognition: 'AI 教练识图', coach_context: '对话上下文准备', recognition: '图片识别', photo_question_locate:'拍题自动定位', photo_question_recognize:'拍题题目识别', photo_page_agent:'拍题整页识别', photo_client_map:'拍题学习地图 · 浏览器', photo_server_map:'拍题学习地图 · 服务端', photo_client_chat:'拍题对话 · 浏览器', photo_server_chat:'拍题对话 · 服务端', learning_map: '学习地图', guidance: '错题引导', variants: '变式生成', teachback: '费曼复述', assessment: '变式评价' }[value] || value)
const routeLabel = (value: string) => ({ provider_default: '默认服务商地址', configured_endpoint: '配置地址', gateway: 'AI 网关' }[value] || value)
const latencyDetails = (details: Record<string, unknown>, operation: string) => {
 const server = operation === 'coach_server_chat' || operation.startsWith('wrongbook_server_') || operation.startsWith('photo_server_')
 const names: Record<string,string> = { prepareMs:'浏览器准备/上传', sessionReadyMs:'会话就绪', headersMs:'收到响应头', acceptedMs:'消息接收/保存完成', contextReadyMs:'上下文准备完成', modelFirstContentMs:'模型首次正文', firstDeltaMs:'服务端首次发出正文', firstFrameMs:'首次可见帧机会', modelFinishedMs:'模型流读取完成', streamSaveMs:'流式保存累计', finalSaveMs:'最终保存', firstContentMs:server?'服务端首次正文':'浏览器首次正文', elapsedMs:server?'服务端结束':'浏览器结束' }
 const lines = Object.entries(names).filter(([key])=>typeof details[key]==='number').map(([key,label])=>`${label}：${duration(Number(details[key]))}`)
 if(details.replayed)lines.push('历史请求重放（未再次调用模型）')
 if(details.fallback)lines.push('使用备用回答')
 if(details.outcome==='timeout')lines.push('浏览器等待超时')
 return lines
}
const failureCounts = ({ failed, timedOut, cancelled }: Group) => {
  if (typeof timedOut === 'number' && Number.isSafeInteger(timedOut) && timedOut >= 0 && timedOut <= failed) {
    return `${failed - timedOut} / ${timedOut} / ${cancelled}`
  }
  return `${failed} / — / ${cancelled}`
}
const outcomeLabel = ({ outcome, timedOut, details }: Recent) => {
  if (timedOut === true || details?.outcome === 'timeout') return '超时'
  return ({ success: '成功', failed: '失败', cancelled: '中断' }[outcome] || outcome)
}
let requestVersion = 0
async function load() {
  const version = ++requestVersion
  loading.value = true; error.value = ''; data.value = null
  try {
    const result: any = await request.get('/ai-models/call-statistics', { params: { days: days.value, operation: operation.value || undefined, model: model.value || undefined, traceId: traceId.value.trim() || undefined } })
    if (version !== requestVersion) return
    data.value = result.data ?? result
    options.value = data.value!.options
  } catch (cause: any) {
    if (version !== requestVersion) return
    error.value = cause?.response?.status === 403 ? '仅有权限的管理员可以查看调用统计。' : '暂时无法读取调用统计，请稍后重试。'
  } finally { if (version === requestVersion) loading.value = false }
}
onMounted(load)
</script>
<style scoped>
.ai-statistics { min-width: 0; }
.filters { display: flex; align-items: end; flex-wrap: wrap; gap: 16px; margin: 20px 0; }
.filters label { display: grid; gap: 8px; font-size: 14px; max-width: 100%; }
.filters input, .filters select { border: 1px solid var(--color-border, #ddd); border-radius: 8px; padding: 10px; background: var(--color-bg-primary, white); color: inherit; max-width: 100%; min-width: 140px; }
.explanation { color: var(--color-text-secondary, #64748b); font-size: 13px; line-height: 1.8; }
h2 { font-size: 18px; margin: 28px 0 12px; }
.table-scroll { width: 100%; overflow-x: auto; border: 1px solid var(--color-border, #e2e8f0); border-radius: 10px; }
table { width: 100%; border-collapse: collapse; font-size: 14px; }
th, td { padding: 14px; text-align: left; border-bottom: 1px solid var(--color-border, #e2e8f0); white-space: nowrap; }
th { background: var(--color-bg-secondary, #f8fafc); }
small { display: block; color: var(--color-text-secondary, #64748b); margin-top: 6px; }
.empty { padding: 48px 16px; text-align: center; line-height: 1.8; }
.error { padding: 18px; color: #b42318; background: #fff1f0; border-radius: 8px; }
@media (max-width: 600px) { .filters label { width: 100%; } .filters input, .filters select { width: 100%; } }
</style>
