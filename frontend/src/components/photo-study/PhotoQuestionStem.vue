<template>
  <div class="photo-question-stem" v-html="markup" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { renderRichInline, renderRichMarkdown } from '@/utils/richMarkdown'

const props = defineProps<{ text: string; compact?: boolean }>()

const markup = computed(() => {
  if (props.compact && !props.text.includes('|')) return renderRichInline(props.text)

  const markdown = renderRichMarkdown(props.text, false, { preserveQuestionNumbers: !props.compact })
  if (props.compact && !markdown.includes('<table>')) return renderRichInline(props.text)

  return markdown
    .replace(/<table>/g, '<div class="question-table-scroll" role="region" aria-label="题目表格" tabindex="0"><table>')
    .replace(/<\/table>/g, '</table></div>')
})
</script>

<style scoped>
.photo-question-stem { min-width: 0; overflow-wrap: anywhere; }

.photo-question-stem :deep(.question-table-scroll) {
  max-width: 100%;
  overflow-x: auto;
  margin: 0.7em 0;
}

.photo-question-stem :deep(table) {
  width: max-content;
  max-width: none;
  margin: 0;
  border-collapse: collapse;
}

.photo-question-stem :deep(th),
.photo-question-stem :deep(td) {
  border: 1px solid var(--color-control-border);
  padding: 0.3em 0.5em;
  text-align: center;
  white-space: nowrap;
}

.photo-question-stem :deep(th) { background: var(--color-bg-card); }
.photo-question-stem :deep(td) { font-variant-numeric: tabular-nums; }
</style>
