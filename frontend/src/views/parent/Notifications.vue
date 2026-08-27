<template>
  <main class="notification-page">
    <header><h2>任务摘要</h2><p>仅展示当前已授权孩子的任务提醒摘要。</p></header>
    <el-skeleton v-if="loadingChildren" :rows="4" animated />
    <div v-else-if="children.length === 0" class="state">暂无可查看的孩子。</div>
    <template v-else>
      <el-select v-if="requiresChildSelection" :model-value="selectedChildId" aria-label="选择孩子" @change="onChildChange">
        <el-option v-for="child in children" :key="child.id" :label="child.name" :value="child.id" />
      </el-select>
      <el-skeleton v-if="summaryState.status === 'loading'" :rows="5" animated />
      <div v-else-if="summaryState.status === 'failed'" class="state">该任务摘要不可用。<el-button link type="primary" @click="refresh">重试</el-button></div>
      <div v-else-if="summaryState.items.length === 0" class="state">还没有任务提醒。</div>
      <section v-else class="summary-list">
        <article v-for="item in summaryState.items" :key="item.destination.ref">
          <strong>{{ item.safeTitle }}</strong><time>{{ formatTime(item.lastReminderAt) }}</time>
        </article>
      </section>
    </template>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, watch } from 'vue'
import { getParentTaskSummaryChildren, getParentTaskSummaries } from '@/api/parent'
import { createParentTaskSummaryResource } from '@/modules/parent-task-summaries'
import { createParentTaskSummaryChildrenResource } from '@/modules/parent-task-summary-children'
import { subscribeSessionEpoch } from '@/modules/auth-session'

const childResource = createParentTaskSummaryChildrenResource(signal => getParentTaskSummaryChildren(signal))
const children = computed(() => childResource.children.value)
const selectedChildId = computed(() => childResource.selectedChildId.value)
const loadingChildren = computed(() => childResource.state.value === 'loading')
const requiresChildSelection = computed(() => children.value.length > 1 || children.value[0]?.accessMode === 'guardian_binding')
const resource = createParentTaskSummaryResource(signal => getParentTaskSummaries(selectedChildId.value!, undefined, signal))
const summaryState = computed(() => resource.state.value)
const refresh = () => { if (selectedChildId.value !== null) resource.refresh() }
const onChildChange = (id: number) => { resource.abort(); childResource.select(id) }
const formatTime = (value: string) => new Date(value).toLocaleString('zh-CN', { hour12: false })
const unsubscribe = subscribeSessionEpoch(() => resource.abort())

watch(selectedChildId, () => { resource.abort(); refresh() })

onMounted(() => { childResource.refresh() })
onUnmounted(() => { unsubscribe(); childResource.dispose(); resource.dispose() })
</script>

<style scoped>
.notification-page { max-width: 920px; }.notification-page header { margin-bottom: 22px; }.notification-page h2 { margin: 0; font-size: 25px; }.notification-page header p, time { color: var(--color-text-secondary); }.summary-list { margin-top: 16px; background: var(--color-bg-card); border: 1px solid var(--color-border-light); border-radius: 12px; padding: 0 22px; }.summary-list article { display: flex; justify-content: space-between; gap: 16px; padding: 18px 0; border-bottom: 1px solid var(--color-border-light); }.summary-list article:last-child { border-bottom: 0; }.state { padding: 34px; background: var(--color-bg-card); border: 1px solid var(--color-border-light); border-radius: 12px; color: var(--color-text-secondary); text-align: center; }
</style>
