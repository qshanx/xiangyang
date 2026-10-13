<template>
  <section v-if="wrongQuestionIds.length" class="collection-archive" aria-label="归档已收录错题">
    <p>已收录的 {{ wrongQuestionIds.length }} 道题可以归入已有错题本，也可以稍后整理。</p>
    <div class="archive-actions">
      <label>归入错题本<select v-model="target" aria-label="收录后选择错题本" :disabled="saving || busy"><option value="">暂不归档</option><option v-for="book in notebooks" :key="book.id" :value="String(book.id)">{{ book.name }}</option></select></label>
      <button type="button" :disabled="saving || busy || !target" @click="archive">{{ saving ? '正在归档…' : '确认归档' }}</button>
      <button type="button" :disabled="saving || busy" @click="creating = true">新建错题本并归档</button>
    </div>
    <p v-if="message" :role="failed ? 'alert' : 'status'">{{ message }}</p>
    <NotebookCreateDialog :open="creating" @close="creating = false" @created="created" />
  </section>
</template>
<script setup lang="ts">
import { ref, watch } from 'vue'
import request from '@/api/request'
import { captureSessionEpoch, isSessionEpochCurrent } from '@/modules/auth-session'
import { photoError } from '@/modules/photo-study'
import type { WrongQuestionNotebook } from '@/modules/wrong-question-notebooks'
import NotebookCreateDialog from '@/views/student/components/NotebookCreateDialog.vue'

const props = defineProps<{ wrongQuestionIds: number[]; notebooks: WrongQuestionNotebook[]; busy?: boolean }>()
const emit = defineEmits<{ updated: []; created: [WrongQuestionNotebook] }>()
const target = ref(''), saving = ref(false), creating = ref(false), message = ref(''), failed = ref(false)
watch(() => props.wrongQuestionIds.join(','), () => { message.value = ''; failed.value = false })
async function created(book: WrongQuestionNotebook) {
  creating.value = false
  target.value = String(book.id)
  emit('created', book)
  await archive()
}
async function archive() {
  const notebookId = Number(target.value)
  if (saving.value || props.busy || !Number.isSafeInteger(notebookId) || notebookId < 1 || !props.wrongQuestionIds.length) return
  const epoch = captureSessionEpoch()
  saving.value = true; message.value = ''; failed.value = false
  try {
    await request.patch(`/student/wrong-question-notebooks/${notebookId}/questions`, { wrongQuestionIds: [...props.wrongQuestionIds] })
    if (!isSessionEpochCurrent(epoch)) return
    message.value = '已归入所选错题本。'
    emit('updated')
  } catch (error) {
    if (isSessionEpochCurrent(epoch)) { failed.value = true; message.value = `归档尚未确认，题目已保留在总错题本。${photoError(error)}` }
  } finally { saving.value = false }
}
</script>
<style scoped>
.collection-archive { display:grid; gap:12px; min-width:0; padding-top:16px; border-top:1px solid var(--color-border); }
.collection-archive p { margin:0; line-height:1.6; overflow-wrap:anywhere; }
.archive-actions { display:flex; flex-wrap:wrap; align-items:end; gap:10px; }
label { display:grid; gap:6px; max-width:100%; }
button,select { min-height:44px; max-width:100%; padding:8px 12px; font:inherit; border:1px solid var(--color-control-border); border-radius:10px; background:var(--color-bg-card); color:var(--color-text-primary); }
button:disabled { opacity:.5; }
p[role=alert] { color:var(--el-color-danger); }
</style>
