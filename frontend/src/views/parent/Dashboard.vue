<template>
  <main class="parent-dashboard">
    <el-skeleton v-if="loading" :rows="8" animated />

    <div v-else-if="error" class="state-panel state-error">
      <h2>学习数据暂时没有加载出来</h2>
      <p>{{ error }}</p>
      <el-button type="primary" @click="load">重新加载</el-button>
    </div>

    <div v-else-if="children.length === 0" class="state-panel">
      <h2>暂时没有可展示的学习摘要</h2>
      <p>有可访问的学习数据后，这里会显示任务、测评和知识点状态。</p>
    </div>

    <div v-else-if="!overview" class="state-panel">
      <h2>请选择要查看的孩子</h2>
      <el-select v-model="selectedChildId" placeholder="选择孩子" @change="loadOverview()"><el-option v-for="child in children" :key="child.id" :label="child.name" :value="child.id" /></el-select>
    </div>

    <template v-else>
      <!-- ═══ 每周家书 HERO ═══ -->
      <header class="card p-hero">
        <div class="p-hero-head">
          <span class="kicker">每周家书 · {{ weekRange }}</span>
          <label v-if="presentation.canSelectLearner" class="child-switcher">
            <span>当前学习者</span>
            <el-select v-model="selectedChildId" @change="loadOverview()">
              <el-option v-for="child in children" :key="child.id" :label="child.name" :value="child.id" />
            </el-select>
          </label>
        </div>
        <h1>{{ isSharedSelf ? '我' : shortName }}这周<br><em>学得怎么样？</em></h1>
        <p class="lead">{{ heroLead }}</p>
        <div class="p-stats">
          <div>
            <div class="p-stat-k">待完成任务</div>
            <div class="p-stat-v p-stat-sun">{{ overview.summary.pendingTasks }}</div>
            <div class="p-stat-n">由学习结果自动生成</div>
          </div>
          <div>
            <div class="p-stat-k">已完成任务</div>
            <div class="p-stat-v">{{ overview.summary.completedTasks }}</div>
            <div class="p-stat-n p-stat-up">{{ overview.summary.completedTasks > 0 ? '稳步推进中' : '等待第一次完成' }}</div>
          </div>
          <div>
            <div class="p-stat-k">初步掌握知识点</div>
            <div class="p-stat-v p-stat-green">{{ overview.summary.initialMasteryCount }}</div>
            <div class="p-stat-n">{{ masteryNote }}</div>
          </div>
        </div>
      </header>

      <section class="surface pending-notifications" aria-label="待处理事项">
        <div class="section-heading">
          <div><h3>待处理事项</h3><p>关键通知只展示已授权的安全摘要。</p></div>
          <el-button plain size="small" @click="openParentNotifications">查看通知中心</el-button>
        </div>
        <div v-if="parentNotifications.status === 'loading'" class="inline-empty">正在读取关键通知…</div>
        <div v-else-if="parentNotifications.status === 'failed'" class="inline-empty">关键通知暂不可用，请稍后重试。</div>
        <div v-else-if="parentNotifications.status === 'loaded' && parentNotifications.items.length" class="parent-notification-list">
          <article v-for="(item, index) in parentNotifications.items.slice(0, 3)" :key="index" class="parent-notification-row">
            <strong>{{ item.summary }}</strong>
            <time>{{ formatNotificationTime(item.occurredAt) }}</time>
          </article>
        </div>
        <div v-else class="inline-empty">暂时没有关键通知。</div>
      </section>

      <!-- ═══ 本周亮点 ═══ -->
      <template v-if="highlightText">
        <div class="sec-title"><h3>本周亮点</h3></div>
        <div class="card hl" v-html="highlightText"></div>
      </template>

      <!-- ═══ 任务关联提醒 ═══ -->
      <template v-if="remindTask">
        <div class="sec-title"><h3>任务关联提醒</h3><span class="note">围绕已有任务的有限支持</span></div>
        <div class="card remind">
          <div class="title">{{ isSharedSelf ? '你' : shortName }}今天有一项学习任务：{{ remindTask.title }}</div>
          <div class="desc">提醒围绕这项已有任务发送，不会创建新任务，也不会进入学习者的 AI 私密问答。</div>
          <div class="actions">
            <button class="btn btn-green" :disabled="remindSent || reminding" @click="sendShortcut('start_now')">
              {{ remindSent ? '提醒已发送' : '温馨提醒：现在开始' }}
            </button>
            <button class="btn btn-ghost" :disabled="remindSent || reminding" @click="sendShortcut('need_help')">问问需要帮助吗</button>
            <button class="btn btn-plain" :disabled="remindSent || reminding" @click="sendShortcut('talk_tonight')">今晚聊聊</button>
          </div>
          <div class="foot">学习者可确认、稍后完成或告诉你需要帮助 · 同一任务当天只提醒一次</div>
        </div>
      </template>

      <section class="surface family-agreements" aria-label="家庭约定状态">
        <div class="section-heading">
          <div><h3>家庭约定状态</h3><p>仅展示当前孩子、当前家长发起的约定；这里不能催办或修改约定。</p></div>
        </div>
        <div v-if="familyAgreements.status === 'loading'" class="inline-empty">正在读取家庭约定状态…</div>
        <div v-else-if="familyAgreements.status === 'failed'" class="inline-empty">家庭约定状态暂不可用，请稍后重试。</div>
        <div v-else-if="familyAgreements.items.length === 0" class="inline-empty">当前没有可查看的家庭约定。</div>
        <div v-else class="family-agreement-list">
          <article v-for="agreement in familyAgreements.items" :key="agreement.agreementRef" class="family-agreement-row">
            <div><h4>{{ agreement.candidate.safeTitle }}</h4><p>{{ agreementTypeLabel(agreement.candidate.type) }} · {{ agreementStatusLabel(agreement.status) }}</p></div>
            <div class="agreement-times">
              <span>发起：{{ formatAgreementTime(agreement.proposedAt) }}</span>
              <span>提议学习时间{{ agreement.status === 'confirmed' && agreement.isRescheduled ? '（原提议）' : '' }}：{{ formatAgreementTime(agreement.proposedFor) }}</span>
              <span v-if="agreement.status === 'confirmed'">确认发生时间：{{ formatAgreementTime(agreement.confirmedAt!) }}</span>
              <span v-if="agreement.status === 'confirmed'">最终学习时间：{{ formatAgreementTime(agreement.confirmedFor!) }}</span>
              <span v-if="agreement.status === 'confirmed'">最近状态变更：{{ formatAgreementTime(agreement.statusChangedAt!) }}</span>
              <span v-else-if="agreement.status === 'rejected'">最近状态变更（已拒绝）：{{ formatAgreementTime(agreement.statusChangedAt!) }}</span>
              <span v-else-if="agreement.status === 'invalidated'">最近状态变更（候选已完成或不可用）：{{ formatAgreementTime(agreement.statusChangedAt!) }}；需从可用候选另行发起新约定。</span>
            </div>
          </article>
        </div>
        <el-button v-if="familyAgreements.status === 'loaded' && familyAgreements.nextCursor" plain size="small" class="agreement-more" :loading="familyAgreements.loadingMore" @click="loadMoreGuardianFamilyAgreements">加载更多约定</el-button>
      </section>

      <!-- ═══ 任务 + 知识点明细 ═══ -->
      <div class="content-grid">
        <section class="surface task-section">
          <div class="section-heading">
            <div><h3>接下来要做什么</h3><p>任务由学习结果自动生成，也可以由学生自己完成。</p></div>
            <div class="section-actions"><el-button plain size="small" @click="toggleCalendar">{{ calendar.open ? '返回待办' : '查看历史完成' }}</el-button><el-button v-if="!calendar.open" plain size="small" @click="openAgreementDialog">和孩子约定一个时间</el-button></div>
          </div>

          <section v-if="calendar.open" class="calendar-panel" aria-label="家长学习日历">
            <div v-if="calendarChildren.state.value === 'loading'" class="inline-empty">正在读取可查看的孩子…</div>
            <div v-else-if="calendarChildren.state.value === 'failed'" class="inline-empty">孩子授权暂不可用，请重新打开。</div>
            <div v-else-if="!calendarChildren.children.value.length" class="inline-empty">当前没有可查看的孩子。</div>
            <template v-else>
              <el-select :model-value="calendarChildId" placeholder="选择要查看的孩子" @update:model-value="selectCalendarChild"><el-option v-for="child in calendarChildren.children.value" :key="child.id" :label="child.name" :value="child.id" /></el-select>
              <div v-if="!calendarChildId" class="inline-empty">请选择要查看的孩子。</div>
              <template v-else>
                <div class="calendar-tabs" role="tablist" aria-label="学习日历视图"><el-button :type="calendar.view === 'history' ? 'primary' : 'default'" plain size="small" @click="selectCalendarView('history')">历史完成</el-button><el-button :type="calendar.view === 'future' ? 'primary' : 'default'" plain size="small" @click="selectCalendarView('future')">未来安排</el-button></div>
                <template v-if="calendar.view === 'history'">
                  <div class="calendar-controls"><el-input v-model="calendar.month" maxlength="7" placeholder="输入月份，如 2026-08" @input="calendarMonthChanged" /><el-button plain size="small" @click="openCalendar">读取月份</el-button></div>
                  <div v-if="calendar.loading" class="inline-empty">正在读取历史完成情况…</div>
                  <div v-else-if="calendar.failed" class="inline-empty">历史完成情况暂不可用，请重新打开。</div>
                  <div v-else-if="calendar.days.length" class="calendar-days"><button v-for="day in calendar.days" :key="day.localDate" type="button" class="calendar-day" @click="openCalendarDay(day.localDate)"><strong>{{ day.localDate.slice(-2) }}</strong><span>计划 {{ day.planned }} · 完成 {{ day.completed }} · 待完成 {{ day.pending }} · 已跳过 {{ day.skipped }}</span></button></div>
                  <div v-else class="inline-empty">本月没有学习任务。</div>
                  <div v-if="calendar.dayLoading" class="inline-empty">正在读取当天任务…</div>
                  <ul v-else-if="calendar.day && calendar.items.length" class="calendar-items"><li v-for="(item, index) in calendar.items" :key="index">{{ item.safeTitle }} · {{ item.status === 'completed' ? '已完成' : item.status === 'skipped' ? '已跳过' : '待完成' }}</li></ul>
                  <div v-else-if="calendar.day" class="inline-empty">当天没有学习任务。</div>
                  <el-button v-if="calendar.nextCursor && !calendar.dayLoading" plain size="small" @click="loadMoreCalendarDay">加载更多</el-button>
                </template>
                <template v-else>
                  <div v-if="futureCalendar.loading.value" class="inline-empty">正在读取未来安排…</div>
                  <div v-else-if="futureCalendar.failed.value" class="inline-empty">未来安排暂不可用，请切换后重试。</div>
                  <template v-else-if="futureCalendar.overview.value">
                    <button type="button" class="future-overdue" @click="openFutureOverdue">待处理逾期 {{ futureCalendar.overview.value.overdue.pending }} 项</button>
                    <div class="calendar-days future-days"><button v-for="day in futureCalendar.overview.value.days" :key="day.localDate" type="button" class="calendar-day" @click="openFutureDay(day.localDate)"><strong>{{ day.localDate.slice(-2) }}<small v-if="day.localDate === futureCalendar.overview.value.todayLocalDate">今天</small></strong><span>待完成 {{ day.pending }}</span></button></div>
                    <div v-if="futureCalendar.detailLoading.value" class="inline-empty">正在读取待处理事项…</div>
                    <div v-else-if="futureCalendar.detailFailed.value" class="inline-empty">该日期的未来安排暂不可用。</div>
                    <ul v-else-if="futureCalendar.detail.value?.items.length" class="calendar-items"><li v-for="(item, index) in futureCalendar.detail.value.items" :key="index">{{ item.localDate ? `${item.localDate} · ` : '' }}{{ item.safeTitle }} · 待完成</li></ul>
                    <div v-else-if="futureCalendar.detail.value" class="inline-empty">当前没有待处理事项。</div>
                    <el-button v-if="futureCalendar.detail.value?.nextCursor && !futureCalendar.detailLoading.value" plain size="small" @click="loadMoreFutureItems">加载更多</el-button>
                  </template>
                  <div v-else class="inline-empty">切换到未来安排后读取服务端的 7 天计划。</div>
                </template>
              </template>
            </template>
          </section>

          <div v-if="!calendar.open && overview.tasks.length" class="task-list">
            <article v-for="task in overview.tasks" :key="task.id" class="task-row">
              <div class="task-date">
                <strong>{{ dayNumber(task.taskDate) }}</strong>
                <span>{{ monthLabel(task.taskDate) }}</span>
              </div>
              <div class="task-copy">
                <h4>{{ task.title }}</h4>
                <p>{{ task.description || '按计划完成本次学习任务。' }}</p>
              </div>
              <div class="task-action">
                <el-tag :type="task.status === 'completed' ? 'success' : 'warning'" effect="plain">
                  {{ task.status === 'completed' ? '已完成' : '待完成' }}
                </el-tag>
                <el-button v-if="task.status !== 'completed'" plain @click="openReminder(task)">提醒一次</el-button>
              </div>
            </article>
          </div>
          <div v-else-if="!calendar.open" class="inline-empty">未来 7 天没有待办任务，先让孩子按自己的节奏学习。</div>
        </section>

        <aside class="surface weak-section">
          <div class="section-heading">
            <div><h3>需要关注的知识点</h3><p>依据微测结果，不依据学习时长或手机在线时间。</p></div>
          </div>
          <div v-if="overview.weakKnowledgePoints.length" class="weak-list">
            <article v-for="point in overview.weakKnowledgePoints" :key="point.id">
              <div><h4>{{ point.name }}</h4><p>{{ point.chapterTitle || '当前章节' }}</p></div>
              <div class="weak-score"><strong>{{ point.latestScore }}</strong><span>最近得分</span></div>
            </article>
          </div>
          <div v-else class="inline-empty">近期没有重复出现的薄弱知识点。</div>
          <p class="privacy-note">{{ overview.privacyBoundary }}</p>
        </aside>
      </div>
    </template>

    <el-dialog v-model="agreementVisible" title="和孩子约定一个学习时间" width="520px">
      <div class="reminder-form">
        <p class="helper" style="margin: 0">从孩子当前真实的学习候选中选择一件，约定经孩子确认后才生效。</p>
        <div v-if="candidatesLoading" class="inline-empty">候选加载中…</div>
        <div v-else-if="candidates.length === 0" class="inline-empty">孩子今天暂时没有可约定的学习候选。</div>
        <label v-else>
          <span>选择要做的事</span>
          <el-radio-group v-model="agreementItemRef" class="candidate-list">
            <label v-for="candidate in candidates" :key="candidate.itemRef" class="candidate-row">
              <el-radio :value="candidate.itemRef">
                <span class="candidate-title">{{ candidate.title }}</span>
                <span class="candidate-desc">{{ candidate.description || '按计划完成。' }}</span>
              </el-radio>
            </label>
          </el-radio-group>
        </label>
        <label>
          <span>约定时间</span>
          <el-date-picker v-model="agreementAt" type="datetime" placeholder="选择时间" style="width: 100%" />
        </label>
      </div>
      <template #footer>
        <el-button @click="agreementVisible = false">取消</el-button>
        <el-button
          type="primary"
          :loading="proposing"
          :disabled="!agreementItemRef || !agreementAt"
          @click="submitAgreement"
        >发出约定</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="reminderVisible" title="发送一次学习提醒" width="480px">
      <div v-if="activeTask" class="reminder-form">
        <p class="reminder-task">关联任务：{{ activeTask.title }}</p>
        <label>
          <span>提醒方式</span>
          <el-radio-group v-model="reminder.shortcut">
            <el-radio-button value="start_now">现在开始</el-radio-button>
            <el-radio-button value="need_help">需要帮助吗</el-radio-button>
            <el-radio-button value="talk_tonight">今晚聊聊</el-radio-button>
          </el-radio-group>
        </label>
        <label>
          <span>补充一句话（可选，最多 100 字）</span>
          <el-input v-model="reminder.message" type="textarea" :rows="3" maxlength="100" show-word-limit />
        </label>
        <p class="helper">同一个任务当天只提醒一次，提醒不会进入孩子的 AI 私密问答。</p>
      </div>
      <template #footer>
        <el-button @click="reminderVisible = false">取消</el-button>
        <el-button type="primary" :loading="sending" @click="submitReminder">发送提醒</el-button>
      </template>
    </el-dialog>
  </main>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { getChildLearningOverview, getParentChildren, getParentLearningCalendar, getParentLearningCalendarDay, getParentLearningCalendarFuture, getParentLearningCalendarFutureDay, getParentLearningCalendarFutureOverdue, getParentNotifications, getParentTaskSummaryChildren, sendTaskReminder } from '@/api/parent'
