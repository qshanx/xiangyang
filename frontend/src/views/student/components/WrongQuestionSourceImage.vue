<template>
  <section class="original-image" aria-label="错题原图">
    <div class="heading"><strong>{{ coachingImageId ? '解题过程图片' : '原题图片' }}</strong><span>仅自己可见</span></div>
    <WrongQuestionGeometryDiagram v-if="diagram" :diagram="diagram" />
    <template v-if="hasImage">
      <p v-if="loading" role="status">正在读取原图…</p>
      <button v-else-if="imageUrl" class="preview" type="button" aria-label="放大查看原图" @click="viewer?.showModal()"><img :src="imageUrl" alt="上传的错题原图，含题目图形" /><span>点击放大查看</span></button>
      <button v-else type="button" @click="loadImage">重新读取原图</button>
    </template>
    <template v-else>
      <p>这道旧题未保留原图。补传同一道题的图片，不会清空对话和学习进度。</p>
      <label class="file-label">选择原图<input type="file" accept="image/jpeg,image/png,image/webp" aria-label="补传错题原图" :disabled="saving" @change="choose" /></label>
      <div v-if="candidateUrl" class="candidate"><img :src="candidateUrl" alt="待确认的原图" /><p>请核对：是否为当前这道题？</p><button type="button" :disabled="saving" @click="save">{{ saving ? '正在保存…' : '确认补传原图' }}</button><button type="button" :disabled="saving" @click="clearCandidate">取消</button></div>
    </template>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <dialog ref="viewer" aria-label="查看错题原图" @click="closeBackdrop">
      <div class="viewer-toolbar"><strong>{{ coachingImageId ? '解题过程图片' : '原题图片' }}</strong><button type="button" autofocus @click="viewer?.close()">关闭原图</button></div>
      <img v-if="imageUrl" :src="imageUrl" alt="错题原图放大显示" />
    </dialog>
  </section>
</template>
<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import request from '@/api/request'
import { captureSessionEpoch, isSessionEpochCurrent } from '@/modules/auth-session'
import type { GeometryDiagram } from '@/modules/wrong-question-geometry'
import WrongQuestionGeometryDiagram from './WrongQuestionGeometryDiagram.vue'
const props = defineProps<{ wrongQuestionId?: number; photoSessionId?: string; hasSourceImage?: boolean; coachingImageId?: number; diagram?: GeometryDiagram; wrongBookPreview?: boolean }>()
const supplemented = ref(false)
const hasImage = computed(() => !!props.photoSessionId || !!props.coachingImageId || props.hasSourceImage || supplemented.value)
const imageUrl = ref(''), candidateUrl = ref(''), error = ref(''), loading = ref(false), saving = ref(false)
const viewer = ref<HTMLDialogElement | null>(null)
let candidate: File | null = null, disposed = false, generation = 0
const path = () => props.photoSessionId ? `/student/photo-study/sessions/${props.photoSessionId}/${props.coachingImageId ? `coaching/images/${props.coachingImageId}` : 'source-image'}` : props.coachingImageId ? `/student/wrong-questions/${props.wrongQuestionId}/coaching/images/${props.coachingImageId}` : '/student/wrong-questions/' + props.wrongQuestionId + '/source-image'
function clearCandidate() { if (candidateUrl.value) URL.revokeObjectURL(candidateUrl.value); candidateUrl.value = ''; candidate = null }
function choose(event: Event) {
  const input = event.target as HTMLInputElement, file = input.files?.[0]; input.value = ''
  if (!file) return
  clearCandidate(); error.value = ''
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024 || !file.size) { error.value = '请选择不超过 10 MB 的 JPG、PNG 或 WebP 图片。'; return }
  candidate = file; candidateUrl.value = URL.createObjectURL(file)
}
async function loadImage() {
  const current = ++generation, epoch = captureSessionEpoch()
  loading.value = true; error.value = ''
  try {
    const blob = await request.get(path(), { responseType: 'blob', params: props.wrongBookPreview ? { view: 'preview' } : undefined }) as unknown as Blob
    if (disposed || current !== generation || !isSessionEpochCurrent(epoch)) return
    if (!(blob instanceof Blob) || !['image/jpeg', 'image/png', 'image/webp'].includes(blob.type)) throw new Error('invalid_image')
    if (imageUrl.value) URL.revokeObjectURL(imageUrl.value)
    imageUrl.value = URL.createObjectURL(blob)
  } catch { if (!disposed && current === generation && isSessionEpochCurrent(epoch)) error.value = '原图暂时无法读取，请重试。' }
  finally { if (!disposed && current === generation) loading.value = false }
}
async function save() {
  if (!candidate || saving.value) return
  const epoch = captureSessionEpoch(), data = new FormData(); data.append('file', candidate)
  saving.value = true; error.value = ''
  try {
    await request.post(path(), data, { headers: { 'Content-Type': 'multipart/form-data' } })
    if (disposed || !isSessionEpochCurrent(epoch)) return
    clearCandidate(); supplemented.value = true
  } catch (e: any) { if (!disposed && isSessionEpochCurrent(epoch)) error.value = e?.response?.data?.message || '原图未保存，请重试。' }
  finally { if (!disposed) saving.value = false }
}
function closeBackdrop(event: MouseEvent) { if (event.target === viewer.value) viewer.value?.close() }
watch(hasImage, value => { if (value) void loadImage() }, { immediate: true })
onUnmounted(() => { disposed = true; generation++; clearCandidate(); if (imageUrl.value) URL.revokeObjectURL(imageUrl.value) })
</script>
<style scoped>
.original-image { margin:18px 0; padding:12px; border:1px solid #dfe5d8; border-radius:9px; font-size:13px; line-height:1.6; }.heading { display:flex; justify-content:space-between; gap:8px; margin-bottom:10px; }.heading span { color:#738069; font-size:11px; }button { font:inherit; cursor:pointer; padding:7px 10px; border:1px solid #cbd7bf; border-radius:7px; background:white; color:#34432e; }button:disabled { opacity:.6; cursor:default; }button:focus-visible,input:focus-visible { outline:3px solid #548334; outline-offset:3px; }.preview { display:block; width:100%; padding:6px; }.preview img,.candidate img { display:block; max-width:100%; max-height:280px; margin:auto; object-fit:contain; }.preview span { display:block; margin-top:6px; color:#526740; }.file-label { display:grid; gap:8px; }input { max-width:100%; }.candidate { margin-top:12px; }.candidate button + button { margin-left:8px; }.error { color:#b13c2a; }dialog { box-sizing:border-box; width:min(960px,96vw); max-height:94dvh; padding:16px; border:1px solid #dfe5d8; border-radius:12px; color:#34432e; }dialog::backdrop { background:rgb(0 0 0 / .55); }.viewer-toolbar { display:flex; align-items:center; justify-content:space-between; position:sticky; top:-16px; background:white; padding:8px 0; }dialog > img { display:block; width:100%; height:auto; }
</style>
