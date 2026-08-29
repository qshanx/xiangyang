<template>
  <div class="notifications-page">
    <PageHeader title="通知" description="查看最近的报告和学习协作提醒。" />

    <section v-if="periodicState.status === 'loading'" class="notification-state" aria-busy="true">
      <span class="skeleton-line skeleton-title"></span>
      <span class="skeleton-line"></span>
    </section>

    <section v-else-if="periodicState.status === 'failed'" class="notification-state" role="status">
      <p>报告通知暂时无法加载。</p>
      <button class="retry-button" type="button" @click="periodicNotifications.refresh">重新加载</button>
    </section>

    <template v-else>
      <section class="notification-section" aria-labelledby="unread-title">
        <div class="section-heading">
          <h2 id="unread-title">新通知</h2>
          <span>{{ unreadItems.length }} 条</span>
        </div>
        <p v-if="unreadItems.length === 0" class="empty-state">暂时没有新的报告通知。</p>
        <div v-else class="notification-grid">
          <article v-for="item in unreadItems" :key="item.notificationRef" class="notification-card" :aria-busy="periodicState.markingRef === item.notificationRef">
            <div>
              <p class="notification-type">{{ reportType(item.type) }}</p>
              <h3>{{ periodLabel(item.localStart, item.localEnd) }}</h3>
              <p class="notification-time">生成于 {{ formatDateTime(item.generatedAt) }}</p>
            </div>
            <button
              class="read-button"
              type="button"
              :disabled="periodicState.markingRef !== null"
              @click="periodicNotifications.markRead(item.notificationRef)"
            >{{ periodicState.markingRef === item.notificationRef ? '处理中' : '确认已读' }}</button>
          </article>
        </div>
        <p v-if="periodicState.actionError" class="action-error" role="status">确认未完成，请重试。</p>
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

    <section class="notification-section collaboration-section" aria-labelledby="collaboration-title">
      <div class="section-heading">
        <h2 id="collaboration-title">协作提醒</h2>
        <span v-if="collaborationState.status === 'loaded'">{{ collaborationState.items.length }} 条</span>
      </div>
      <p v-if="collaborationState.status === 'loading'" class="empty-state" aria-busy="true">正在加载协作提醒。</p>
      <div v-else-if="collaborationState.status === 'loaded'">
        <p v-if="collaborationState.items.length === 0" class="empty-state">暂时没有协作提醒。</p>
        <div v-else class="notification-grid">
          <article v-for="item in collaborationState.items" :key="`${item.sentAt}-${item.taskTitle}`" class="notification-card collaboration-card">
            <div>
              <p class="notification-type">{{ senderLabel(item.senderKind) }} · {{ reminderType(item.reminderType) }}</p>
              <h3>{{ item.taskTitle }}</h3>
              <p class="notification-copy">{{ item.body }}</p>
              <p class="notification-time">发送于 {{ formatDateTime(item.sentAt) }}</p>
            </div>
            <div v-if="item.receiptStatus === 'pending'" class="receipt-actions" :aria-busy="collaborationState.replyingRef === item.reminderRef">
              <button class="receipt-button" type="button" :disabled="collaborationState.replyingRef !== null" @click="collaborationReminders.reply(item.reminderRef, 'acknowledged')">{{ collaborationState.replyingRef === item.reminderRef ? '处理中' : '知道了' }}</button>
              <button class="receipt-button" type="button" :disabled="collaborationState.replyingRef !== null" @click="collaborationReminders.reply(item.reminderRef, 'starting_now')">现在开始</button>
              <button class="receipt-button" type="button" :disabled="collaborationState.replyingRef !== null" @click="collaborationReminders.reply(item.reminderRef, 'need_help')">需要帮助</button>
            </div>
            <p v-else class="receipt-status">已回复</p>
          </article>
        </div>
        <p v-if="collaborationState.actionError" class="action-error" role="status">回复未完成，请重试。</p>
      </div>
      <p v-else class="empty-state" role="status">协作提醒暂时无法加载。</p>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted } from 'vue'
import PageHeader from '@/components/PageHeader.vue'
import { getPeriodicSummaryNotifications, getStudentCollaborationReminderInbox, markPeriodicSummaryNotificationRead, replyToStudentCollaborationReminder } from '@/api/student'
import { createStudentCollaborationReminderInboxResource } from '@/modules/student-collaboration-reminder-inbox'
import { createStudentPeriodicSummaryNotificationResource } from '@/modules/student-periodic-summary-notifications'

const periodicNotifications = createStudentPeriodicSummaryNotificationResource({
  list: getPeriodicSummaryNotifications,
  markRead: markPeriodicSummaryNotificationRead,
})
const collaborationReminders = createStudentCollaborationReminderInboxResource({
  load: getStudentCollaborationReminderInbox,
  reply: replyToStudentCollaborationReminder,
})
const periodicState = computed(() => periodicNotifications.state.value)
const collaborationState = computed(() => collaborationReminders.state.value)
const unreadItems = computed(() => periodicState.value.status === 'loaded' ? periodicState.value.items.filter(item => item.readAt === null) : [])
const readItems = computed(() => periodicState.value.status === 'loaded' ? periodicState.value.items.filter(item => item.readAt !== null) : [])

function reportType(type: 'week' | 'month') { return type === 'week' ? '周报' : '月报' }
function senderLabel(senderKind: 'parent' | 'head_teacher') { return senderKind === 'parent' ? '家长' : '班主任' }
function reminderType(type: 'start' | 'complete' | 'need_help') { return type === 'start' ? '开始提醒' : type === 'complete' ? '完成提醒' : '需要帮助' }
function periodLabel(start: string, end: string) { return `${start} 至 ${end}` }
function formatDateTime(value: string) { return new Date(value).toLocaleString('zh-CN', { hour12: false }) }

onMounted(() => {
  periodicNotifications.refresh()
  collaborationReminders.refresh()
})
onUnmounted(() => {
  periodicNotifications.dispose()
  collaborationReminders.dispose()
})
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
.collaboration-section { margin-top: var(--space-lg); }
.collaboration-card { background: var(--color-secondary-bg); }
.notification-copy { color: var(--color-text-regular); line-height: 1.6; margin: var(--space-sm) 0 0; overflow-wrap: anywhere; }
.receipt-actions { display: flex; flex-wrap: wrap; gap: var(--space-xs); }
.receipt-button { min-height: 36px; padding: 8px 12px; border: 1px solid var(--color-secondary); border-radius: var(--radius-button); background: var(--color-bg-card); color: var(--color-text-primary); cursor: pointer; font-size: var(--font-size-sm); }
.receipt-button:focus-visible { outline: 3px solid var(--color-primary); outline-offset: 2px; }
.receipt-button:disabled { cursor: wait; opacity: .62; }
.receipt-status { color: var(--color-text-secondary); font-size: var(--font-size-sm); margin: 0; }
.action-error { color: var(--color-danger); font-size: var(--font-size-sm); margin: var(--space-md) 0 0; }
@media (max-width: 640px) {
  .notification-section, .notification-state { padding: var(--space-md); }
  .notification-grid { grid-template-columns: minmax(0, 1fr); }
  .notification-card { padding: var(--space-md); }
  .read-button { width: 100%; }
}
</style>
