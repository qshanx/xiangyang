<template>
  <figure class="geometry-diagram" aria-label="标准几何示意图">
    <figcaption><strong>标准示意图</strong><span>只按确认条件绘制</span></figcaption>
    <svg viewBox="0 0 100 100" role="img" aria-label="按确认条件绘制的标准几何示意图">
      <line v-for="(segment, index) in diagram.segments" :key="index" :x1="point(segment.from)?.x" :y1="point(segment.from)?.y" :x2="point(segment.to)?.x" :y2="point(segment.to)?.y" :class="segment.style === 'dashed' ? 'dashed' : ''" />
      <circle v-for="item in diagram.points" :key="item.id" :cx="item.x" :cy="item.y" r="1.5" />
      <text v-for="item in diagram.points" :key="item.id + '-label'" :x="labelX(item)" :y="labelY(item)" :text-anchor="anchor(item)">{{ item.label }}</text>
    </svg>
    <ul v-if="relations.length" aria-label="图中已确认关系"><li v-for="relation in relations" :key="relation">{{ relation }}</li></ul>
    <p>示意图方便看线与点的位置；长度、角度以题干和原图为准。</p>
  </figure>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import type { GeometryDiagram } from '@/modules/wrong-question-geometry'
import { geometrySegmentLabel } from '@/modules/wrong-question-geometry'
const props = defineProps<{ diagram: GeometryDiagram }>()
const point = (id: string) => props.diagram.points.find(item => item.id === id)
const labelOffsets: Record<string, [number, number, 'start' | 'middle' | 'end']> = { n: [0, -4, 'middle'], s: [0, 6, 'middle'], e: [4, 1, 'start'], w: [-4, 1, 'end'], ne: [3, -3, 'start'], nw: [-3, -3, 'end'], se: [3, 5, 'start'], sw: [-3, 5, 'end'] }
function offset(item: GeometryDiagram['points'][number]) { return labelOffsets[item.labelPosition || 'ne'] }
function labelX(item: GeometryDiagram['points'][number]) { return item.x + offset(item)[0] }
function labelY(item: GeometryDiagram['points'][number]) { return item.y + offset(item)[1] }
function anchor(item: GeometryDiagram['points'][number]) { return offset(item)[2] }
const relations = computed(() => [
  ...(props.diagram.parallelGroups || []).map(group => group.map(geometrySegmentLabel).join(' ∥ ')),
  ...(props.diagram.equalGroups || []).map(group => group.map(geometrySegmentLabel).join(' = ')),
  ...(props.diagram.midpoints || []).map(item => `${item.point} 是 ${geometrySegmentLabel(item.on)} 的中点`),
])
</script>
<style scoped>
.geometry-diagram { margin:16px 0; padding:12px; border:1px solid #d9e4ce; border-radius:9px; background:#fbfdf8; }.geometry-diagram figcaption { display:flex; justify-content:space-between; gap:8px; color:#405d2c; font-size:13px; }.geometry-diagram figcaption span { color:#738069; font-size:11px; font-weight:400; }.geometry-diagram svg { display:block; width:100%; max-height:300px; margin:8px auto 0; border-radius:6px; background:#fff; }.geometry-diagram line { stroke:#38512a; stroke-width:1.15; vector-effect:non-scaling-stroke; }.geometry-diagram line.dashed { stroke-dasharray:5 4; }.geometry-diagram circle { fill:#38512a; }.geometry-diagram text { fill:#273c1d; font-size:5px; font-weight:600; dominant-baseline:middle; }.geometry-diagram ul { display:flex; flex-wrap:wrap; gap:6px; padding:0; margin:10px 0 0; list-style:none; }.geometry-diagram li { padding:3px 7px; border-radius:4px; background:#edf4e5; color:#52683f; font-size:11px; }.geometry-diagram p { margin:8px 0 0; color:#74806b; font-size:11px; line-height:1.55; }
</style>
