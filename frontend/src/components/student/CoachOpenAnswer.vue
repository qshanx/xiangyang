<template>
  <label class="coach-open-answer">
    <span>答案与解题过程</span>
    <textarea aria-label="题卡答案" :value="modelValue || ''" rows="3" :maxlength="maxlength" :disabled="disabled" placeholder="在这里填写本题作答" @input="$emit('update:modelValue', ($event.target as HTMLTextAreaElement).value)" />
    <small v-if="!disabled" role="status">{{ modelValue?.trim() ? '写好后点击下方“提交答案”。' : '请在这里填写答案和解题过程，也可粘贴下方的语音草稿。' }}下方“问教练”只用于讨论。</small>
    <slot />
  </label>
</template>
<script setup lang="ts">
withDefaults(defineProps<{ modelValue?: string; disabled?: boolean; maxlength?: number }>(), { maxlength: 2000 })
defineEmits<{ 'update:modelValue': [value: string] }>()
</script>
<style scoped>
.coach-open-answer{display:grid;gap:6px;min-width:0;margin-top:12px}
.coach-open-answer>span,.coach-open-answer>small{font-size:13px;line-height:1.6;color:var(--color-text-secondary)}
textarea{box-sizing:border-box;width:100%;min-width:0;min-height:88px;padding:10px;border:1px solid var(--color-control-border);border-radius:8px;color:var(--color-text-primary);background:var(--color-bg-card);font:inherit;resize:vertical}
textarea:focus-visible{outline:2px solid var(--color-focus-ring);outline-offset:2px}
</style>
