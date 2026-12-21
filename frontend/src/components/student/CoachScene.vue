<template>
  <figure ref="root" class="coach-scene" :aria-label="scene.title">
    <figcaption>
      <strong>{{ scene.title }}</strong>
      <button v-if="param && readings.length" type="button" class="pin" :aria-pressed="pin !== null" @click="togglePin">
        <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="6.6" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="10" cy="10" r="2.5" fill="currentColor"/></svg>
        {{ pin === null ? '标记位置' : '取消标记' }}
      </button>
    </figcaption>
    <div v-if="frame" class="plots">
      <svg v-for="(view,i) in views" :key="i" class="scene-view" :class="{ interactive: param }"
        :viewBox="'0 0 '+view.width+' '+view.height" role="img"
        :aria-label="view.axes?.join('、') || scene.title" @pointerdown="scrub($event, i)" @pointermove="scrub($event, i)">
        <g v-if="view.axes" class="axis">
          <text :x="view.left-4" y="20">{{ view.axes[1] }}</text>
          <text :x="view.right" y="20" text-anchor="end">{{ view.axes[0] }}</text>
          <g v-for="t in view.xt" :key="'x'+t">
            <line :x1="view.x(t)" :x2="view.x(t)" :y1="view.top" :y2="view.bottom" :class="{zero: !t}"/>
            <text :x="view.x(t)" :y="view.bottom+23" text-anchor="middle">{{ view.xText(t) }}</text>
          </g>
          <g v-for="t in view.yt" :key="'y'+t">
            <line :x1="view.left" :x2="view.right" :y1="view.y(t)" :y2="view.y(t)" :class="{zero: !t}"/>
            <text :x="view.left-10" :y="view.y(t)+4" text-anchor="end">{{ view.yText(t) }}</text>
          </g>
        </g>
        <g v-for="(d,j) in view.curves" :key="'c'+j">
          <path v-if="d" class="curve" :stroke="ink(j)" :d="d"/>
        </g>
        <g v-if="pinned">
          <template v-for="(m,j) in pinned[i]" :key="j">
            <g v-if="moving(m)" :transform="'translate('+view.x(m.values[0])+' '+view.y(m.values[1])+')'">
              <line v-if="m.kind === 'plot'" class="reference" :y2="view.bottom - view.y(m.values[1])"/>
              <circle class="reference" r="6"/>
            </g>
          </template>
        </g>
        <g v-for="(m,j) in frame[i]" :key="'m'+j" :data-mark="m.kind">
          <circle v-if="m.kind === 'circle'" class="ring" :cx="view.x(m.values[0])" :cy="view.y(m.values[1])" :r="m.values[2]*view.scaleX"/>
          <template v-if="m.kind === 'line' || m.kind === 'arrow'">
            <line class="segment" :x1="view.x(m.values[0])" :y1="view.y(m.values[1])" :x2="view.x(m.values[2])" :y2="view.y(m.values[3])"/>
            <path v-if="m.kind === 'arrow'" class="arrow" :d="arrowHead(view, m.values)"/>
          </template>
          <g v-if="moving(m)" :transform="'translate('+view.x(m.values[0])+' '+view.y(m.values[1])+')'">
            <template v-if="m.kind === 'plot'">
              <line class="guide" :x2="view.left - view.x(m.values[0])"/>
              <line class="guide" :y2="view.bottom - view.y(m.values[1])"/>
            </template>
            <circle class="glow" r="12"/><circle class="dot" r="6.2"/>
          </g>
          <text v-if="labels[i][j]" class="label" :x="view.label(m).x" :y="view.label(m).y" :text-anchor="view.label(m).anchor">{{ labels[i][j] }}</text>
        </g>
      </svg>
    </div>
    <div v-else role="status">当前位置无法显示，请调整滑块。</div>
    <template v-if="param">
      <div class="readings">
        <output :data-value="value">
          <span class="variable">{{ param.label }}
            <input v-if="editing" ref="editor" type="number" step="any" required
              :min="param.min" :max="param.max" :value="value" :aria-label="'输入' + param.label"
              @keydown.enter.stop.prevent="commit()" @keydown.esc.stop.prevent="finishEdit" @blur="commit(false)" />
            <button v-else ref="editButton" type="button" class="edit-value" :aria-label="'设置' + param.label"
              :title="'输入 ' + param.min + ' 到 ' + param.max + ' 之间的值'" @click="edit">
              <b>{{ parameterText(value) }}</b>
              <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m4 12 9-9 4 4-9 9-5 1Zm7-7 4 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>
            </button>
          </span>
          <span v-for="(r,i) in readings" :key="i" :data-result="r.n">{{ r.label }} <b>{{ r.text }}</b></span>
        </output>
        <span v-if="pinned && pin !== null" class="pinned">已标记 {{ parameterText(pin) }} → {{ values(pinned).map(r => r.text).join('、') }}</span>
      </div>
      <div class="controls">
        <button type="button" class="play" data-play :aria-label="playLabel" :title="playLabel" @click="play">
          <svg viewBox="0 0 20 20" aria-hidden="true"><path fill="currentColor" :d="playing ? 'M4 3h4v14H4zM12 3h4v14h-4z' : 'M5 2.5L17 10 5 17.5Z'"/></svg>
        </button>
        <input type="range" :min="param.min" :max="param.max" :value="value" step="any"
          :aria-label="param.label" :aria-valuetext="parameterText(value)"
          :style="{'--amount':(100*(value-param.min)/(param.max-param.min))+'%'}"
          @input="change(($event.target as HTMLInputElement).valueAsNumber)" @keydown="keyStep"/>
        <button type="button" class="reset" aria-label="重置" title="重置" @click="reset">
          <svg viewBox="0 0 22 22" aria-hidden="true"><path d="M4 9a7.3 7.3 0 1 1 .6 6M4 3.5V9h5.5" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"/></svg>
        </button>
      </div>
    </template>
  </figure>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { displayNumber, type Frame, type Mark, type Scene } from '../../utils/coachScene'
