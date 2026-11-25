<template>
  <section class="mobile-solve" aria-label="手机拍题解题">
    <div class="original-pane">
    <div class="original-nav"><button class="back" type="button" aria-label="返回" @click="$emit('close')">‹</button><span>第 {{ batch.pages.findIndex(item => item.id === page.id) + 1 }} 页</span></div>
    <div ref="paper" class="original" aria-label="原卷与题框">
      <div v-if="image" class="sheet">
        <img :src="image" :width="page.width" :height="page.height" alt="本页原卷" @load="alignFrame" />
        <button v-for="frame in frames" :key="frame.key" class="frame" type="button"
          :style="frame.style" :aria-label="`原卷第 ${number(frame.id)} 题${frame.role === 'material' ? '配图' : ''}`" :aria-pressed="frame.id === candidate?.id"
          :disabled="busy" @click="$emit('question', frame.id)">
          <span v-if="frame.id === candidate?.id && frame.role !== 'material'">{{ number(frame.id) }}</span>
        </button>
      </div>
      <p v-else role="status">{{ imageFailed ? '原图暂时无法加载。' : '正在加载原图…' }}
        <button v-if="imageFailed" type="button" @click="$emit('image-retry')">重试原图</button>
      </p>
    </div>
    </div>
    <section class="results" aria-label="本页解题结果">
      <div class="grip" aria-hidden="true"></div>
      <nav v-if="batch.pages.length > 1" class="pages" aria-label="切换页码">
        <button v-for="(item, index) in batch.pages" :key="item.id" type="button" :disabled="busy && !previewPages"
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
          <figure v-if="sourceRegions.length" class="question-source" aria-label="本题原图">
            <figcaption>本题原图</figcaption>
            <div v-for="(region, index) in sourceRegions" :key="`${region.pageId}:${index}`" class="source-crop"
              :data-role="region.role || 'stem'" :style="{ '--source-ratio': region.rect.width / region.rect.height }">
              <img :src="linkedImages ? linkedImages[region.pageId] : image" :style="cropImageStyle(region)" :alt="region.role === 'material' ? '本题配图' : '本题原卷截图'">
            </div>
          </figure>
          <template v-if="answer">
            <h2>解析</h2><div v-html="renderRichMarkdown(answer.explanation.replace(/\\n(?![A-Za-z])/g, '\n'))" />
            <p class="answer-label">答案</p><div v-html="renderRichMarkdown(answer.answer)" />
            <template v-if="linkedImages && candidate.card?.userAnswer">
              <p class="answer-label">原作答</p><div v-html="renderRichMarkdown(candidate.card.userAnswer)" />
            </template>
            <p v-if="error" role="alert">{{ error }}</p>
          </template>
          <template v-else-if="syncPending">
            <p role="alert">{{ error }}</p>
            <button type="button" @click="$emit('retry')">重试读取识别结果</button>
          </template>
          <p v-else-if="busy" role="status">{{ status || '正在解答本题…' }}</p>
          <template v-else>
            <p>{{ error || candidate.error || (candidate.recognitionEvidence?.complete === false ? '题面不完整，请核对题框或补拍。' : '本题的解答暂未完成。') }}</p>
            <button type="button" @click="$emit('retry')">重试本题</button>
          </template>
        </template>
        <template v-else>
          <p role="status">{{ busy ? status || '正在定位题目…' : error || '本页还没有识别到题目。' }}</p>
          <button v-if="!busy && batch.status === 'draft'" type="button" @click="$emit('retry')">重试定位</button>
        </template>
        <template v-if="collectionSyncPending">
          <p role="status">收录结果已保留，列表暂未同步。</p>
          <button type="button" :disabled="busy" @click="$emit('retry-collection-read')">重试读取收录结果</button>
        </template>
        <button v-if="!busy && !syncPending && batch.status === 'draft'" class="edit" type="button" :disabled="busy" @click="$emit('edit')">题框有误？</button>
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
import { photoCandidateOnPage, type BatchView, type CandidateView, type Region } from '@/modules/photo-study'
import { renderRichMarkdown } from '@/utils/richMarkdown'

