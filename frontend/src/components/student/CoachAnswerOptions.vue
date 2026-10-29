<template>
  <fieldset class="coach-options" :class="{ compact }" :disabled="disabled">
    <legend>{{ legend || (judgment ? '判断题 · 选择正确或错误' : multiple ? '多选题 · 可选择多个选项' : '单选题 · 选择一个选项') }}</legend>
    <label v-for="option in options" :key="option.label" :class="{ selected: selected(option.label) }">
      <input :type="multiple ? 'checkbox' : 'radio'" :name="groupName" :checked="selected(option.label)" :value="option.label" @change="choose(option.label)" />
      <strong v-if="!judgment && !contentHasLabel(option)">{{ option.label }}</strong><span v-html="renderOption(option.content)" />
    </label>
  </fieldset>
</template>
<script setup lang="ts">
import { useId } from 'vue'
import { renderRichMarkdown } from '@/utils/richMarkdown'
const groupName = useId()
const props = defineProps<{ modelValue?: string; options: Array<{ label: string; content: string }>; multiple?: boolean; judgment?: boolean; disabled?: boolean; legend?: string; allowImages?: boolean; preferContentLabel?: boolean; compact?: boolean }>()
// Keep the model's text intact; suppress only our extra marker when it already supplies one.
const contentHasLabel = (option: { label: string; content: string }) => props.preferContentLabel === true
  && /^[A-H]$/.test(option.label)
  && new RegExp(`^\\s*(?:\\*\\*|__)?(?:[（(]${option.label}[)）]|${option.label}(?=\\s|[.．、:：)）]|\\*\\*|__|$))`, 'i').test(option.content)
const renderOption = (content: string) => props.allowImages === false ? renderRichMarkdown(content).replace(/<img\b[^>]*>/gi, '') : renderRichMarkdown(content)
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
.coach-options{border:0;margin:14px 0;padding:0;min-width:0;display:grid;grid-template-columns:minmax(0,1fr);gap:8px}.coach-options.compact{grid-template-columns:repeat(auto-fit,minmax(min(100%,120px),1fr))}.coach-options.compact label{align-items:center;padding:10px;min-height:24px}.coach-options legend{font-size:12px;color:var(--color-text-secondary);margin-bottom:8px}.coach-options label{display:flex;align-items:baseline;gap:10px;padding:12px;border:1px solid var(--color-control-border);border-radius:9px;cursor:pointer;min-height:24px;overflow-wrap:anywhere}.coach-options label.selected{background:var(--color-secondary-bg);border-color:var(--color-secondary)}.coach-options input{accent-color:var(--color-secondary)}.coach-options span{min-width:0}.coach-options :deep(p){margin:0}.coach-options :deep(.katex-display){max-width:100%;overflow-x:auto}fieldset:disabled label{cursor:default}.coach-options label input:focus-visible{outline:2px solid var(--color-focus-ring);outline-offset:3px}
</style>
