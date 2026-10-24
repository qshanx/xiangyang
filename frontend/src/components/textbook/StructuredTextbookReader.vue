<template>
  <div class="structured-reader">
    <aside aria-label="教材目录"><h2>教材目录</h2><details v-for="chapter in textbook.chapters" :key="chapter.chapterRef" open><summary>{{ chapter.title }}</summary><button v-for="lesson in chapter.lessons" :key="lesson.lessonRef" type="button" :class="{ active: selected === lesson.lessonRef }" @click="selectLesson(lesson.lessonRef)">{{ lesson.sectionCode }} {{ lesson.title }}</button></details></aside>
    <main ref="readingRoot">
      <header><p class="eyebrow">教材学习册</p><h1>{{ currentLesson?.title }}</h1><p>依据教材整理知识点，配套阅读思考、例题和练习。</p></header>
      <nav aria-label="本节栏目"><button v-for="tab in tabs" :key="tab.role" type="button" :class="{ active: role === tab.role }" :aria-pressed="role === tab.role" @click="role = tab.role">{{ tab.title }} <small>{{ nodesFor(tab.role).length }}</small></button></nav>
      <section v-if="role === 'knowledge'" aria-label="知识点">
        <article v-for="point in visiblePoints" :key="point.knowledgePointRef" class="knowledge">
          <p class="eyebrow">AI 整理 · 知识点</p><h2>{{ point.name }}</h2><p class="goal">{{ point.aiExplanation.learningGoal }}</p>
          <div class="copy" v-html="renderRichMarkdown(point.aiExplanation.article)" />
          <section v-for="(section, i) in extraSections(point)" :key="i"><h3>{{ section.title }}</h3><div class="copy" v-html="renderRichMarkdown(section.body)" /></section>
          <figure v-for="figure in pointFigures(point)" :key="figure.figureRef"><el-image :src="figure.imageDataUrl" :alt="figure.caption || figure.description" :preview-src-list="[figure.imageDataUrl]" preview-teleported fit="contain" /><figcaption>{{ figure.caption }}</figcaption></figure>
          <details><summary>对照教材定义与原页</summary><div class="copy original-copy" v-html="renderTextbookOriginal(point.textbookDefinition)" /><details v-for="page in sourcePages(point)" :key="page.pageNumber"><summary>原书第 {{ page.pageNumber }} 页</summary><button type="button" @click="emit('source-page', page.pageNumber)">打开原书 PDF 第 {{ page.pageNumber }} 页</button><pre>{{ page.content }}</pre></details></details>
        </article>
      </section>
      <section v-else :aria-label="tabs.find(t => t.role === role)?.title"><TextbookQuestion v-for="card in visibleCards" :key="card.questionRef" :question="card" :figures="figures" :cards="cards" :points="points" @source-page="page => emit('source-page', page)" /></section>
      <p v-if="!nodesFor(role).length" class="empty">本节没有这一栏目，请选择其他栏目。</p>
      <footer>AI 整理和题目对应关系仍待人工复核；题卡保留教材原文，暂不自动评分。</footer>
    </main>
  </div>
