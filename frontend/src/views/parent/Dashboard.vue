<template>
  <main class="dashboard-page">
    <header class="page-heading">
      <div>
        <h2>学习概览</h2>
        <p>只展示当前已授权孩子的安全摘要。</p>
      </div>
      <el-button plain @click="refresh">重新加载</el-button>
    </header>

    <el-skeleton v-if="childrenLoading" :rows="5" animated />
    <section v-else-if="childrenFailed" class="state-panel">
      <p>孩子授权信息暂不可用。</p>
      <el-button plain type="primary" @click="childResource.refresh">重试</el-button>
    </section>
    <section v-else-if="children.length === 0" class="state-panel">当前没有可查看的孩子。</section>
    <section v-else-if="selectedChildId === null" class="state-panel">
      <p>请选择要查看的孩子，未选择时不会保留上一位孩子的信息。</p>
      <el-select aria-label="选择孩子" placeholder="选择孩子" @change="onChildChange">
        <el-option v-for="child in children" :key="child.id" :label="child.name" :value="child.id" />
      </el-select>
    </section>
    <template v-else>
      <el-select
        v-if="presentation.canSelectLearner"
        :model-value="selectedChildId"
        aria-label="选择孩子"
        class="child-select"
        @change="onChildChange"
      >
        <el-option v-for="child in children" :key="child.id" :label="child.name" :value="child.id" />
      </el-select>

      <section class="overview-grid" aria-label="已授权孩子的学习摘要">
        <article class="surface pending-panel">
          <header><h3>待处理事项</h3><span>{{ selectedChild?.name }}</span></header>
          <el-skeleton v-if="futureCalendar.loading" :rows="3" animated />
          <div v-else-if="futureCalendar.failed" class="inline-state">
            未来安排暂不可用。<el-button link type="primary" @click="loadFuture">重试</el-button>
          </div>
          <div v-else-if="futureOverview" class="future-summary">
            <p v-if="todayTaskProgress">今天已完成 {{ todayTaskProgress.completed }} / {{ todayTaskProgress.planned }} 项学习任务。</p>
            <p v-if="futureOverview.overdue.pending > 0" class="overdue">
              有 {{ futureOverview.overdue.pending }} 项逾期安排需要关注
            </p>
            <p v-else>未来 7 天暂无逾期安排。</p>
            <ul aria-label="未来 7 天待办数量">
              <li v-for="day in futureOverview.days" :key="day.localDate">
                <span>{{ formatDate(day.localDate) }}</span><strong>{{ day.pending }}</strong>
              </li>
            </ul>
          </div>
          <div v-else class="inline-state">正在准备未来安排。</div>
        </article>

        <article class="surface notification-panel">
          <header><h3>关键通知</h3><el-button link type="primary" @click="openNotifications">查看全部</el-button></header>
          <el-skeleton v-if="notificationState.status === 'loading'" :rows="3" animated />
          <div v-else-if="notificationState.status === 'failed'" class="inline-state">
            关键通知暂不可用。<el-button link type="primary" @click="refreshNotifications">重试</el-button>
          </div>
          <div v-else-if="notificationState.items.length === 0" class="inline-state">还没有关键通知。</div>
          <ul v-else class="notification-list">
            <li v-for="(item, index) in notificationState.items.slice(0, 3)" :key="`${item.occurredAt}-${index}`">
              <strong>{{ item.summary }}</strong><time>{{ formatTime(item.occurredAt) }}</time>
            </li>
          </ul>
        </article>
      </section>

      <section class="projection-grid">
        <LearningInsightCard :state="insightState" />
        <article class="surface relation-panel" aria-label="授权关系摘要">
          <h3>授权关系</h3>
          <el-skeleton v-if="relationState.status === 'loading'" :rows="2" animated />
          <div v-else-if="relationState.status === 'failed'" class="inline-state">
            授权关系暂不可用。<el-button link type="primary" @click="relationResource.refresh">重试</el-button>
          </div>
          <p v-else-if="relationState.management.mode === 'shared_self'">当前为共享账号使用。</p>
          <ul v-else-if="relationState.management.relations.length" class="relation-list">
            <li v-for="(relation, index) in relationState.management.relations" :key="`${relation.displayName}-${index}`">
              {{ relation.displayName }} · {{ relationLabel(relation.relationshipLabel) }}
            </li>
          </ul>
          <p v-else>当前没有已授权的孩子关系。</p>
        </article>
      </section>
    </template>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, shallowRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
  getParentGuardianRelations,
  getParentLearningCalendarFuture,
  getParentLearningCalendarFutureDay,
  getParentLearningCalendarFutureOverdue,
  getParentLearningCalendar,
  getParentLearningCalendarDay,
  getParentNotifications,
  getParentTaskSummaryChildren,
} from '@/api/parent'
import { learningInsightHttpAdapter } from '@/api/learning-insight'
import LearningInsightCard from '@/components/LearningInsightCard.vue'
import { createParentFutureCalendarResource } from '@/modules/parent-task-calendar-future'
import { createParentTaskCalendarResource } from '@/modules/parent-task-calendar'
import { createParentGuardianRelationResource, type ParentGuardianRelation } from '@/modules/parent-guardian-relations'
import { createParentNotificationResource } from '@/modules/parent-notifications'
import { createParentTaskSummaryChildrenResource } from '@/modules/parent-task-summary-children'
import {
  createLearningInsightPageResource,
  describeBoundLearnerPresentation,
} from '@/modules/learning-insight'
import { useAuthStore } from '@/stores'