import { learningPlanHttpAdapter, newIdempotencyKey } from '@/api/learning-plan'
import { guardianFamilyAgreementLoadFailedState, type GuardianActionCandidate, type GuardianFamilyAgreementItem } from '@/modules/learning-plan'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from '@/modules/auth-session'
import { decodeParentNotificationFeed, type ParentNotificationPreview } from '@/modules/parent-notifications'
import {
  describeBoundLearnerPresentation,
  type LearningAccessMode,
} from '@/modules/learning-insight'
import { createParentTaskCalendarResource, type CalendarDay, type CalendarItem } from '@/modules/parent-task-calendar'
import { createParentFutureCalendarResource } from '@/modules/parent-task-calendar-future'
import { createParentTaskSummaryChildrenResource } from '@/modules/parent-task-summary-children'
import { useAuthStore } from '@/stores'

const loading = ref(true)
const error = ref('')
type ParentDashboardLearner = {
  id: number
  name: string
  accessMode: LearningAccessMode
}

const children = ref<ParentDashboardLearner[]>([])
const selectedChildId = ref<number>()
const auth = useAuthStore()
const router = useRouter()
const calendarChildren = createParentTaskSummaryChildrenResource(signal => getParentTaskSummaryChildren(signal))
const calendarChildId = calendarChildren.selectedChildId
const calendarResource = createParentTaskCalendarResource(
  input => getParentLearningCalendar(input.learnerId, input.month, input.signal),
  input => getParentLearningCalendarDay(input.learnerId, input.localDate, input.calendarScope, input.cursor, input.signal),
)
const futureCalendar = createParentFutureCalendarResource(
  input => getParentLearningCalendarFuture(input.learnerId, input.signal),
  input => getParentLearningCalendarFutureDay(input.learnerId, input.localDate!, input.futureScope, input.cursor, input.signal),
  input => getParentLearningCalendarFutureOverdue(input.learnerId, input.futureScope, input.cursor, input.signal),
)
const calendar = reactive({ open: false, view: 'history' as 'history' | 'future', month: '', day: '', loading: false, failed: false, dayLoading: false, days: [] as CalendarDay[], items: [] as CalendarItem[], scope: '', nextCursor: null as string | null })
const overview = ref<any>(null)
const reminderVisible = ref(false)
const activeTask = ref<any>(null)
const sending = ref(false)
const reminding = ref(false)
const remindedTaskIds = ref<Set<number>>(new Set())
const reminder = reactive({ shortcut: 'start_now' as 'start_now' | 'need_help' | 'talk_tonight', message: '' })
const agreementVisible = ref(false)
const candidates = ref<GuardianActionCandidate[]>([])
const candidatesLoading = ref(false)
const agreementItemRef = ref('')
const agreementAt = ref<Date | null>(null)
const proposing = ref(false)
const familyAgreements = ref<{
  status: 'loading' | 'loaded' | 'failed'
  items: GuardianFamilyAgreementItem[]
  nextCursor: string | null
  loadingMore: boolean
}>({ status: 'loading', items: [], nextCursor: null, loadingMore: false })
const parentNotifications = ref<{
  status: 'idle' | 'loading' | 'loaded' | 'failed'
  items: ParentNotificationPreview[]
}>({ status: 'idle', items: [] })
let dashboardRun = 0
let overviewRun = 0
let familyAgreementRun = 0
let calendarRun = 0
let parentNotificationRun = 0
let parentNotificationAbort: AbortController | undefined

