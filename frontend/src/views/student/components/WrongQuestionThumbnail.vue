<template>
  <span ref="host" class="question-thumbnail">
    <img v-if="url" :src="url" alt="错题原图" />
    <span v-else>{{ failed ? '原图暂时不可用，点击查看题目' : '正在读取题目图片…' }}</span>
  </span>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import request from '@/api/request'
import { captureSessionEpoch, isSessionEpochCurrent } from '@/modules/auth-session'

const props = defineProps<{ wrongQuestionId: number }>()
const host = ref<HTMLElement>()
const url = ref(''), failed = ref(false)
let disposed = false, observer: IntersectionObserver | undefined
async function load() {
  const epoch = captureSessionEpoch()
  try {
    const blob = await request.get(`/student/wrong-questions/${props.wrongQuestionId}/source-image`, { responseType: 'blob' }) as unknown as Blob
    if (disposed || !isSessionEpochCurrent(epoch)) return
    if (!(blob instanceof Blob) || !['image/jpeg', 'image/png', 'image/webp'].includes(blob.type)) throw new Error('invalid image')
    url.value = URL.createObjectURL(blob)
  } catch { if (!disposed && isSessionEpochCurrent(epoch)) failed.value = true }
}
onMounted(() => {
  observer = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting)) { observer?.disconnect(); void load() }
  }, { rootMargin: '160px' })
  if (host.value) observer.observe(host.value)
})
onUnmounted(() => { disposed = true; observer?.disconnect(); if (url.value) URL.revokeObjectURL(url.value) })
</script>

<style scoped>
.question-thumbnail { display:flex; align-items:flex-start; justify-content:center; width:100%; color:var(--color-text-secondary); font-size:13px; }
.question-thumbnail img { display:block; width:100%; height:auto; max-height:440px; object-fit:contain; }
.question-thumbnail > span { padding:32px 0; }
</style>