const router = useRouter()
const auth = useAuthStore()
const childResource = createParentTaskSummaryChildrenResource(signal => getParentTaskSummaryChildren(signal))
const children = computed(() => childResource.children.value)
const selectedChildId = computed(() => childResource.selectedChildId.value)
const childrenLoading = computed(() => childResource.state.value === 'loading')
const childrenFailed = computed(() => childResource.state.value === 'failed')
const selectedChild = computed(() => children.value.find(child => child.id === selectedChildId.value) ?? null)
const presentation = computed(() => describeBoundLearnerPresentation(children.value.map(child => ({
  learnerRef: String(child.id), displayName: child.name, accessMode: child.accessMode,
}))))

const futureCalendar = createParentFutureCalendarResource(
  ({ learnerId, signal }) => getParentLearningCalendarFuture(learnerId, signal),
  ({ learnerId, localDate, futureScope, cursor, signal }) => getParentLearningCalendarFutureDay(learnerId, localDate!, futureScope, cursor, signal),
  ({ learnerId, futureScope, cursor, signal }) => getParentLearningCalendarFutureOverdue(learnerId, futureScope, cursor, signal),
  { onAccessRevoked: () => childResource.clear() },
)
const futureOverview = computed(() => futureCalendar.overview.value)
const taskCalendar = createParentTaskCalendarResource(
  ({ learnerId, month, signal }) => getParentLearningCalendar(learnerId, month, signal),
  ({ learnerId, localDate, calendarScope, cursor, signal }) => getParentLearningCalendarDay(learnerId, localDate, calendarScope, cursor, signal),
)
const todayTaskProgress = computed(() => taskCalendar.days.value.find(day => day.localDate === shanghaiLocalDate()) ?? null)
const notificationResource = createParentNotificationResource((cursor, signal) => getParentNotifications(selectedChildId.value!, cursor, signal))
const notificationState = computed(() => notificationResource.state.value)
const relationResource = createParentGuardianRelationResource(signal => getParentGuardianRelations(signal))
const relationState = computed(() => relationResource.state.value)
const insightResource = shallowRef(createInsightResource())
const insightState = computed(() => insightResource.value.state.value)

function createInsightResource() {
  return createLearningInsightPageResource(() => learningInsightHttpAdapter.read({ role: 'parent', learnerId: selectedChildId.value! }))
}

function context() {
  return { activeRole: auth.activeRole, learnerId: selectedChildId.value }
}

function loadFuture() {
  futureCalendar.loadOverview(context())
}

function loadTodayTaskProgress() {
  taskCalendar.loadMonth({ ...context(), month: shanghaiLocalDate().slice(0, 7) })
}

