<template>
  <section class="mobile-solve" aria-label="手机拍题解题">
    <div ref="paper" class="original" aria-label="原卷与题框">
      <div v-if="image" class="sheet">
        <img :src="image" :width="page.width" :height="page.height" alt="本页原卷" @load="alignFrame" />
        <button v-for="frame in frames" :key="frame.key" class="frame" type="button"
          :style="frame.style" :aria-label="`原卷第 ${number(frame.id)} 题`" :aria-pressed="frame.id === candidate?.id"
          :disabled="busy" @click="$emit('question', frame.id)">
          <span v-if="frame.id === candidate?.id">{{ number(frame.id) }}</span>
        </button>
      </div>
      <p v-else role="status">{{ imageFailed ? '原图暂时无法加载。' : '正在加载原图…' }}
        <button v-if="imageFailed" type="button" @click="$emit('image-retry')">重试原图</button>
      </p>
    </div>
    <section class="results" aria-label="本页解题结果">
      <nav v-if="batch.pages.length > 1" class="pages" aria-label="切换页码">
        <button v-for="(item, index) in batch.pages" :key="item.id" type="button" :disabled="busy"
          :aria-pressed="page.id === item.id" @click="$emit('page', item.id)">第 {{ index + 1 }} 页</button>
      </nav>
      <nav v-if="questions.length" ref="numbers" class="numbers" aria-label="切换题目">
        <button v-for="item in questions" :key="item.id" type="button" :disabled="busy"
          :aria-label="`第 ${number(item.id)} 题`" :aria-pressed="item.id === candidate?.id" @click="$emit('question', item.id)">{{ number(item.id) }}</button>
      </nav>
      <div ref="copy" class="copy">
        <template v-if="candidate">
          <p class="label">第 {{ number(candidate.id) }} 题<span v-if="candidate.card?.subject"> · {{ candidate.card.subject }}</span></p>
          <div v-if="candidate.card?.title" class="stem" v-html="renderRichMarkdown(candidate.card.title)" />
          <div v-for="option in candidate.card?.options" :key="option.label" class="option">
            <strong>{{ option.label }}.</strong><span v-html="renderRichMarkdown(option.content)" />
          </div>
          <template v-if="answer">
            <h2>答案</h2><div v-html="renderRichMarkdown(answer.answer)" />
            <h2>解析</h2><div v-html="renderRichMarkdown(answer.explanation)" />
          </template>
          <p v-else-if="busy" role="status">{{ status || '正在解答本题…' }}</p>
          <template v-else>
            <p>{{ candidate.error || (candidate.recognitionEvidence?.complete === false ? '题面不完整，请核对题框或补拍。' : '本题的解答暂未完成。') }}</p>
            <button type="button" @click="$emit('retry')">重试本题</button>
          </template>
        </template>
        <template v-else>
          <p role="status">{{ busy ? status || '正在定位题目…' : '本页还没有识别到题目。' }}</p>
          <button v-if="!busy && batch.status === 'draft'" type="button" @click="$emit('retry')">重试定位</button>
        </template>
        <button v-if="batch.status === 'draft'" class="edit" type="button" :disabled="busy" @click="$emit('edit')">核对题面和题框</button>
      </div>
      <footer>
        <button type="button" :disabled="busy || batch.status !== 'draft' || batch.pages.length >= 3" @click="$emit('capture')">再拍一页</button>
        <button type="button" :disabled="busy || !canSave || !!candidate?.wrongQuestionId || batch.status !== 'draft'" @click="$emit('save')">{{ candidate?.wrongQuestionId ? '已加入' : '加错题本' }}</button>
        <button class="primary" type="button" :disabled="busy || !canAsk" @click="$emit('ask')">追问本题</button>
      </footer>
    </section>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { photoCandidateOnPage, type BatchView, type CandidateView } from '@/modules/photo-study'
import { renderRichMarkdown } from '@/utils/richMarkdown'

