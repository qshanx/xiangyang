<template>
  <figure v-if="!hidden" class="coach-illustration" :class="{ expanded }" aria-label="情境插图">
    <button v-if="url" type="button" :aria-expanded="expanded" :aria-label="expanded ? '缩小情境插图' : '放大情境插图'"
      @click="expanded = !expanded" @keydown.esc.stop="expanded = false">
      <img :src="url" alt="AI 生成的生活情境示意图" width="1024" height="1024" @error="unavailable" />
    </button>
    <figcaption v-if="url">AI 情境插图 · {{ expanded ? '点击缩小' : '点击放大' }}<br>仅作参考，不能用于测量或判分</figcaption>
    <figcaption v-else role="status">{{ failed ? '插图暂不可用，可继续阅读讲解。' : '正在准备情境插图…' }}</figcaption>
  </figure>
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { getCoachIllustration } from '@/api/student'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from '@/modules/auth-session'

const props = defineProps<{ reference: string }>()
const epoch = captureSessionEpoch()
const url = ref('')
const failed = ref(false)
const hidden = ref(false)
const expanded = ref(false)
const controller = new AbortController()
let timer: number | undefined
const started = Date.now()
function clear() {
  clearTimeout(timer)
  controller.abort()
  if (url.value) URL.revokeObjectURL(url.value)
  url.value = ''
}
function unavailable() {
  clear()
  expanded.value = false
  failed.value = true
}
const unsubscribe = subscribeSessionEpoch(() => { hidden.value = true; clear() })

// The owner has already queued or declined the image. This endpoint can only
// read the committed result. A history visit must never generate another one.
async function read() {
  if (controller.signal.aborted || !isSessionEpochCurrent(epoch)) return
  try {
    const blob = await getCoachIllustration(props.reference, controller.signal)
    if (controller.signal.aborted || !isSessionEpochCurrent(epoch)) return
    if (blob instanceof Blob && !blob.size && Date.now() - started < 120_000) {
      timer = window.setTimeout(read, Date.now() - started < 5000 ? 1200 : 4000)
    } else if (blob instanceof Blob && blob.type === 'image/png' && blob.size && blob.size <= 10 * 1024 * 1024) {
      url.value = URL.createObjectURL(blob)
    } else unavailable()
  } catch { unavailable() }
}
onMounted(read)
onBeforeUnmount(() => { unsubscribe(); clear() })
</script>

<style scoped>
.coach-illustration { margin: .6em 0 1em; max-width: 100%; min-height: 112px; display: flex; align-items: center; gap: 1em; }
.coach-illustration button { flex: none; width: 112px; padding: 0; background: none; border: 0; border-radius: 10px; cursor: zoom-in; }
.coach-illustration button:focus-visible { outline: 2px solid currentColor; outline-offset: 3px; }
.coach-illustration img { display: block; width: 100%; height: auto; border-radius: inherit; }
.coach-illustration.expanded { align-items: start; flex-direction: column; gap: .5em; }
.coach-illustration.expanded button { width: min(100%, 432px); cursor: zoom-out; }
.coach-illustration figcaption { font-size: .85em; line-height: 1.6; color: inherit; opacity: .78; }
</style>