import { projectView } from '../../utils/coachSceneLayout'

const { scene } = defineProps<{ scene: Scene }>()
const param = scene.param
// Keep the underlying values for interaction. Rounding must not imply that
// a moving point has already reached an exact boundary.
function reading(n: number, text: string) {
  return Math.abs(n - Number(text)) > 16 * Number.EPSILON * Math.max(1, Math.abs(n)) ? '≈' + text : text
}
const parameterText = (t: number) => reading(t, displayNumber(t, param ? param.max - param.min : 1))
const views = scene.views.map((_, index) => projectView(scene, index))
const root = ref<HTMLElement>()
const value = ref(param?.start ?? 0)
const editor = ref<HTMLInputElement>()
const editButton = ref<HTMLButtonElement>()
const editing = ref(false)
const frame = computed(() => scene.at(value.value))
// At an exact coincidence keep both names visible without moving either point.
const labels = computed(() => (frame.value ?? []).map(marks => {
  const names = marks.map(m => m.label)
  marks.forEach((m, i) => {
    if (m.kind !== 'point' || !m.label) return
    const first = marks.findIndex(p => p.kind === 'point' && p.label &&
      Math.hypot(p.values[0] - m.values[0], p.values[1] - m.values[1]) <=
        1e-12 * Math.max(1, ...m.values.map(Math.abs), ...p.values.map(Math.abs)))
    if (first >= 0 && first < i) {
      names[first] += '、' + m.label
      names[i] = undefined
    }
  })
  return names
}))
const pin = ref<number | null>(null)
const pinned = computed(() => pin.value === null ? undefined : scene.at(pin.value))
const playing = ref(false)
const playLabel = computed(() => playing.value ? '暂停' : value.value === param?.max ? '重新播放' : '播放')
const moving = (mark: Mark) => ['point','plot','trace'].includes(mark.kind)
const ink = (index: number) => ['#1467c8', '#09816d', '#895ac5', '#a16016'][index % 4]