function payload<T>(response: any): T { return (response?.data || response) as T }
function date(value: string) { return new Date(value) }
function dayNumber(value: string) { return String(date(value).getDate()).padStart(2, '0') }
function monthLabel(value: string) { return `${date(value).getMonth() + 1}月` }

const shortName = computed(() => {
  const name: string = overview.value?.child?.name || '学习者'
  return name.length > 2 ? name.slice(-2) : name.replace(/^[小老]/, '')
})

const presentation = computed(() => describeBoundLearnerPresentation(children.value.map(child => ({
  learnerRef: `student:${child.id}`,
  displayName: child.name,
  accessMode: child.accessMode,
}))))

const isSharedSelf = computed(() => presentation.value.kind === 'shared_self')

const weekRange = computed(() => {
  const now = new Date()
  const day = (now.getDay() + 6) % 7 // 周一为一周起点
  const monday = new Date(now)
  monday.setDate(now.getDate() - day)
  const sunday = new Date(monday)
  sunday.setDate(monday.getDate() + 6)
  const fmt = (d: Date) => `${d.getMonth() + 1}月${d.getDate()}日`
  return `${fmt(monday)} — ${fmt(sunday)}`
})

const heroLead = computed(() => {
  if (!overview.value) return ''
  const weak = overview.value.weakKnowledgePoints.length
  const grade = overview.value.child.gradeName ? `${overview.value.child.gradeName} · ` : ''
  const focus = weak > 0 ? `有 ${weak} 个知识点正在巩固，系统已安排复习，无需额外干预。` : '目前没有需要额外干预的知识点。'
  return `${grade}${focus} 数据来自学习事实。`
})

