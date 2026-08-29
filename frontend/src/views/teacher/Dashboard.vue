<template>
<div class="teacher-page">
  <!-- ═══ 问候区（原型 .t-hi） ═══ -->
  <div class="t-hi">
    <h1>{{ greeting }}，<em>{{ userName }}。</em></h1>
    <p v-if="worklistLoaded">
      今天有 <b>{{ attentionCounts.reinforcement }} 名学生待巩固</b>、<b>{{ attentionCounts.teachback }} 名待思路阐述</b>。
      {{ attentionCounts.reinforcement + attentionCounts.teachback > 0 ? '建议优先处理下方的教学建议。' : '班级整体状态良好。' }}
    </p>
    <p v-else>{{ todayStr }} · {{ roleLabel }}</p>
  </div>

  <!-- ═══ 数据概览（原型 .stat-row / .stat） ═══ -->
  <div class="stat-row">
    <template v-if="worklistLoaded">
      <div class="card stat">
        <div class="k">班级学生</div>
        <div class="v">{{ learners.length }}<small>人</small></div>
        <div class="bar"><i :style="{ width: '100%', background: 'var(--gradient-green)' }"></i></div>
      </div>
      <div class="card stat">
        <div class="k">待巩固 <span class="pill">需强化</span></div>
        <div class="v" style="color:var(--color-primary-dark)">{{ attentionCounts.reinforcement }}<small>人</small></div>
        <div class="bar"><i :style="{ width: barWidth(attentionCounts.reinforcement), background: 'var(--gradient-sun)' }"></i></div>
      </div>
      <div class="card stat">
        <div class="k">待思路阐述</div>
        <div class="v" style="color:var(--color-brand-blue-dark)">{{ attentionCounts.teachback }}<small>人</small></div>
        <div class="bar"><i :style="{ width: barWidth(attentionCounts.teachback), background: 'linear-gradient(90deg,var(--color-brand-blue),var(--color-brand-blue-dark))' }"></i></div>
      </div>
      <div class="card stat">
        <div class="k">稳定掌握</div>
        <div class="v" style="color:var(--color-secondary-dark)">{{ stageTotals.stableMastery }}<small>点次</small></div>
        <div class="bar"><i :style="{ width: barWidth(stageTotals.stableMastery), background: 'var(--gradient-green)' }"></i></div>
      </div>
    </template>
    <template v-else>
      <div class="card stat" @click="goTo('/teacher/users')">
        <div class="k">学生</div>
        <div class="v">{{ stats.students }}<small>人</small></div>
      </div>
      <div class="card stat" @click="goTo('/teacher/grades')">
        <div class="k">年级</div>
        <div class="v">{{ stats.classes }}<small>个</small></div>
      </div>
      <div class="card stat" @click="goTo('/teacher/course-library')">
        <div class="k">课程模板</div>
        <div class="v">{{ stats.courses }}<small>门</small></div>
      </div>
      <div class="card stat" @click="goTo('/teacher/knowledge-base')">
        <div class="k">知识库</div>
        <div class="v" style="color:var(--color-brand-blue-dark)">{{ stats.knowledgeBases }}<small>个</small></div>
      </div>
    </template>
  </div>

  <section v-if="selectedClass !== null" class="card current-class-card">
    <div>
      <span class="current-class-label">当前班级备课工作区</span>
      <h2>{{ selectedClass.name }}</h2>
      <p>本班有 {{ currentClassLearnerCount }} 名授权学生，可查看只读名册和学习摘要。</p>
      <p v-if="worklistLoaded" class="preparation-summary">
        备课聚焦：{{ attentionCounts.reinforcement }} 名待巩固、{{ attentionCounts.teachback }} 名待思路阐述，{{ stageTotals.stableMastery }} 个稳定掌握点次。
      </p>
    </div>
    <button class="btn btn-green" @click="goAnalytics()">查看班级学情与备课概览 →</button>
  </section>

  <section v-if="selectedClass !== null" class="card teaching-review-card">
    <div>
      <span class="current-class-label">班级教学复盘</span>
      <h2>{{ reviewPeriod.startDate }} 至 {{ reviewPeriod.endDate }}</h2>
      <p v-if="teachingReviewState.status === 'idle'">生成当前班级最近一个已结束周期的聚合复盘，不展示学生正文。</p>
      <p v-else-if="teachingReviewState.status === 'failed'">复盘暂时无法生成，请稍后重试。</p>
      <p v-else-if="teachingReviewState.status === 'loaded'">
        覆盖 {{ teachingReviewState.result.coveredLearnerCount }} / {{ teachingReviewState.result.rosterCount }} 名学生 ·
        {{ teachingReviewState.result.insufficientDataCount }} 名证据待积累 ·
        {{ teachingReviewState.result.activityCount }} 条学习活动
      </p>
    </div>
    <button class="btn btn-sun" :disabled="teachingReviewState.status === 'loading'" @click="generateTeachingReview">
      {{ teachingReviewState.status === 'loading' ? '生成中…' : teachingReviewState.status === 'loaded' ? '重新生成复盘' : '生成班级复盘' }}
    </button>
  </section>

  <!-- ═══ 教学建议（原型 .advice，真实 worklist 数据推导） ═══ -->
  <template v-if="worklistLoaded">
    <div class="sec-title">
      <h3>教学建议</h3>
      <span class="note">由班级学习工作清单推导，来自已授权学习画像</span>
      <span class="more" @click="goAnalytics()">完整学情 →</span>
    </div>
    <div class="card advice">
      <div v-if="visibleAdvice.length === 0" class="advice-item muted">
        <div class="dot" style="background:var(--color-secondary-bg)">🌿</div>
        <div>
          <h4><span class="tag" style="background:var(--color-secondary-bg);color:var(--color-secondary-dark)">状态良好</span> 当前没有需要优先跟进的教学建议</h4>
          <div class="ev">班级内没有处于「待巩固」或「待阐述」集中的学生，系统会持续观察。</div>
        </div>
      </div>
      <div v-for="item in visibleAdvice" :key="item.key" class="advice-item" :class="{ muted: item.muted }">
        <div class="dot" :style="{ background: item.dotBg }">{{ item.icon }}</div>
        <div>
          <h4><span class="tag" :style="{ background: item.tagBg, color: item.tagColor }">{{ item.tag }}</span> {{ item.title }}</h4>
          <div class="ev">{{ item.evidence }}</div>
        </div>
        <div v-if="!item.muted" class="ops">
          <button class="btn btn-green" @click="goAnalytics()">查看学情</button>
          <button class="btn btn-plain" @click="dismiss(item.key)">忽略</button>
        </div>
      </div>
    </div>

    <!-- ═══ 班级掌握分布（原型热力图视觉，数据 = worklist 四阶段） ═══ -->
    <div class="sec-title">
      <h3>班级掌握分布 · {{ worklist?.className || '' }}</h3>
      <span class="note">每列为一名学生的知识点阶段计数</span>
      <el-select
        v-if="classOptions.length > 1"
        :model-value="selectedClass?.id"
        size="small"
        style="margin-left:auto;width:180px"
        @change="selectClass"
      >
        <el-option v-for="c in classOptions" :key="c.id" :label="c.name" :value="c.id" />
      </el-select>
    </div>
    <div class="card heat-card">
      <div class="heat-scroll">
        <table class="heat">
          <tr>
            <th></th>
            <th v-for="l in heatLearners" :key="l.learnerRef">{{ l.displayName }}</th>
          </tr>
          <tr v-for="row in heatRows" :key="row.key">
            <td class="row-label">{{ row.label }}</td>
            <td v-for="l in heatLearners" :key="l.learnerRef" :class="heatCellClass(row.key, l.stages[row.key])">
              {{ l.stages[row.key] || '—' }}
            </td>
          </tr>
        </table>
      </div>
      <p class="heat-note">仅展示任课范围内的阶段计数摘要，不包含学生私密对话或原始学习证据。</p>
    </div>
  </template>

  <!-- ═══ worklist 不可用时的兜底 ═══ -->
  <div v-else-if="worklistFailed" class="card fallback-card">
    <div class="fallback-icon">👥</div>
    <h3>暂无授权班级数据</h3>
    <p>只有在职教师担任班主任的活跃班级会生成学习工作清单。可先到「学情分析」查看授权范围。</p>
    <button class="btn btn-sun" @click="goAnalytics()">前往学情分析 →</button>
  </div>