function values(current: Frame) {
  const hasPlot = current.some(marks => marks.some(m => m.kind === 'plot'))
  return current.flatMap((marks, i) => marks.flatMap((mark, j) => {
    if (mark.kind !== (hasPlot ? 'plot' : 'trace')) return []
    const n = mark.values[1]
    return [{ label:views[i].axes?.[1] || (j ? 'y' + (j+1) : 'y'), n, text:reading(n, views[i].yText(n)) }]
  }))
}
const readings = computed(() => frame.value ? values(frame.value) : [])
function arrowHead(view: ReturnType<typeof projectView>, [x1,y1,x2,y2]: number[]) {
  const x = view.x(x2), y = view.y(y2)
  const a = Math.atan2(y - view.y(y1), x - view.x(x1))
  return 'M'+x+' '+y+'l'+(-10*Math.cos(a-.4))+' '+(-10*Math.sin(a-.4))+'L'+
    (x-10*Math.cos(a+.4))+' '+(y-10*Math.sin(a+.4))+'Z'
}

let animation = 0
let visibility: IntersectionObserver | undefined
function pause() {
  cancelAnimationFrame(animation)
  playing.value = false
}
function togglePin() {
  pause()
  pin.value = pin.value === null ? value.value : null
}
function reset() {
  pause()
  pin.value = null
  value.value = param?.start ?? 0
}
function change(n: number) {
  if (!param || !Number.isFinite(n)) return
  pause()
  value.value = Math.max(param.min, Math.min(param.max, Number(n.toPrecision(10))))
}
async function edit() {
  pause()
  editing.value = true
  await nextTick()
  editor.value?.focus()
  editor.value?.select()
}
async function finishEdit() {
  editing.value = false
  await nextTick()
  editButton.value?.focus({ preventScroll: true })
}
function commit(byKey = true) {
  if (!editing.value || !editor.value) return
  const input = editor.value
  if (input.validity.valid) {
    if (value.value !== input.valueAsNumber) change(input.valueAsNumber)
  }
  else if (byKey) { input.reportValidity(); return }
  if (byKey) void finishEdit()
  else editing.value = false
}
function keyStep(event: KeyboardEvent) {
  if (!param || !['ArrowDown','ArrowLeft','ArrowUp','ArrowRight'].includes(event.key)) return
  event.preventDefault()
  const step = (param.max - param.min) / (event.shiftKey ? 4 : 100)
  change(value.value + (event.key === 'ArrowDown' || event.key === 'ArrowLeft' ? -step : step))
}
function scrub(event: PointerEvent, index: number) {
  if (!param || event.buttons !== 1 || !event.isPrimary) return
  const el = event.currentTarget as SVGSVGElement
  if (event.type === 'pointerdown') el.setPointerCapture(event.pointerId)
  else if (!el.hasPointerCapture(event.pointerId)) return
  const ctm = el.getScreenCTM()
  if (!ctm) return
  const { x, y } = new DOMPoint(event.clientX,event.clientY).matrixTransform(ctm.inverse())
  const q = views[index].fraction(x, y)
  const snap = Math.round(q*4)/4
  change(param.min + (param.max-param.min)*(Math.abs(q-snap)<.012 ? snap : q))
}
function play() {
  if (!param || playing.value) return pause()
  const from = value.value >= param.max ? param.min : value.value
  const start = performance.now()
  playing.value = true
  function update(now: number) {
    if (!param || !playing.value) return
    value.value = Math.min(param.max, from + (param.max-param.min)*Math.max(0,now-start)/9600)
    if (value.value < param.max) animation = requestAnimationFrame(update)
    else pause()
  }
  animation = requestAnimationFrame(update)
}
function hidden() { if (document.hidden) pause() }
onMounted(() => {
  if (!param || !root.value) return
  visibility = new IntersectionObserver(entries => { if (!entries[0].isIntersecting) pause() })
  visibility.observe(root.value)
  document.addEventListener('visibilitychange', hidden)
})
onBeforeUnmount(() => {
  pause()
  visibility?.disconnect()
  document.removeEventListener('visibilitychange', hidden)
})
</script>

