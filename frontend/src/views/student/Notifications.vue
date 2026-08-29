<template>
  <div class="notifications-page">
    <PageHeader title="报告通知" description="查看最近生成的周报和月报。" />

    <section v-if="state.status === 'loading'" class="notification-state" aria-busy="true">
      <span class="skeleton-line skeleton-title"></span>
      <span class="skeleton-line"></span>
    </section>

    <section v-else-if="state.status === 'failed'" class="notification-state" role="status">
      <p>报告通知暂时无法加载。</p>
      <button class="retry-button" type="button" @click="notifications.refresh">重新加载</button>
    </section>

    <template v-else>
      <section class="notification-section" aria-labelledby="unread-title">
        <div class="section-heading">
          <h2 id="unread-title">新通知</h2>
          <span>{{ unreadItems.length }} 条</span>
        </div>
        <p v-if="unreadItems.length === 0" class="empty-state">暂时没有新的报告通知。</p>
        <div v-else class="notification-grid">
          <article v-for="item in unreadItems" :key="item.notificationRef" class="notification-card" :aria-busy="state.markingRef === item.notificationRef">
            <div>
              <p class="notification-type">{{ reportType(item.type) }}</p>
              <h3>{{ periodLabel(item.localStart, item.localEnd) }}</h3>
              <p class="notification-time">生成于 {{ formatDateTime(item.generatedAt) }}</p>
            </div>
            <button
              class="read-button"
              type="button"
              :disabled="state.markingRef !== null"
              @click="notifications.markRead(item.notificationRef)"
            >{{ state.markingRef === item.notificationRef ? '处理中' : '确认已读' }}</button>
          </article>
        </div>
        <p v-if="state.actionError" class="action-error" role="status">确认未完成，请重试。</p>
      </section>

      <section class="notification-section read-section" aria-labelledby="read-title">
        <div class="section-heading">
          <h2 id="read-title">已读</h2>
          <span>{{ readItems.length }} 条</span>
        </div>
        <p v-if="readItems.length === 0" class="empty-state">已读的报告会显示在这里。</p>
        <div v-else class="notification-grid">
          <article v-for="item in readItems" :key="item.notificationRef" class="notification-card notification-card-read">
            <div>
              <p class="notification-type">{{ reportType(item.type) }}</p>
              <h3>{{ periodLabel(item.localStart, item.localEnd) }}</h3>
              <p class="notification-time">已于 {{ formatDateTime(item.readAt!) }} 确认</p>
            </div>
          </article>
        </div>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted } from 'vue'
import PageHeader from '@/components/PageHeader.vue'
import { getPeriodicSummaryNotifications, markPeriodicSummaryNotificationRead } from '@/api/student'
import { createStudentPeriodicSummaryNotificationResource } from '@/modules/student-periodic-summary-notifications'

const notifications = createStudentPeriodicSummaryNotificationResource({
  list: getPeriodicSummaryNotifications,
  markRead: markPeriodicSummaryNotificationRead,
})
const state = computed(() => notifications.state.value)
const unreadItems = computed(() => state.value.status === 'loaded' ? state.value.items.filter(item => item.readAt === null) : [])
const readItems = computed(() => state.value.status === 'loaded' ? state.value.items.filter(item => item.readAt !== null) : [])

function reportType(type: 'week' | 'month') { return type === 'week' ? '周报' : '月报' }
function periodLabel(start: string, end: string) { return `${start} 至 ${end}` }
function formatDateTime(value: string) { return new Date(value).toLocaleString('zh-CN', { hour12: false }) }

onMounted(() => notifications.refresh())
onUnmounted(() => notifications.dispose())
</script>

<style scoped>
.notifications-page { max-width: 960px; }
.notification-state, .notification-section { background: var(--color-bg-card); border: 1px solid var(--color-border-light); border-radius: var(--radius-lg); box-shadow: var(--shadow-sm); }
.notification-state { min-height: 132px; padding: var(--space-xl); display: grid; align-content: center; gap: var(--space-sm); color: var(--color-text-secondary); }
.skeleton-line { width: 72%; height: 14px; border-radius: var(--radius-sm); background: var(--color-bg-secondary); }
.skeleton-title { width: 38%; height: 20px; }
.retry-button, .read-button { border: 0; border-radius: var(--radius-button); background: var(--color-primary); color: #fff; font-size: var(--font-size-sm); font-weight: var(--font-weight-semibold); cursor: pointer; min-height: 36px; padding: 8px 16px; }
.retry-button { justify-self: start; margin-top: var(--space-xs); }
.read-button:hover, .retry-button:hover { background: var(--color-primary-dark); }
.read-button:focus-visible, .retry-button:focus-visible { outline: 3px solid var(--color-secondary); outline-offset: 2px; }
.read-button:disabled { cursor: not-allowed; opacity: .62; }
.notification-section { padding: var(--space-lg); }
.read-section { margin-top: var(--space-lg); }
.section-heading { display: flex; align-items: baseline; justify-content: space-between; gap: var(--space-md); margin-bottom: var(--space-md); }
.section-heading h2 { color: var(--color-text-primary); font-size: var(--font-size-lg); margin: 0; }
.section-heading span, .notification-time, .empty-state { color: var(--color-text-secondary); font-size: var(--font-size-sm); }
.empty-state { margin: 0; padding: var(--space-md) 0; }
.notification-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--space-md); }
.notification-card { min-width: 0; display: flex; flex-direction: column; justify-content: space-between; gap: var(--space-lg); padding: var(--space-lg); border: 1px solid var(--color-border-light); border-radius: var(--radius-md); background: var(--color-primary-bg); }
.notification-card-read { background: var(--color-bg-secondary); }
.notification-type { color: var(--color-primary-dark); font-size: var(--font-size-xs); font-weight: var(--font-weight-semibold); margin: 0 0 var(--space-xs); }
.notification-card-read .notification-type { color: var(--color-text-secondary); }
.notification-card h3 { color: var(--color-text-primary); font-size: var(--font-size-base); line-height: 1.5; margin: 0; overflow-wrap: anywhere; }
.notification-time { margin: var(--space-sm) 0 0; }
.action-error { color: var(--color-danger); font-size: var(--font-size-sm); margin: var(--space-md) 0 0; }
@media (max-width: 640px) {
  .notification-section, .notification-state { padding: var(--space-md); }
  .notification-grid { grid-template-columns: minmax(0, 1fr); }
  .notification-card { padding: var(--space-md); }
  .read-button { width: 100%; }
}
</style>
