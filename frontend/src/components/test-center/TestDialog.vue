<template>
  <dialog ref="dialog" :aria-label="title" @cancel.prevent="close">
    <header><h2>{{ title }}</h2><button type="button" aria-label="关闭" :disabled="busy" @click="close">×</button></header>
    <slot />
  </dialog>
</template>
<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
const props = defineProps<{ open: boolean; title: string; busy?: boolean }>()
const emit = defineEmits<{ close: [] }>()
const dialog = ref<HTMLDialogElement | null>(null)
function sync() {
  if (props.open && !dialog.value?.open) dialog.value?.showModal()
  else if (!props.open && dialog.value?.open) dialog.value.close()
}
function close() { if (!props.busy) emit('close') }
watch(() => props.open, sync, { flush: 'post' })
onMounted(sync)
</script>
<style scoped>
dialog{width:min(520px,calc(100vw - 32px));max-height:85dvh;box-sizing:border-box;margin:auto;padding:24px;border:1px solid var(--color-border,#dfeecb);border-radius:12px;background:var(--color-bg-card,#fff);color:var(--color-text-primary,#2c4420)}
dialog::backdrop{background:rgb(28 43 22 / 35%)}
header{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:18px}h2{margin:0;font-size:18px}header button{border:0;background:transparent;color:inherit;font-size:24px;min-width:44px;min-height:44px;cursor:pointer;border-radius:8px}button:focus-visible{outline:3px solid var(--color-focus-ring,#9c4a00);outline-offset:2px}
</style>
