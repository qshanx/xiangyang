<template>
  <article class="textbook-question">
    <header><strong>{{ question.sourceColumn }}<template v-if="question.originalNumber"> · {{ question.originalNumber }}</template></strong><small>原书 <button v-for="page in pages" :key="page" type="button" class="page" @click="emit('source-page', page)">第 {{ page }} 页</button></small></header>
    <details v-if="contextCards.length" class="context"><summary>阅读本题所用材料</summary><TextbookQuestion v-for="card in contextCards" :key="card.questionRef" :question="card" :figures="figures" :cards="cards" context-only @source-page="page => emit('source-page', page)" /></details>
    <div v-if="question.contextText" class="copy" v-html="renderTextbookOriginal(question.contextText)" />
    <div v-if="question.displayMode === 'original_text'" class="copy original-body" v-html="renderTextbookOriginal(question.originalText)" />
    <template v-else>
      <div v-if="question.stem" class="copy" v-html="renderTextbookOriginal(question.stem)" />
      <TextbookParts v-if="question.parts?.length" :parts="question.parts" />
      <div v-for="(option, i) in question.options || []" :key="i" class="copy" v-html="renderTextbookOriginal(typeof option === 'string' ? option : `${option.key || ''} ${option.text}`)" />
    </template>
    <figure v-for="figure in questionFigures" :key="figure.figureRef"><el-image :src="figure.imageDataUrl" :alt="figure.caption || figure.description" :preview-src-list="[figure.imageDataUrl]" preview-teleported fit="contain" /><figcaption>{{ figure.caption }}</figcaption></figure>
    <details v-if="!contextOnly && pointNames.length"><summary>对应知识点</summary><p>{{ pointNames.join('；') }}</p></details>
    <details v-if="!contextOnly && question.sourceSolution"><summary>查看教材原解</summary><div class="copy" v-html="renderTextbookOriginal(question.sourceSolution.text)" /><figure v-for="figure in solutionFigures" :key="figure.figureRef"><el-image :src="figure.imageDataUrl" :alt="figure.caption || figure.description" :preview-src-list="[figure.imageDataUrl]" preview-teleported /><figcaption>{{ figure.caption }}</figcaption></figure></details>
    <button v-if="!contextOnly" type="button" class="export" @click="download">导出本题 JSON</button>
  </article>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import { renderTextbookOriginal } from '@/utils/textbookOriginal'
import TextbookParts from './TextbookParts.vue'
const props = defineProps<{ question: any; figures: Map<string, any>; cards: Map<string, any>; points?: Map<string, any>; contextOnly?: boolean }>()
const emit = defineEmits<{ (event: 'source-page', pageNumber: number): void }>()
const pages = computed(() => [...new Set<number>((props.question.sourceSpans || []).map((s: any) => s.physicalPageNumber))])
const questionFigures = computed(() => (props.question.figureRefs || []).map((ref: string) => props.figures.get(ref)).filter(Boolean))
const solutionFigures = computed(() => (props.question.sourceSolution?.figureRefs || []).map((ref: string) => props.figures.get(ref)).filter(Boolean))
const contextCards = computed(() => (props.question.contextQuestionRefs || []).map((ref: string) => props.cards.get(ref)).filter(Boolean))
const pointNames = computed(() => (props.question.knowledgePointRefs || []).map((ref: string) => props.points?.get(ref)?.name).filter(Boolean))
function download() {
  const seen = new Set([props.question.questionRef]), queue = [...(props.question.contextQuestionRefs || [])], dependencies: any[] = []
  while (queue.length) {
    const ref = queue.shift()!
    if (seen.has(ref)) continue
    seen.add(ref)
    const card = props.cards.get(ref)
    if (!card) continue
    dependencies.push(card); queue.push(...(card.contextQuestionRefs || []))
  }
  const contextImages = dependencies.flatMap((card: any) => (card.figureRefs || []).map((ref: string) => props.figures.get(ref)).filter(Boolean))
  const images = [...new Map([...questionFigures.value, ...solutionFigures.value, ...contextImages].map(f => [f.figureRef, f])).values()]
  const contexts = dependencies.map(({ sourceSolution, ...card }: any) => card)
  const url = URL.createObjectURL(new Blob([JSON.stringify({ schemaVersion: 'xiangyang.textbook-question-card/export-v3', question: props.question, figures: images, contextCards: contexts }, null, 2)], { type: 'application/json' }))
  const a = document.createElement('a'); a.href = url; a.download = `${props.question.questionRef.replace(/[^a-zA-Z0-9_-]/g, '-')}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000)
}
</script>
<style scoped>
.page{border:0;background:none;color:var(--color-primary,#2563eb);font:inherit;padding:2px 4px;cursor:pointer;min-height:32px}
</style>
<style scoped>
.textbook-question{padding:24px 0;border-bottom:1px solid var(--color-border,#e5e7eb);min-width:0}header{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:12px}small,figcaption{color:var(--color-text-secondary,#64748b);font-size:13px}.copy{white-space:pre-wrap;line-height:1.9;overflow-wrap:anywhere;min-width:0}.copy :deep(p){margin:.5em 0}.copy :deep(.katex-display){overflow-x:auto;overflow-y:hidden;max-width:100%}.parts{padding-left:24px}.parts li{padding:4px 0}figure{margin:20px 0;text-align:center}figure :deep(.el-image){max-width:100%;max-height:420px}figure :deep(img){max-height:420px;object-fit:contain}details{margin:14px 0;padding:10px 12px;background:var(--color-bg-page,#f8fafc);border-radius:8px}summary{cursor:pointer;font-size:14px;min-height:24px}.export{border:0;background:none;color:var(--color-primary,#2563eb);padding:10px 0;cursor:pointer;font:inherit;font-size:13px}button:focus-visible,summary:focus-visible{outline:2px solid var(--color-focus-ring,#60a5fa)}
</style>