function refreshNotifications() {
  if (selectedChildId.value !== null) notificationResource.refresh()
}

function refreshProjection() {
  notificationResource.abort()
  futureCalendar.clear()
  taskCalendar.clear()
  insightResource.value = createInsightResource()
  if (auth.activeRole !== 'parent' || selectedChildId.value === null) return
  loadFuture()
  loadTodayTaskProgress()
  refreshNotifications()
  insightResource.value.refresh()
}

function onChildChange(id: number) {
  childResource.select(id)
}

function refresh() {
  childResource.refresh()
  relationResource.refresh()
  refreshProjection()
}

function openNotifications() {
  void router.push({ name: 'ParentNotifications' })
}

const formatDate = (value: string) => new Date(`${value}T00:00:00.000Z`).toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric', timeZone: 'UTC' })
const formatTime = (value: string) => new Date(value).toLocaleString('zh-CN', { hour12: false })
const shanghaiLocalDate = () => {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date())
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find(part => part.type === type)?.value
  return `${value('year')}-${value('month')}-${value('day')}`
}
const relationLabel = (label: ParentGuardianRelation['relationshipLabel']) => ({ father: '父亲', mother: '母亲', guardian: '监护人', other: '其他关系' } as const)[label || 'guardian']

watch([selectedChildId, () => auth.activeRole], ([, activeRole], [, previousActiveRole]) => {
  if (activeRole !== 'parent') {
    childResource.clear()
    refreshProjection()
    return
  }
  if (previousActiveRole !== 'parent') childResource.refresh()
  refreshProjection()
})
onMounted(() => { childResource.refresh(); relationResource.refresh() })
onUnmounted(() => { childResource.dispose(); notificationResource.dispose(); futureCalendar.dispose(); taskCalendar.dispose(); relationResource.dispose() })
</script>

<style scoped>
.dashboard-page { max-width: 1120px; }
.page-heading, .surface > header { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
.page-heading { margin-bottom: 24px; }.page-heading h2, .surface h3 { margin: 0; color: var(--color-text-primary); }.page-heading p, .surface p, .surface time { color: var(--color-text-secondary); }.page-heading p { margin: 7px 0 0; }
.state-panel, .surface { border: 1px solid var(--color-border-light); border-radius: 14px; background: var(--color-bg-card); }.state-panel { padding: 28px; color: var(--color-text-secondary); text-align: center; }.state-panel p { margin-top: 0; }
.child-select { display: block; width: min(100%, 320px); margin-bottom: 18px; }.overview-grid, .projection-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 18px; }.projection-grid { margin-top: 18px; }.surface { padding: 22px; }.surface > header { margin-bottom: 16px; }.surface h3 { font-size: 17px; }.surface header span { color: var(--color-text-secondary); font-size: 13px; }
.inline-state { min-height: 88px; display: grid; place-content: center; color: var(--color-text-secondary); text-align: center; }.future-summary p { margin: 0 0 14px; }.future-summary .overdue { color: var(--color-warning); }.future-summary ul { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 5px; margin: 0; padding: 0; list-style: none; }.future-summary li { display: grid; gap: 5px; padding: 8px 3px; background: var(--color-bg-page); border-radius: 8px; text-align: center; }.future-summary span { color: var(--color-text-secondary); font-size: 11px; }.future-summary strong { color: var(--color-primary-dark); font-size: 16px; }
.notification-list, .relation-list { margin: 0; padding: 0; list-style: none; }.notification-list li { padding: 11px 0; border-top: 1px solid var(--color-border-light); }.notification-list li:first-child { border-top: 0; padding-top: 0; }.notification-list strong, .notification-list time { display: block; }.notification-list strong { font-size: 14px; }.notification-list time { margin-top: 4px; font-size: 12px; }.relation-panel > p { margin: 0; }.relation-list { display: grid; gap: 9px; color: var(--color-text-secondary); }
@media (max-width: 700px) { .page-heading { align-items: flex-start; flex-direction: column; }.overview-grid, .projection-grid { grid-template-columns: 1fr; }.page-heading :deep(.el-button) { width: 100%; }.surface, .state-panel { padding: 18px; } }
</style>
