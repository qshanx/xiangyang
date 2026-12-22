<template>
  <div class="conversation-help">
    <p v-if="busy" class="waiting" role="status">{{ uploading ? '正在上传附件…' : replying ? '正在回复…' : '正在准备回复…' }}<span aria-hidden="true"> · {{ elapsed }} 秒</span></p>
    <div v-if="(!busy && (starter || followup)) || $slots.actions" class="prompts" :aria-label="starter ? '开始提问' : '继续追问'">
      <template v-if="!busy && (starter || followup)">
      <span class="prompt-label">{{ starter ? '可以这样开始' : '继续聊一聊' }}</span>
      <button v-for="item in options" :key="item.label" type="button" :disabled="disabled || hasDraft" @click="$emit('choose', item.text)">{{ item.label }}</button>
      </template>
      <slot name="actions" />
      <span v-if="!busy && (starter || followup) && hasDraft" class="draft-hint">先完成当前草稿，再选择快捷提问</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
const props = defineProps<{ starter: boolean; followup: boolean; busy: boolean; uploading: boolean; replying: boolean; disabled: boolean; hasDraft: boolean; practice?: boolean }>()
defineEmits<{ choose: [text: string] }>()
const elapsed = ref(0)
let timer: ReturnType<typeof setInterval> | undefined
watch(() => props.busy, busy => {
  clearInterval(timer)
  elapsed.value = 0
  if (busy) {
    const started = Date.now()
    timer = setInterval(() => { elapsed.value = Math.floor((Date.now() - started) / 1000) }, 1000)
  }
}, { immediate: true })
onUnmounted(() => clearInterval(timer))
const options = computed(() => props.starter ? [
  { label: '讲一道题', text: '请帮我理解这道题，先给一个提示，等我回答后再继续。\n题目：' },
  { label: '复习知识点', text: '我想复习这个知识点，请先用一个简单例子讲解，再出一道题让我试试。\n知识点：' },
  { label: '检查我的解法', text: '请检查我的解法，指出最先出错的一步，先不要直接告诉我答案。\n题目：\n我的解法：' },
] : [
  { label: '这步没看懂', text: '我还没看懂，请先用一句话问清我卡在哪一步，暂时不要重复整题讲解。' },
  { label: '给个提示', text: '请只用一两句话给我一个小提示，最多一个必要公式，不重复整题，不公布完整答案，让我自己试试。' },
  ...(props.practice ? [{ label: '自己试一题', text: '请根据刚才的知识点，换一个条件出一道类似的题。先让我独立作答，等我提交后再给提示和讲解。' }] : []),
  { label: '换个例子', text: '请换一个更简单的例子，帮我理解刚才的知识点。' },
])
</script>

<style scoped>
.conversation-help { color: #52674c; font-size: 13px; }
.prompts { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 10px 0; }
.prompt-label { font-weight: 600; }
button { font: inherit; color: #355d29; background: #f5faef; border: 1px solid #d4e4c9; border-radius: 18px; padding: 7px 12px; cursor: pointer; }
button:hover:not(:disabled) { background: #e7f2da; }
button:focus-visible { outline: 2px solid #497a33; outline-offset: 2px; }
button:disabled { opacity: .55; cursor: default; }
.waiting { margin: 0; padding: 10px 0; }
.draft-hint { font-size: 12px; }
@media (max-width: 600px) { .prompt-label { flex-basis: 100%; } button { min-height: 40px; } }
</style>
