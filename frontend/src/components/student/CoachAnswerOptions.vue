<template>
  <fieldset class="coach-options" :disabled="disabled">
    <legend>{{ multiple ? '多选题 · 可选择多个选项' : '单选题 · 选择一个选项' }}</legend>
    <label v-for="option in options" :key="option.label" :class="{ selected: selected(option.label) }">
      <input :type="multiple ? 'checkbox' : 'radio'" :name="groupName" :checked="selected(option.label)" :value="option.label" @change="choose(option.label)" />
      <strong>{{ option.label }}</strong><span v-html="renderRichMarkdown(option.content)" />
    </label>
  </fieldset>
</template>
<script setup lang="ts">
import { useId } from 'vue'
import { renderRichMarkdown } from '@/utils/richMarkdown'
const groupName = useId()
const props = defineProps<{ modelValue?: string; options: Array<{ label: string; content: string }>; multiple?: boolean; disabled?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
const selected = (label: string) => (props.modelValue || '').split(',').includes(label)
function choose(label: string) {
  if (props.disabled) return
  if (!props.multiple) { emit('update:modelValue', label); return }
  const labels = new Set((props.modelValue || '').split(',').filter(Boolean))
  if (labels.has(label)) labels.delete(label); else labels.add(label)
  emit('update:modelValue', props.options.filter(option => labels.has(option.label)).map(option => option.label).join(','))
}
</script>
<style scoped>
.coach-options{border:0;margin:14px 0;padding:0;min-width:0;display:grid;gap:8px}.coach-options legend{font-size:12px;color:#65765c;margin-bottom:8px}.coach-options label{display:flex;align-items:baseline;gap:10px;padding:12px;border:1px solid #d6e0cc;border-radius:9px;cursor:pointer;min-height:24px;overflow-wrap:anywhere}.coach-options label.selected{background:#edf3e5;border-color:#5c7b45}.coach-options input{accent-color:#54783d}.coach-options span{min-width:0}.coach-options :deep(p){margin:0}.coach-options :deep(.katex-display){max-width:100%;overflow-x:auto}fieldset:disabled label{cursor:default}input:focus-visible{outline:2px solid #54783d;outline-offset:3px}
</style>
