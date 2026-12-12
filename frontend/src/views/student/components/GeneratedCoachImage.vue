<template>
  <figure class="generated-coach-image">
    <img v-if="previewUrl" :src="previewUrl" alt="AI 生成的图片">
    <p v-else role="status">{{ failed ? '图片暂时无法查看' : '正在载入图片…' }}</p>
    <button v-if="failed" type="button" @click="load">重试加载</button>
    <button v-if="previewUrl" type="button" @click="download">下载图片</button>
  </figure>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { getGeneratedCoachImage } from '@/api/student'

const props = defineProps<{ sessionId: number, imageId: string }>()
const previewUrl = ref('')
const failed = ref(false)
let closed = false

async function load() {
  failed.value = false
  try {
    const image = await getGeneratedCoachImage(props.sessionId, props.imageId)
    if (closed) return
    if (!(image instanceof Blob) || image.type !== 'image/png' || !image.size) throw new Error('Invalid image')
    previewUrl.value = URL.createObjectURL(image)
  } catch {
    if (!closed) failed.value = true
  }
}

function download() {
  if (!previewUrl.value) return
  const link = document.createElement('a')
  link.href = previewUrl.value
  link.download = '向阳生成图片.png'
  link.click()
}

onMounted(load)
onUnmounted(() => {
  closed = true
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
})
</script>

<style scoped>
.generated-coach-image {
  display: grid;
  justify-items: start;
  gap: 8px;
  margin: 0;
}
.generated-coach-image img {
  display: block;
  width: min(100%, 360px);
  height: auto;
  border-radius: 10px;
}
.generated-coach-image button {
  border: 0;
  border-radius: 6px;
  padding: 6px 10px;
  color: var(--color-primary);
  background: var(--color-bg-secondary, #f3f5f8);
  cursor: pointer;
}
</style>
