<template>
  <section v-if="wrongQuestionIds.length" class="collection-archive" aria-label="归档已收录错题">
    <div class="subject-summary" aria-label="已收录题目的学科分类">
      <p v-if="classificationState === 'loading'" role="status">正在确认已保存的学科分类…</p>
      <p v-else-if="classificationState === 'failed'" role="status">题目已收录，学科分类暂未读取。<button type="button" @click="loadClassification">重试读取分类</button></p>
      <template v-else><p>已自动按学科分类</p><ul><li v-for="group in classification" :key="group.subject">{{ group.subject }} · {{ group.count }} 题</li></ul></template>
    </div>
    <p>题目已进入总错题本，无需再选择学科。下方可选择个人错题本整理，例如“第一次月考”；也可以稍后整理。</p>
    <div class="archive-actions">
      <label>个人错题本（可选整理）<el-select v-model="target" aria-label="收录后选择错题本" placeholder="稍后整理（不影响学科分类）" :teleported="false" :disabled="saving || busy"><el-option label="稍后整理（不影响学科分类）" value="" /><el-option v-for="book in notebooks" :key="book.id" :value="String(book.id)" :label="`${book.name}（个人错题本）`" /></el-select></label>
      <el-button native-type="button" :disabled="saving || busy || !target" @click="archive">{{ saving ? '正在归档…' : '确认归档' }}</el-button>
      <el-button native-type="button" :disabled="saving || busy" @click="creating = true">新建错题本并归档</el-button>
    </div>
    <p v-if="message" :role="failed ? 'alert' : 'status'">{{ message }}</p>
    <NotebookCreateDialog :open="creating" @close="creating = false" @created="created" />
  </section>
</template>
<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import request from '@/api/request'
import { captureSessionEpoch, isSessionEpochCurrent } from '@/modules/auth-session'
import { photoError } from '@/modules/photo-study'
import { WRONG_QUESTION_SUBJECTS, type WrongQuestionNotebook } from '@/modules/wrong-question-notebooks'
import NotebookCreateDialog from '@/views/student/components/NotebookCreateDialog.vue'

const props = defineProps<{ wrongQuestionIds: number[]; notebooks: WrongQuestionNotebook[]; busy?: boolean }>()
const emit = defineEmits<{ updated: []; created: [WrongQuestionNotebook] }>()
const target = ref(''), saving = ref(false), creating = ref(false), message = ref(''), failed = ref(false)
const classificationState = ref<'loading' | 'ready' | 'failed'>('loading')
const classification = ref<Array<{ subject: string; count: number }>>([])
let classificationRun = 0
onBeforeUnmount(() => { classificationRun++ })
watch(() => props.wrongQuestionIds.join(','), () => { message.value = ''; failed.value = false; void loadClassification() }, { immediate: true })
async function loadClassification() {
  const run = ++classificationRun, epoch = captureSessionEpoch(), ids = [...new Set(props.wrongQuestionIds)]
  classification.value = []; classificationState.value = 'loading'
  if (!ids.length) return
  try {
    const response = await request.get('/student/wrong-questions') as unknown
    if (run !== classificationRun || !isSessionEpochCurrent(epoch)) return
    const rows = response && typeof response === 'object' && 'data' in response ? response.data : response
    if (!Array.isArray(rows)) throw new Error('invalid classification')
    const counts = new Map<string, number>()
    for (const id of ids) {
      const row = rows.find(item => item?.id === id)
      if (!row) throw new Error('missing collected question')
      const subject = WRONG_QUESTION_SUBJECTS.includes(row.subject) ? row.subject : '未分类错题'
      counts.set(subject, (counts.get(subject) || 0) + 1)
    }
    classification.value = [...counts].map(([subject, count]) => ({ subject, count }))
    classificationState.value = 'ready'
  } catch {
    if (run === classificationRun && isSessionEpochCurrent(epoch)) classificationState.value = 'failed'
  }
}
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
.subject-summary ul { display:flex; flex-wrap:wrap; gap:8px; margin:8px 0 0; padding:0; list-style:none; }
.subject-summary li { padding:4px 10px; border-radius:8px; background:var(--color-bg-page); border:1px solid var(--color-border); }
.subject-summary button { min-height:44px; margin-left:8px; padding:0 12px; font:inherit; color:var(--color-text-primary); background:var(--color-bg-card); border:1px solid var(--color-control-border); border-radius:8px; cursor:pointer; }
.archive-actions { display:flex; flex-wrap:wrap; align-items:end; gap:10px; }
label { display:grid; gap:6px; width:280px; max-width:100%; min-width:0; }
.archive-actions > .el-button { --el-button-outline-color:var(--color-focus-ring); min-height:44px; height:auto; max-width:100%; margin-left:0; white-space:normal; }
.archive-actions :deep(.el-select__wrapper) { min-height:44px; }
.archive-actions :deep(.el-select-dropdown__item) { min-height:44px; height:auto; line-height:1.5; display:flex; align-items:center; white-space:normal; overflow-wrap:anywhere; }
p[role=alert] { color:var(--el-color-danger); }
</style>
