<template>
  <div class="sample" :class="variant">
    <article v-if="scene === 'measures'">
      <p v-if="reference">两组平均值相差 <strong>1.95</strong>，甲组更高。</p>
      <p v-else-if="proposal">甲组的平均值比乙组高 <strong>1.95</strong>。</p>
      <SampleTable kind="measures" :reference="reference" />
      <p v-if="reference">甲组平均值为 12.45，乙组为 10.50。两者相减得到 <strong>12.45 − 10.50 = 1.95</strong>。</p>
      <details v-if="proposal">
        <summary>查看计算过程</summary>
        <p>甲组平均值 = (12.30 + 12.45 + 12.60) ÷ 3 = <strong>12.45</strong></p>
        <p>乙组平均值 = (10.20 + 10.50 + 10.80) ÷ 3 = <strong>10.50</strong></p>
        <p>两组相差 12.45 − 10.50 = <strong>1.95</strong></p>
      </details>
    </article>

    <article v-else-if="scene === 'concepts'">
      <div v-if="reference" v-html="renderRichMarkdown(conceptReference)" />
      <template v-else>
        <p v-if="proposal">面积看<strong>整个面</strong>有多大，周长看<strong>绕一圈</strong>有多长。</p>
        <template v-else>
          <h3>面积和周长</h3>
          <h4>两个不同的问题</h4>
          <p><strong>面积</strong>描述覆盖的大小，<strong>周长</strong>描述边界的总长度。</p>
        </template>
        <div class="pair">
          <section v-for="item in concepts" :key="item.name">
            <h4>{{ item.name }}</h4>
            <template v-if="proposal">
              <p>{{ item.example }}</p>
              <svg viewBox="0 0 184 114" role="img" :aria-label="item.label">
                <template v-if="item.name === '面积'">
                  <defs>
                    <pattern id="diagonal" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(37)">
                      <rect width="9" height="9" fill="var(--color-secondary-bg)" />
                      <path d="M1 0V9" stroke="var(--color-secondary)" stroke-width="2" opacity=".55" />
                    </pattern>
                  </defs>
                  <rect x="30" y="29" width="121" height="69" stroke="var(--accent)" stroke-width="1.7" fill="url(#diagonal)" />
                </template>
                <g v-else fill="var(--color-warning)">
                  <rect x="30" y="29" width="121" height="69" stroke="var(--color-warning)" stroke-width="4" fill="none" />
                  <path d="m85 22 11 7-11 7zM96 91l-11 7 11 7z" />
                </g>
                <g text-anchor="middle" font-style="italic" font-size="19" font-family="Georgia, serif" fill="currentColor">
                  <text x="90" y="20">a</text><text x="167" y="70">b</text>
                </g>
              </svg>
              <div class="equation" v-html="renderRichInline(item.formula)" />
              <p class="note">{{ item.unit }}</p>
            </template>
            <div v-else v-html="renderRichMarkdown(item.original)" />
          </section>
        </div>
        <template v-if="proposal">
          <p class="note" v-html="renderRichInline('图中 $a$ 和 $b$ 分别是桌面的长和宽，单位为米。')" />
          <details>
            <summary>换成具体数字看看</summary>
            <p>如果桌面长 4 米、宽 3 米，铺满桌面需要 <strong>4 × 3 = 12 平方米</strong>的桌布。</p>
            <p>沿四边围一圈，需要 <strong>2 × (4 + 3) = 14 米</strong>的包边条。</p>
          </details>
        </template>
      </template>
    </article>

    <article v-else-if="scene === 'hint'">
      <p v-if="reference">先看<strong>单位</strong>。如果一个面积用平方米表示，另一个用平方厘米表示，能直接比较数字吗？</p>
      <template v-else-if="proposal">
        <p>先圈出两个数后面的<strong>面积单位</strong>，别急着比数字。</p>
        <p>题目要求用哪个单位？想想看，哪一个量需要先换算？</p>
        <details>
          <summary>再看一步提示</summary>
          <p>把两个面积换成<strong>同一个单位</strong>，再比较数值大小。</p>
        </details>
      </template>
      <div v-else v-html="renderRichMarkdown('1. **统一单位**\n   - 先看题目要求\n   - 再换算\n2. **比较**两个结果')" />
    </article>

    <article v-else-if="scene === 'formula'">
      <template v-if="reference">
        <p>先算每个图形的面积，再相加。</p>
        <div v-html="renderRichMarkdown('### 单个图形\n\n- 正方形的边长是 $a$，面积是 $a^2$。\n- 长方形的长和宽分别是 $a$ 和 $b$，面积是 $ab$。')" />
      </template>
      <template v-else>
        <p v-if="proposal">正方形用<strong>边长的平方</strong>，长方形用<strong>长乘宽</strong>。边长以米计。</p>
        <SampleTable kind="formula" :reference="false" />
      </template>
      <template v-if="variant !== 'layout'">
        <h3>六块长方形拼在一起</h3>
        <p>如果六块长方形没有重叠，就把每一块的面积相加。</p>
      </template>
      <div class="sum">
        <span v-html="renderRichInline('$S = a_1 b_1 + a_2 b_2 + a_3 b_3$')" />
        <span v-html="renderRichInline('$+ a_4 b_4 + a_5 b_5 + a_6 b_6$')" />
      </div>
      <p v-if="proposal" class="note" v-html="renderRichInline('下标表示第几块。例如，$a_2 b_2$ 是第二块长方形的面积。')" />
      <p v-if="reference" class="note">边长用米表示，面积就用平方米表示。</p>
    </article>

    <article v-else-if="scene === 'words'">
      <p v-if="reference">这六个词里，<strong>measure</strong> 在这里用作动词，其余五个词用作名词。</p>
      <SampleTable kind="words" :reference="reference" />
      <p v-if="reference">其中，v. 表示动词，n. 表示名词。</p>
      <p v-if="proposal">容易混淆的一对是 <strong>length</strong>（长度）和 <strong>width</strong>（宽度）。</p>
    </article>

    <article v-else-if="scene === 'metrics'">
      <div v-if="reference" v-html="renderRichMarkdown(progressReference)" />
      <template v-else>
        <template v-if="proposal">
          <p>建议先完成<strong>剩下的 2 道订正</strong>，重点复查解题步骤。</p>
          <p class="note">根据你提供的本周自测记录</p>
        </template>
        <h4 v-else>用户提供 · 本周自测</h4>
        <div v-for="item in metrics" :key="item.name" class="metric">
          <div><b>{{ item.name }}</b> {{ item.note }} <small>{{ item.status }}</small></div>
          <span>{{ item.count }} / {{ item.total }} 道　<b>{{ item.count / item.total * 100 }}%</b></span>
          <meter :aria-label="item.name" :value="item.count" :max="item.total" />
        </div>
        <div class="metric reading">
          <div><b>阅读</b> 正常</div>
          <span><strong>20</strong> 分钟</span>
        </div>
      </template>
    </article>

    <article v-else-if="scene === 'trend'">
      <p v-if="variant !== 'layout'">有记录的月份里，<strong>5 月最多，读了 40 篇</strong>，比 4 月多 20 篇。</p>
      <table v-if="reference" aria-label="阅读量">
        <thead><tr><th>2026 年</th><th>阅读量（篇）</th></tr></thead>
        <tbody>
          <tr v-for="(value, i) in counts" :key="i"><td>{{ i + 1 }} 月</td><td>{{ value ?? '无记录' }}</td></tr>
        </tbody>
      </table>
      <figure v-else>
        <figcaption>{{ proposal ? '2026 年每月阅读量' : '示例数据 · 每月阅读趋势' }} <small>单位 · 篇</small></figcaption>
        <svg viewBox="0 0 450 190" role="img" aria-label="2026 年阅读量，1 月 10 篇，2 月 25 篇，3 月无记录，4 月 20 篇，5 月 40 篇">
          <g v-for="tick in [0, 10, 20, 30, 40]" :key="tick">
            <path :d="'M30 ' + chartY(tick) + 'H435'" stroke="var(--line)" />
            <text x="22" :y="chartY(tick) + 4" text-anchor="end">{{ tick }}</text>
          </g>
          <g v-for="(value, i) in counts" :key="i" :transform="'translate(' + (37 + 97 * i) + ' 0)'">
            <text y="183">{{ i + 1 }} 月</text>
            <template v-if="value !== null">
              <line v-if="counts[i + 1] != null" :y1="chartY(value)" x2="97" :y2="chartY(counts[i + 1]!)"
                stroke="var(--color-secondary)" stroke-width="2.5" />
              <circle :cy="chartY(value)" r="4.2" fill="var(--accent)" />
              <text :y="chartY(value) - 10" class="value">{{ value }}</text>
            </template>
            <template v-else>
              <rect x="-31" y="13" width="62" height="142" rx="5" fill="var(--soft)" />
              <text y="91">未记录</text>
            </template>
          </g>
        </svg>
        <div v-if="!proposal" class="records">
          <template v-for="(count, i) in counts" :key="i">
            <span v-if="count !== null">2026–0{{ i + 1 }}　{{ count }} 篇</span>
          </template>
        </div>
      </figure>
      <p v-if="variant !== 'layout'" class="note">3 月没有记录，无法判断 2 月到 4 月之间的变化过程。</p>
    </article>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import 'katex/dist/katex.min.css'
