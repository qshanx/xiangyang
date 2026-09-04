<!-- PROTOTYPE ONLY — 学习教练提示词匹配预览，不连接真实数据。 -->
<template>
  <aside class="panel preview-panel">
    <p class="step">匹配预览</p>
    <h2>学生进入后会命中什么？</h2>
    <div class="student-context"><span>模拟学生路径</span><b>数学 → 八年级 → 鲁教版五四制 → 因式分解</b></div>
    <div class="match-flow">
      <div><i>1</i><span>教材专属</span><b :class="{ hit: isTextbook }">{{ isTextbook ? '命中' : '未命中' }}</b></div>
      <div><i>2</i><span>学科默认</span><b :class="{ hit: !isTextbook }">{{ !isTextbook ? '命中' : '备用' }}</b></div>
      <div><i>3</i><span>平台默认</span><b>兜底</b></div>
    </div>
    <div class="match-result"><span>本次将使用</span><b>{{ matchedRule }}</b><small>这是确定性匹配预览，不调用模型。</small></div>
  </aside>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  scopeType: 'subject' | 'textbook'
  subject: string
  textbook: { label: string }
}>()

const isTextbook = computed(() => props.scopeType === 'textbook')
const matchedRule = computed(() => isTextbook.value
  ? `${props.textbook.label}（教材专属）`
  : `${props.subject}（学科默认）`)
</script>

<style scoped>
.panel { background: #fff; border: 1px solid #deead3; border-radius: 13px; box-shadow: 0 7px 20px rgba(61, 93, 38, .05); }
.preview-panel { padding: 28px; align-self: start; }.step { color: #7b9d3d; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; font-size: 11px; margin: 0 0 8px; }.preview-panel h2 { color: #29432c; font-size: 19px; margin: 0 0 22px; }.student-context { display: grid; gap: 7px; padding: 13px; border-radius: 9px; background: #f7faf4; border: 1px solid #e1ebd7; font-size: 13px; }.student-context span, .match-result span { color: #778b74; font-size: 12px; }.match-flow { margin: 20px 0; }.match-flow > div { display: grid; grid-template-columns: 25px 1fr auto; align-items: center; gap: 8px; padding: 11px 0; border-bottom: 1px solid #edf1e9; font-size: 13px; }.match-flow i { font-style: normal; display: grid; place-items: center; background: #e9eee4; color: #70836d; width: 22px; height: 22px; border-radius: 50%; font-size: 11px; }.match-flow b { color: #899a86; font-size: 12px; }.match-flow b.hit { color: #5c9000; }.match-result { border-left: 3px solid #75ab16; padding: 11px 0 11px 12px; display: grid; gap: 5px; }.match-result small { color: #8a9a86; font-size: 11px; }
</style>