</div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import request from '@/api/request'
import { useNavigationReset } from '@/composables/useNavigationReset'
import { learningInsightHttpAdapter } from '@/api/learning-insight'
import {
  createAuthorizedLearningLearnerListResource,
  createTeacherWorklistResource,
} from '@/modules/learning-insight'

const { navigateTo } = useNavigationReset()

// ─── 用户信息 ───
const userName = ref('老师')
const roleLabel = ref('教师')
const todayStr = ref('')

// ─── 兜底统计（非教师授权场景） ───
const stats = ref({ students: 0, classes: 0, courses: 0, knowledgeBases: 0 })

// ─── 问候语 ───
const greeting = computed(() => {
  const h = new Date().getHours()
  if (h < 12) return '早上好'
  if (h < 18) return '下午好'
  return '晚上好'
})

// ─── 授权学生清单 + 班级工作清单（复用 learning-insight 模块） ───
type LearnerOption = {
  readonly learnerRef: string
  readonly displayName: string
  readonly assignments: readonly { readonly classRef: string; readonly className: string }[]
}
type StageKey = 'needsReinforcement' | 'awaitingTeachback' | 'initialMastery' | 'stableMastery'
type WorklistLearner = {
  readonly learnerRef: string
  readonly displayName: string
  readonly attention: 'needs_reinforcement' | 'awaiting_teachback' | 'insufficient_data' | 'none'
  readonly stages: Readonly<Record<StageKey, number>>
}
type TeachingReview = {
  readonly rosterCount: number
  readonly coveredLearnerCount: number
  readonly insufficientDataCount: number
  readonly activityCount: number
}
type TeachingReviewState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'loaded'; result: TeachingReview }
  | { status: 'failed' }

