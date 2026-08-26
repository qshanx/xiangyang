<template>
  <section v-if="items.length" class="student-reminders" aria-label="家长学习提醒">
    <article v-for="item in items" :key="item.supportRef">
      <div class="reminder-copy">
        <strong>家长提醒你：{{ item.taskTitle }}</strong>
        <p>{{ shortcutText[item.shortcut] }}<template v-if="item.message">，{{ item.message }}</template></p>
      </div>
      <div v-if="item.reply" class="answered">已回复：{{ item.reply }}</div>
      <div v-else class="reply-actions">
        <button v-for="reply in replies" :key="reply" :disabled="replying === item.supportRef" @click="sendReply(item, reply)">
          {{ reply }}
        </button>
      </div>
    </article>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { getStudentLearningReminders, replyToLearningReminder } from '@/api/parent'

const items = ref<any[]>([])
const replying = ref<string | null>(null)
const replies = ['知道了', '马上开始', '需要帮助'] as const
const shortcutText: Record<string, string> = {
  start_now: '现在开始吧', need_help: '需要帮助吗', talk_tonight: '今晚一起聊聊',
}
function payload<T>(response: any): T { return (response?.data || response) as T }
async function load() {
  try { items.value = (payload<any>(await getStudentLearningReminders()).reminders || []).slice(0, 3) }
  catch { items.value = [] }
}
async function sendReply(item: any, reply: typeof replies[number]) {
  replying.value = item.supportRef
  try {
    const updated = payload<any>(await replyToLearningReminder(item.supportRef, reply, item.correlationId))
    item.reply = updated.reply || reply
    item.status = 'replied'
    ElMessage.success('已回复家长')
  } catch { ElMessage.error('回复失败，请稍后再试') }
  finally { replying.value = null }
}
onMounted(load)
</script>

<style scoped>
.student-reminders { display: grid; gap: 10px; margin-bottom: 18px; }
.student-reminders article { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 18px; align-items: center; padding: 15px 18px; border: 1px solid #FFE1A8; border-radius: 12px; background: #FFF6E0; }
.reminder-copy strong { color: #9A6200; font-size: 14px; }.reminder-copy p { margin: 5px 0 0; color: #9A6200; font-size: 13px; }
.reply-actions { display: flex; gap: 7px; flex-wrap: wrap; justify-content: flex-end; }.reply-actions button { border: 1px solid #FFB400; border-radius: 8px; background: #fff; color: #9A6200; padding: 7px 10px; cursor: pointer; white-space: nowrap; }.reply-actions button:active { transform: translateY(1px); }.reply-actions button:disabled { cursor: wait; opacity: .55; }
.answered { color: #6B8460; font-size: 13px; white-space: nowrap; }
@media (max-width: 680px) { .student-reminders article { grid-template-columns: 1fr; }.reply-actions { justify-content: flex-start; }.answered { white-space: normal; } }
</style>
