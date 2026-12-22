<template>
  <section v-if="sides" class="triangle-explorer" aria-label="三角形三边关系实验">
    <div class="figure">
      <svg viewBox="0 0 300 156" role="img" :aria-label="description">
        <path v-if="plot.closed" :d="plot.fill" fill="var(--workspace-tint)" />
        <path :d="plot.base" class="rod base" />
        <path :d="plot.first" class="rod first" />
        <path :d="plot.second" class="rod second" />
        <path v-if="plot.gap" :d="plot.gap" stroke-dasharray="3 4" stroke="currentColor" stroke-width="2" />
        <circle v-for="(point, i) in plot.joints" :key="i" :cx="point[0]" :cy="point[1]" r="4" />
        <text x="150" y="148" text-anchor="middle">{{ length(third) }}</text>
      </svg>
      <div class="legend"><span>{{ length(sides.a) }}</span><span>{{ length(sides.b) }}</span></div>
    </div>
    <div class="adjust">
      <label>拖动第三边 <strong>{{ length(third) }}</strong>
        <input v-model.number="third" type="range" min="1" :max="sides.max" step="1" aria-label="调整第三边长度"
          :aria-valuetext="length(third)" />
      </label>
      <p role="status">{{ description }}</p>
      <div class="boundaries">
        <button v-if="sides.low > 0" type="button" @click="third = sides.low">试试 {{ length(sides.low) }}</button>
        <button type="button" @click="third = sides.high">试试 {{ length(sides.high) }}</button>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'

const props = defineProps<{ question: string; reply: string }>()
// Only use two explicit fixed lengths in a requested demonstration. Never infer
// values from arbitrary numbers elsewhere in a book or from an exercise card.
const sides = computed(() => {
  const question = props.question.normalize('NFKC')
  if (!/拖动|演示|动手|摆一摆|摆一下|拼一拼|拉一拉/u.test(question)
      || /独立|练习|考我|出题|新题|提示|别告诉|不要告诉|自己(?:做|答|试)|\[AI_COACH_/u.test(question)) return
  const text = (question + '\n' + props.reply).normalize('NFKC')
    .replace(/\\(?:mathrm|text)\{([^}]+)\}/g, '$1').replace(/[\s*$\\]/g, '').toLowerCase()
  if (!/三角形|第三边|三边关系/u.test(text)) return
  const pair = /(?:两|2)(?:条|根|段)?(?:已知的?|固定的?)?(?:边|线段|木条|木棒|小棒|短棒|棒子)?(?:的)?(?:长度|边长|长)?(?:分别)?(?:为|是|长|:)?(\d{1,4}(?:\.\d{1,2})?)(厘米|毫米|分米|cm|mm|dm|米|m)?(?:和|与|及|、|,)(\d{1,4}(?:\.\d{1,2})?)(厘米|毫米|分米|cm|mm|dm|米|m)(?![a-z²³])/u.exec(text)
  if (!pair || (pair[2] && pair[2] !== pair[4])) return
  const scale = 10 ** Math.max(1, pair[1].split('.')[1]?.length || 0, pair[3].split('.')[1]?.length || 0)
  const a = Math.round(Number(pair[1]) * scale), b = Math.round(Number(pair[3]) * scale)
  if (!a || !b) return
  return { a, b, scale, unit: pair[4], low: Math.abs(a - b), high: a + b, max: a + b + Math.ceil(Math.min(a, b) / 2) }
})
const third = ref(1)
watch(sides, pair => { if (pair) third.value = Math.max(pair.a, pair.b) }, { immediate: true })
function length(value: number) {
  return sides.value ? value / sides.value.scale + ' ' + sides.value.unit : ''
}
const description = computed(() => {
  const { low, high } = sides.value!
  if (third.value < low) return '第三边太短，两个端点碰不到。'
  if (third.value > high) return '第三边太长，两条短边接不上。'
  if (third.value === low || third.value === high) return '三个顶点在同一直线上，围不出面积。'
  return '三个顶点能围出面积，组成了三角形。'
})
const plot = computed(() => {
  const { a, b, low, high } = sides.value!
  const c = third.value, closed = c > low && c < high
  const direction = a >= b ? 1 : -1
  const x = closed ? (a * a + c * c - b * b) / (2 * c) : c >= high ? a : direction * a
  const end = closed ? x : c >= high ? c - b : c + direction * b
  const y = closed ? Math.sqrt(Math.max(0, a * a - x * x)) : 0
  const left = Math.min(0, x, end), right = Math.max(c, x, end)
  const scale = Math.min(256 / (right - left), 103 / Math.max(y, 1))
  const drawX = (n: number) => 150 + (n - (left + right) / 2) * scale
  const p = drawX(0), q = drawX(c), u = drawX(x), v = drawX(end)
  const top = 119 - y * scale
  // When the rods overlap, offset their strokes to keep all three lengths visible.
  const h1 = closed ? top : 110, h2 = closed ? top : 119
  return {
    closed, fill: 'M' + p + ' 119 L' + u + ' ' + top + ' L' + q + ' 119Z',
    base: 'M' + p + ' ' + (closed ? 119 : 128) + 'H' + q,
    first: 'M' + p + ' ' + (closed ? 119 : h1) + 'L' + u + ' ' + h1,
    second: 'M' + q + ' 119L' + v + ' ' + h2,
    gap: x === end ? '' : 'M' + u + ' 110L' + v + ' 119',
    joints: closed ? [[p, 119], [q, 119], [u, top]] : [[u, h1], [v, h2]],
  }
})
</script>

<style scoped>
.triangle-explorer { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 196px), 1fr)); align-items: center; gap: 14px; margin-block: 16px; padding: 16px; border: 1px solid var(--workspace-line); border-radius: 16px; background: var(--color-bg-card, white); color: var(--workspace-ink); }
.figure { min-width: 0; }
svg { display: block; width: 100%; max-height: 178px; }
.rod { fill: none; stroke-width: 6; stroke-linecap: round; }
.base { stroke: #8097b0; }
.first { stroke: var(--workspace-green); }
.second { stroke: #e68b32; }
circle { fill: var(--workspace-ink); }
text { font: 600 14px system-ui; fill: currentColor; }
.legend, .boundaries { display: flex; gap: 12px; flex-wrap: wrap; font-size: 13px; }
.legend { justify-content: center; }
.legend span::before { content: ''; display: inline-block; width: 14px; height: 4px; border-radius: 4px; background: var(--workspace-green); margin: 0 5px 3px 0; }
.legend span + span::before { background: #e68b32; }
.adjust { font-size: 15px; line-height: 1.6; font-variant-numeric: tabular-nums; }
strong { color: var(--workspace-green); margin-left: 6px; }
input { display: block; width: 100%; margin: 12px 0; accent-color: var(--workspace-green); cursor: pointer; }
p { margin: 0 0 12px; min-height: 3.2em; }
button { border: 0; border-radius: 9px; color: var(--workspace-green); background: var(--workspace-tint); padding: 7px 10px; cursor: pointer; }
:is(input, button):focus-visible { outline: 2px solid var(--workspace-green); outline-offset: 3px; }
</style>
