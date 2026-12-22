<template>
  <Row v-for="row in rows" :key="row.id" :row="row" />
</template>

<script setup lang="ts" generic="T extends { id: string }">
import type { VNode } from 'vue'

defineProps<{ rows: readonly T[] }>()
const slots = defineSlots<{ default(props: { row: T }): VNode[] }>()

// Keep each card's reactive reads in its own render. Typing in one answer
// or the composer must not rerender every saved turn in this conversation.
function Row({ row }: { row: T }) {
  return slots.default({ row })
}
</script>