<style scoped>
.coach-scene { display:block; box-sizing:border-box; margin:18px 0; width:100%; max-width:860px; min-width:0;
  padding:16px 18px 14px; border:1px solid #dce5ef; border-radius:18px; color:#18293d; background:#fff;
  font-size:14px; line-height:1.45; font-variant-numeric:tabular-nums; }
.coach-scene figcaption, .readings, .controls, output, button { display:flex; align-items:center; gap:10px; }
.coach-scene figcaption, .readings { justify-content:space-between; }
.coach-scene figcaption strong { color:#172738; font-size:16px; font-weight:650; overflow-wrap:anywhere; }
.plots { display:flex; gap:10px; margin-top:14px; }
.scene-view { flex:1 1 0; min-width:0; display:block; width:100%; border-radius:12px; background:#f5f9fe; }
.scene-view:only-child { background:#f7faff; }
.interactive { cursor:crosshair; touch-action:none; user-select:none; }
.axis { fill:#56697f; font-size:14px; }
.axis line { stroke:#dde6f0; stroke-width:1; }
.axis .zero { stroke:#9eafc3; stroke-width:1.3; }
.label { fill:#164574; font-size:15px; font-weight:600; paint-order:stroke; stroke:white; stroke-width:4px; }
.ring,.segment,.curve,.reference,.guide { fill:none; stroke-linecap:round; stroke-linejoin:round; }
.ring { stroke:#78abe3; stroke-width:3px; }
.segment { stroke:#396f9f; stroke-width:2.4; }
.arrow { fill:#396f9f; }
.curve { stroke-width:3.5; }
.glow { fill:#ffbb56; opacity:.32; }
.dot { fill:#ee791b; stroke:white; stroke-width:2.3; }
.guide { stroke:#dc741e; stroke-width:1.6; stroke-dasharray:4 4; }
.reference { stroke:#16796c; stroke-width:2.1; stroke-dasharray:4 3; }
circle.reference { stroke-dasharray:none; fill:white; }
.readings { margin:13px 0 7px; flex-wrap:wrap; }
output { gap:6px 22px; flex-wrap:wrap; }
output span { color:#495f76; }
output b { font-size:16px; font-weight:620; color:#135eac; margin-left:4px; }
.variable,.edit-value { display:inline-flex; align-items:center; gap:4px; }
.variable input { box-sizing:border-box; width:9em; height:28px; border:1px solid #8ab4df; border-radius:6px; padding:2px 6px; color:#135eac; background:white; font:inherit; }
.variable .edit-value { width:auto; height:28px; border-radius:6px; padding-right:4px; font:inherit; }
.edit-value svg { width:14px; height:14px; }
button { cursor:pointer; border:0; background:transparent; justify-content:center; color:#46617b; flex-shrink:0; padding:0; height:32px; width:32px; border-radius:50%; }
button svg { width:18px; height:18px; }
button:focus-visible, input:focus-visible { outline:2px solid #1b67b5; outline-offset:3px; }
button:hover { background:#edf4fb; }
.play { background:#1569c9; color:white; }
.play:hover { background:#0e58ae; }
.pin { font-size:13px; width:auto; height:30px; background:#f3f6f9; color:#325d87; border-radius:8px; padding:0 9px; gap:5px; }
.pin[aria-pressed=true],.pinned { color:#087166; }
.pin[aria-pressed=true] { background:#e7f8f5; }
.controls input { flex:1; min-width:0; width:100%; height:24px; margin:0 4px;
  appearance:none; background:linear-gradient(to right,#3984d4 var(--amount),#dbe6f2 var(--amount)) center / 100% 5px no-repeat;
  accent-color:#176cca; cursor:pointer; }
.controls input::-webkit-slider-thumb { appearance:none; width:17px; height:17px; border:2px solid white; border-radius:50%; background:#166bca; box-shadow:0 0 0 1px #166bca; }
</style>
