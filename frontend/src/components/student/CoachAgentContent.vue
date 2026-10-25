<template>
  <div class="coach-agent-content">
    <template v-for="part in parts" :key="part.key">
      <slot v-if="part.kind === 'text'" name="text" :text="part.text"><div class="rich-copy" v-html="renderRichMarkdown(part.text)" /></slot>
      <CoachAgentCard v-else :presentation="part.presentation" :conversation="conversation" :disabled="disabled" :submit="submit" />
    </template>
  </div>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import CoachAgentCard from './CoachAgentCard.vue'
import { coachAgentParts, type CoachUiSubmission } from '@/modules/coach-agent-ui'
import { renderRichMarkdown } from '@/utils/richMarkdown'
const props = defineProps<{ content: string; agentUi: unknown; conversation: string; disabled?: boolean; submit: (value: CoachUiSubmission) => Promise<void> }>()
const parts = computed(() => coachAgentParts(props.content, props.agentUi))
</script>
<style scoped>.coach-agent-content{min-width:0;max-width:100%;overflow-wrap:anywhere}</style>
