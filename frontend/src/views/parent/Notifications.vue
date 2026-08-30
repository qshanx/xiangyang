<template>
  <main class="notification-page">
    <header class="page-intro">
      <span class="eyebrow">FAMILY · 关键通知</span>
      <h2>陪伴不必频繁，重要的事不会错过。</h2>
      <p>仅展示当前已授权孩子的安全通知摘要。</p>
    </header>

    <el-skeleton v-if="loadingChildren" :rows="4" animated />
    <section v-else-if="children.length === 0" class="state-card">
      <span class="state-mark" aria-hidden="true">◎</span>
      <strong>暂无可查看的孩子</strong>
      <p>建立有效绑定后，这里会展示与学习有关的通知摘要。</p>
    </section>
    <template v-else>
      <section v-if="requiresChildSelection" class="child-switcher">
        <div><span class="eyebrow">查看对象</span><strong>选择孩子</strong></div>
        <el-select :model-value="selectedChildId" aria-label="选择孩子" @change="onChildChange">
          <el-option v-for="child in children" :key="child.id" :label="child.name" :value="child.id" />
        </el-select>
      </section>
      <el-skeleton v-if="state.status === 'loading'" :rows="5" animated />
      <section v-else-if="state.status === 'failed'" class="state-card">
        <span class="state-mark is-warning" aria-hidden="true">!</span>
        <strong>关键通知暂不可用</strong>
        <p>暂时无法读取已授权通知，可稍后重新尝试。</p>
        <el-button plain type="primary" @click="refresh">重试</el-button>
      </section>
      <section v-else-if="state.items.length === 0" class="state-card">
        <span class="state-mark" aria-hidden="true">✓</span>
        <strong>还没有关键通知</strong>
        <p>新的任务提醒、教师反馈和学习报告会在这里出现。</p>
      </section>
      <section v-else class="notification-list" aria-label="关键通知列表">
        <header class="list-heading"><div><span class="eyebrow">LATEST · 最近动态</span><h3>本次需要关注的事</h3></div><span>{{ state.items.length }} 条</span></header>
        <article v-for="(item, index) in state.items" :key="index" class="notification-row">
          <span class="source-mark" aria-hidden="true">{{ sourceLabel(item.source).slice(0, 1) }}</span>
          <div class="notification-copy"><p>{{ sourceLabel(item.source) }}</p><strong>{{ item.summary }}</strong><time>{{ formatTime(item.occurredAt) }}</time></div>
          <el-button plain size="small" @click="openDestination(item.destination.kind)">{{ destinationLabel(item.destination.kind) }}</el-button>
        </article>
        <el-button v-if="state.nextCursor" class="more-button" plain size="small" @click="resource.loadMore">加载更多</el-button>
      </section>
    </template>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import { getParentNotifications, getParentTaskSummaryChildren } from '@/api/parent'
import { createParentNotificationResource } from '@/modules/parent-notifications'
import { createParentTaskSummaryChildrenResource } from '@/modules/parent-task-summary-children'
import { subscribeSessionEpoch } from '@/modules/auth-session'

const router = useRouter()
const childResource = createParentTaskSummaryChildrenResource(signal => getParentTaskSummaryChildren(signal))
const children = computed(() => childResource.children.value)
const selectedChildId = computed(() => childResource.selectedChildId.value)
const loadingChildren = computed(() => childResource.state.value === 'loading')
const requiresChildSelection = computed(() => children.value.length > 1 || children.value[0]?.accessMode === 'guardian_binding')
const resource = createParentNotificationResource((cursor, signal) => getParentNotifications(selectedChildId.value!, cursor, signal))
const state = computed(() => resource.state.value)
const refresh = () => { if (selectedChildId.value !== null) resource.refresh() }
const onChildChange = (id: number) => { resource.abort(); childResource.select(id) }
const formatTime = (value: string) => new Date(value).toLocaleString('zh-CN', { hour12: false })
const sourceLabel = (source: 'task_reminder' | 'teacher_feedback' | 'periodic_report' | 'collaboration_reminder') => ({ task_reminder: '任务提醒', teacher_feedback: '教师反馈', periodic_report: '学习报告', collaboration_reminder: '学习协作' } as const)[source]
const destinationLabel = (kind: 'task_detail' | 'teacher_feedback' | 'periodic_report') => ({ task_detail: '查看待办', teacher_feedback: '查看概览', periodic_report: '查看报告' } as const)[kind]
const openDestination = (kind: 'task_detail' | 'teacher_feedback' | 'periodic_report') => void router.push({ name: kind === 'periodic_report' ? 'ParentReport' : 'ParentDashboard' })
const unsubscribe = subscribeSessionEpoch(() => resource.abort())