const props = defineProps<{
  batch: BatchView; page: BatchView['pages'][number]; image?: string; imageFailed: boolean
  candidate?: CandidateView | null; answer?: { answer: string; explanation: string }; busy: boolean
  status: string; error: string; syncPending: boolean; canSave: boolean; canAsk: boolean; previewPages?: boolean; linkedImages?: Record<string, string>; collectionSyncPending?: boolean
}>()
defineEmits<{
  page: [id: string]; question: [id: string]; capture: []; close: []; retry: []; 'image-retry': []; 'retry-collection-read': []; edit: []; save: []; ask: []
}>()
const paper = ref<HTMLElement>(), copy = ref<HTMLElement>(), numbers = ref<HTMLElement>()
const questions = computed(() => {
  const onPage = props.batch.candidates.filter(item => photoCandidateOnPage(item, props.page.id) || props.linkedImages && item.regions.some(region => region.pageId === props.page.id))
  return !onPage.length && props.linkedImages && props.candidate ? [props.candidate] : onPage
})
const number = (id: string) => questions.value.findIndex(item => item.id === id) + 1
function questionRegions(item?: CandidateView | null): Region[] {
  const regions = item?.regions || []
  const frame = props.linkedImages && item ? props.page.agent?.questionFrames?.find(entry => entry.candidateId === item.id) : undefined
  if (frame && regions.every(region => region.pageId !== props.page.id)) return frame.regions
  return regions.filter(region => region.pageId === props.page.id && region.role !== 'answer' && region.rect.width > 0 && region.rect.height > 0)
}
const sourceRegions = computed(() => {
  const candidate = props.candidate
  const linked = props.linkedImages && candidate?.regions.filter(region => {
    const page = props.batch.pages.find(item => item.id === region.pageId)
    return page && props.linkedImages?.[region.pageId] && region.role !== 'answer' && region.rect.width > 0 && region.rect.height > 0
      && (region.rect.width < page.width || region.rect.height < page.height)
  })
  const regions = linked && linked.length ? linked : props.image ? questionRegions(candidate) : []
  const groups = regions.map(region => [region])
  for (let index = 0; index < groups.length; index++) {
    const group = groups[index]
    const otherIndex = groups.findIndex((other, next) => next > index && group.some(({ rect, pageId }) => other.some(({ rect: other, pageId: otherPage }) =>
      pageId === otherPage && rect.x < other.x + other.width && other.x < rect.x + rect.width &&
      rect.y < other.y + other.height && other.y < rect.y + rect.height)))
    if (otherIndex < 0) continue
    group.push(...groups[otherIndex])
    groups.splice(otherIndex, 1)
    index = -1
  }
  return groups.map(group => group.reduce((region, other) => {
    const rect = region.rect, x = Math.min(rect.x, other.rect.x), y = Math.min(rect.y, other.rect.y)
    return { ...region, role: region.role === 'material' && other.role === 'material' ? 'material' : 'stem', rect: {
      x, y, width: Math.max(rect.x + rect.width, other.rect.x + other.rect.width) - x,
      height: Math.max(rect.y + rect.height, other.rect.y + other.rect.height) - y,
    } }
  })).map(region => {
    if (!props.linkedImages || region.role !== 'material') return region
    const page = props.batch.pages.find(item => item.id === region.pageId)
    const containsQuestion = candidate?.regions.some(item => item.pageId === region.pageId && item.role !== 'material')
      || props.batch.candidates.some(item => item.id !== candidate?.id && (photoCandidateOnPage(item, region.pageId)
        || item.regions.some(other => other.pageId === region.pageId)))
      || page?.agent?.questionFrames?.some(frame => frame.candidateId !== candidate?.id)
    if (!page || containsQuestion) return region
    // Give a dedicated continuation figure room for labels clipped by its detected box.
    const { rect } = region
    const horizontal = Math.ceil(page.width * 0.07), vertical = Math.ceil(page.height * 0.04)
    const x = Math.max(0, rect.x - horizontal), y = Math.max(0, rect.y - vertical)
    const width = Math.min(page.width, rect.x + rect.width + horizontal) - x
    const height = Math.min(page.height, rect.y + rect.height + vertical) - y
    return { ...region, rect: { x, y, width, height } }
  })
})
const frames = computed(() => questions.value.flatMap(item => questionRegions(item).map(({ role, rect }, index) => {
  const { width, height } = props.page
  return { id: item.id, role, key: `${item.id}:${index}`, style: { left: `${rect.x / width * 100}%`, top: `${rect.y / height * 100}%`, width: `${rect.width / width * 100}%`, height: `${rect.height / height * 100}%` } }
})))
function cropImageStyle({ pageId, rect }: Region) {
  const page = props.batch.pages.find(item => item.id === pageId) || props.page
  return {
    width: `${page.width / rect.width * 100}%`,
    height: `${page.height / rect.height * 100}%`,
    left: `${-rect.x / rect.width * 100}%`,
    top: `${-rect.y / rect.height * 100}%`,
  }
}
function alignFrame() {
  const box = paper.value, active = box?.querySelectorAll<HTMLElement>('[aria-pressed="true"]')
  if (!box || !active?.length) return
  const outer = box.getBoundingClientRect(), rects = [...active].map(frame => frame.getBoundingClientRect())
  const top = Math.min(...rects.map(rect => rect.top)), bottom = Math.max(...rects.map(rect => rect.bottom))
  const inner = bottom - top <= box.clientHeight ? { top, bottom, height: bottom - top } : rects[0]
  if (inner.top < outer.top || inner.bottom > outer.bottom) box.scrollTop += inner.top - outer.top - Math.max(0, (box.clientHeight - inner.height) / 2)
}
watch([() => props.page.id, () => props.candidate?.id, () => props.image, sourceRegions], async ([page, id], previous) => {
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
.mobile-solve{position:fixed;inset:0;z-index:20;display:grid;grid-template-rows:38% minmax(0,1fr);background:#222622}
.original-pane{position:relative;min-height:0}.original{height:100%;overflow:auto;overscroll-behavior:contain;background:#282b26;color:#fff}.original>p{padding:64px 16px 12px;margin:0}
.original-nav{position:absolute;top:max(12px,env(safe-area-inset-top));inset-inline:12px;z-index:1;display:flex;justify-content:space-between;align-items:center;pointer-events:none;color:#fff}
.original-nav .back,.original-nav span{background:#242a27b8;color:#fff;border-radius:99px}.original-nav .back{font-size:32px;width:44px;padding:0;line-height:1;pointer-events:auto}.original-nav span{font-size:13px;padding:6px 10px}
.sheet{position:relative}.sheet img{display:block;width:100%;height:auto;filter:brightness(.84)}
.frame{position:absolute;min-height:0;padding:0;border:1px solid #fff;border-radius:7px;background:transparent}
.frame[aria-pressed=true]{border:3px solid #fff;background:#ffffff29}.frame span{position:absolute;right:6px;top:5px;min-width:24px;padding:2px 4px;border-radius:24px;background:#252d29;color:#fff;font-size:13px}
.results{z-index:1;margin-top:-12px;display:flex;flex-direction:column;min-height:0;min-width:0;border-radius:24px 24px 0 0;background:var(--color-bg-card);padding-top:10px;color:var(--color-text-primary)}
.grip{width:34px;height:4px;border-radius:4px;background:#e2e7e3;margin:0 auto 5px}
.pages,.numbers{display:flex;gap:8px;flex:none;padding:5px 14px;overflow-x:auto;scrollbar-width:none}
.pages button,.numbers button{flex:none}.numbers button{width:44px;padding:0;border-radius:50%}.pages button{min-height:38px;border-radius:99px}.pages button[aria-pressed=true],.numbers button[aria-pressed=true]{background:#a5efc1;color:#123121;font-weight:700}
.copy{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;padding:12px 16px 20px;line-height:1.6;overflow-wrap:anywhere}.copy h2{font-size:18px;margin:16px 0 6px}.label{font-size:13px;color:#176342;font-weight:700;margin:0 0 8px}.stem{font-weight:650}.option{display:flex;gap:6px}.answer-label{font-weight:700;color:#176342;margin-bottom:2px}.edit{margin-top:16px;font-size:13px;color:#475d51;background:transparent;padding:0}
.question-source{margin:12px 0 16px}.question-source figcaption{font-size:13px;color:var(--color-text-secondary);margin-bottom:4px}
.source-crop{position:relative;overflow:hidden;background:var(--color-bg-secondary);width:100%;max-width:calc(var(--source-ratio) * 120px);max-width:calc(var(--source-ratio) * min(120px,20svh));aspect-ratio:var(--source-ratio);margin:4px 0}
.source-crop img{position:absolute;display:block;max-width:none}
footer{display:flex;justify-content:space-between;gap:6px;padding:10px 12px max(10px,env(safe-area-inset-bottom));border-top:1px solid var(--color-border)}
button{min-height:44px;border:0;border-radius:10px;background:var(--color-bg-secondary);color:inherit;padding:0 10px;font:inherit;cursor:pointer}
footer button{flex:1;white-space:nowrap;font-size:14px}.primary{background:#d9f5e3;color:#174e32;font-weight:650}button:disabled{opacity:.55;cursor:default}.frame:disabled{opacity:1}
</style>