import { renderRichInline, renderRichMarkdown } from '@/utils/richMarkdown'
import type { Scene } from './scenarios'
import SampleTable from './SampleTable.vue'

const props = defineProps<{ scene: Scene; variant: 'reference' | 'layout' | 'proposal' }>()
const proposal = computed(() => props.variant === 'proposal')
const reference = computed(() => props.variant === 'reference')
const concepts = [
  {
    name: '面积', example: '铺满桌面要多大的布？', label: '阴影覆盖长方形的整个面',
    formula: '$S = ab$', unit: '平方米（m²）',
    original: '铺满桌面，需要多少张纸？\n\n- 用平方米表示。\n- 长方形面积为 $ab$。',
  },
  {
    name: '周长', example: '围住桌面要多长的线？', label: '线条沿长方形的四边绕一圈',
    formula: '$C = 2(a+b)$', unit: '米（m）',
    original: '围住桌面，需要多长的线？\n\n- 用米表示。\n- 周长为 $2(a+b)$。',
  },
]
const conceptReference = [
  '**面积看里面有多大，周长看一圈有多长。**', '',
  '想象一张长为 $a$ 米、宽为 $b$ 米的长方形桌子。', '',
  '| 比较项 | 面积 | 周长 |', '| --- | --- | --- |',
  '| 生活例子 | 铺桌布 | 贴包边条 |', '| 计算方法 | $ab$ | $2(a+b)$ |', '| 单位 | 平方米（m²）| 米（m）|',
].join('\n')
const metrics = [
  { name: '练习', note: '基础题', status: '达标', count: 8, total: 10 },
  { name: '订正', note: '复查步骤', status: '注意', count: 2, total: 4 },
]
const progressReference = [
  '可以先处理**还没完成的 2 道订正**。', '',
  '| 项目 | 本周记录 | 说明 |', '| --- | --- | --- |', '| 基础练习 | 8 / 10 道（80%）| 达标 |',
  '| 订正 | 2 / 4 道（50%）| 注意复查步骤 |', '| 阅读 | 20 分钟 | 正常 |', '',
  '订正时，先找出从哪一步开始出错，再试着独立做一遍。',
].join('\n')
const counts = [10, 25, null, 20, 40]
const chartY = (value: number) => 155 - value * 3.25
</script>