const masteryNote = computed(() => {
  const micro = overview.value?.summary?.recentMicroAssessments ?? 0
  return micro > 0 ? `近 30 天完成 ${micro} 次微测` : '来自微测结果统计'
})

const highlightText = computed(() => {
  if (!overview.value) return ''
  const parts: string[] = []
  const mastery = overview.value.summary.initialMasteryCount
  const weak: any[] = overview.value.weakKnowledgePoints
  if (mastery > 0) parts.push(`本周有 <b>${mastery}</b> 个知识点达到初步掌握`)
  if (weak.length > 0) {
    const names = weak.slice(0, 2).map(p => `「${p.name}」`).join('')
    parts.push(weak.length > 2 ? `${names}等 ${weak.length} 个知识点正在巩固，系统已安排复习` : `${names}正在巩固，系统已安排复习`)
  }
  return parts.length ? `🌟 ${parts.join('；')}。` : ''
})

const remindTask = computed(() => {
  if (!overview.value) return null
  return overview.value.tasks.find((task: any) => task.status !== 'completed') || null
})

const remindSent = computed(() => remindTask.value ? remindedTaskIds.value.has(remindTask.value.id) : false)

async function load() {
  const run = ++dashboardRun
  const sessionEpoch = captureSessionEpoch()
  clearParentNotifications()
  loading.value = true
  error.value = ''
  try {
    const nextChildren = decodeParentDashboardLearners(payload<unknown>(await getParentChildren()))
    if (!isCurrentDashboardRun(run, sessionEpoch)) return
    children.value = nextChildren
    if (children.value.length) {
      const shared = children.value.length === 1 && children.value[0].accessMode === 'shared_self'
      selectedChildId.value = shared ? children.value[0].id : undefined
      if (!selectedChildId.value) { overview.value = null; return }
      await loadOverview(run, sessionEpoch)
    }
  } catch (cause: any) {
    if (!isCurrentDashboardRun(run, sessionEpoch)) return
    error.value = cause?.response?.data?.message || '请稍后再试。'
  } finally {
    if (isCurrentDashboardRun(run, sessionEpoch)) loading.value = false
  }
}

function clearCalendarState(close = false) {
  ++calendarRun
  calendarResource.clear()
  calendar.open = close ? false : calendar.open
  calendar.day = ''
  calendar.loading = false
  calendar.dayLoading = false
  calendar.failed = false
  calendar.days = []
  calendar.items = []
  calendar.scope = ''
  calendar.nextCursor = null
}