watch(selectedChildId, () => { resource.abort(); refresh() })
onMounted(() => { childResource.refresh() })
onUnmounted(() => { unsubscribe(); childResource.dispose(); resource.dispose() })
</script>

<style scoped>
.notification-page { max-width: 920px; }
.page-intro { margin-bottom: 24px; }
.eyebrow { color: #75a043; font-size: 11px; font-weight: 800; letter-spacing: .1em; }
.page-intro h2 { margin: 7px 0 5px; color: #456c20; font-size: 26px; }
.page-intro p { margin: 0; color: var(--color-text-secondary); line-height: 1.7; }
.child-switcher, .notification-list, .state-card { border: 1px solid #dcebc9; border-radius: 18px; background: var(--color-bg-card); box-shadow: 0 10px 28px rgba(71, 113, 31, .06); }
.child-switcher { display: flex; align-items: center; justify-content: space-between; gap: 18px; margin-bottom: 16px; padding: 17px 20px; background: linear-gradient(115deg, #fffdf7, #f4faeb); }
.child-switcher strong { display: block; margin-top: 4px; color: var(--color-text-primary); }
.child-switcher :deep(.el-select) { width: min(260px, 100%); }
.state-card { display: grid; justify-items: center; gap: 7px; padding: 40px 24px; color: var(--color-text-secondary); text-align: center; }
.state-card strong { color: #456c20; font-size: 17px; }
.state-card p { max-width: 420px; margin: 0; line-height: 1.65; }
.state-mark { display: grid; width: 42px; height: 42px; place-items: center; border-radius: 50%; background: #eff8df; color: #639425; font-size: 22px; font-weight: 800; }
.state-mark.is-warning { background: #fff3dc; color: #c47712; }
.notification-list { overflow: hidden; padding: 0 24px 16px; }
.list-heading { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; padding: 20px 0 16px; }
.list-heading h3 { margin: 5px 0 0; color: #456c20; font-size: 19px; }.list-heading > span { border-radius: 999px; padding: 6px 10px; background: #eff8df; color: #639425; font-size: 12px; font-weight: 700; }
.notification-row { display: flex; align-items: center; gap: 14px; padding: 18px 0; border-top: 1px solid #e4efd7; }
.source-mark { display: grid; flex: none; width: 34px; height: 34px; place-items: center; border-radius: 11px; background: #f1f9e5; color: #69982c; font-size: 14px; font-weight: 800; }
.notification-copy { min-width: 0; flex: 1; }.notification-copy p, .notification-copy strong, .notification-copy time { display: block; margin: 0; }.notification-copy p, .notification-copy time { color: var(--color-text-secondary); font-size: 12px; }.notification-copy p { color: #659425; font-weight: 700; }.notification-copy strong { margin-top: 4px; color: var(--color-text-primary); font-size: 15px; }.notification-copy time { margin-top: 6px; }
.more-button { display: block; width: 100%; margin-top: 12px; }
@media (max-width: 600px) { .page-intro h2 { font-size: 23px; }.child-switcher { align-items: stretch; flex-direction: column; }.child-switcher :deep(.el-select) { width: 100%; }.notification-list { padding: 0 18px 14px; border-radius: 14px; }.notification-row { align-items: flex-start; flex-wrap: wrap; }.notification-copy { flex-basis: calc(100% - 48px); }.notification-row :deep(.el-button) { width: 100%; margin-left: 48px; }.state-card { padding: 34px 20px; border-radius: 14px; } }
</style>