const props = defineProps<{
  batch: BatchView; page: BatchView['pages'][number]; image?: string; imageFailed: boolean
  candidate?: CandidateView | null; answer?: { answer: string; explanation: string }; busy: boolean
  status: string; canSave: boolean; canAsk: boolean
}>()
defineEmits<{
  page: [id: string]; question: [id: string]; capture: []; retry: []; 'image-retry': []; edit: []; save: []; ask: []
}>()
const paper = ref<HTMLElement>(), copy = ref<HTMLElement>(), numbers = ref<HTMLElement>()
const questions = computed(() => props.batch.candidates.filter(item => photoCandidateOnPage(item, props.page.id)))
const number = (id: string) => props.batch.candidates.findIndex(item => item.id === id) + 1
const frames = computed(() => questions.value.flatMap(item => item.regions.flatMap(({ pageId, role, rect }, index) => {
  if (pageId !== props.page.id || role === 'answer' || role === 'material' || !props.page.width || !props.page.height) return []
  const { width, height } = props.page
  return [{ id: item.id, key: `${item.id}:${index}`, style: { left: `${rect.x / width * 100}%`, top: `${rect.y / height * 100}%`, width: `${rect.width / width * 100}%`, height: `${rect.height / height * 100}%` } }]
})))
function alignFrame() {
  const box = paper.value, frame = box?.querySelector<HTMLElement>('[aria-pressed="true"]')
  if (!box || !frame) return
  const outer = box.getBoundingClientRect(), inner = frame.getBoundingClientRect()
  if (inner.top < outer.top || inner.bottom > outer.bottom) box.scrollTop += inner.top - outer.top - Math.max(0, (box.clientHeight - inner.height) / 2)
}
watch([() => props.page.id, () => props.candidate?.id, () => props.image], async ([page, id], previous) => {
  await nextTick()
  if (copy.value && id !== previous?.[1]) copy.value.scrollTop = 0
  if (paper.value && page !== previous?.[0]) paper.value.scrollTop = 0
  alignFrame()
  const nav = numbers.value, active = nav?.querySelector<HTMLElement>('[aria-pressed="true"]')
  if (nav && active) {
    const outer = nav.getBoundingClientRect(), inner = active.getBoundingClientRect()
    if (inner.left < outer.left || inner.right > outer.right) nav.scrollLeft += inner.left - outer.left
  }
}, { immediate: true })
</script>

<style scoped>
.mobile-solve{min-width:0;display:grid;grid-template-rows:clamp(180px,34svh,320px) minmax(280px,1fr);min-height:68svh;border-radius:16px;overflow:hidden;background:var(--color-bg-card)}
.original{min-width:0;overflow:auto;overscroll-behavior:contain;background:#292c27;color:#fff}.original>p{padding:12px;margin:0}.sheet{position:relative}.sheet img{display:block;width:100%;height:auto}.frame{position:absolute;min-height:0;padding:0;border:1px solid #fff;border-radius:6px;background:#0002}.frame[aria-pressed=true]{border:3px solid #fff;box-shadow:0 0 0 1px #244b37;background:#fff1}.frame span{position:absolute;right:4px;top:4px;padding:1px 7px;border-radius:15px;background:#2d4639;color:#fff}
.results{z-index:1;margin-top:-10px;display:flex;flex-direction:column;min-height:0;min-width:0;border-radius:18px 18px 0 0;background:var(--color-bg-card);padding-top:10px}.pages,.numbers{display:flex;gap:8px;padding:4px 12px;overflow-x:auto}.pages button,.numbers button{flex:none;min-height:44px;padding:4px 10px}.numbers button{width:44px;padding:0;border-radius:50%}.pages [aria-pressed=true],.numbers [aria-pressed=true]{background:#c7efda;color:#124832;font-weight:700}.copy{min-height:0;overflow:auto;flex:1;padding:12px;overflow-wrap:anywhere}.copy h2{font-size:16px;margin:14px 0 4px}.copy :deep(p){margin:0 0 8px}.copy :deep(img){max-width:100%}.copy :deep(.katex-display){overflow:auto}.label{color:#326b55;font-size:13px}.stem{font-size:18px;font-weight:650}.option{display:flex;gap:8px}.edit{margin-top:10px}
footer{display:flex;justify-content:space-between;gap:6px;padding:10px 8px max(10px,env(safe-area-inset-bottom));border-top:1px solid var(--color-border)}button{min-height:44px;border:0;border-radius:10px;background:var(--color-bg-secondary);color:var(--color-text-primary);font:inherit;padding:4px 8px;cursor:pointer}footer button{flex:1;font-size:13px;white-space:nowrap}.primary{background:#286f51;color:#fff}button:disabled{opacity:.55;cursor:default}
</style>
