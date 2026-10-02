<template>
  <main class="photo-study" :class="{ 'is-manual': manualSingle, 'is-capture': stage === 'capture' }" @dragover.prevent @drop.prevent="dropFiles" @paste="pasteFile">
    <PhotoCamera v-if="stage === 'capture' && mobile && !initializing" :mode="mode" :manual-single="manualSingle" :count="batch?.pages.length || 0" :page-urls="batch?.pages.map(page => imageUrls[page.id] || '').filter(Boolean) || []" @update:mode="switchMode" :busy="busy" @capture="(file, rect) => uploadFiles([file], rect)" @select="uploadFiles" @close="close" @finish="stage='review'" />
    <header class="photo-header"><button type="button" @click="close">← 返回</button><h1>{{ mode === 'collect' ? '录入错题' : mode === 'teacher' ? 'AI 教练拍题' : '拍题解题' }}</h1><span v-if="batch">{{ batch.pages.length }} 页</span></header>
    <p v-if="initializing" class="notice" role="status">正在检查未完成的整理…</p>
    <section v-if="batch?.status === 'completed'" class="notice" aria-label="整理已完成"><p>{{ manualSingle ? '本批次已完成整理。' : '这批错题已全部收录，原有题目和学习记录已保留。' }}</p><button type="button" @click="goNotebook">{{ manualSingle ? '返回待订正' : '返回错题本' }}</button></section>
    <template v-else>
    <section v-if="stage === 'draft-choice'" class="draft-choice"><h2>未完成的整理</h2><p>已保存的图片、题框和核对内容可以继续使用。</p><div v-for="(item,index) in drafts" :key="item.id"><button type="button" @click="resumeDraft(item)">继续第 {{ index + 1 }} 批 · {{ notebooks.find(book => book.id === item.targetNotebookId)?.name || '未分类' }}（{{ item.pages.length }} 张图片）</button></div><div><button v-if="nextDraftOffset !== null" type="button" :disabled="loadingDrafts" @click="loadMoreDrafts">{{ loadingDrafts ? '正在加载…' : '查看更多未完成批次' }}</button><button type="button" @click="startNew">开始新一批</button></div></section>
    <section v-if="leaveTarget" ref="leaveDialog" class="notice leave-choice" role="alertdialog" aria-modal="true" aria-label="离开拍题" @keydown="onLeaveKeydown"><p>{{ saving || busy ? '正在保存，请等待完成后再离开。' : unsaved ? '本地修改尚未保存。继续编辑，或放弃未保存修改后离开。' : '修改已保存，可以离开。' }}</p><button type="button" @click="leaveTarget=null">继续编辑</button><button type="button" :disabled="saving || busy" @click="discardAndLeave">{{ unsaved ? '放弃未保存修改' : '离开' }}</button></section>
    <section v-if="(stage === 'capture' || (!manualSingle && stage === 'review')) && !initializing" class="desktop-upload" aria-label="上传题图"><div class="upload-target"><UploadFilled v-if="manualSingle" class="upload-icon" aria-hidden="true" /><strong>{{ manualSingle ? '拖入整页题图' : '上传题图' }}</strong><p>{{ manualSingle ? '也可粘贴图片 · JPEG、PNG、WebP · 单张不超过 10 MB' : '选择文件，或拖拽、粘贴图片。支持 JPEG、PNG、WebP，单张不超过 10 MB。' }}</p><button type="button" :disabled="busy || !!pending.length || !!saveError" @click="fileInput?.click()">{{ batch?.pages.length ? '继续添加图片' : '选择图片' }}</button><input ref="fileInput" type="file" :multiple="!manualSingle" accept="image/jpeg,image/png,image/webp" hidden aria-label="选择题图" @change="chooseFiles" /></div><div v-if="!manualSingle" class="desktop-modes" role="group" aria-label="拍题模式"><button v-for="item in modes" :key="item.value" type="button" :aria-pressed="mode === item.value" :disabled="busy" @click="switchMode(item.value)">{{ item.label }}</button></div></section>
    <p v-if="busy" role="status" class="notice">{{ activity }}</p>
    <div v-if="notebookError" class="notice" role="status">错题本目录暂时无法读取，拍题和学习可以继续。<button type="button" :disabled="loadingNotebooks" @click="loadNotebooks">重试目录</button></div>
    <div v-if="error" class="notice error" role="alert">{{ error }} <button type="button" :disabled="busy" @click="retryPending">{{ saveError ? '重试保存' : '关闭提示' }}</button></div>
    <div v-if="(saveError || latest) && batch" class="notice" role="status"><span v-if="saveError">本地修改尚未保存。</span><button type="button" :disabled="busy || saving" @click="checkLatest">查看服务端最新版本</button><button v-if="latest" type="button" :disabled="busy || saving" @click="replaceWithLatest">{{ unsaved ? '放弃本地未保存修改并载入最新版本' : '载入最新版本并重新核对' }}</button></div>
    <section v-if="stage === 'crop' && !cameraSubmitting && manualSingle && batch && currentPage" class="manual-crop">
      <div v-if="!currentCandidate" class="notice" role="status">图片已保存，题框尚未建立。<button type="button" :disabled="busy" @click="retryManualCandidate">重试创建题框</button></div>
      <PhotoRegionPicker v-if="currentCandidate && imageStates[currentPage.id] === 'ready'" :page="currentPage" :image-url="imageUrls[currentPage.id]" :candidates="batch.candidates" :candidate-id="candidateId" :saving="busy || pending.length > 0 || !!saveError" manual-single @select-candidate="selectCandidate" @change-region="saveRegion" @add-region="addRegion" @add-material="addMaterial" />
      <div v-else-if="currentCandidate" class="notice" role="status">{{ imageStates[currentPage.id] === 'failed' ? '原图加载失败，暂不能裁剪。' : '正在加载原图…' }} <button v-if="imageStates[currentPage.id] === 'failed'" type="button" @click="loadImage(currentPage.id, true)">重试加载原图</button></div>
      <div class="crop-actions-panel">
      <p class="crop-hint">拖动选框，调整四角</p>
      <button class="manual-primary" type="button" :disabled="busy || !!pending.length || !!saveError || imageStates[currentPage.id] !== 'ready' || !currentCandidate || currentCandidate.status === 'collected'" @click="confirmCrop">{{ currentCandidate?.status === 'failed' ? '重试' : '确认' }}</button>
      <button v-if="currentCandidate && collectedCount > 0" type="button" :disabled="busy || !!pending.length || !!saveError" @click="discardCurrent">放弃当前未收录题框</button>
      <p v-if="pending.length || saveError" class="notice" role="status">{{ saveError ? '题框保存失败，请重试保存后再确认。' : '正在保存题框，完成后可确认。' }}</p>
      </div>
    </section>
    <section v-if="stage === 'review' && !manualSingle && batch && batch.pages.length" class="photo-workspace">
      <div class="original-panel"><div class="page-switch" role="group" aria-label="题图页码"><button v-for="(page,index) in batch.pages" :key="page.id" type="button" :aria-pressed="pageId === page.id" @click="pageId=page.id">第 {{ index + 1 }} 页</button></div><PhotoRegionPicker v-if="currentPage && imageStates[currentPage.id] === 'ready'" :page="currentPage" :image-url="imageUrls[currentPage.id]" :candidates="batch.candidates" :candidate-id="candidateId" :saving="busy || pending.length > 0 || !!saveError" @select-candidate="selectCandidate" @change-region="saveRegion" @add-region="addRegion" @add-material="addMaterial" /><div v-else-if="currentPage" class="notice" role="status">{{ imageStates[currentPage.id] === 'failed' ? '原图加载失败，暂不能编辑题框。' : '正在加载原图…' }} <button v-if="imageStates[currentPage.id] === 'failed'" type="button" @click="loadImage(currentPage.id, true)">重试加载原图</button></div><div v-if="currentPage && imageStates[currentPage.id] === 'ready'" class="zoom-actions"><button type="button" @click="zoom = Math.max(1, zoom - .25)">缩小原图</button><span>{{ Math.round(zoom * 100) }}%</span><button type="button" @click="zoom = Math.min(3, zoom + .25)">放大原图</button></div><div v-if="currentPage && imageStates[currentPage.id] === 'ready' && zoom > 1" class="zoom-window"><img :src="imageUrls[currentPage.id]" alt="放大的当前题图" :style="{ width: `${zoom * 100}%` }" /></div></div>
      <PhotoBatchReview :key="reviewKey" :batch="batch" :candidate-id="candidateId" :notebooks="notebooks" :busy="busy || pending.length > 0 || !!saveError" :manual-single="manualSingle" :target-locked="collectedCount > 0" @select="selectCandidate" @toggle="toggleSelected" @recognize="recognize" @collect="collect" @continue="stage='capture'" @recrop="stage='crop'" @target="setTarget" @create-notebook="createNotebook" @save-card="saveCard" @dirty-state="cardDirty=$event" />
      <button v-if="manualSingle && collectedCount > 0 && currentCandidate?.status !== 'collected'" type="button" :disabled="busy || !!pending.length || !!saveError || cardDirty" @click="discardCurrent">放弃当前未收录题框</button>
    </section>
    <section v-if="stage === 'review' && manualSingle && batch" class="manual-review">
      <PhotoBatchReview :key="reviewKey" :batch="batch" :candidate-id="candidateId" :notebooks="[]" :busy="busy || pending.length > 0 || !!saveError" manual-single @select="selectCandidate" @recognize="recognize" @recrop="stage='crop'" @start-study="currentCandidate && openCropCoach(currentCandidate)" @save-card="saveCard" @dirty-state="cardDirty=$event" />
    </section>
    <div v-if="stage === 'review' && !manualSingle && batch && currentPage && !batch.candidates.some(item => item.regions.some(region => region.pageId === currentPage!.id))" class="notice">本页没有自动定位到题目。可重试定位，或在原图上手动添加题目区域。 <button type="button" :disabled="busy || !!pending.length" @click="retryLocate">重试自动定位</button></div>
    <section v-if="stage === 'collected' && manualSingle && batch?.status === 'draft'" class="manual-result" aria-label="收录结果"><div v-if="currentPage && imageStates[currentPage.id] === 'ready'" class="original-panel"><img class="manual-original" :src="imageUrls[currentPage.id]" alt="本次上传的原页" /></div><div class="notice" role="status">已收录 {{ collectedCount }} 道</div><div class="manual-actions"><button type="button" :disabled="busy || !!pending.length || !!saveError" @click="continueManual">继续裁下一题</button><button class="manual-primary" type="button" :disabled="busy || !!pending.length || !!saveError" @click="completeManual">完成整理</button></div></section>
    <div v-if="stage === 'review' && batch && batch.mode === 'collect' && collectionMessage" class="notice" role="status">{{ collectionMessage }} <button type="button" @click="goNotebook">查看错题本</button></div>
    </template>
  </main>