<style scoped>
.sample { container-type: inline-size; }
article { max-width: 748px; margin-inline: auto; line-height: 1.8; font-size: 16px; overflow-wrap: anywhere; }
article > * + *, article :deep(p + p), article :deep(p + table) { margin-top: 16px; }
article :deep(strong), article b { font-weight: 650; color: var(--ink); }
.proposal article > p:first-child { font-size: 17px; }
article :deep(h3) { font-size: 18px; margin-bottom: 6px; }
h4 { font-size: 17px; }
article :deep(h3 + p), article :deep(h4 + p), .note { margin-top: 5px; }
article :deep(ol) { list-style: decimal; padding-left: 1.5em; }
article :deep(ul) { list-style: disc; padding-left: 1.45em; margin-top: 5px; }
article :deep(li + li) { margin-top: 6px; }
article :deep(ol > li + li) { margin-top: 15px; }
.reference :deep(table:not(.sample-table table)) { width: 100%; font-size: 15px; border-collapse: collapse; }
.reference :deep(tr > *) { padding-block: 10px; border-bottom: 1px solid var(--line); text-align: left; }
.sample :deep(summary) { color: var(--accent); cursor: pointer; font-weight: 550; font-size: 14px; }
details p { margin-top: 9px; font-size: 15px; font-variant-numeric: tabular-nums; }
.note, .metric > div, small { font-size: 14px; color: var(--muted); }
.pair { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
.pair section { padding: 15px 17px; border-radius: 13px; border: 1px solid var(--line); font-size: 15px; }
.pair svg { width: 100%; max-width: 192px; height: 114px; margin: 4px auto; }
.equation, .pair .note { text-align: center; }
.equation, .sum { font-size: 17px; }
.sum {
  display: flex; flex-wrap: wrap; justify-content: center; gap: 0 6px;
  padding: 16px 6px; border-radius: 11px; background: var(--soft);
}
.metric, .records { display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 5px 12px; }
.metric { font-size: 15px; font-variant-numeric: tabular-nums; }
.metric b { margin-right: 6px; font-size: 16px; }
.metric small { margin-left: 5px; color: var(--color-success); }
.metric meter { width: 100%; height: 8px; appearance: none; border: none; border-radius: 8px; background: var(--soft); }
.metric meter::-webkit-meter-bar { border: none; background: var(--soft); height: 8px; }
.metric meter::-webkit-meter-optimum-value { background: var(--meter-color, var(--color-success)); border-radius: 8px; }
.metric + .metric { --meter-color: var(--color-warning); }
.metric + .metric small { color: var(--color-warning); }
.reading { padding-top: 14px; border-top: 1px solid var(--line); }
figcaption { margin-bottom: 8px; font-weight: 600; }
figcaption small { margin-left: 8px; font-weight: 400; }
figure svg { width: 100%; max-width: 640px; margin: auto; font-size: 13px; fill: var(--muted); }
figure text:not([text-anchor]) { text-anchor: middle; }
figure .value { font-weight: 650; fill: var(--accent); font-size: 15px; }
.records { font-size: 14px; margin-top: 8px; }
@container (max-width: 445px) {
  .pair { grid-template-columns: 1fr; }
  .proposal .pair section { display: grid; grid-template-columns: 1fr 32%; gap: 3px 7px; font-size: 14px; }
  .pair svg { grid-column: 2; grid-row: 1 / 5; align-self: center; height: auto; }
  .equation, .pair .note { text-align: left; }
  .sum { flex-direction: column; align-items: center; font-size: 16px; }
  .sum span + span { margin-left: 1.3em; }
  .metric { font-size: 14px; }
  figure svg { font-size: 16px; }
  figure .value { font-size: 18px; }
}
</style>
