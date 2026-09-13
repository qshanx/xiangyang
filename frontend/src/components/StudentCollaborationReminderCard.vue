<template>
  <section v-if="state !== 'empty'" class="collaboration-card" aria-label="协作提醒">
    <header>
      <div>
        <span class="eyebrow">学习协作</span>
        <h3>有提醒需要你回应</h3>
      </div>
      <span v-if="state === 'loaded'" class="count">{{ pending.length }} 条</span>
    </header>
    <p v-if="state === 'loading'" class="state-copy">正在整理协作提醒…</p>
    <div v-else-if="state === 'failed'" class="state-copy">协作提醒暂时无法加载。<button type="button" @click="load">重试</button></div>
    <div v-else class="reminder-list">
      <article v-for="item in pending" :key="item.reminderRef" class="reminder-item">
        <div class="reminder-copy">
          <p>{{ sender(item.senderKind) }} · {{ type(item.reminderType) }}</p>
          <strong>{{ item.taskTitle }}</strong>
          <span>{{ item.body }}</span>
        </div>
        <div class="actions">
          <button type="button" :disabled="replying === item.reminderRef" @click="reply(item.reminderRef, 'acknowledged')">知道了</button>
          <button type="button" class="primary" :disabled="replying === item.reminderRef" @click="reply(item.reminderRef, 'starting_now')">马上开始</button>
          <button type="button" :disabled="replying === item.reminderRef" @click="reply(item.reminderRef, 'need_help')">需要帮助</button>
        </div>
      </article>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { getStudentCollaborationInbox, replyToCollaborationReminder, type CollaborationReceipt, type StudentCollaborationInboxItem } from '@/api/collaboration-reminders'

const items = ref<StudentCollaborationInboxItem[]>([])
const state = ref<'loading' | 'loaded' | 'failed' | 'empty'>('loading')
const replying = ref<string | null>(null)
const pending = computed(() => items.value.filter(item => item.receipt === null))

async function load() {
  state.value = 'loading'
  try {
    items.value = await getStudentCollaborationInbox()
    state.value = pending.value.length ? 'loaded' : 'empty'
  } catch { state.value = 'failed' }
}
async function reply(reminderRef: string, receipt: CollaborationReceipt) {
  if (replying.value) return
  replying.value = reminderRef
  try { await replyToCollaborationReminder(reminderRef, receipt); await load() }
  catch { state.value = 'failed' }
  finally { replying.value = null }
}
const sender = (kind: StudentCollaborationInboxItem['senderKind']) => kind === 'parent' ? '家长' : '班主任'
const type = (kind: StudentCollaborationInboxItem['reminderType']) => ({ start: '开始提醒', complete: '完成提醒', need_help: '需要协助' })[kind]
onMounted(load)
</script>

<style scoped>
.collaboration-card { margin-top: 16px; padding: 18px 20px; border: 1px solid #f1c36a; border-radius: 16px; background: #fff9eb; }.collaboration-card header { display:flex; align-items:flex-start; justify-content:space-between; gap:12px; }.eyebrow { color:#a65b00; font-size:12px; font-weight:700; }.collaboration-card h3 { margin:4px 0 0; color:var(--color-brand-ink); font-size:16px; }.count { padding:4px 9px; border-radius:999px; background:#ffe5b2; color:#9a5600; font-size:12px; font-weight:700; white-space:nowrap; }.state-copy { margin:12px 0 0; color:var(--color-text-secondary); }.state-copy button { border:0; background:transparent; color:#9a5600; font:inherit; font-weight:700; cursor:pointer; }.reminder-list { display:grid; gap:10px; margin-top:14px; }.reminder-item { display:grid; grid-template-columns:minmax(0, 1fr) auto; gap:16px; align-items:center; padding:14px; border:1px solid #f4d69c; border-radius:12px; background:#fff; }.reminder-copy { min-width:0; }.reminder-copy p, .reminder-copy span { display:block; margin:0; color:var(--color-text-secondary); font-size:12px; line-height:1.5; }.reminder-copy strong { display:block; margin:3px 0; color:var(--color-text-primary); font-size:14px; }.actions { display:flex; flex-wrap:wrap; justify-content:flex-end; gap:7px; }.actions button { min-height:34px; padding:6px 10px; border:1px solid #ebc87e; border-radius:8px; background:#fff; color:#805008; font:inherit; font-size:12px; font-weight:650; cursor:pointer; }.actions button.primary { border-color:#e99000; background:#f59f00; color:#fff; }.actions button:disabled { opacity:.6; cursor:wait; }@media (max-width:640px) { .collaboration-card { padding:16px; }.reminder-item { grid-template-columns:1fr; gap:12px; }.actions { justify-content:flex-start; }.actions button { flex:1; } }
</style>
