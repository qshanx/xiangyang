<template>
  <section class="users-card">
    <h2>用户使用明细</h2><p>选择用户，查看 {{ startDate }} 至 {{ endDate }} 的使用习惯和记录。</p>
    <form @submit.prevent="loadUsers(1)"><label>搜索用户 <input v-model="search" maxlength="60" placeholder="姓名或账号" /></label><button :disabled="listLoading">搜索</button></form>
    <p v-if="listError" role="alert">{{ listError }} <button @click="loadUsers(listPage)">重试</button></p>
    <p v-if="listLoading" role="status">正在读取用户…</p>
    <template v-else>
      <div class="user-options"><button v-for="user in users" :key="user.id" :aria-pressed="selected?.id === user.id" @click="selectUser(user)">{{ user.name || user.username }} <small>{{ user.username }}</small></button></div>
      <p v-if="!users.length && !listError">没有匹配的学生账号。</p>
      <nav aria-label="用户列表分页"><button :disabled="listPage <= 1" @click="loadUsers(listPage - 1)">上一页</button><span>第 {{ listPage }} 页</span><button :disabled="!listMore" @click="loadUsers(listPage + 1)">下一页</button></nav>
    </template>
    <article v-if="selected" class="user-detail">
      <h3>{{ selected.name || selected.username }} · 使用记录</h3><p>账号 {{ selected.username }} · 以下数据仅包含当前所选用户和日期区间。</p>
      <p v-if="detailLoading" role="status">正在读取使用记录…</p>
      <p v-else-if="detailError" role="alert">{{ detailError }} <button @click="loadDetail(recordPage)">重试</button></p>
      <template v-else-if="detail">
        <div class="personal-metrics"><section v-for="item in detail.summary.modules" :key="item.module"><h4>{{ moduleName(item.module) }}</h4><strong>{{ duration(timingAvailable ? item.timing.seconds : null) }}</strong><p>估算活跃时长 · {{ timingAvailable ? item.timing.visits : '—' }} 次计时访问</p><p>平均每次 {{ duration(item.timing.averageSeconds) }} · {{ item.actions }} 次{{ item.module === 'ai_coach' ? '提问' : '操作' }} · {{ item.averageDays ?? 0 }} 个使用日</p></section></div>
        <p v-if="!detail.records.length">所选日期内暂无使用记录。计时采集开始之前的时长无法补算。</p>
        <div v-else class="record-scroll"><table><thead><tr><th>时间（上海）</th><th>模块</th><th>使用记录</th><th>活跃时长</th></tr></thead><tbody><tr v-for="(record, index) in detail.records" :key="index"><td>{{ stamp(record.at) }}<small v-if="record.action === 'active_time'">至 {{ stamp(record.endedAt) }}</small></td><td>{{ moduleName(record.module) }}</td><td>{{ actionName(record.action) }}</td><td>{{ record.action === 'active_time' ? duration(record.seconds) : '—' }}</td></tr></tbody></table></div>
        <nav aria-label="使用记录分页"><button :disabled="recordPage <= 1" @click="loadDetail(recordPage - 1)">上一页</button><span>第 {{ recordPage }} 页</span><button :disabled="!detail.hasMore" @click="loadDetail(recordPage + 1)">下一页</button></nav>
        <p>计时访问按一次进入模块汇总，时间显示收到计时数据的首末时刻；记录不包含提问或错题正文。</p>
      </template>
    </article>
  </section>
