<template>
  <main class="notification-page">
    <header><h2>学习提醒记录</h2><p>这里只保留与具体任务相关的提醒和孩子回复。</p></header>
    <el-skeleton v-if="reminderState.status === 'loading'" :rows="6" animated />
    <div v-else-if="reminderState.status === 'failed'" class="state">提醒记录加载失败。 <el-button link type="primary" @click="refreshReminders">重试</el-button></div>
    <div v-else-if="items.length === 0" class="state">还没有发送过任务提醒。</div>
    <section v-else class="reminder-list">
      <article v-for="item in items" :key="item.supportRef">
        <div class="reminder-main">
          <div class="reminder-title"><strong>孩子</strong><span>{{ item.taskTitle }}</span></div>
          <p>{{ shortcutText[item.shortcut] }}<template v-if="item.message">：{{ item.message }}</template></p>
          <time>{{ formatTime(item.sentAt) }}</time>
        </div>
        <div class="reply" :class="{ replied: item.reply }">
          <span>{{ item.reply ? '孩子回复' : '等待回复' }}</span>
          <strong>{{ item.reply || '尚未回复' }}</strong>
        </div>
      </article>
    </section>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { getParentReminders } from '@/api/parent'
import { createParentReminderListResource } from '@/modules/parent-reminders'

const shortcutText: Record<string, string> = {
  start_now: '现在开始', need_help: '需要帮助吗', talk_tonight: '今晚聊聊',
}
function payload<T>(response: any): T { return (response?.data || response) as T }
function formatTime(value: string) { return new Date(value).toLocaleString('zh-CN', { hour12: false }) }
const { state: reminderState, refresh: refreshReminders } = createParentReminderListResource(async () => {
  const reminders = payload<{ reminders?: unknown[] }>(await getParentReminders()).reminders
  return Array.isArray(reminders) ? reminders : []
})
const items = computed<any[]>(() => reminderState.value.status === 'loaded' ? reminderState.value.items as any[] : [])
onMounted(refreshReminders)
</script>

<style scoped>
.notification-page { max-width: 920px; }.notification-page header { margin-bottom: 22px; }.notification-page h2 { margin: 0; font-size: 25px; }.notification-page header p { color: var(--color-text-secondary); margin: 7px 0 0; }
.reminder-list { background: var(--color-bg-card); border: 1px solid var(--color-border-light); border-radius: 12px; padding: 0 22px; }.reminder-list article { display: grid; grid-template-columns: minmax(0, 1fr) 130px; gap: 20px; align-items: center; padding: 20px 0; border-bottom: 1px solid var(--color-border-light); }.reminder-list article:last-child { border-bottom: 0; }
.reminder-title { display: flex; gap: 9px; align-items: baseline; }.reminder-title span, .reminder-main p, time { color: var(--color-text-secondary); }.reminder-main p { margin: 8px 0; line-height: 1.6; }.reminder-main time { font-size: 12px; }.reply { padding: 12px; border-radius: 10px; background: var(--color-bg-page); text-align: center; }.reply span { display: block; color: var(--color-text-placeholder); font-size: 11px; }.reply strong { display: block; margin-top: 5px; font-size: 14px; }.reply.replied { background: var(--color-primary-bg); color: var(--color-primary-dark); }.state { padding: 34px; background: var(--color-bg-card); border: 1px solid var(--color-border-light); border-radius: 12px; color: var(--color-text-secondary); text-align: center; }
@media (max-width: 620px) { .reminder-list article { grid-template-columns: 1fr; }.reply { text-align: left; }.reminder-title { align-items: flex-start; flex-direction: column; } }
</style>
