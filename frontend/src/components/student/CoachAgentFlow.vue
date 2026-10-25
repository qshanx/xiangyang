<template>
  <figure class="agent-flow" :aria-label="block.title">
    <figcaption>{{ block.title }}</figcaption>
    <div ref="chart" class="flow-chart">
      <svg class="flow-connectors" aria-hidden="true" :viewBox="`0 0 ${size.width} ${size.height}`" preserveAspectRatio="none">
        <defs><marker :id="markerId" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" /></marker></defs>
        <path v-for="(path, index) in paths" :key="index" :d="path" :marker-end="`url(#${markerId})`" />
      </svg>
      <div v-for="node in block.nodes" :key="node.id" class="flow-node" :data-flow-node="node.id">{{ node.label }}</div>
    </div>
    <ul v-if="block.edges.some(edge => edge.label)" class="flow-labels"><li v-for="(edge, index) in block.edges.filter(edge => edge.label)" :key="index">{{ nodeLabel(edge.from) }} → {{ nodeLabel(edge.to) }}：{{ edge.label }}</li></ul>
    <p class="sr-only">{{ block.edges.map(edge => `${nodeLabel(edge.from)}到${nodeLabel(edge.to)}`).join('；') }}</p>
  </figure>
</template>
<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref, useId, watch } from 'vue'
import type { CoachUiBlock } from '@/modules/coach-agent-ui'
const props = defineProps<{ block: Extract<CoachUiBlock, { type: 'flow' }> }>()
const chart = ref<HTMLElement>(), paths = ref<string[]>([]), size = ref({ width: 1, height: 1 })
const markerId = `agent-arrow-${useId().replace(/[^\w-]/g, '')}`
const nodeLabel = (id: string) => props.block.nodes.find(node => node.id === id)?.label || ''
let observer: ResizeObserver | undefined
function measure() {
  const element = chart.value
  if (!element) return
  const origin = element.getBoundingClientRect()
  size.value = { width: Math.max(1, origin.width), height: Math.max(1, origin.height) }
  const boxes = new Map(Array.from(element.querySelectorAll<HTMLElement>('[data-flow-node]')).map(node => [node.dataset.flowNode!, node.getBoundingClientRect()]))
  paths.value = props.block.edges.flatMap((edge, index) => {
    const from = boxes.get(edge.from), to = boxes.get(edge.to)
    if (!from || !to) return []
    const x = from.left - origin.left, start = from.top - origin.top + from.height / 2, end = to.top - origin.top + to.height / 2, lane = 8 + (index % 4) * 7
    return [`M ${x} ${start} H ${lane} V ${end} H ${to.left - origin.left - 2}`]
  })
}
watch(() => props.block, () => void nextTick(measure), { deep: true })
onMounted(() => { observer = new ResizeObserver(measure); if (chart.value) observer.observe(chart.value); measure() })
onUnmounted(() => observer?.disconnect())
</script>
<style scoped>
.agent-flow{margin:0;min-width:0}.agent-flow figcaption{font-weight:650;margin-bottom:12px;overflow-wrap:anywhere}.flow-chart{position:relative;display:grid;gap:18px;padding-left:42px}.flow-connectors{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none}.flow-connectors>path{fill:none;stroke:var(--color-text-secondary);stroke-width:1.5}.flow-connectors marker path{fill:var(--color-text-secondary)}.flow-node{position:relative;min-width:0;padding:14px;border-radius:10px;background:var(--color-bg-secondary);border:1px solid var(--color-border);overflow-wrap:anywhere;line-height:1.7}.flow-labels{padding-left:20px;font-size:13px;color:var(--color-text-secondary);overflow-wrap:anywhere}.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
</style>