const { state: rosterState, refresh: loadRoster } = createAuthorizedLearningLearnerListResource(
  () => learningInsightHttpAdapter.listAuthorizedLearners(),
)
const learners = computed<readonly LearnerOption[]>(() => rosterState.value.status === 'loaded'
  ? rosterState.value.result.learners
  : [])

const classOptions = computed(() => {
  const classes = new Map<number, { id: number; name: string }>()
  for (const learner of learners.value) {
    for (const assignment of learner.assignments) {
      const id = classIdOf(assignment.classRef)
      if (id !== null) classes.set(id, { id, name: assignment.className })
    }
  }
  return [...classes.values()].sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN'))
})

const selectedClassId = ref<number | null>(null)
const selectedClass = computed(() =>
  classOptions.value.find(c => c.id === selectedClassId.value) ?? classOptions.value[0] ?? null)
const currentClassLearnerCount = computed(() => {
  const current = selectedClass.value
  if (current === null) return 0
  return learners.value.filter(learner => learner.assignments.some(
    assignment => assignment.classRef === `class:${current.id}`,
  )).length
})
const reviewPeriod = computed(() => completedSevenDayPeriod())
const teachingReviewState = ref<TeachingReviewState>({ status: 'idle' })

const { state: worklistState, refresh: refreshWorklist } = createTeacherWorklistResource(() => {
  const current = selectedClass.value
  if (current === null) return Promise.reject(new Error('missing authorized class'))
  return learningInsightHttpAdapter.readTeacherWorklist(current.id)
})
const worklist = computed(() => worklistState.value.status === 'loaded' ? worklistState.value.result : null)
const worklistLoaded = computed(() => worklist.value !== null)
const worklistFailed = computed(() =>
  rosterState.value.status === 'failed'
  || (rosterState.value.status === 'loaded' && learners.value.length === 0)
  || worklistState.value.status === 'failed')