function toggleCalendar() {
  if (calendar.open) { clearCalendarState(true); futureCalendar.clear(); calendarChildren.clear(); return }
  if (auth.activeRole !== 'parent') { clearCalendarState(true); futureCalendar.clear(); calendarChildren.clear(); return }
  calendar.open = true
  calendar.view = 'history'
  void calendarChildren.refresh()
}
function selectCalendarChild(value: number | null) { calendarChildren.select(value); clearCalendarState(); futureCalendar.clear() }
function calendarMonthChanged() { clearCalendarState() }
function selectCalendarView(view: 'history' | 'future') {
  if (calendar.view === view) return
  calendar.view = view
  if (view === 'history') { futureCalendar.clear(); return }
  void loadFutureCalendar()
}

async function loadFutureCalendar() {
  if (!calendar.open || calendar.view !== 'future' || !calendarChildId.value) return
  await futureCalendar.loadOverview({ activeRole: auth.activeRole, learnerId: calendarChildId.value })
}
async function openFutureDay(localDate: string) {
  if (!calendarChildId.value) return
  await futureCalendar.loadDay({ activeRole: auth.activeRole, learnerId: calendarChildId.value }, localDate)
}
async function openFutureOverdue() {
  if (!calendarChildId.value) return
  await futureCalendar.loadOverdue({ activeRole: auth.activeRole, learnerId: calendarChildId.value })
}
async function loadMoreFutureItems() {
  if (!calendarChildId.value || !futureCalendar.detail.value?.nextCursor) return
  const detail = futureCalendar.detail.value
  const cursor = detail.nextCursor
  if (!cursor) return
  if (detail.kind === 'day' && detail.localDate) await futureCalendar.loadDay({ activeRole: auth.activeRole, learnerId: calendarChildId.value }, detail.localDate, cursor)
  if (detail.kind === 'overdue') await futureCalendar.loadOverdue({ activeRole: auth.activeRole, learnerId: calendarChildId.value }, cursor)
}

async function openCalendar() {
  if (!calendarChildId.value || !/^\d{4}-(0[1-9]|1[0-2])$/.test(calendar.month)) { clearCalendarState(); calendar.failed = true; return }
  const run = ++calendarRun
  const childId = calendarChildId.value
  const month = calendar.month
  calendar.loading = true; calendar.failed = false
  calendar.day = ''; calendar.items = []; calendar.nextCursor = null
  await calendarResource.loadMonth({ activeRole: auth.activeRole, learnerId: childId, month })
  if (run !== calendarRun || childId !== calendarChildId.value || month !== calendar.month || !calendar.open) return
  calendar.loading = calendarResource.loading.value; calendar.failed = calendarResource.failed.value; calendar.days = [...calendarResource.days.value]; calendar.scope = calendarResource.scope.value; calendar.items = []; calendar.nextCursor = null
  if (calendar.failed) calendarChildren.clear()
}
async function openCalendarDay(localDate: string) {
  if (!calendarChildId.value || !calendar.scope) return
  const run = ++calendarRun
  const childId = calendarChildId.value
  const month = calendar.month
  const scope = calendar.scope
  calendar.day = localDate; calendar.dayLoading = true; calendar.failed = false
  await calendarResource.loadDay({ activeRole: auth.activeRole, learnerId: childId, month }, localDate)
  if (run !== calendarRun || childId !== calendarChildId.value || month !== calendar.month || scope !== calendar.scope || calendar.day !== localDate || !calendar.open) return
  syncCalendarDay()
}
async function loadMoreCalendarDay() {
  if (!calendarChildId.value || !calendar.day || !calendar.nextCursor || !calendar.scope) return
  const run = ++calendarRun
  const childId = calendarChildId.value
  const month = calendar.month
  const day = calendar.day
  const scope = calendar.scope
  const cursor = calendar.nextCursor
  calendar.dayLoading = true; calendar.failed = false
  await calendarResource.loadDay({ activeRole: auth.activeRole, learnerId: childId, month }, day, cursor)
  if (run !== calendarRun || childId !== calendarChildId.value || month !== calendar.month || day !== calendar.day || scope !== calendar.scope || cursor !== calendar.nextCursor || !calendar.open) return
  syncCalendarDay()
}
function syncCalendarDay() { calendar.dayLoading = calendarResource.dayLoading.value; calendar.failed = calendarResource.failed.value; calendar.days = [...calendarResource.days.value]; calendar.scope = calendarResource.scope.value; calendar.items = [...calendarResource.items.value]; calendar.nextCursor = calendarResource.nextCursor.value; if (!calendar.scope) calendar.day = ''; if (calendar.failed) calendarChildren.clear() }

async function loadOverview(expectedDashboardRun = dashboardRun, expectedSessionEpoch = captureSessionEpoch()) {
  if (!selectedChildId.value) return
  clearCalendarState(true)
  futureCalendar.clear()
  calendarChildren.clear()
  const run = ++overviewRun
  const childId = selectedChildId.value
  // 与 overview 同一上下文切换起点：先撤销旧卡片，再独立开始本票安全读取。
  void loadGuardianFamilyAgreements(expectedDashboardRun, expectedSessionEpoch)
  void loadParentNotifications(expectedDashboardRun, expectedSessionEpoch)
  const nextOverview = payload(await getChildLearningOverview(childId))
  if (!isCurrentDashboardRun(expectedDashboardRun, expectedSessionEpoch) || run !== overviewRun || childId !== selectedChildId.value) return
  overview.value = nextOverview
}

function clearParentNotifications() {
  ++parentNotificationRun
  parentNotificationAbort?.abort()
  parentNotificationAbort = undefined
  parentNotifications.value = { status: 'idle', items: [] }
}

async function loadParentNotifications(expectedDashboardRun = dashboardRun, expectedSessionEpoch = captureSessionEpoch()) {
  if (!selectedChildId.value) return
  const run = ++parentNotificationRun
  const childId = selectedChildId.value
  parentNotificationAbort?.abort()
  const controller = new AbortController()
  parentNotificationAbort = controller
  parentNotifications.value = { status: 'loading', items: [] }
  try {
    const items = decodeParentNotificationFeed(await getParentNotifications(childId, controller.signal))
    if (!isCurrentDashboardRun(expectedDashboardRun, expectedSessionEpoch) || run !== parentNotificationRun || controller.signal.aborted || childId !== selectedChildId.value) return
    parentNotifications.value = { status: 'loaded', items }
  } catch {
    if (!isCurrentDashboardRun(expectedDashboardRun, expectedSessionEpoch) || run !== parentNotificationRun || controller.signal.aborted || childId !== selectedChildId.value) return
    parentNotifications.value = { status: 'failed', items: [] }
  }
}