</template>
<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import request from '@/api/request'
import { captureSessionEpoch, isSessionEpochCurrent } from '@/modules/auth-session'
const props = defineProps<{ startDate: string; endDate: string }>()
type User = { id: number; name: string | null; username: string }
type Timing = { seconds: number; visits: number; averageSeconds: number | null }
type Detail = { summary: { timingStartedAt: string | null; observedThrough: string; modules: { module: string; timing: Timing; actions: number; averageDays: number | null }[] }; records: { module: string; action: string; at: string; endedAt: string; seconds: number }[]; hasMore: boolean }
const search = ref(''), users = ref<User[]>([]), selected = ref<User | null>(null)
const listLoading = ref(false), listError = ref(''), listPage = ref(1), listMore = ref(false)
const detail = ref<Detail | null>(null), detailLoading = ref(false), detailError = ref(''), recordPage = ref(1)
const timingAvailable = computed(() => !!detail.value?.summary.timingStartedAt && detail.value.summary.observedThrough > detail.value.summary.timingStartedAt)
let listSequence = 0, detailSequence = 0
onUnmounted(() => { listSequence++; detailSequence++ })
const moduleName = (module: string) => module === 'ai_coach' ? 'AI 教练' : '错题本'
const actionName = (action: string) => ({ module_viewed: '打开模块', question_sent: '向 AI 教练提问', question_viewed: '查看错题', coaching_opened: '进入错题辅导', question_uploaded: '成功上传错题', active_time: '计时访问' }[action] || action)
const duration = (seconds: number | null) => seconds === null ? '—' : seconds < 60 ? `${Math.round(seconds)} 秒` : `${(seconds / 60).toFixed(1)} 分钟`
const stamp = (value: string) => new Date(value).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })
async function loadUsers(page = 1) {
  const sequence = ++listSequence, epoch = captureSessionEpoch()
  listLoading.value = true; listError.value = ''
  try {
    const response: any = await request.get('/product-analytics/users', { params: { search: search.value, page }, timeout: 25000 })
    if (sequence !== listSequence || !isSessionEpochCurrent(epoch)) return
    const result = response.data || response
    users.value = result.items; listPage.value = page; listMore.value = result.hasMore
  } catch { if (sequence === listSequence && isSessionEpochCurrent(epoch)) listError.value = '暂时无法读取用户列表。' }
  finally { if (sequence === listSequence && isSessionEpochCurrent(epoch)) listLoading.value = false }
}
function selectUser(user: User) { selected.value = user; void loadDetail(1) }
async function loadDetail(page = 1) {
  if (!selected.value) return
  const sequence = ++detailSequence, epoch = captureSessionEpoch()
  detailLoading.value = true; detailError.value = ''; detail.value = null; recordPage.value = page
  try {
    const response: any = await request.get(`/product-analytics/users/${selected.value.id}`, { params: { startDate: props.startDate, endDate: props.endDate, page }, timeout: 25000 })
    if (sequence !== detailSequence || !isSessionEpochCurrent(epoch)) return
    detail.value = response.data || response
  } catch { if (sequence === detailSequence && isSessionEpochCurrent(epoch)) detailError.value = '暂时无法读取该用户记录，请重试。' }
  finally { if (sequence === detailSequence && isSessionEpochCurrent(epoch)) detailLoading.value = false }
}
watch(() => [props.startDate, props.endDate], () => loadDetail(1))
onMounted(() => loadUsers())
</script>
<style scoped>
.users-card{margin-top:24px;padding:24px;border:1px solid #e0e6df;border-radius:14px;background:var(--color-bg-card,#fff)}h2{font-size:18px;margin:0}p{font-size:12px;line-height:1.8;color:#63736b}form,nav,.user-options{display:flex;gap:10px;flex-wrap:wrap;align-items:center}input,button{font:inherit;font-size:13px;border:1px solid #d9e3dc;border-radius:8px;padding:9px;background:var(--color-bg-card,#fff);color:inherit}button{cursor:pointer}button:disabled{opacity:.45;cursor:default}button[aria-pressed=true]{background:#244c3a;color:white}.user-options{margin:16px 0}.user-options small{display:block;opacity:.7;margin-top:4px}nav{font-size:12px;margin-top:12px}.user-detail{border-top:1px solid #e0e6df;margin-top:20px;padding-top:10px}.personal-metrics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.personal-metrics section{background:#f4f7f2;padding:16px;border-radius:10px}.personal-metrics h4{margin:0 0 10px}.personal-metrics strong{font-size:24px}.record-scroll{overflow:auto}table{width:100%;border-collapse:collapse;font-size:12px;white-space:nowrap}th,td{text-align:left;padding:12px 8px;border-bottom:1px solid #e8ede8}td small{display:block;color:#63736b;margin-top:4px}@media(max-width:600px){.users-card{padding:17px}.personal-metrics{grid-template-columns:1fr}}
</style>