const worklistLearners = computed<readonly WorklistLearner[]>(() => worklist.value?.learners ?? [])

watch(selectedClass, current => {
  teachingReviewState.value = { status: 'idle' }
  if (current !== null) refreshWorklist()
}, { immediate: true })

// ─── 统计推导 ───
const attentionCounts = computed(() => ({
  reinforcement: worklistLearners.value.filter(l => l.attention === 'needs_reinforcement').length,
  teachback: worklistLearners.value.filter(l => l.attention === 'awaiting_teachback').length,
  insufficient: worklistLearners.value.filter(l => l.attention === 'insufficient_data').length,
}))
const stageTotals = computed(() => ({
  needsReinforcement: sumStage('needsReinforcement'),
  awaitingTeachback: sumStage('awaitingTeachback'),
  initialMastery: sumStage('initialMastery'),
  stableMastery: sumStage('stableMastery'),
}))
function sumStage(key: StageKey): number {
  return worklistLearners.value.reduce((sum, l) => sum + (l.stages?.[key] ?? 0), 0)
}
function barWidth(n: number): string {
  return Math.min(100, Math.max(n > 0 ? 8 : 0, n * 10)) + '%'
}

// ─── 教学建议（真实数据推导，可本地忽略） ───
const dismissed = ref<Set<string>>(new Set())
type AdviceItem = {
  key: string; icon: string; dotBg: string; tag: string; tagBg: string; tagColor: string
  title: string; evidence: string; muted: boolean
}
const adviceItems = computed<AdviceItem[]>(() => {
  const items: AdviceItem[] = []
  const reinf = worklistLearners.value.filter(l => l.attention === 'needs_reinforcement')
  const teach = worklistLearners.value.filter(l => l.attention === 'awaiting_teachback')
  const insuf = worklistLearners.value.filter(l => l.attention === 'insufficient_data')
  if (reinf.length > 0) {
    items.push({
      key: 'reinforcement', icon: '📌', dotBg: 'rgba(255,149,0,.12)',
      tag: reinf.length >= 3 ? '影响面大' : '巩固建议', tagBg: 'rgba(255,149,0,.12)', tagColor: 'var(--color-primary-dark)',
      title: `巩固建议 · ${reinf.length} 名学生有知识点待巩固`,
      evidence: `${namesPreview(reinf)}有知识点处于「待巩固」阶段，建议安排订正练习或课堂回顾。`,
      muted: false,
    })
  }
  if (teach.length > 0) {
    items.push({
      key: 'teachback', icon: '👥', dotBg: 'rgba(124,181,24,.12)',
      tag: '复测时机', tagBg: 'rgba(124,181,24,.14)', tagColor: 'var(--color-secondary-dark)',
      title: `复测建议 · ${teach.length} 名学生等待思路阐述`,
      evidence: `${namesPreview(teach)}已完成初步掌握，建议安排费曼式思路阐述或复测（约 8 分钟）。`,
      muted: false,
    })
  }
  if (insuf.length > 0) {
    items.push({
      key: 'insufficient', icon: 'ℹ️', dotBg: 'var(--color-bg)',
      tag: '仅线索', tagBg: 'var(--color-bg)', tagColor: 'var(--color-text-regular)',
      title: `事实线索 · ${insuf.length} 名学生证据积累中`,
      evidence: '这些学生的学习证据尚不充分，系统暂不给出掌握结论，无需干预。',
      muted: true,
    })
  }
  return items
})
const visibleAdvice = computed(() => adviceItems.value.filter(i => !dismissed.value.has(i.key)))
function dismiss(key: string) {
  dismissed.value = new Set([...dismissed.value, key])
}
function namesPreview(list: readonly WorklistLearner[]): string {
  const names = list.slice(0, 3).map(l => l.displayName).join('、')
  return list.length > 3 ? `${names} 等 ${list.length} 人` : names
}