async function loadGuardianFamilyAgreements(expectedDashboardRun = dashboardRun, expectedSessionEpoch = captureSessionEpoch(), cursor?: string) {
  if (!selectedChildId.value) return
  const run = ++familyAgreementRun
  const childId = selectedChildId.value
  const previous = familyAgreements.value
  familyAgreements.value = cursor === undefined
    ? { status: 'loading', items: [], nextCursor: null, loadingMore: false }
    : { ...previous, loadingMore: true }
  try {
    const page = await learningPlanHttpAdapter.listGuardianFamilyAgreements(childId, cursor)
    if (!isCurrentDashboardRun(expectedDashboardRun, expectedSessionEpoch) || run !== familyAgreementRun || childId !== selectedChildId.value) return
    familyAgreements.value = {
      status: 'loaded',
      items: cursor === undefined ? page.items : [...previous.items, ...page.items],
      nextCursor: page.nextCursor,
      loadingMore: false,
    }
  } catch {
    if (!isCurrentDashboardRun(expectedDashboardRun, expectedSessionEpoch) || run !== familyAgreementRun || childId !== selectedChildId.value) return
    familyAgreements.value = guardianFamilyAgreementLoadFailedState()
  }
}

function loadMoreGuardianFamilyAgreements() {
  if (familyAgreements.value.status !== 'loaded' || !familyAgreements.value.nextCursor || familyAgreements.value.loadingMore) return
  void loadGuardianFamilyAgreements(dashboardRun, captureSessionEpoch(), familyAgreements.value.nextCursor)
}

function isCurrentDashboardRun(run: number, sessionEpoch: number) {
  return run === dashboardRun && isSessionEpochCurrent(sessionEpoch)
}

function formatAgreementTime(value: string) { return new Date(value).toLocaleString('zh-CN', { hour12: false }) }
function formatNotificationTime(value: string) { return new Date(value).toLocaleString('zh-CN', { hour12: false }) }
function openParentNotifications() { void router.push({ name: 'ParentNotifications' }) }
function agreementStatusLabel(status: GuardianFamilyAgreementItem['status']) {
  return ({ proposed: '等待孩子响应', confirmed: '已确认', rejected: '已拒绝', invalidated: '候选已失效' } as const)[status]
}
function agreementTypeLabel(type: GuardianFamilyAgreementItem['candidate']['type']) {
  return ({ teacher_assignment: '学习任务', spaced_retest: '复测安排', unmastered_reinforcement: '巩固练习', course_next_lesson: '课程学习', family_agreement: '学习约定', student_choice: '自主学习' } as const)[type]
}

function decodeParentDashboardLearners(value: unknown): ParentDashboardLearner[] {
  if (!Array.isArray(value)) throw new Error('parent_children_invalid')
  const learners = value.map(item => {
    if (!item || typeof item !== 'object') throw new Error('parent_child_invalid')
    const child = item as Record<string, unknown>
    if (!Number.isSafeInteger(child.id) || (child.id as number) <= 0 || typeof child.name !== 'string') {
      throw new Error('parent_child_invalid')
    }
    if (child.accessMode !== 'shared_self' && child.accessMode !== 'guardian_binding') {
      throw new Error('parent_child_access_mode_invalid')
    }
    return { id: child.id as number, name: child.name, accessMode: child.accessMode as LearningAccessMode }
  })
  if (learners.some(child => child.accessMode === 'shared_self') && learners.length !== 1) {
    throw new Error('parent_shared_self_invalid')
  }
  return learners
}

async function sendShortcut(shortcut: 'start_now' | 'need_help' | 'talk_tonight') {
  if (!selectedChildId.value || !remindTask.value || reminding.value) return
  reminding.value = true
  try {
    await sendTaskReminder(selectedChildId.value, remindTask.value.id, { shortcut })
    remindedTaskIds.value = new Set(remindedTaskIds.value).add(remindTask.value.id)
    ElMessage.success('提醒已发送，孩子可以快捷回复')
  } catch (cause: any) {
    ElMessage.error(cause?.response?.data?.message || '提醒发送失败')
  } finally {
    reminding.value = false
  }
}

function openReminder(task: any) {
  activeTask.value = task
  reminder.shortcut = 'start_now'
  reminder.message = ''
  reminderVisible.value = true
}

async function submitReminder() {
  if (!selectedChildId.value || !activeTask.value) return
  sending.value = true
  try {
    await sendTaskReminder(selectedChildId.value, activeTask.value.id, reminder)
    remindedTaskIds.value = new Set(remindedTaskIds.value).add(activeTask.value.id)
    ElMessage.success('提醒已发送，孩子可以快捷回复')
    reminderVisible.value = false
  } catch (cause: any) {
    ElMessage.error(cause?.response?.data?.message || '提醒发送失败')
  } finally {
    sending.value = false
  }
}

async function openAgreementDialog() {
  if (!selectedChildId.value) return
  const run = dashboardRun
  const sessionEpoch = captureSessionEpoch()
  agreementVisible.value = true
  agreementItemRef.value = ''
  agreementAt.value = null
  candidatesLoading.value = true
  try {
    const nextCandidates = await learningPlanHttpAdapter.listActionCandidates(selectedChildId.value)
    if (!isCurrentDashboardRun(run, sessionEpoch)) return
    candidates.value = nextCandidates
  } catch {
    if (!isCurrentDashboardRun(run, sessionEpoch)) return
    candidates.value = []
    ElMessage.error('学习候选暂时没有加载出来')
  } finally {
    if (isCurrentDashboardRun(run, sessionEpoch)) candidatesLoading.value = false
  }
}

