<template>
  <img v-if="previewUrl" :src="previewUrl" :alt="name" />
  <span v-else-if="failed" role="status">图片暂不可用</span>
</template>

<script setup lang="ts">
import { onScopeDispose, ref, watch } from 'vue'
import { fetchCoachImage } from '@/api/student'
import { subscribeSessionEpoch } from '@/modules/auth-session'
import { isPrivateCoachImage } from '../coach-preview'

const props = defineProps<{ url: string; name: string }>()
const previewUrl = ref('')
const failed = ref(false)
let objectUrl: string | undefined
let controller: AbortController | undefined

function clear() {
  controller?.abort()
  if (objectUrl) URL.revokeObjectURL(objectUrl)
  objectUrl = undefined
  previewUrl.value = ''
}

watch(() => props.url, async url => {
  clear()
  failed.value = false
  if (!isPrivateCoachImage(url)) {
    previewUrl.value = url
    return
  }
  const next = new AbortController()
  controller = next
  try {
    const blob = await fetchCoachImage(url, next.signal)
    if (next.signal.aborted) return
    objectUrl = URL.createObjectURL(blob)
    previewUrl.value = objectUrl
  } catch {
    if (!next.signal.aborted) failed.value = true
  }
}, { immediate: true })

const unsubscribe = subscribeSessionEpoch(clear)
onScopeDispose(() => { unsubscribe(); clear() })
</script>