// ─── 掌握分布热力表 ───
const heatLearners = computed(() => worklistLearners.value.slice(0, 10))
const heatRows: { key: StageKey; label: string }[] = [
  { key: 'stableMastery', label: '稳定掌握' },
  { key: 'initialMastery', label: '初步掌握' },
  { key: 'awaitingTeachback', label: '待阐述' },
  { key: 'needsReinforcement', label: '待巩固' },
]
function heatCellClass(stage: StageKey, value: number): string {
  if (!value) return 'c-none'
  const good = stage === 'stableMastery' || stage === 'initialMastery'
  if (good) return value >= 3 ? 'c-hi' : 'c-md'
  return value >= 3 ? 'c-bad' : 'c-lo'
}

// ─── 导航与加载 ───
function goTo(path: string) { navigateTo(path) }
function goAnalytics() {
  const c = selectedClass.value
  navigateTo(c ? `/teacher/analytics?classId=${c.id}` : '/teacher/analytics')
}
function selectClass(id: number) { selectedClassId.value = id }
function classIdOf(classRef: string): number | null {
  const value = Number(classRef.slice('class:'.length))
  return classRef === `class:${value}` && Number.isSafeInteger(value) && value > 0 ? value : null
}

async function generateTeachingReview() {
  const current = selectedClass.value
  if (current === null) return
  teachingReviewState.value = { status: 'loading' }
  try {
    const response = await request.post(`/teacher/classes/${current.id}/teaching-review`, reviewPeriod.value)
    const result = decodeTeachingReview(
      isRecord(response) ? response.data : undefined,
      current.id,
      reviewPeriod.value,
    )
    teachingReviewState.value = { status: 'loaded', result }
  } catch {
    teachingReviewState.value = { status: 'failed' }
  }
}

function completedSevenDayPeriod() {
  const end = new Date()
  end.setDate(end.getDate() - 1)
  const start = new Date(end)
  start.setDate(start.getDate() - 6)
  return { startDate: localDate(start), endDate: localDate(end) }
}

