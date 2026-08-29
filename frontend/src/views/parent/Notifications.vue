<template>
  <main class="notification-page">
    <header><h2>关键通知</h2><p>仅展示当前已授权孩子的安全通知摘要。</p></header>
    <el-skeleton v-if="loadingChildren" :rows="4" animated />
    <div v-else-if="children.length === 0" class="state">暂无可查看的孩子。</div>
    <template v-else>
      <el-select v-if="requiresChildSelection" :model-value="selectedChildId" aria-label="选择孩子" @change="onChildChange">
        <el-option v-for="child in children" :key="child.id" :label="child.name" :value="child.id" />
      </el-select>
      <el-skeleton v-if="state.status === 'loading'" :rows="5" animated />
      <div v-else-if="state.status === 'failed'" class="state">关键通知暂不可用。<el-button link type="primary" @click="refresh">重试</el-button></div>
      <div v-else-if="state.items.length === 0" class="state">还没有关键通知。</div>
      <section v-else class="notification-list" aria-label="关键通知列表">
        <article v-for="(item, index) in state.items" :key="index" class="notification-row">
          <div><p>{{ sourceLabel(item.source) }}</p><strong>{{ item.summary }}</strong><time>{{ formatTime(item.occurredAt) }}</time></div>
          <el-button plain size="small" @click="openDestination(item.destination.kind)">{{ destinationLabel(item.destination.kind) }}</el-button>
        </article>
        <el-button v-if="state.nextCursor" plain size="small" @click="resource.loadMore">加载更多</el-button>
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
.notification-page { max-width: 920px; }.notification-page header { margin-bottom: 22px; }.notification-page h2 { margin: 0; font-size: 25px; }.notification-page header p, time { color: var(--color-text-secondary); }.notification-list { display: grid; gap: 0; margin-top: 16px; padding: 0 22px 16px; background: var(--color-bg-card); border: 1px solid var(--color-border-light); border-radius: 12px; }.notification-row { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 18px 0; border-bottom: 1px solid var(--color-border-light); }.notification-row:last-of-type { border-bottom: 0; }.notification-row p, .notification-row strong, .notification-row time { display: block; margin: 0; }.notification-row p { color: var(--color-primary-dark); font-size: 12px; }.notification-row strong { margin-top: 4px; font-size: 15px; }.notification-row time { margin-top: 5px; font-size: 12px; }.state { padding: 34px; background: var(--color-bg-card); border: 1px solid var(--color-border-light); border-radius: 12px; color: var(--color-text-secondary); text-align: center; }@media (max-width: 600px) { .notification-list { padding: 0 16px 16px; }.notification-row { align-items: flex-start; flex-direction: column; }.notification-row :deep(.el-button) { width: 100%; } }
</style>
