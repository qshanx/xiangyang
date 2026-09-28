<template>
  <section class="knowledge-tag-editor" aria-label="知识点标签">
    <div class="heading"><h3>知识点</h3><small>{{ status === 'matched' ? '已关联' : labels.length ? '待确认' : '待补充' }}</small></div>
    <div v-if="labels.length" class="tags"><span v-for="label in labels" :key="label">{{ label }}</span></div>
    <p v-else>识别题图中的知识点，也可以手动添加。</p>
    <p v-if="labels.length && status !== 'matched'">标签尚未唯一匹配知识点目录，不影响收录和学习。</p>
    <template v-if="editing">
      <label class="edit-label">每行一个知识点，最多 5 个<textarea v-model="draft" aria-label="编辑知识点标签" rows="3" maxlength="404" :disabled="busy" /></label>
      <div class="actions"><button type="button" class="save" data-testid="save-knowledge-tags" :disabled="busy || !ready" @click="save">{{ busy ? '处理中…' : '保存标签' }}</button><button type="button" :disabled="busy" @click="editing = false">取消</button></div>
    </template>
    <div v-else class="actions">
      <button v-if="hasSourceImage" type="button" data-testid="recognize-knowledge-tags" :disabled="busy || !ready" @click="recognize">{{ busy ? '正在识别…' : labels.length ? '重新识别' : '识别知识点' }}</button>
      <button type="button" data-testid="edit-knowledge-tags" :disabled="busy || !ready" @click="draft = labels.join('\n'); editing = true">编辑标签</button>
    </div>
    <p v-if="error" role="alert">{{ error }} <button v-if="!ready" type="button" :disabled="busy" @click="load">重新加载</button></p>
  </section>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import request from '@/api/request'
import { captureSessionEpoch, isSessionEpochCurrent } from '@/modules/auth-session'

const props = defineProps<{ wrongQuestionId: number; hasSourceImage: boolean }>()
const emit = defineEmits<{ updated: [value: { labels: string[]; status: 'matched' | 'pending' | 'missing' }] }>()
const labels = ref<string[]>([]), status = ref<'matched' | 'pending' | 'missing'>('missing'), revision = ref(0)
const ready = ref(false), busy = ref(false), editing = ref(false), draft = ref(''), error = ref('')
const endpoint = `/student/wrong-questions/${props.wrongQuestionId}/knowledge-tags`
let disposed = false
const current = (epoch: number) => !disposed && isSessionEpochCurrent(epoch)
function accept(response: any) {
  const value = response?.data ?? response
  if (!value || !Array.isArray(value.labels) || value.labels.some((label: unknown) => typeof label !== 'string') || !Number.isSafeInteger(value.revision) || !['matched', 'pending', 'missing'].includes(value.status)) throw new Error('invalid tags')
  labels.value = value.labels; status.value = value.status; revision.value = value.revision; ready.value = true
  emit('updated', { labels: labels.value, status: status.value })
}
async function load() {
  const epoch = captureSessionEpoch()
  busy.value = true; error.value = ''
  try { const response = await request.get(endpoint); if (current(epoch)) accept(response) }
  catch { if (current(epoch)) { ready.value = false; error.value = '标签暂时无法读取，请重试。' } }
  finally { if (current(epoch)) busy.value = false }
}
async function write(action: 'save' | 'recognize') {
  if (busy.value || !ready.value) return
  const nextLabels = [...new Set(draft.value.split(/[\n,，、]/).map(label => label.trim()).filter(Boolean))]
  if (action === 'save' && (nextLabels.length > 5 || nextLabels.some(label => label.length > 80))) { error.value = '最多 5 个知识点，每个不超过 80 字。'; return }
  const epoch = captureSessionEpoch()
  busy.value = true; error.value = ''
  try {
    const response = action === 'save' ? await request.patch(endpoint, { labels: nextLabels, expectedRevision: revision.value }) : await request.post(`${endpoint}/recognize`, { expectedRevision: revision.value }, { timeout: 120000 })
    if (!current(epoch)) return
    accept(response); editing.value = false
  } catch (cause: any) {
    if (!current(epoch)) return
    if (cause?.response?.status === 409) { ready.value = false; error.value = '标签或题目已更新，请重新加载后再操作。' }
    else error.value = action === 'save' ? '保存未完成，请重试；输入内容已保留。' : '识别未完成，原标签已保留，请重试或手动编辑。'
  } finally { if (current(epoch)) busy.value = false }
}
const save = () => write('save')
const recognize = () => write('recognize')
onMounted(load)
onUnmounted(() => { disposed = true })
</script>

<style scoped>
.knowledge-tag-editor { margin:20px 0; padding:16px; border:1px solid var(--color-border); border-radius:12px; background:var(--color-bg-secondary,#f7faf7); }
.heading,.actions,.tags { display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
.heading { justify-content:space-between; margin-bottom:10px; }
h3 { margin:0; font-size:14px; color:var(--color-text-primary); }
small,p,.edit-label { color:var(--color-text-secondary); font-size:12px; line-height:1.7; }
.tags span { max-width:100%; overflow-wrap:anywhere; padding:3px 8px; border-radius:6px; background:var(--color-bg,#fff); font-size:12px; }
.actions { margin-top:12px; }
button { min-height:36px; padding:6px 10px; border:1px solid var(--color-border); border-radius:8px; color:var(--color-primary,#397744); background:var(--color-bg,#fff); cursor:pointer; }
button:disabled { cursor:default; opacity:.5; }
.save { background:var(--color-primary,#397744); color:#fff; }
textarea { display:block; box-sizing:border-box; width:100%; margin-top:6px; border:1px solid var(--color-border); border-radius:8px; padding:10px; color:var(--color-text-primary); background:#fff; font:inherit; resize:vertical; }
[role=alert] { color:var(--color-error,#a53d2e); }
@media(max-width:768px) { .knowledge-tag-editor { padding:12px; } button { min-height:44px; } }
</style>