function localDate(value: Date) {
  const year = value.getFullYear()
  const month = String(value.getMonth() + 1).padStart(2, '0')
  const day = String(value.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function decodeTeachingReview(value: unknown, classId: number, period: { startDate: string; endDate: string }): TeachingReview {
  if (
    !isRecord(value)
    || value.classRef !== `class:${classId}`
    || value.localStart !== period.startDate
    || value.localEnd !== period.endDate
    || value.status !== 'completed'
    || typeof value.className !== 'string'
    || !value.className.trim()
    || typeof value.timezone !== 'string'
    || !value.timezone.trim()
    || typeof value.reviewRef !== 'string'
    || !value.reviewRef.trim()
    || typeof value.accessAuditRef !== 'string'
    || !value.accessAuditRef.trim()
    || !isCount(value.rosterCount)
    || !isCount(value.coveredLearnerCount)
    || value.coveredLearnerCount > value.rosterCount
    || !isCount(value.insufficientDataCount)
    || value.insufficientDataCount !== value.rosterCount - value.coveredLearnerCount
    || !isCount(value.activityCount)
  ) throw new Error('invalid_teaching_review_response')
  return {
    rosterCount: value.rosterCount,
    coveredLearnerCount: value.coveredLearnerCount,
    insufficientDataCount: value.insufficientDataCount,
    activityCount: value.activityCount,
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

async function loadUserInfo() {
  try {
    const res = await request.get('/auth/me')
    const data = res.data || res
    if (data.name) userName.value = data.name
    if (data.roles) {
      const roles = data.roles as string[]
      if (roles.includes('admin_super')) roleLabel.value = '超级管理员'
      else if (roles.includes('admin_authorized')) roleLabel.value = '授权管理员'
      else if (roles.includes('admin_regular')) roleLabel.value = '普通管理员'
      else roleLabel.value = '教师'
    }
  } catch {}
}

async function loadStats() {
  try {
    const res: any = await request.get('/projects/dashboard/stats')
    const d = res.data || res
    if (d.students !== undefined) {
      stats.value = { students: d.students, classes: d.classes, courses: d.courses, knowledgeBases: d.knowledgeBases }
    }
  } catch {}
}

function formatDate(): string {
  const d = new Date()
  const weekdays = ['日', '一', '二', '三', '四', '五', '六']
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 周${weekdays[d.getDay()]}`
}

onMounted(() => {
  todayStr.value = formatDate()
  loadUserInfo()
  loadStats()
  loadRoster()
})
</script>

<style scoped>
/* ─── 问候区（原型 .t-hi） ─── */
.t-hi { margin-bottom: 22px; }
.t-hi h1 { font-size: var(--font-size-3xl); font-weight: var(--font-weight-black); color: var(--color-brand-ink); margin: 0; }
.t-hi h1 em { font-style: normal; color: var(--color-secondary-dark); }
.t-hi p { font-size: var(--font-size-sm); color: var(--color-text-regular); margin: var(--space-sm) 0 0; }
.t-hi p b { color: var(--color-primary-dark); }

/* ─── 统计卡（原型 .stat-row / .stat） ─── */
.stat-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; }
.stat {
  background: var(--color-bg-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-sm);
  padding: 20px 22px;
  cursor: default;
  transition: box-shadow var(--transition-normal), transform var(--transition-normal);
}
.stat:hover { box-shadow: var(--shadow-md); transform: translateY(-2px); }
.stat .k { font-size: var(--font-size-xs); color: var(--color-text-regular); display: flex; gap: 8px; align-items: center; }
.stat .v { font-size: 32px; font-weight: var(--font-weight-extrabold); margin-top: 8px; font-variant-numeric: tabular-nums; color: var(--color-brand-ink); line-height: 1.2; }
.stat .v small { font-size: var(--font-size-sm); font-weight: var(--font-weight-medium); color: var(--color-text-secondary); margin-left: 2px; }
.stat .bar { height: 6px; border-radius: 99px; background: var(--color-bg-secondary); margin-top: 12px; overflow: hidden; }
.stat .bar i { display: block; height: 100%; border-radius: 99px; transition: width var(--transition-slow); }
.pill { font-size: 10px; border: 1px solid var(--color-text-secondary); color: var(--color-text-regular); border-radius: 99px; padding: 1px 7px; }

/* ─── 小节标题（原型 .sec-title） ─── */
.sec-title { display: flex; align-items: baseline; gap: 12px; margin: 34px 0 16px; }
.sec-title h3 { font-size: var(--font-size-xl); color: var(--color-brand-ink); margin: 0; }
.sec-title h3::before { content: "🌱"; margin-right: 8px; font-size: 15px; }
.sec-title .note { font-size: var(--font-size-xs); color: var(--color-text-secondary); }
.sec-title .more { margin-left: auto; font-size: var(--font-size-sm); color: var(--color-secondary-dark); cursor: pointer; font-weight: var(--font-weight-semibold); }
.sec-title .more:hover { text-decoration: underline; }

/* ─── 卡片与按钮（原型 .card / .btn） ─── */
.card { background: var(--color-bg-card); border: 1px solid var(--color-border); border-radius: var(--radius-lg); box-shadow: var(--shadow-sm); }
.current-class-card { display: flex; align-items: center; justify-content: space-between; gap: var(--space-md); margin-top: 22px; padding: 20px 24px; }
.teaching-review-card { display: flex; align-items: center; justify-content: space-between; gap: var(--space-md); margin-top: var(--space-md); padding: 20px 24px; }
.current-class-label { color: var(--color-text-secondary); font-size: var(--font-size-xs); }
.current-class-card h2, .teaching-review-card h2 { margin: 3px 0 0; color: var(--color-brand-ink); font-size: var(--font-size-xl); }
.current-class-card p, .teaching-review-card p { margin: 5px 0 0; color: var(--color-text-regular); font-size: var(--font-size-sm); }
.current-class-card .preparation-summary { color: var(--color-secondary-dark); }
.btn { display: inline-flex; align-items: center; gap: 6px; border: 0; border-radius: var(--radius-button); padding: 9px 18px; font-size: var(--font-size-sm); font-weight: var(--font-weight-bold); cursor: pointer; font-family: inherit; transition: all var(--transition-fast); }
.btn-green { background: var(--gradient-green); color: #fff; box-shadow: 0 8px 20px rgba(124,181,24,.3); }
.btn-green:hover { transform: translateY(-1px); box-shadow: 0 10px 24px rgba(124,181,24,.36); }
.btn-sun { background: var(--gradient-sun); color: #fff; box-shadow: 0 8px 20px rgba(255,138,0,.3); }
.btn-sun:hover { transform: translateY(-1px); }
.btn-plain { background: transparent; color: var(--color-text-regular); }
.btn-plain:hover { color: var(--color-brand-ink); background: var(--color-bg); }
.tag { display: inline-block; font-size: 11px; padding: 3px 10px; border-radius: 999px; font-weight: var(--font-weight-bold); }

/* ─── 教学建议（原型 .advice） ─── */
.advice { padding: 0; }
.advice-item { display: flex; gap: 16px; padding: 20px 26px; border-bottom: 1px solid var(--color-border-light); align-items: flex-start; }
.advice-item:last-child { border-bottom: 0; }
.advice-item .dot { width: 38px; height: 38px; border-radius: 12px; display: grid; place-items: center; font-size: 15px; flex: none; }
.advice-item h4 { font-size: 15px; display: flex; align-items: center; gap: 10px; flex-wrap: wrap; color: var(--color-brand-ink); margin: 0; }
.advice-item .ev { font-size: 12.5px; color: var(--color-text-regular); margin-top: 6px; line-height: 1.7; }
.advice-item .ops { margin-left: auto; display: flex; gap: 10px; flex: none; padding-top: 4px; }
.advice-item.muted { opacity: .6; }

/* ─── 掌握分布热力表（原型 .heat） ─── */
.heat-card { padding: 18px 22px; }
.heat-scroll { overflow-x: auto; }
.heat { width: 100%; border-collapse: separate; border-spacing: 6px; font-size: var(--font-size-xs); }
.heat th { font-weight: var(--font-weight-medium); color: var(--color-text-regular); padding: 6px; font-size: var(--font-size-xs); white-space: nowrap; }
.heat td { padding: 14px 8px; text-align: center; border-radius: 10px; font-variant-numeric: tabular-nums; font-size: var(--font-size-md); font-weight: var(--font-weight-bold); min-width: 56px; }
.heat .row-label { text-align: right; color: var(--color-text-regular); font-weight: var(--font-weight-medium); font-size: var(--font-size-xs); background: none !important; white-space: nowrap; }
.c-hi { background: var(--color-secondary); color: #fff; }
.c-md { background: #C6E39A; color: var(--color-brand-ink); }
.c-lo { background: #FFE1A8; color: #9A6200; }
.c-bad { background: var(--color-primary); color: #fff; }
.c-none { background: var(--color-secondary-bg); color: var(--color-text-secondary); }
.heat-note { margin: 12px 0 0; font-size: 11px; color: var(--color-text-secondary); }

/* ─── 兜底卡片 ─── */
.fallback-card { margin-top: var(--space-xl); padding: 48px 24px; text-align: center; }
.fallback-icon { font-size: 40px; }
.fallback-card h3 { margin: var(--space-md) 0 var(--space-xs); color: var(--color-brand-ink); font-size: var(--font-size-lg); }
.fallback-card p { margin: 0 auto var(--space-lg); color: var(--color-text-regular); font-size: var(--font-size-sm); max-width: 420px; line-height: 1.7; }

/* ─── 响应式 ─── */
@media (max-width: 1024px) {
  .stat-row { grid-template-columns: repeat(2, 1fr); }
}
@media (max-width: 768px) {
  .t-hi h1 { font-size: var(--font-size-2xl); }
  .current-class-card, .teaching-review-card { align-items: flex-start; flex-direction: column; }
  .advice-item { flex-direction: column; }
  .advice-item .ops { margin-left: 0; padding-top: 0; }
}
</style>