</template>
<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { renderRichMarkdown } from '@/utils/richMarkdown'
import { renderTextbookOriginal } from '@/utils/textbookOriginal'
import TextbookQuestion from './TextbookQuestion.vue'
const props = defineProps<{ textbook: any; contents: any[] }>()
const emit = defineEmits<{ (event: 'source-page', pageNumber: number): void }>()
const selected = ref(''), role = ref('knowledge')
const readingRoot = ref<HTMLElement | null>(null)
const tabs = [{ role: 'knowledge', title: '知识点' }, { role: 'thinking_exchange', title: '思考与交流' }, { role: 'worked_example', title: '例题与原解' }, { role: 'practice', title: '练习与复习' }]
const lessons = computed(() => props.textbook.chapters.flatMap((c: any) => c.lessons))
const currentLesson = computed(() => lessons.value.find((l: any) => l.lessonRef === selected.value))
const points = computed(() => new Map<string, any>(props.contents.filter(c => c.metadata?.structuredKind === 'knowledge_point').map(c => [c.metadata.knowledgePoint.knowledgePointRef, c.metadata.knowledgePoint])))
const cards = computed(() => new Map<string, any>(props.contents.filter(c => c.metadata?.structuredKind === 'question_card').map(c => [c.metadata.questionCard.questionRef, c.metadata.questionCard])))
const figures = computed(() => new Map<string, any>(props.textbook.figures.map((f: any) => [f.figureRef, f])))
function nodesFor(value: string): any[] { return props.contents.find(c => c.metadata?.lessonRef === selected.value && c.metadata?.lessonModule?.role === value)?.metadata.lessonModule.nodes || [] }
const visiblePoints = computed(() => nodesFor('knowledge').map(n => points.value.get(n.entityRef)).filter(Boolean))
const visibleCards = computed(() => nodesFor(role.value).map(n => cards.value.get(n.entityRef)).filter(Boolean))
function selectLesson(ref: string) {
  selected.value = ref; role.value = tabs.find(t => nodesFor(t.role).length)?.role || 'knowledge'
  nextTick(() => readingRoot.value?.scrollIntoView({ block: 'start' }))
}
watch(() => props.textbook, () => { selectLesson(lessons.value[0]?.lessonRef || '') }, { immediate: true })
const compact = (value: string) => value.replace(/\s+/gu, '')
function extraSections(point: any) { return (point.aiExplanation.sections || []).filter((s: any) => !compact(point.aiExplanation.article).includes(compact(s.body))) }
function pointFigures(point: any) { return point.figureRefs.map((ref: string) => figures.value.get(ref)).filter(Boolean) }
function sourcePages(point: any) {
  const numbers = new Set(point.definitionSourceSpans.map((s: any) => s.physicalPageNumber))
  const pages = new Map<number, { pageNumber: number; content: string }>()
  for (const row of props.contents) {
    if (['PAGE', 'TEXTBOOK_SOURCE_PAGE'].includes(row.contentType) && row.metadata?.sourceOnly === true && numbers.has(row.pageNumber)) {
      pages.set(row.pageNumber, { pageNumber: row.pageNumber, content: (pages.get(row.pageNumber)?.content || '') + row.content })
    }
  }
  return [...pages.values()]
}
</script>
<style scoped>
.structured-reader{display:grid;grid-template-columns:220px minmax(0,1fr);background:var(--color-bg-card,#fff);color:var(--color-text-primary,#24364b);min-width:0}aside{border-right:1px solid var(--color-border,#e5e7eb);padding:18px;max-height:70vh;overflow:auto}aside h2{font-size:16px;margin:0 0 20px}aside details{margin-bottom:16px}summary{cursor:pointer;line-height:1.7}aside summary{font-size:14px;font-weight:600;margin-bottom:8px}aside button{display:block;text-align:left;width:100%;padding:9px 10px;font-size:13px;border-radius:6px}button{font:inherit;background:none;border:0;color:inherit;cursor:pointer;line-height:1.6}button.active{background:var(--color-secondary-bg,#eef4fb);color:var(--color-secondary-dark,#25589b);font-weight:600}main{padding:30px clamp(16px,4vw,48px);min-width:0}header{margin-bottom:24px}h1{font-size:28px;margin:6px 0 12px}header>p:last-child,footer{color:var(--color-text-secondary,#64748b);font-size:13px}.eyebrow{color:var(--color-secondary-dark,#2563eb);font-size:12px;letter-spacing:.05em}nav{display:flex;gap:4px;border-bottom:1px solid var(--color-border,#e5e7eb);overflow-x:auto;margin-bottom:24px}nav button{padding:10px 12px;white-space:nowrap;font-size:14px;border-radius:6px 6px 0 0}small{opacity:.65;font-size:12px}.knowledge{padding:8px 0 28px;border-bottom:1px solid var(--color-border,#e5e7eb);margin-bottom:24px}.knowledge h2{font-size:23px;margin:8px 0 16px}.knowledge h3{font-size:18px;margin-top:24px}.goal{padding:12px 16px;background:var(--color-secondary-bg,#eef4fb);border-left:3px solid var(--color-secondary,#5b89b6);line-height:1.8}.original-copy{white-space:pre-wrap}.copy{font-size:16px;line-height:1.95;overflow-wrap:anywhere;min-width:0}.copy :deep(.katex-display){max-width:100%;overflow-x:auto;overflow-y:hidden}figure{margin:24px 0;text-align:center}figure :deep(.el-image){max-width:100%;max-height:380px}figure :deep(img){max-height:380px;object-fit:contain}figcaption{color:var(--color-text-secondary,#64748b);font-size:13px}article>details{padding:12px 16px;background:var(--color-bg-page,#f8fafc);border-radius:8px;margin-top:24px}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;font-size:13px;line-height:1.8}.empty{color:var(--color-text-secondary,#64748b);padding:30px 0}footer{padding-top:20px;line-height:1.8}button:focus-visible,summary:focus-visible{outline:2px solid var(--color-focus-ring,#60a5fa)}@media(max-width:760px){.structured-reader{grid-template-columns:minmax(0,1fr)}aside{border-right:0;border-bottom:1px solid var(--color-border,#e5e7eb);max-height:200px}main{padding:20px 12px}h1{font-size:24px}.copy{font-size:15px}nav button{padding:10px 8px}}
</style>
