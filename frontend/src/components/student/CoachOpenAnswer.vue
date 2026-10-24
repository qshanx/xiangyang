<template>
  <label class="coach-open-answer">
    <span>答案与解题过程</span>
    <ElInput type="textarea" aria-label="题卡答案" :model-value="modelValue || ''" :rows="3" :maxlength="maxlength" :disabled="disabled" placeholder="在这里填写本题作答" @update:model-value="$emit('update:modelValue', $event)" />
    <small v-if="!disabled" role="status">{{ modelValue?.trim() ? '写好后点击下方“提交答案”。' : '请在这里填写答案和解题过程，也可粘贴下方的语音草稿。' }}下方“问教练”只用于讨论。</small>
  </label>
</template>
<script setup lang="ts">
import { ElInput } from 'element-plus'
withDefaults(defineProps<{ modelValue?: string; disabled?: boolean; maxlength?: number }>(), { maxlength: 2000 })
defineEmits<{ 'update:modelValue': [value: string] }>()
</script>
<style scoped>
.coach-open-answer{display:grid;gap:6px;min-width:0;margin-top:12px}
.coach-open-answer>span,.coach-open-answer>small{font-size:13px;line-height:1.6;color:var(--color-text-secondary)}
:deep(.el-textarea__inner){min-height:88px;resize:vertical}
</style>
