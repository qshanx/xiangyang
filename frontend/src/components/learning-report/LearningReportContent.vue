<template>
  <article class="learning-report-content">
    <h1>{{ content.title }}</h1>
    <p class="scope">{{ content.learnerName }} · {{ content.scope.subjects.join('、') || '本次对话涉及学科' }}<br>学习范围：{{ scopeLabel }}</p>
    <section v-for="(section, index) in content.sections" :id="`report-section-${index}`" :key="section.id" class="report-section" tabindex="-1">
      <h2>{{ section.title }}</h2>
      <section v-for="item in section.items" :key="item.id" class="report-item">
        <h3 v-if="item.title.trim() !== section.title.trim()">{{ item.title }}</h3><p class="basis">{{ basisLabels[item.basis] }}</p>
        <template v-for="(block, bi) in item.blocks" :key="bi">
          <p v-if="block.kind === 'paragraph'"><ReportInline :content="block.content" /></p>
          <div v-else-if="block.kind === 'table'" class="table-scroll" tabindex="0" aria-label="报告表格，可横向滚动"><table><thead><tr><th v-for="(header, hi) in block.headers" :key="hi">{{ header }}</th></tr></thead><tbody><tr v-for="(row, ri) in block.rows" :key="ri"><td v-for="(cell, ci) in row" :key="ci"><ReportInline :content="cell" /></td></tr></tbody></table></div>
          <figure v-else-if="block.kind === 'image'"><img v-if="imageUrls[block.assetId]" :src="imageUrls[block.assetId]" :alt="block.alt"><p v-else class="image-fallback">{{ block.alt }}（图片暂不可用）</p><figcaption>{{ block.alt }}</figcaption></figure>
        </template>
      </section>
    </section>
    <aside v-if="content.limitations.length"><h2>资料说明</h2><ul><li v-for="note in content.limitations" :key="note">{{ note }}</li></ul></aside>
  </article>
</template>
<script setup lang="ts">
import { computed, defineComponent, h, type PropType } from 'vue'
import katex from 'katex'
import 'katex/dist/katex.min.css'
import type { ReportContent, Inline } from '@/modules/learning-report'
const props = defineProps<{ content: ReportContent; imageUrls: Record<string, string> }>()
const basisLabels = { observed: '学习记录', inferred: 'AI 归纳', suggested: '建议练习与安排' }
const date = (v: string) => new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(v))
const scopeLabel = computed(() => props.content.scope.from || props.content.scope.to
  ? `${props.content.scope.from ? date(props.content.scope.from) : '对话开始'} 至 ${props.content.scope.to ? date(props.content.scope.to) : '生成请求前'}` : '本次对话截至生成请求的相关学习内容')
const ReportInline = defineComponent({ props: { content: { type: Array as PropType<Inline[]>, required: true } }, setup: p => () => h('span', p.content.map(item => {
  if (item.kind === 'text') return item.text
  try { return h('span', { class: 'report-math', innerHTML: katex.renderToString(item.latex, { trust: false, strict: 'error', throwOnError: true, maxExpand: 500, maxSize: 20 }) }) }
  catch { return h('span', { class: 'formula-fallback' }, item.latex) }
})) })
</script>
<style scoped>
.learning-report-content { min-width: 0; line-height: 1.85; overflow-wrap: anywhere; }
h1 { font-size: 28px; line-height: 1.4; margin: 20px 0 12px; } h2 { font-size: 22px; margin: 0 0 16px; } h3 { font-size: 18px; margin: 0; }
.scope, .basis, figcaption { color: var(--color-text-secondary); font-size: 14px; } .basis { margin: 4px 0; }
.report-section { scroll-margin-top: 20px; padding: 28px 0; border-top: 1px solid var(--color-border); } .report-item + .report-item { margin-top: 24px; }
.table-scroll { max-width: 100%; overflow-x: auto; margin: 16px 0; } table { border-collapse: collapse; min-width: 100%; } th, td { border: 1px solid var(--color-border); padding: 10px 14px; min-width: 120px; text-align: left; } th { background: var(--color-bg-secondary); }
figure { margin: 16px 0; } img { max-width: 100%; height: auto; } p { white-space: pre-wrap; }
:deep(.report-math) { display: inline-block; max-width: 100%; overflow-x: auto; vertical-align: middle; }
@media(max-width: 600px) { h1 { font-size: 23px; } h2 { font-size: 20px; } .report-section { padding: 22px 0; } th, td { padding: 8px; } }
</style>