async function submitAgreement() {
  if (!selectedChildId.value || !agreementItemRef.value || !agreementAt.value) return
  const run = dashboardRun
  const sessionEpoch = captureSessionEpoch()
  proposing.value = true
  try {
    await learningPlanHttpAdapter.proposeFamilyAgreement(
      selectedChildId.value,
      { itemRef: agreementItemRef.value, proposedFor: agreementAt.value.toISOString() },
      newIdempotencyKey('family-agreement-propose'),
    )
    if (!isCurrentDashboardRun(run, sessionEpoch)) return
    ElMessage.success('约定已发出，等孩子确认后生效')
    agreementVisible.value = false
  } catch (cause: any) {
    if (!isCurrentDashboardRun(run, sessionEpoch)) return
    ElMessage.error(cause?.response?.data?.message || '约定发送失败，请稍后重试')
  } finally {
    if (isCurrentDashboardRun(run, sessionEpoch)) proposing.value = false
  }
}

const unsubscribeSessionEpoch = subscribeSessionEpoch(() => {
  ++familyAgreementRun
  familyAgreements.value = guardianFamilyAgreementLoadFailedState()
  clearParentNotifications()
  clearCalendarState(true)
  futureCalendar.clear()
  calendarChildren.clear()
})

watch(calendarChildId, childId => { if (calendar.open && calendar.view === 'future' && childId) void loadFutureCalendar() })
watch(() => auth.activeRole, role => { if (role !== 'parent') { clearParentNotifications(); clearCalendarState(true); futureCalendar.clear(); calendarChildren.clear() } })

onMounted(load)
onBeforeUnmount(() => { unsubscribeSessionEpoch(); clearParentNotifications(); futureCalendar.dispose(); calendarResource.dispose(); calendarChildren.dispose() })
</script>

<style scoped>
.parent-dashboard { max-width: 880px; color: var(--color-text-primary); }

/* ─── 卡片基底（对齐原型 .card） ─── */
.card { background: var(--color-bg-card); border: 1px solid var(--color-border); border-radius: var(--radius-xl); box-shadow: var(--shadow-sm); }