</template>
<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { UploadFilled } from '@element-plus/icons-vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router'
import PhotoCamera from '@/components/photo-study/PhotoCamera.vue'
import PhotoRegionPicker from '@/components/photo-study/PhotoRegionPicker.vue'
import PhotoBatchReview from '@/components/photo-study/PhotoBatchReview.vue'
import { wrongQuestionCoachRoute } from '@/modules/wrong-question-coach-route'
import { photoStudyApi } from '@/api/photo-study'
import { createPhotoSaveQueue } from '@/modules/photo-study-save'
import { canEditPhotoRegion, loadDecodedPhotoImage } from '@/modules/photo-study-image'
import { photoRouteDecision } from '@/modules/photo-study-navigation'
import { photoCollectionIntent, photoError, type BatchView, type CandidateView, type CollectionIntent, type EditableCard, type PhotoMode, type Rect, type Region } from '@/modules/photo-study'
import { decodeNotebooks, type WrongQuestionNotebook } from '@/modules/wrong-question-notebooks'
const route = useRoute(), router = useRouter()
const mobileQuery = window.matchMedia('(max-width: 768px)')
const mobile = ref(mobileQuery.matches)
function updateMobile() { mobile.value = mobileQuery.matches }
const modes: Array<{ value: PhotoMode; label: string }> = [{ value: 'solve', label: '解题' }, { value: 'teacher', label: 'AI 教练' }, { value: 'collect', label: '录错题' }]
const validMode = (value: unknown): PhotoMode => value === 'teacher' || value === 'collect' ? value : 'solve'
const mode = ref<PhotoMode>(validMode(route.query.mode))
const requestedNotebook = computed(() => { const value = Number(route.query.notebook); return Number.isSafeInteger(value) && value > 0 ? value : null })
const returnTo = computed(() => typeof route.query.returnTo === 'string' && route.query.returnTo.startsWith('/student/') && !route.query.returnTo.startsWith('//') ? route.query.returnTo : '/student/wrong-book')
const stage = ref<'capture' | 'draft-choice' | 'crop' | 'review' | 'collected'>('capture'), batch = ref<BatchView | null>(null), drafts = ref<BatchView[]>([]), nextDraftOffset = ref<number | null>(null), loadingDrafts = ref(false), latest = ref<BatchView | null>(null)
const pageId = ref<string | null>(null), candidateId = ref<string | null>(null), imageUrls = reactive<Record<string,string>>({})
const imageStates = reactive<Record<string,'loading'|'ready'|'failed'>>({})
const notebookError = ref(false), loadingNotebooks = ref(false)
async function loadNotebooks() {
  if (loadingNotebooks.value) return
  loadingNotebooks.value = true
  try { const value = decodeNotebooks(await photoStudyApi.notebooks()); if (!disposed) { notebooks.value = value; notebookError.value = false } }
  catch { if (!disposed) notebookError.value = true }
  finally { loadingNotebooks.value = false }
}
const notebooks = ref<WrongQuestionNotebook[]>([]), fileInput = ref<HTMLInputElement | null>(null), zoom = ref(1), reviewKey = ref(0)
const busy = ref(false), initializing = ref(true), activity = ref(''), error = ref(''), saveError = ref(''), collectionMessage = ref(''), cardDirty = ref(false), saving = ref(false)
const patchQueue = createPhotoSaveQueue((batchId, candidate, intent) => photoStudyApi.patchCandidate(batchId, candidate, intent.patch, intent.requestId).catch(cause => { throw new Error(photoError(cause)) }), view => { batch.value = view }, message => { saveError.value = message; if (message) error.value = message }, () => { saving.value = patchQueue.saving })
const pending = patchQueue.pending
const unsaved = computed(() => saving.value || !!saveError.value || cardDirty.value || !!pending.length)
const hasLocalChanges = () => patchQueue.hasUnsaved || cardDirty.value
const leaveTarget = ref<{ kind: 'close' | 'mode' | 'route'; mode?: PhotoMode; path?: string } | null>(null)
const leaveDialog = ref<HTMLElement | null>(null)
let returnFocus: HTMLElement | null = null
let disposed = false
let internalRoutePath: string | null = null
let collectionIntent: CollectionIntent | null = null
let manualCandidateIntent: { pageId: string; revision: number; requestId: string; previousIds: string[] } | null = null
let completionIntent: { batchId: string; revision: number; requestId: string } | null = null
const imageAttempts: Record<string,number> = {}
const cameraSubmitting = ref(false)
const cameraRegions = new Map<string, Rect>()
const currentPage = computed(() => batch.value?.pages.find(page => page.id === pageId.value) || batch.value?.pages[0])
const manualSingle = computed(() => mode.value === 'collect')
const currentCandidate = computed(() => batch.value?.candidates.find(item => item.id === candidateId.value))
const collectedCount = computed(() => batch.value?.candidates.filter(item => item.status === 'collected' && item.wrongQuestionId).length || 0)
async function createManualCandidate(pageId: string, fresh = false) {
  if (!batch.value) return
  if (fresh && !manualCandidateIntent) manualCandidateIntent = { pageId, revision: batch.value.revision, requestId: crypto.randomUUID(), previousIds: batch.value.candidates.map(item => item.id) }
  const latestView = await photoStudyApi.batch(batch.value.id)
  setBatch(latestView)
  if (latestView.status !== 'draft') throw new Error('本批次已完成整理，请返回待订正列表。')
  const samePage = latestView.candidates.filter(item => item.regions.some(region => region.pageId === pageId))
  const created = manualCandidateIntent && [...samePage].reverse().find(item => !manualCandidateIntent!.previousIds.includes(item.id))
  const existing = created || (!fresh && !manualCandidateIntent ? [...samePage].reverse().find(item => item.selected && item.status !== 'collected') : null)
  if (existing) { cameraRegions.delete(pageId); candidateId.value = existing.id; manualCandidateIntent = null; stage.value = 'crop'; return }
  const page = latestView.pages.find(item => item.id === pageId)
  if (!page) throw new Error('已保存图片暂时不可用，请重新读取批次。')
  if (!manualCandidateIntent || manualCandidateIntent.pageId !== pageId || manualCandidateIntent.revision !== latestView.revision) manualCandidateIntent = { pageId, revision: latestView.revision, requestId: crypto.randomUUID(), previousIds: latestView.candidates.map(item => item.id) }
  const view = await photoStudyApi.addCandidate({ ...latestView, revision: manualCandidateIntent.revision }, [{ pageId, rect: cameraRegions.get(pageId) || { x: 0, y: 0, width: page.width, height: page.height } }], manualCandidateIntent.requestId)
  setBatch(view)
  candidateId.value = [...view.candidates].reverse().find(item => !manualCandidateIntent!.previousIds.includes(item.id))?.id || null
  manualCandidateIntent = null
  cameraRegions.delete(pageId)
}
async function retryManualCandidate() { if (!batch.value || !currentPage.value || busy.value) return; busy.value = true; activity.value = '正在建立题框…'; error.value = ''; try { await createManualCandidate(currentPage.value.id) } catch (cause) { error.value = photoError(cause) } finally { busy.value = false; activity.value = '' } }
function selectCandidate(id: string) { candidateId.value = id; const item = batch.value?.candidates.find(candidate => candidate.id === id); if (item && !item.regions.some(region => region.pageId === pageId.value)) pageId.value = item.regions[0]?.pageId || pageId.value }
function queue(id: string, patch: { regions?: Region[]; selected?: boolean; card?: EditableCard | null }) { if (busy.value || pending.length || saveError.value || batch.value?.candidates.find(candidate => candidate.id === id)?.wrongQuestionId) return; patchQueue.enqueue(id, patch) }
function saveRegion(id: string, index: number, rect: Rect) { const item = batch.value?.candidates.find(candidate => candidate.id === id); const region = item?.regions[index]; if (!item || !region || !canEditPhotoRegion(imageStates[region.pageId])) return; queue(id, { regions: item.regions.map((current, i) => i === index ? { pageId: current.pageId, rect } : current) }) }
function toggleSelected(id: string, selected: boolean) { queue(id, { selected }) }
function saveCard(id: string, card: EditableCard) { queue(id, { card }) }
function retryPending() { if (!saveError.value) { error.value = ''; return }; error.value = ''; patchQueue.retry() }
async function checkLatest() { if (!batch.value) return; try { latest.value = await photoStudyApi.batch(batch.value.id) } catch (cause) { error.value = photoError(cause) } }
function replaceWithLatest() { if (!latest.value || patchQueue.saving || busy.value) return; patchQueue.discard(); cardDirty.value = false; collectionIntent = null; reviewKey.value++; error.value = ''; setBatch(latest.value); latest.value = null }
function setBatch(view: BatchView) {
  if (batch.value?.id === view.id) patchQueue.reconcile(view)
  else patchQueue.load(view)
  pageId.value = view.pages.find(page => page.id === pageId.value)?.id || view.pages[0]?.id || null
  if (view.collectionStyle === 'manual_single') candidateId.value = view.candidates.find(candidate => candidate.id === candidateId.value && candidate.selected && candidate.status !== 'collected' && candidate.regions.some(region => region.pageId === pageId.value))?.id || [...view.candidates].reverse().find(candidate => candidate.selected && candidate.status !== 'collected' && candidate.regions.some(region => region.pageId === pageId.value))?.id || [...view.candidates].reverse().find(candidate => candidate.status === 'collected' && candidate.regions.some(region => region.pageId === pageId.value))?.id || null
  else candidateId.value = view.candidates.find(candidate => candidate.id === candidateId.value && !candidate.wrongQuestionId)?.id || view.candidates.find(candidate => !candidate.wrongQuestionId)?.id || view.candidates[0]?.id || null
  if (candidateId.value) selectCandidate(candidateId.value)
  if (view.collectionStyle === 'manual_single') { const current = view.candidates.find(item => item.id === candidateId.value); stage.value = view.status === 'completed' || current?.status === 'collected' ? 'collected' : view.pages.length ? 'crop' : 'capture' }
  else stage.value = view.pages.length ? 'review' : 'capture'
  view.pages.forEach(page => { void loadImage(page.id) })
}
async function loadImage(id: string, retry = false) {
  if (!retry && imageStates[id]) return
  const attempt = (imageAttempts[id] || 0) + 1
  imageAttempts[id] = attempt
  imageStates[id] = 'loading'
  try {
    const url = await loadDecodedPhotoImage(() => photoStudyApi.image(id))
    if (disposed || imageAttempts[id] !== attempt) { URL.revokeObjectURL(url); return }
    if (imageUrls[id]) URL.revokeObjectURL(imageUrls[id])
    imageUrls[id] = url
    imageStates[id] = 'ready'
  } catch (cause) {
    if (!disposed && imageAttempts[id] === attempt) { imageStates[id] = 'failed'; error.value = photoError(cause) }
  }
}
async function replaceInternalRoute(target: Parameters<typeof router.replace>[0]) { const path = router.resolve(target).fullPath; internalRoutePath = path; try { await router.replace(target) } finally { if (internalRoutePath === path) internalRoutePath = null } }
async function updateRoute(view: BatchView) {
  const query = { ...route.query }
  delete query.collectionStyle
  await replaceInternalRoute({ path: '/student/photo-study', query: { ...query, ...(view.collectionStyle === 'manual_single' ? { collectionStyle: view.collectionStyle } : {}), mode: view.mode, batch: view.id, notebook: view.targetNotebookId || undefined } })
}
async function ensureBatch() { if (batch.value && batch.value.mode === mode.value && batch.value.status === 'draft') return batch.value; const created = await photoStudyApi.create(mode.value, mode.value === 'collect' ? requestedNotebook.value : null, manualSingle.value ? 'manual_single' : undefined); setBatch(created); await updateRoute(created); return created }
function validFile(file: File) { if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) { error.value = '请选择 10 MB 以内的 JPEG、PNG 或 WebP 图片。'; return false }; return true }
async function uploadFiles(files: File[], cameraRect?: Rect) {
  if (initializing.value || busy.value || pending.length || saveError.value || !files.length || (manualSingle.value && stage.value !== 'capture')) return
  const uploads = manualSingle.value ? files.slice(0, 1) : files
  if (!uploads.every(validFile)) return
  busy.value = true; cameraSubmitting.value = !!cameraRect; error.value = ''
  try {
    let view = await ensureBatch()
    for (const file of uploads) {
      activity.value = `正在保存 ${file.name}…`
      view = await photoStudyApi.page(view.id, file)
      setBatch(view)
      const page = view.pages.at(-1)!
      pageId.value = page.id
      if (view.collectionStyle === 'manual_single') {
        activity.value = '正在建立题框…'
        if (cameraRect) {
          const x = Math.min(page.width - 1, Math.max(0, Math.round(cameraRect.x * page.width)))
          const y = Math.min(page.height - 1, Math.max(0, Math.round(cameraRect.y * page.height)))
          cameraRegions.set(page.id, { x, y, width: Math.max(1, Math.min(page.width - x, Math.round(cameraRect.width * page.width))), height: Math.max(1, Math.min(page.height - y, Math.round(cameraRect.height * page.height))) })
        }
        await createManualCandidate(page.id)
        stage.value = 'crop'
        if (cameraRect && currentCandidate.value) await prepareManualReview(currentCandidate.value)
        break
      }
      activity.value = '正在定位题目…'
      try { view = await photoStudyApi.locate(page.id, view.revision); setBatch(view) }
      catch (cause) { error.value = photoError(cause); continue }
      if (view.candidates.length === 1 && view.pages.length === 1) {
        activity.value = '正在识别题目…'
        const result = await recognizeCandidate(view.candidates[0])
        if (result.status === 'failed') error.value = result.error || '识别不完整，请调整题框后重试。'
        view = await photoStudyApi.batch(view.id)
        setBatch(view)
      }
    }
    if (view.collectionStyle !== 'manual_single') stage.value = 'review'
  } catch (cause) { error.value = photoError(cause) }
  finally { busy.value = false; cameraSubmitting.value = false; activity.value = '' }
}
async function openCropCoach(candidate: CandidateView) {
  let recognized = candidate
  if (recognized.status !== 'ready' && recognized.status !== 'collected') {
    activity.value = '正在识别题目…'
    const result = await recognizeCandidate(recognized)
    if (result.status === 'failed') throw new Error(result.error || '识别不完整，请调整题框后重试。')
    recognized = batch.value?.candidates.find(item => item.id === candidate.id) || result
  }
  if (recognized.status !== 'ready' && recognized.status !== 'collected') throw new Error('题目识别尚未完成，请重试。')
  activity.value = '正在进入 AI 教练…'
  const saved = await photoStudyApi.conversation(recognized)
  const target = wrongQuestionCoachRoute(saved.wrongQuestionId)
  if (!target) throw new Error('题目已保存，暂时无法进入 AI 教练，请重试。')
  // Allow this deliberate handoff through the unsaved-work navigation guard.
  internalRoutePath = router.resolve({ ...target, query: { returnTo: returnTo.value } }).fullPath
  try {
    const failure = await router.replace({ ...target, query: { returnTo: returnTo.value }, state: { uploadConfirmed: true } })
    if (failure) throw new Error('题目已保存，请重试打开解析地图。')
  } finally { internalRoutePath = null }
}
async function confirmCrop() {
  if (!currentCandidate.value || !currentPage.value || imageStates[currentPage.value.id] !== 'ready' || busy.value || pending.length || saveError.value) return
  busy.value = true; error.value = ''
  try { await prepareManualReview(currentCandidate.value) }
  catch (cause) { error.value = photoError(cause) }
  finally { busy.value = false; activity.value = '' }
}
async function prepareManualReview(candidate: CandidateView) {
  let recognized = candidate
  if (recognized.status !== 'ready' && recognized.status !== 'collected') {
    activity.value = '正在识别题目…'
    const result = await recognizeCandidate(recognized)
    if (result.status === 'failed') throw new Error(result.error || '识别不完整，请调整题框后重试。')
    recognized = batch.value?.candidates.find(item => item.id === candidate.id) || result
  }
  if (recognized.status !== 'ready' && recognized.status !== 'collected') throw new Error('题目识别尚未完成，请重试。')
  candidateId.value = recognized.id
  stage.value = 'review'
}
async function continueManual() {
  if (!batch.value || batch.value.status !== 'draft' || !currentPage.value || busy.value || hasLocalChanges()) return
  busy.value = true; activity.value = '正在建立下一题题框…'; error.value = ''
  try { await createManualCandidate(currentPage.value.id, true); stage.value = 'crop' }
  catch (cause) { error.value = photoError(cause); candidateId.value = null; stage.value = 'crop' }
  finally { busy.value = false; activity.value = '' }
}
function discardCurrent() {
  if (!batch.value || batch.value.status !== 'draft' || !currentCandidate.value || currentCandidate.value.status === 'collected' || busy.value || hasLocalChanges()) return
  queue(currentCandidate.value.id, { selected: false })
}
async function completeManual() {
  if (!batch.value || batch.value.status !== 'draft' || !collectedCount.value || busy.value || hasLocalChanges()) return
  const unfinished = batch.value.candidates.some(item => item.status === 'recognizing' || (item.selected && item.status !== 'collected'))
  if (unfinished) { error.value = '请先收录或放弃当前未完成的题框。'; return }
  if (completionIntent?.batchId !== batch.value.id) completionIntent = { batchId: batch.value.id, revision: batch.value.revision, requestId: crypto.randomUUID() }
  const intent = completionIntent
  busy.value = true; activity.value = '正在完成整理…'; error.value = ''
  let completed = false
  try { setBatch(await photoStudyApi.complete(intent.batchId, intent.revision, intent.requestId)); completionIntent = null; completed = true }
  catch (cause) {
    error.value = photoError(cause)
    try { const view = await photoStudyApi.batch(intent.batchId); if (!hasLocalChanges()) { setBatch(view); if (view.status === 'completed') { completionIntent = null; completed = true } else if (view.revision !== intent.revision) completionIntent = null } }
    catch { /* Keep the same request identity for an unknown result. */ }
  } finally { busy.value = false; activity.value = '' }
  if (completed) await goNotebook()
}
async function retryLocate() { if (!batch.value || !currentPage.value || busy.value || pending.length || saveError.value) return; busy.value = true; activity.value = '正在重新定位题目…'; error.value = ''; try { setBatch(await photoStudyApi.locate(currentPage.value.id, batch.value.revision)) } catch (cause) { error.value = photoError(cause) } finally { busy.value = false; activity.value = '' } }
function chooseFiles(event: Event) { const input = event.target as HTMLInputElement; const files = [...(input.files || [])]; input.value = ''; void uploadFiles(files) }
function dropFiles(event: DragEvent) { const files = [...(event.dataTransfer?.files || [])].filter(file => file.type.startsWith('image/')); void uploadFiles(files) }
function pasteFile(event: ClipboardEvent) { const files = [...(event.clipboardData?.items || [])].filter(item => item.kind === 'file').map(item => item.getAsFile()).filter((file): file is File => !!file); if (files.length) { event.preventDefault(); void uploadFiles(files) } }
async function addRegion() { if (!batch.value || !currentPage.value || !canEditPhotoRegion(imageStates[currentPage.value.id]) || busy.value || pending.length || saveError.value) return; busy.value = true; try { const page = currentPage.value; const view = await photoStudyApi.addCandidate(batch.value, [{ pageId: page.id, rect: { x: 0, y: 0, width: page.width, height: page.height } }]); setBatch(view); candidateId.value = view.candidates.at(-1)?.id || null } catch (cause) { error.value = photoError(cause) } finally { busy.value = false } }
function addMaterial(id: string) { const item = batch.value?.candidates.find(candidate => candidate.id === id), page = currentPage.value; if (!item || !page || !canEditPhotoRegion(imageStates[page.id])) return; queue(id, { regions: [...item.regions, { pageId: page.id, rect: { x: 0, y: 0, width: page.width, height: page.height } }] }) }
async function recognizeCandidate(candidate: CandidateView) { const result = await photoStudyApi.recognize(candidate); const view = await photoStudyApi.batch(batch.value!.id); setBatch(view); return result }
async function recognize(id: string) { const item = batch.value?.candidates.find(candidate => candidate.id === id); if (!item || busy.value || pending.length || saveError.value) return; busy.value = true; activity.value = '正在识别题目…'; error.value = ''; try { const result = await recognizeCandidate(item); if (result.status === 'failed') error.value = result.error || '识别不完整，请调整题框后重试。' } catch (cause) { error.value = photoError(cause); await checkLatest() } finally { busy.value = false; activity.value = '' } }
async function setTarget(id: number | null) { if (!batch.value || busy.value || pending.length || saveError.value || collectedCount.value) return; busy.value = true; try { const view = await photoStudyApi.target(batch.value, id); setBatch(view); await updateRoute(view) } catch (cause) { error.value = photoError(cause) } finally { busy.value = false } }
async function createNotebook(name: string) { if (busy.value || pending.length || saveError.value || collectedCount.value) return; busy.value = true; try { const book = await photoStudyApi.createNotebook(name); notebooks.value = [...notebooks.value, book]; if (batch.value) { const view = await photoStudyApi.target(batch.value, book.id); setBatch(view); await updateRoute(view) } } catch (cause) { error.value = photoError(cause) } finally { busy.value = false } }
async function collect(ids: string[]) {
  if (!batch.value || !ids.length || busy.value || pending.length || saveError.value) return
  const intent = collectionIntent = photoCollectionIntent(batch.value, ids, collectionIntent)
  if (!intent) return
  busy.value = true; activity.value = '正在逐题收录…'; error.value = ''; let completed = false
  try {
    const results = await photoStudyApi.collect(intent)
    const saved = results.filter(item => item.wrongQuestionId && !item.error).length
    const failures = results.filter(item => item.error)
    collectionMessage.value = `已收录 ${saved} 道，失败 ${failures.length} 道。`
    if (failures.length) {
      error.value = failures.map(item => item.error).join('；')
      if (failures.some(item => /更新|重新加载/.test(item.error || ''))) collectionIntent = null
    }
    setBatch(await photoStudyApi.batch(intent.batchId))
    if (!failures.length) collectionIntent = null
    completed = !failures.length && batch.value?.status === 'completed'
  } catch (cause) {
    error.value = photoError(cause)
    if (/更新|重新加载/.test(error.value)) { collectionIntent = null; await checkLatest() }
    else if (!hasLocalChanges()) {
      try { const view = await photoStudyApi.batch(intent.batchId); setBatch(view); if (intent.candidates.every(item => view.candidates.find(candidate => candidate.id === item.id)?.status === 'collected')) collectionIntent = null }
      catch { /* Keep the original request identity for retry. */ }
    }
  } finally { busy.value = false; activity.value = '' }
  if (completed && !manualSingle.value) await goNotebook()
}
async function goNotebook() { await router.push({ path: '/student/wrong-book', query: { book: 'list', status: 'pending', notebook: batch.value?.targetNotebookId ? String(batch.value.targetNotebookId) : undefined } }) }
function completeModeSwitch(value: PhotoMode) { mode.value = value; if (batch.value?.mode !== value) { patchQueue.discard(); cardDirty.value = false; collectionIntent = null; stage.value = 'capture' }; void replaceInternalRoute({ path: route.path, query: { ...route.query, mode: value, batch: undefined } }); if (value === 'collect') { initializing.value = true; void refreshDrafts().catch(cause => { error.value = photoError(cause) }).finally(() => { initializing.value = false }) } }
function askLeave(target: typeof leaveTarget.value) { returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null; leaveTarget.value = target }
function onLeaveKeydown(event: KeyboardEvent) { if (event.key === 'Escape') { event.preventDefault(); leaveTarget.value = null; return }; if (event.key !== 'Tab') return; const buttons = [...(leaveDialog.value?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') || [])]; if (!buttons.length) return; const first = buttons[0], last = buttons.at(-1)!; if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() } else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() } }
function switchMode(value: PhotoMode) { if (value === mode.value) return; if (busy.value || hasLocalChanges()) { askLeave({ kind: 'mode', mode: value }); return }; completeModeSwitch(value) }
function close() { if (busy.value || hasLocalChanges()) { askLeave({ kind: 'close' }); return }; void router.push(returnTo.value) }
function discardAndLeave() { if (!leaveTarget.value || patchQueue.saving || busy.value) return; const target = leaveTarget.value; leaveTarget.value = null; patchQueue.discard(); cardDirty.value = false; collectionIntent = null; if (target.kind === 'mode' && target.mode) completeModeSwitch(target.mode); else void router.push(target.kind === 'route' ? target.path! : returnTo.value) }
async function resumeSavedMap() {
  if (!manualSingle.value || !currentCandidate.value) return
  if (currentCandidate.value.status === 'ready') { stage.value = 'review'; return }
  if (currentCandidate.value.status !== 'collected') return
  busy.value = true
  try { await openCropCoach(currentCandidate.value) }
  catch (cause) { error.value = photoError(cause) }
  finally { busy.value = false; activity.value = '' }
}
async function resumeDraft(view: BatchView) { setBatch(view); await updateRoute(view); await resumeSavedMap() }
function startNew() { stage.value = 'capture' }
async function loadMoreDrafts() { if (nextDraftOffset.value === null || loadingDrafts.value) return; loadingDrafts.value = true; try { const result = await photoStudyApi.drafts(nextDraftOffset.value); drafts.value.push(...result.items); nextDraftOffset.value = result.nextOffset } catch (cause) { error.value = photoError(cause) } finally { loadingDrafts.value = false } }
async function refreshDrafts() { const result = await photoStudyApi.drafts(0); drafts.value = result.items; nextDraftOffset.value = result.nextOffset; if (result.items.length) stage.value = 'draft-choice' }
function beforeUnload(event: BeforeUnloadEvent) { if (busy.value || hasLocalChanges()) { event.preventDefault(); event.returnValue = '' } }
onBeforeRouteLeave(to => { if (internalRoutePath === to.fullPath) return; if (!busy.value && !hasLocalChanges()) return; askLeave({ kind: 'route', path: to.fullPath }); return false })
onBeforeRouteUpdate(async to => {
  const next = { batch: typeof to.query.batch === 'string' ? to.query.batch : null, mode: validMode(to.query.mode) }
  const decision = photoRouteDecision({ batch: typeof route.query.batch === 'string' ? route.query.batch : null, mode: mode.value }, next, hasLocalChanges(), busy.value, internalRoutePath === to.fullPath)
  if (decision === 'internal' || decision === 'same') return
  if (decision === 'block') { askLeave({ kind: 'route', path: to.fullPath }); return false }
  try {
    if (next.batch) { const view = await photoStudyApi.batch(next.batch); patchQueue.discard(); cardDirty.value = false; collectionIntent = null; reviewKey.value++; mode.value = view.mode; setBatch(view) }
    else { const result = next.mode === 'collect' ? await photoStudyApi.drafts(0) : null; patchQueue.discard(); cardDirty.value = false; collectionIntent = null; reviewKey.value++; mode.value = next.mode; pageId.value = null; candidateId.value = null; stage.value = result?.items.length ? 'draft-choice' : 'capture'; if (result) { drafts.value = result.items; nextDraftOffset.value = result.nextOffset } }
  } catch (cause) { error.value = photoError(cause); return false }
})
onMounted(async () => { mobileQuery.addEventListener('change', updateMobile); window.addEventListener('beforeunload', beforeUnload); try { if (typeof route.query.batch === 'string') { const view = await photoStudyApi.batch(route.query.batch); mode.value = view.mode; setBatch(view); if ((view.collectionStyle === 'manual_single' ? view.collectionStyle : undefined) !== route.query.collectionStyle) await updateRoute(view); await resumeSavedMap() } else if (mode.value === 'collect') await refreshDrafts() } catch (cause) { error.value = photoError(cause) } finally { initializing.value = false } })
onUnmounted(() => { disposed = true; patchQueue.discard(); mobileQuery.removeEventListener('change', updateMobile); window.removeEventListener('beforeunload', beforeUnload); Object.values(imageUrls).forEach(url => URL.revokeObjectURL(url)) })
watch(() => stage.value === 'review' && !manualSingle.value, needed => { if (needed && !notebooks.value.length) void loadNotebooks() })
watch(() => route.query.batch, () => { collectionMessage.value = '' })
watch(() => [pending.length, currentCandidate.value?.selected, collectedCount.value], () => { if (manualSingle.value && (stage.value === 'crop' || stage.value === 'review') && !pending.length && !saveError.value && collectedCount.value && !batch.value?.candidates.some(item => item.selected && item.status !== 'collected')) stage.value = 'collected' })
watch(leaveTarget, async target => { await nextTick(); if (target) leaveDialog.value?.querySelector<HTMLButtonElement>('button')?.focus(); else if (returnFocus?.isConnected) returnFocus.focus() })
</script>
<style scoped>
.photo-study{min-width:0;max-width:1440px;margin:0 auto;display:grid;gap:16px;padding:20px 20px calc(32px + env(safe-area-inset-bottom));color:var(--color-text-primary)}.photo-header{display:flex;align-items:center;gap:16px}.photo-header h1{font-size:24px;margin:0;flex:1;color:var(--color-brand-ink)}.photo-header button,.desktop-upload button,.page-switch button,.zoom-actions button,.draft-choice button,.notice button{min-height:44px;padding:8px 14px;border:1px solid var(--color-control-border);border-radius:10px;background:var(--color-bg-card);color:var(--color-text-primary);font:inherit;cursor:pointer}.desktop-upload{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:16px;padding:16px;border:1px dashed var(--color-control-border);border-radius:16px;background:var(--color-bg-card)}.upload-target p{margin:4px 0 12px;color:var(--color-text-secondary)}.desktop-modes{display:flex;align-items:center;gap:8px}.desktop-modes button[aria-pressed=true],.page-switch button[aria-pressed=true]{background:var(--color-primary-bg);border-color:var(--color-primary);font-weight:700}.photo-workspace{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(300px,.8fr);align-items:start;gap:20px}.original-panel{min-width:0}.page-switch,.zoom-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px}.zoom-window{max-height:55vh;overflow:auto;border:1px solid var(--color-border);border-radius:10px}.zoom-window img{display:block;max-width:none}.notice,.draft-choice{padding:16px;border:1px solid var(--color-border);border-radius:12px;background:var(--color-bg-card)}.notice.error{border-color:var(--el-color-danger);color:var(--el-color-danger)}.leave-choice{position:fixed;inset:0;z-index:1100;display:flex;flex-wrap:wrap;align-content:center;justify-content:center;gap:12px;border-radius:0;text-align:center}.leave-choice p{flex-basis:100%;margin:0}.draft-choice div{display:flex;flex-wrap:wrap;gap:10px}button:focus-visible{outline:3px solid var(--color-focus-ring);outline-offset:2px}button:disabled{opacity:.5;cursor:not-allowed}
.manual-crop,.manual-review{display:grid;gap:16px;min-width:0;max-width:900px}.manual-review{width:100%;max-width:760px;margin:0 auto}.crop-preview{display:grid;gap:10px;min-width:0;padding:16px;border:1px solid var(--color-border);border-radius:12px;background:var(--color-bg-card)}.crop-preview-frame{position:relative;overflow:hidden;background:var(--color-bg-secondary)}.crop-preview-frame img{position:absolute;max-width:none;object-fit:fill}.manual-primary{min-height:44px;padding:10px 18px;border:0;border-radius:var(--radius-button);background:var(--gradient-sun);color:var(--color-text-on-bright);font:inherit;font-weight:700;cursor:pointer}.manual-primary:disabled{opacity:.5;cursor:not-allowed}
.manual-result{display:grid;gap:16px;max-width:900px;min-width:0}.manual-original{display:block;max-width:100%;max-height:55vh;object-fit:contain;margin:auto;border-radius:12px}.manual-actions{display:flex;gap:10px;flex-wrap:wrap}.manual-actions button{min-height:44px;padding:10px 18px;border-radius:var(--radius-button);font:inherit;cursor:pointer}.manual-actions button:first-child{border:1px solid var(--color-control-border);background:var(--color-bg-card);color:var(--color-text-primary)}
@media(max-width:768px){.photo-study{padding:12px 12px calc(24px + env(safe-area-inset-bottom))}.desktop-upload{display:none}.photo-workspace{grid-template-columns:minmax(0,1fr)}.photo-header h1{font-size:19px}.zoom-window{max-height:45vh}}
.crop-actions-panel{display:grid;align-content:start;gap:10px;min-width:0;position:sticky;bottom:0;padding:8px 0 calc(8px + env(safe-area-inset-bottom));background:var(--color-bg-page,var(--color-bg-card));z-index:2}.crop-hint{margin:0;text-align:center;font-size:13px;color:var(--color-text-secondary)}
.is-manual :deep(.region-stage){background:var(--color-bg-secondary);border:1px solid var(--color-border)}
.is-manual :deep(.region-box){background:color-mix(in srgb,var(--color-primary) 16%,transparent);color:var(--color-text-primary)}
.is-manual :deep(.region-box span),.is-manual :deep(.gesture-handle){color:var(--color-text-on-bright)}
.is-manual .crop-preview-frame{border-radius:var(--radius-button)}
.is-manual .crop-actions-panel>button:not(.manual-primary){min-height:44px;padding:10px 16px;border:1px solid var(--color-control-border);border-radius:var(--radius-button);background:var(--color-bg-card);color:var(--color-text-regular);font:inherit;cursor:pointer}
@media(min-width:769px){
  .photo-study.is-manual{width:100%;max-width:1200px;padding:0;gap:12px;align-content:start}
  .is-manual .photo-header{padding-bottom:8px;border-bottom:1px solid var(--color-border)}
  .is-manual .photo-header button{border-color:transparent;background:transparent;color:var(--color-text-secondary)}
  .is-manual .photo-header h1{font-size:24px;font-weight:700}
  .is-manual.is-capture .desktop-upload{display:grid;grid-template-columns:minmax(0,1fr);place-items:center;min-height:360px;width:100%;max-width:760px;margin:40px auto;box-sizing:border-box;padding:48px 32px;border:1px dashed var(--color-control-border);border-radius:var(--radius-lg);background:var(--color-bg-card)}
  .is-manual .upload-target{display:grid;justify-items:center;gap:20px;text-align:center;min-width:0}
  .is-manual .upload-icon{width:52px;height:52px;color:var(--color-secondary-dark);padding:18px;box-sizing:content-box;border-radius:20px;background:var(--color-secondary-bg)}
  .is-manual .upload-target strong{font-size:22px;font-weight:650;color:var(--color-text-primary)}
  .is-manual .upload-target p{font-size:14px;margin:0;line-height:1.7}
  .is-manual .upload-target button{min-width:160px;min-height:48px;border:0;border-radius:var(--radius-button);background:var(--gradient-sun);color:var(--color-text-on-bright);font-weight:700}
  .is-manual .upload-target button:hover:not(:disabled){filter:brightness(.96)}
  .is-manual .manual-crop,.is-manual .manual-result{max-width:none}
  .is-manual .photo-workspace{grid-template-columns:minmax(0,1.2fr) minmax(300px,.8fr);gap:24px}
  .is-manual .manual-result{grid-template-columns:minmax(0,1.2fr) minmax(300px,.8fr);align-items:start;column-gap:24px}
  .is-manual .manual-result>.original-panel{grid-row:1 / 3;padding:24px;background:var(--color-bg-card);border:1px solid var(--color-border);border-radius:var(--radius-lg)}
  .is-manual .manual-result>.notice{margin:0}
}
@media(min-width:1024px){
  .is-manual .manual-crop{width:100%;max-width:760px;margin:0 auto;gap:12px}
  .manual-crop>.notice{grid-column:1 / -1}
}
</style>