/* ─── 每周家书 HERO（对齐原型 .p-hero） ─── */
.p-hero { padding: 38px 42px; background: linear-gradient(160deg, #F4FAE4, #FFFFFF 60%); margin-bottom: 0; }
.p-hero-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 20px; margin-bottom: 14px; }
.kicker { font-size: 12px; letter-spacing: .14em; color: var(--color-secondary-dark); font-weight: var(--font-weight-bold); display: block; }
.p-hero h1 { margin: 0; font-size: 32px; line-height: 1.4; font-weight: 900; color: var(--color-brand-ink); }
.p-hero h1 em { font-style: normal; color: var(--color-secondary-dark); }
.p-hero .lead { font-size: 14px; color: var(--color-text-regular); margin-top: 10px; }
.child-switcher { display: grid; gap: 7px; width: 200px; font-size: 13px; color: var(--color-text-regular); flex-shrink: 0; }
.p-stats { display: grid; grid-template-columns: repeat(3, 1fr); margin-top: 26px; border-top: 1px solid var(--color-border); }
.p-stats > div { padding: 20px 18px 4px; border-left: 1px solid var(--color-border); }
.p-stats > div:first-child { border-left: 0; padding-left: 0; }
.p-stat-k { font-size: 12px; color: var(--color-text-regular); }
.p-stat-v { font-size: 32px; font-weight: 800; margin-top: 8px; color: var(--color-brand-ink); font-variant-numeric: tabular-nums; line-height: 1; }
.p-stat-v.p-stat-sun { color: var(--color-primary-dark); }
.p-stat-v.p-stat-green { color: var(--color-secondary-dark); }
.p-stat-n { font-size: 12px; color: var(--color-text-regular); margin-top: 6px; }
.p-stat-n.p-stat-up { color: var(--color-secondary-dark); font-weight: 600; }

/* ─── 小节标题（对齐原型 .sec-title） ─── */
.sec-title { display: flex; align-items: baseline; gap: 12px; margin: 34px 0 16px; }
.sec-title h3 { margin: 0; font-size: 19px; color: var(--color-brand-ink); }
.sec-title h3::before { content: "🌱"; margin-right: 8px; font-size: 15px; }
.sec-title .note { font-size: 12px; color: var(--color-text-secondary); }

/* ─── 本周亮点（对齐原型 .hl） ─── */
.hl { padding: 20px 26px; border-left: 4px solid var(--color-secondary); font-size: 14px; line-height: 1.9; }
.hl :deep(b) { color: var(--color-secondary-dark); }

/* ─── 任务关联提醒（对齐原型 .remind） ─── */
.remind { padding: 24px 28px; border: 1px solid rgba(255, 149, 0, .35); }
.remind .title { font-size: 15px; font-weight: 700; color: var(--color-text-primary); }
.remind .desc { font-size: 12px; color: var(--color-text-regular); margin-top: 6px; }
.remind .actions { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 18px; }
.remind .foot { font-size: 11px; color: var(--color-text-secondary); margin-top: 14px; border-top: 1px dashed var(--color-border); padding-top: 12px; }

/* ─── 原型按钮三态 ─── */
.btn { border: 0; border-radius: var(--radius-button); padding: 10px 20px; font-size: 14px; font-weight: 600; cursor: pointer; transition: opacity .2s ease; }
.btn:disabled { opacity: .55; cursor: not-allowed; }
.btn-green { background: linear-gradient(135deg, var(--color-secondary-light), var(--color-secondary-dark)); color: var(--color-text-inverse); box-shadow: var(--shadow-secondary); }
.btn-ghost { background: var(--color-bg-card); border: 1.5px solid var(--color-border); color: var(--color-text-primary); }
.btn-plain { background: transparent; color: var(--color-text-regular); }

/* ─── 任务 + 知识点明细 ─── */
.content-grid { display: grid; grid-template-columns: minmax(0, 1.6fr) minmax(300px, .9fr); gap: 18px; align-items: start; margin-top: 34px; }
.surface { background: var(--color-bg-card); border: 1px solid var(--color-border); border-radius: var(--radius-lg); padding: 22px; }
.section-heading h3 { margin: 0; font-size: 18px; color: var(--color-brand-ink); }
.section-heading h3::before { content: "🌱"; margin-right: 8px; font-size: 15px; }
.section-heading p { margin: 7px 0 0; color: var(--color-text-secondary); font-size: 14px; }
.task-list { margin-top: 18px; }
.task-row { display: grid; grid-template-columns: 52px minmax(0, 1fr) auto; gap: 15px; align-items: center; padding: 16px 0; border-bottom: 1px solid var(--color-border-light); }
.task-row:last-child { border-bottom: 0; padding-bottom: 0; }
.task-date { display: grid; place-items: center; min-height: 52px; background: var(--color-primary-bg); border-radius: 12px; color: var(--color-primary-dark); }
.task-date strong { font-size: 20px; line-height: 1; }.task-date span { font-size: 11px; margin-top: 3px; }
.task-copy h4, .weak-list h4 { margin: 0; font-size: 15px; }.task-copy p, .weak-list p { margin: 5px 0 0; color: var(--color-text-secondary); font-size: 13px; line-height: 1.5; }
.task-action { display: flex; align-items: center; gap: 9px; }
.weak-section { border-left: 4px solid var(--color-secondary); }
.weak-list { margin-top: 15px; }.weak-list article { display: flex; justify-content: space-between; gap: 16px; padding: 14px 0; border-bottom: 1px solid var(--color-border-light); }.weak-list article:last-child { border-bottom: 0; }
.weak-score { text-align: right; white-space: nowrap; }.weak-score strong { display: block; color: var(--color-primary-dark); font-size: 20px; }.weak-score span { color: var(--color-text-placeholder); font-size: 11px; }
.privacy-note, .helper { margin: 18px 0 0; padding: 12px 14px; border-radius: 10px; background: var(--color-bg-page); color: var(--color-text-secondary); font-size: 12px; line-height: 1.6; }
.inline-empty { margin-top: 18px; padding: 28px 16px; text-align: center; color: var(--color-text-secondary); background: var(--color-bg-page); border-radius: 10px; }
.state-panel { max-width: 680px; padding: 40px; background: var(--color-bg-card); border: 1px solid var(--color-border-light); border-radius: 12px; }.state-panel h2 { margin-top: 0; }.state-panel p { color: var(--color-text-secondary); }.state-error { border-color: var(--color-danger-light); }
.reminder-form { display: grid; gap: 20px; }.reminder-form label { display: grid; gap: 9px; font-size: 14px; color: var(--color-text-regular); }.reminder-task { margin: 0; padding: 12px 14px; background: var(--color-primary-bg); border-radius: 10px; }
.candidate-list { display: grid; gap: 10px; }
.candidate-row { display: block; }
.candidate-row :deep(.el-radio) { height: auto; align-items: flex-start; padding: 10px 12px; border: 1px solid var(--color-border); border-radius: 10px; width: 100%; margin-right: 0; }
.candidate-row :deep(.el-radio__label) { display: grid; gap: 3px; }
.candidate-title { font-size: 14px; font-weight: 600; color: var(--color-text-primary); }
.candidate-desc { font-size: 12px; color: var(--color-text-secondary); }
.family-agreements { margin-top: 34px; }
.pending-notifications { margin-top: 24px; }
.parent-notification-list { margin-top: 16px; }
.parent-notification-row { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 14px 0; border-bottom: 1px solid var(--color-border-light); }
.parent-notification-row:last-child { border-bottom: 0; padding-bottom: 0; }
.parent-notification-row strong { font-size: 14px; }.parent-notification-row time { flex: 0 0 auto; color: var(--color-text-secondary); font-size: 12px; }
.family-agreement-list { margin-top: 16px; display: grid; gap: 12px; }
.family-agreement-row { display: flex; justify-content: space-between; gap: 18px; padding: 14px 0; border-bottom: 1px solid var(--color-border-light); }
.family-agreement-row:last-child { border-bottom: 0; padding-bottom: 0; }
.family-agreement-row h4 { margin: 0; font-size: 15px; }.family-agreement-row p { margin: 5px 0 0; color: var(--color-text-secondary); font-size: 13px; }
.agreement-times { display: grid; gap: 4px; text-align: right; color: var(--color-text-regular); font-size: 12px; white-space: nowrap; }
.agreement-more { margin-top: 14px; }
.section-actions { display: flex; gap: 8px; flex-wrap: wrap; }
.calendar-panel { margin-top: 16px; border-top: 1px solid var(--color-border-light); padding-top: 14px; }
.calendar-tabs { display: flex; flex-wrap: wrap; gap: 8px; margin: 14px 0; }
.calendar-days { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 7px; }
.calendar-day { min-width: 0; text-align: left; border: 1px solid var(--color-border); border-radius: 8px; background: var(--color-bg-page); padding: 8px; color: var(--color-text-primary); cursor: pointer; }.calendar-day strong,.calendar-day span { display:block; }.calendar-day span { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:11px; color:var(--color-text-secondary); }
.calendar-items { margin: 12px 0 0; padding-left: 18px; display:grid; gap:6px; font-size:13px; }
.future-overdue { width: 100%; margin: 14px 0; padding: 11px 12px; border: 1px solid #F4C879; border-radius: 9px; background: #FFF8E7; color: #915A00; font: inherit; font-weight: 650; text-align: left; cursor: pointer; }
.future-days small { display: block; margin-top: 3px; color: var(--color-primary-dark); font-size: 10px; }

@media (max-width: 900px) {
  .content-grid { grid-template-columns: 1fr; }
  .p-hero-head { align-items: stretch; flex-direction: column; }
  .child-switcher { width: 100%; }
}
@media (max-width: 600px) {
  .p-hero { padding: 24px 22px; }
  .p-hero h1 { font-size: 24px; }
  .p-stats { grid-template-columns: 1fr; }
  .p-stats > div { border-left: 0; padding-left: 0; border-top: 1px solid var(--color-border-light); }
  .p-stats > div:first-child { border-top: 0; }
  .task-row { grid-template-columns: 46px minmax(0, 1fr); }
  .task-action { grid-column: 2; justify-content: flex-start; }
  .surface { padding: 17px; }
  .calendar-days { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .family-agreement-row { display: grid; gap: 8px; }.agreement-times { text-align: left; white-space: normal; }
}
</style>
