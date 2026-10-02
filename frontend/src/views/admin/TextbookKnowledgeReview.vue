<template>
  <div class="textbook-review">
    <header class="page-topbar">
      <h1>教材识别复核</h1>
      <div class="toolbar">
        <label for="review-grade">年级</label>
        <select id="review-grade" v-model="selectedGradeId" :disabled="loadingBooks || !books.length" @change="chooseGrade">
          <option :value="null">全部年级</option>
          <option v-for="grade in gradeOptions" :key="grade.id" :value="grade.id">{{ grade.name }}</option>
        </select>
        <label for="review-subject">学科</label>
        <select id="review-subject" v-model="selectedSubjectId" :disabled="loadingBooks || !books.length" @change="chooseSubject">
          <option :value="null">全部学科</option>
          <option v-for="subject in subjectOptions" :key="subject.id" :value="subject.id">{{ subject.name }}</option>
        </select>
        <label for="review-book">教材</label>
        <select id="review-book" v-model="selectedCourseId" :disabled="loadingBooks || !filteredBooks.length" @change="chooseBook">
          <option v-for="book in filteredBooks" :key="book.courseId" :value="book.courseId">{{ book.textbookName }}（{{ book.courseName }}）</option>
        </select>
        <span v-if="loadingBooks" class="muted">正在读取教材…</span>
      </div>
    </header>

    <div v-if="listError" class="notice error" role="alert">{{ listError }} <button type="button" @click="loadBooks">重试</button></div>

    <div v-if="!loadingBooks && !filteredBooks.length && !listError" class="notice">{{ books.length ? '当前筛选条件下没有教材。' : '当前权限范围内暂无已建课程教材。' }}</div>
    <div v-else-if="filteredBooks.length" class="workspace">
      <aside class="tree" aria-label="教材章节与知识点">
        <h2>章节 → 知识点</h2>
        <p v-if="selectedBook && !pointOrder.length" class="muted">这本教材的课程暂无知识点。</p>
        <div v-if="selectedBook" class="book-root">{{ selectedBook.textbookName }}</div>
        <template v-for="chapter in selectedBook?.chapters || []" :key="chapter.id">
          <div v-for="row in flattenChapter(chapter)" :key="row.key" class="tree-row" :style="{ paddingLeft: `${row.depth * 14}px` }">
            <div v-if="row.chapter" class="chapter-label">{{ row.chapter.title }}</div>
            <button v-else-if="row.point" type="button" class="point-button" :class="{ active: selectedPointId === row.point.id }" :aria-current="selectedPointId === row.point.id ? 'true' : undefined" @click="selectPoint(row.point.id)">
              <span class="dot" :class="row.point.status" aria-hidden="true"></span><span>{{ row.point.name }}</span>
            </button>
          </div>
        </template>
        <section v-if="selectedBook?.offlineSections?.length"><h3>原书独立内容 · 未建课时绑定</h3><button v-for="node in selectedBook.offlineSections" :key="node.sectionCode" class="point-button" type="button" @click="selectOffline(node.sectionCode)">{{ node.sectionCode }} {{ node.title }}</button></section>
      </aside>

      <main class="main">
        <article v-if="selectedPointId" class="paper">
          <div v-if="loadingDetail" class="notice">正在读取知识点完整正文…</div>
          <div v-else-if="detailError" class="notice error" role="alert">{{ detailError }} <button type="button" @click="refreshDetail">重试</button></div>
          <template v-else-if="detail">
            <div class="paper-head">
              <div><h2>{{ detail.name }}</h2></div>
              <div class="head-actions"><button type="button" :disabled="loadingDetail" @click="refreshDetail">刷新详情</button><button ref="sourceTriggerButton" class="source-trigger" type="button" :disabled="!detail.source && !detail.structure" @click="openSource(undefined, !!detail.structure)">对照教材原书 ↗</button></div>
            </div>
            <section v-if="detail.structure" class="structured-content" aria-label="教材结构候选">
              <h3>教材内容结构 · 待人工复核</h3>
              <p class="notice">这份结构候选独立于旧知识点复核结论，尚未核准。AI整理的讲解和关联待确认；练习缺原书答案，不能评分。例题原书解答单独保留。</p>
              <section v-if="detail.structure.reviewReferences?.length" class="semantic-point"><h4>复用已学知识点 · 关联待核</h4><p>本节点是复习或实践，以下引用对应教学小节的知识点候选，不另造定义。逐题引用保留在题目下方，知识点整理及关系尚待人工确认。完整讲解请从左侧打开所列小节。</p><ul><li v-for="reference in detail.structure.reviewReferences" :key="reference.knowledgePointKey">{{ reference.sectionCode }} · {{ reference.name }}</li></ul></section>
              <label>查看内容 <select v-model="selectedStructurePoint"><option value="">本节全部栏目（原书顺序）</option><option v-for="point in detail.structure.knowledgePoints" :key="point.key" :value="point.key">{{ point.name }}</option></select></label>
              <p v-if="selectedStructurePoint" class="muted">展示该知识点候选引用的完整原文及关联题目；知识点粒度和题目关联仍待确认。</p>
              <section v-for="point in visibleSemanticPoints" :key="point.key" class="semantic-point" aria-label="知识点AI整理">
                <h4>{{ point.name }} <small>AI整理 · 待人工确认</small></h4>
                <p><strong>学习目标：</strong>{{ point.aiExplanation!.goal }}</p>
                <div class="rich-body" v-html="renderRichMarkdown(point.aiExplanation!.text)"></div>
                <details><summary>{{ point.sourceReview === 'source_checked' ? '教材依据 · 已对照原页，待人工确认' : '教材依据 · OCR待校对' }}</summary><div class="rich-body" v-html="renderRichMarkdown(point.definition!)"></div><p>精确原页与完整上下文见下方引用正文。</p></details>
              </section>
              <article v-for="block in visibleStructureBlocks" :key="block.key" class="structure-block">
                <header><strong>{{ block.column }}</strong><span>{{ roleLabel(block.role) }} · 物理第 {{ (block.sourcePages || [block.pageNumber]).join('、') }} 页 · {{ block.state === 'source_checked' ? '已对照原页，待人工确认' : '自动候选，未校对' }}</span><button type="button" @click="openSource(block.pageNumber, true)">查看原页</button></header>
                <div class="rich-body" v-html="renderRichMarkdown(block.text)"></div>
                <figure v-for="figure in blockFigures(block.figureKeys)" :key="figure.key">
                  <img v-if="figure.imageData" :src="figure.imageData" :alt="figure.caption" />
                  <figcaption>{{ figure.caption }}{{ figure.labels.length ? ` · 图内标注：${figure.labels.join('、')}` : '' }}</figcaption>
                  <button v-if="!figure.imageData" type="button" @click="openSource(figure.pageNumber, true)">配图区域待核，查看原页</button>
                </figure>
                <section v-for="question in blockQuestions(block.key)" :key="question.key" class="question-relation" aria-label="题目结构候选"><p>{{ question.kind === 'example' ? '原例题' : question.kind === 'worked_activity' ? '原书活动与推理' : '练习' }} · 类型：{{ questionTypeLabel(question.type) }} · 对应知识点：{{ question.knowledgePointKeys.map(pointName).join('；') || '尚未归属' }} · 关系待人工确认<span v-if="question.optional"> · {{ question.sourceMarker }}原书选做</span></p><p>{{ question.answerState === 'original_solution' ? '原书完整解答已关联' : question.answerState === 'original_partial' ? '原书提供部分思考/解答，完整答案缺失' : '原书未提供解答' }} · AI答案未生成 · 不可评分</p><details v-if="question.parts?.length"><summary>子问结构 · {{ question.parts.length }} 项</summary><div v-for="part in question.parts" :key="part.key" :style="{ marginLeft: part.parentKey ? '20px' : '0' }"><strong>{{ part.label }}<span v-if="part.optional">{{ part.sourceMarker }}选做</span>：</strong><span v-html="renderRichMarkdown(part.text)"></span></div></details><ul v-if="question.options?.length"><li v-for="option in question.options" :key="option.key">{{ option.key }}. {{ option.text }}</li></ul><details v-if="question.originalSolutionText"><summary>原书部分解答</summary><div v-html="renderRichMarkdown(question.originalSolutionText)"></div></details><details v-if="question.procedureSteps?.length"><summary>原书操作步骤（属于同一道题）</summary><ol><li v-for="step in question.procedureSteps" :key="step">{{ step }}</li></ol></details></section>
                <p v-if="exampleSolution(block.key)" class="question-relation">{{ block.role !== 'solution' ? '本例/活动的原书解答已保存，见对应解答段落' : '对应原书例题已保存；此段为原书解答，不是AI补写答案' }}</p>
              </article>
              <details v-if="visiblePagePreviews.length" class="page-previews"><summary>原书整页对照 · {{ visiblePagePreviews.length }} 页</summary><p>下列为原PDF整页图；精确配图引用见上方正文。请对照完整原页进行人工复核。</p><figure v-for="page in visiblePagePreviews" :key="page.pageNumber"><button type="button" @click="openSource(page.pageNumber, true)">物理第 {{ page.pageNumber }} 页 · 打开清晰原PDF</button><img :src="page.imageData" :alt="'原书整页预览，物理第'+page.pageNumber+'页'" loading="lazy" /></figure></details>
              <details><summary>本节未核项与来源版本</summary><ul><li v-for="issue in detail.structure.issues" :key="issue">{{ issue }}</li></ul><p>{{ detail.structure.source.bindingScope === 'course_source_anchor' ? '原书身份锚（本节点无课时绑定）' : '课程绑定' }}：{{ detail.structure.source.bindingDocumentVersionRef }}；候选OCR版本：{{ detail.structure.source.contentDocumentVersionRef }}；候选规范清单：{{ detail.structure.source.manifestHash }}；原PDF：{{ detail.structure.source.pdfHash }}</p></details>
            </section>
            <details v-if="detail.structure && !selectedOfflineCode" class="legacy-body"><summary>查看原先保存的知识点正文与复核记录（不代表结构候选已通过）</summary><div class="rich-body" v-html="renderedDescription"></div></details>
            <div v-if="!detail.structure" class="reading" aria-label="知识点完整正文">
              <div v-if="detail.bodyState === 'missing' || !detail.description?.trim()" class="notice">正文缺失／不足以复核。可标记“有问题”并说明缺漏，暂不能通过。</div>
              <div v-else class="rich-body" v-html="renderedDescription"></div>
              <p class="body-end">— 本知识点正文结束 —</p>
            </div>
            <section v-if="!selectedOfflineCode" class="review" aria-label="复核这个知识点">
              <div class="review-heading"><h3>{{ detail.structure ? '原先知识点复核记录（不核准结构候选）' : '复核这个知识点' }} · {{ statusLabel(detail.review.status) }}</h3></div>
              <div class="source-status" :class="{ warning: !detail.canPass }">
                <strong>来源：{{ sourceLabel(detail) }}</strong>
                <p v-if="detail.source">当前仅是课时对应教材小节的候选，尚未核定知识点精确出处。版本 {{ detail.source.documentVersionRef }}{{ detail.source.pageNumber ? ` · 第 ${detail.source.pageNumber} 页` : ' · 无精确页码' }}。</p>
                <p v-else>{{ sourceReasonLabel(detail.sourceReason) }}。可记录问题，暂不能通过。</p>
              </div>
              <label v-if="detail.canPass && detail.source" class="source-confirm">
                <input v-model="sourceConfirmed" type="checkbox" :disabled="!sourceViewed" />
                我已打开原书，核对并确认此知识点对应当前候选小节
              </label>
              <p v-if="detail.canPass && !sourceViewed" class="muted">请先点击“对照教材原书”，确认后才能通过。</p>
              <label class="note-label" for="review-note">复核备注</label>
              <textarea id="review-note" v-model="note" rows="3" placeholder="有问题时，请写明遗漏或识别错误的位置…"></textarea>
              <div class="actions">
                <button type="button" class="primary" :disabled="saving || !canSubmitPass" @click="saveReview('pass')">✓ 通过</button>
                <button type="button" :disabled="saving" @click="saveReview('problem')">标记有问题</button>
                <button type="button" :disabled="saving" @click="saveReview('pending')">重置为待复核</button>
                <button type="button" class="next" :disabled="nextPointId === null" @click="selectPoint(nextPointId!)">下一个知识点 →</button>
              </div>
              <p v-if="saveError" class="feedback error" role="alert">{{ saveError }}</p>
              <p v-if="saveSuccess" class="feedback" role="status">复核结论已保存。</p>
            </section>
          </template>
        </article>
        <div v-else class="notice">请选择左侧知识点查看完整正文。</div>
      </main>
    </div>

    <div v-if="sourceOpen" class="source-mask" @click.self="closeSource()" @keydown.esc.prevent="closeSource()" @keydown.tab="trapSourceFocus">
      <aside class="source-drawer" role="dialog" aria-modal="true" aria-label="教材原书对照">
        <div class="drawer-head"><h2>教材原书对照</h2><button ref="sourceCloseButton" class="source-close" type="button" @click="closeSource()">关闭 ×</button></div>
        <p class="notice">原书对照以当前打开内容的物理页为准；结构候选、课程绑定和规范清单版本分别记录，尚未人工核准。</p>
        <p class="muted">键盘阅读原书后，可按 Shift+Tab 返回关闭按钮，按 Escape 关闭对照。</p>
        <p v-if="sourceLoading" class="muted">正在读取当前教材原书…</p>
        <p v-if="sourceError" class="error" role="alert">{{ sourceError }}</p>
        <iframe v-if="sourceUrl" ref="sourceFrame" :src="sourceUrl" title="教材 PDF 原书" tabindex="0" class="source-frame" @load="markSourceViewed"></iframe>
        <span v-if="sourceUrl" class="focus-return" tabindex="0" aria-hidden="true" @focus="focusSourceStart"></span>
      </aside>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import request from '@/api/request'
import { renderRichMarkdown } from '@/utils/richMarkdown'

type ReviewStatus = 'pass' | 'problem' | 'pending' | 'needs_re_review'
type Point = { id: number; parentId: number; name: string; sortOrder: number; status: ReviewStatus; bodyState: 'present' | 'missing' }
type Chapter = { id: number; parentId: number | null; title: string; type: string; sortOrder: number; knowledgePoints: Point[]; children: Chapter[] }
type Counts = { total: number; pass: number; problem: number; pending: number; needsReReview: number; missingBody: number }
type Book = { courseId: number; courseName: string; gradeId: number; gradeName: string; subjectId: number; subjectName: string; textbookId: number; textbookName: string; counts: Counts; chapters: Chapter[]; offlineSections?: { sectionCode: string; title: string }[] }
type BookPage = { page: number; pageSize: number; total: number; hasMore: boolean; items: Book[] }
type SourceReason = null | 'no_binding' | 'multiple_bindings' | 'stale_version' | 'wrong_knowledge_base' | 'no_section' | 'source_file_missing'
type Structure = { source: { bindingDocumentVersionRef: string; bindingScope?: string; contentDocumentVersionRef: string; manifestHash: string; pdfHash: string }; batchId: string; knowledgePoints: { key: string; name: string; blockKeys: string[]; definition?: string; sourceReview?: string; aiExplanation?: { label: string; text: string; goal: string } }[]; blocks: { key: string; pageNumber: number; role: string; column: string; text: string; figureKeys: string[]; state: string; sourcePages?: number[] }[]; figures: { key: string; caption: string; pageNumber: number; labels: string[]; imageData?: string }[]; questions: { key: string; blockKeys: string[]; knowledgePointKeys: string[]; kind?: string; type?: string; answerState?: string; analysisBlockKeys?:string[]; optional?:boolean;sourceMarker?:string; parts?: {key:string;label:string;text:string;parentKey?:string;optional?:boolean;sourceMarker?:string}[]; options?: {key:string;text:string}[]; originalSolutionText?:string; procedureSteps?:string[] }[]; issues: string[]; exampleSolutions?: { exampleBlockKey: string; solutionBlockKey: string }[]; pagePreviews?: { pageNumber: number; imageData: string }[]; reviewReferences?: { sectionCode: string; knowledgePointKey: string; name: string }[] }
type Detail = { structure?: Structure | null; id: number; name: string; courseId: number; chapterId: number; path: { id: number; title: string; type: string }[]; description: string | null; bodyState: 'present' | 'missing'; sourcePrecision: 'lesson_candidate' | 'ambiguous' | 'missing'; sourceReason: SourceReason; source: null | { bindingId: number; documentId: number; documentVersionId: number; documentVersionRef: string; sectionVersionRef: string; pageNumber: number | null }; canPass: boolean; review: { status: ReviewStatus; revision: number; reviewedAt: string | null } }
type TreeRow = { key: string; depth: number; chapter?: Chapter; point?: Point }

const selectedStructurePoint = ref('')
const selectedOfflineCode = ref('')
const books = ref<Book[]>([])
const selectedGradeId = ref<number | null>(null)
const selectedSubjectId = ref<number | null>(null)
const selectedCourseId = ref<number | null>(null)
const selectedPointId = ref<number | null>(null)
const detail = ref<Detail | null>(null)
const note = ref('')
const sourceConfirmed = ref(false)
const sourceViewed = ref(false)
const sourceOpen = ref(false)
const sourceUrl = ref<string | null>(null)
const sourceLoading = ref(false)
const sourceError = ref('')
const loadingBooks = ref(false)
const loadingDetail = ref(false)
const saving = ref(false)
const listError = ref('')
const detailError = ref('')
const saveError = ref('')
const saveSuccess = ref(false)
const sourceTriggerButton = ref<HTMLButtonElement | null>(null)
const sourceCloseButton = ref<HTMLButtonElement | null>(null)
const sourceFrame = ref<HTMLIFrameElement | null>(null)
let listRequestId = 0
let detailRequestId = 0
let sourceRequestId = 0
let selectionEpoch = 0

const gradeOptions = computed(() => [...new Map(books.value.map(book => [book.gradeId, { id: book.gradeId, name: book.gradeName }])).values()])
const subjectOptions = computed(() => [...new Map(books.value.filter(book => selectedGradeId.value === null || book.gradeId === selectedGradeId.value).map(book => [book.subjectId, { id: book.subjectId, name: book.subjectName }])).values()])
const filteredBooks = computed(() => books.value.filter(book => (selectedGradeId.value === null || book.gradeId === selectedGradeId.value) && (selectedSubjectId.value === null || book.subjectId === selectedSubjectId.value)))
const selectedBook = computed(() => filteredBooks.value.find(book => book.courseId === selectedCourseId.value) ?? null)
const visibleStructureBlocks = computed(() => {
  const structure=detail.value?.structure
  if (!structure) return []
  if (!selectedStructurePoint.value) return structure.blocks
  const point=structure.knowledgePoints.find(point=>point.key===selectedStructurePoint.value)
  const keys=new Set([...(point?.blockKeys || []),...structure.questions.filter(question=>question.knowledgePointKeys.includes(selectedStructurePoint.value)).flatMap(question=>[...question.blockKeys,...(question.analysisBlockKeys || [])])])
  for(const link of structure.exampleSolutions || []){ if(keys.has(link.exampleBlockKey) || keys.has(link.solutionBlockKey)){ keys.add(link.exampleBlockKey); keys.add(link.solutionBlockKey) } }
  for(const question of structure.questions){if(question.blockKeys.some(key=>keys.has(key)))for(const key of question.analysisBlockKeys || [])keys.add(key)}
  return structure.blocks.filter(block=>keys.has(block.key))
})
const visiblePagePreviews = computed(() => { const pages=new Set(visibleStructureBlocks.value.flatMap(block=>block.sourcePages || [block.pageNumber])); return detail.value?.structure?.pagePreviews?.filter(page=>!selectedStructurePoint.value || pages.has(page.pageNumber)) || [] })
const visibleSemanticPoints = computed(() => detail.value?.structure?.knowledgePoints.filter(point=>point.aiExplanation && (!selectedStructurePoint.value || point.key === selectedStructurePoint.value)) || [])
function exampleSolution(key: string) { return detail.value?.structure?.exampleSolutions?.find(link=>link.exampleBlockKey === key || link.solutionBlockKey === key) }
function blockFigures(keys: string[]) { return detail.value?.structure?.figures.filter(figure=>keys.includes(figure.key)) || [] }
function blockQuestions(key: string) { return detail.value?.structure?.questions.filter(question=>question.blockKeys.includes(key)) || [] }
function roleLabel(role: string) { return ({ explanation:'知识讲解', activity:'探究活动', example:'例题', solution:'解答', exercise:'练习', review:'回顾/复习', unclassified:'内容角色待核' } as Record<string,string>)[role] || '待核' }
const renderedDescription = computed(() => detail.value?.description ? renderRichMarkdown(detail.value.description) : '')
const pointOrder = computed(() => selectedBook.value?.chapters.flatMap(chapter => flattenChapter(chapter).flatMap(row => row.point ? [row.point.id] : [])) ?? [])
const nextPointId = computed(() => {
  const index = pointOrder.value.indexOf(selectedPointId.value ?? -1)
  return index >= 0 ? pointOrder.value[index + 1] ?? null : null
})
const canSubmitPass = computed(() => !!(detail.value?.canPass && detail.value.source && sourceViewed.value && sourceConfirmed.value))

function flattenChapter(chapter: Chapter, depth = 0): TreeRow[] {
  return [
    { key: `chapter-${chapter.id}`, depth, chapter },
    ...chapter.knowledgePoints.map(point => ({ key: `point-${point.id}`, depth: depth + 1, point })),
    ...chapter.children.flatMap(child => flattenChapter(child, depth + 1)),
  ]
}

function statusLabel(status: ReviewStatus): string {
  return ({ pass: '已通过', problem: '有问题', pending: '待复核', needs_re_review: '需重新复核' })[status]
}

function sourceReasonLabel(reason: SourceReason): string {
  return ({ no_binding: '课时尚未绑定教材小节', multiple_bindings: '课时存在多个候选来源', stale_version: '来源不是当前就绪版本', wrong_knowledge_base: '来源不属于本课程教材知识库', no_section: '绑定缺少教材小节', source_file_missing: '原书文件缺失或校验失败' } as Record<string, string>)[reason ?? ''] ?? '没有可核查的教材来源'
}

function sourceLabel(item: Detail): string {
  return item.source ? '课时级候选小节' : sourceReasonLabel(item.sourceReason)
}

async function loadBooks() {
  const requestId = ++listRequestId
  loadingBooks.value = true
  listError.value = ''
  const all: Book[] = []
  let page = 1
  let hasMore = true
  try {
    while (hasMore) {
      const response = await request.get('/courses-admin/textbook-reviews', { params: { page, pageSize: 20 } }) as { data: BookPage }
      const result = response.data
      if (requestId !== listRequestId) return
      all.push(...result.items)
      hasMore = result.hasMore
      page += 1
    }
    books.value = all
    if (selectedGradeId.value !== null && !all.some(book => book.gradeId === selectedGradeId.value)) selectedGradeId.value = null
    if (selectedSubjectId.value !== null && !subjectOptions.value.some(subject => subject.id === selectedSubjectId.value)) selectedSubjectId.value = null
    if (!filteredBooks.value.some(book => book.courseId === selectedCourseId.value)) selectedCourseId.value = filteredBooks.value[0]?.courseId ?? null
    if (!pointOrder.value.includes(selectedPointId.value ?? -1)) selectPoint(pointOrder.value[0] ?? null)
  } catch (error: unknown) {
    if (requestId === listRequestId) {
      const status = (error as { response?: { status?: number } })?.response?.status
      listError.value = status === 403
        ? '当前身份缺少教材读取权限（HTTP 403），请切换有权限的管理员身份。'
        : `教材列表读取失败${status ? `（HTTP ${status}）` : ''}，请重试。`
    }
  } finally {
    if (requestId === listRequestId) loadingBooks.value = false
  }
}

function chooseGrade() {
  selectedSubjectId.value = null
  selectedCourseId.value = filteredBooks.value[0]?.courseId ?? null
  selectPoint(pointOrder.value[0] ?? null)
}

function chooseSubject() {
  selectedCourseId.value = filteredBooks.value[0]?.courseId ?? null
  selectPoint(pointOrder.value[0] ?? null)
}

function chooseBook() {
  selectPoint(pointOrder.value[0] ?? null)
}

function selectPoint(pointId: number | null) {
  selectedOfflineCode.value = ''
  ++selectionEpoch
  ++detailRequestId
  closeSource(false)
  selectedPointId.value = pointId
  detail.value = null
  note.value = ''
  sourceConfirmed.value = false
  sourceViewed.value = false
  detailError.value = ''
  saveError.value = ''
  saveSuccess.value = false
  if (pointId !== null) void loadDetail(pointId)
}

function pointName(key: string) { return detail.value?.structure?.knowledgePoints.find(p=>p.key===key)?.name || detail.value?.structure?.reviewReferences?.find(p=>p.knowledgePointKey===key)?.name || key }
function questionTypeLabel(type?: string) { return ({calculation:'计算',proof:'证明',construction:'作图',choice:'选择',single_choice:'单项选择',fill:'填空',fill_blank:'填空',true_false:'判断',matching:'匹配',application:'应用',exploration:'探究',classification:'分类',modeling:'建模',short_answer:'解答',unclassified:'原题，类型待人工确认'} as Record<string,string>)[type || 'unclassified'] || type }
function refreshDetail() { if(selectedOfflineCode.value)void selectOffline(selectedOfflineCode.value);else if(selectedPointId.value)void loadDetail(selectedPointId.value) }
async function selectOffline(code: string) {
  selectPoint(null);selectedOfflineCode.value=code;selectedPointId.value=-1;selectedStructurePoint.value='';loadingDetail.value=true
  const requestId=++detailRequestId
  try{const response=await request.get(`/courses-admin/textbook-reviews/courses/${selectedCourseId.value}/offline-sections/${code}`) as {data:{structure:Structure;courseId:number;title:string}}
    if(requestId!==detailRequestId)return
    detail.value={id:-1,name:`${code} ${response.data.title} · 未建课时绑定`,courseId:response.data.courseId,chapterId:0,path:[],structure:response.data.structure,description:null,bodyState:'present',sourcePrecision:'missing',sourceReason:'no_binding',source:null,canPass:false,review:{status:'pending',revision:0,reviewedAt:null}}
  }catch{if(requestId===detailRequestId)detailError.value='独立原书内容读取失败，请重试。'}finally{if(requestId===detailRequestId)loadingDetail.value=false}
}

async function loadDetail(pointId: number) {
  const requestId = ++detailRequestId
  selectedStructurePoint.value = ''
  closeSource(false)
  sourceConfirmed.value = false
  sourceViewed.value = false
  loadingDetail.value = true
  detailError.value = ''
  try {
    const response = await request.get(`/courses-admin/textbook-reviews/points/${pointId}`) as { data: Detail }
    if (requestId !== detailRequestId || selectedPointId.value !== pointId) return
    detail.value = response.data
  } catch {
    if (requestId === detailRequestId) detailError.value = '知识点详情读取失败，请重试。'
  } finally {
    if (requestId === detailRequestId) loadingDetail.value = false
  }
}

function releaseSourceUrl() {
  if (sourceUrl.value) URL.revokeObjectURL(sourceUrl.value.split('#')[0])
  sourceUrl.value = null
}

function closeSource(restoreFocus = true) {
  const wasOpen = sourceOpen.value
  ++sourceRequestId
  sourceOpen.value = false
  sourceLoading.value = false
  sourceError.value = ''
  releaseSourceUrl()
  if (wasOpen && restoreFocus) void nextTick(() => sourceTriggerButton.value?.focus())
}

function trapSourceFocus(event: KeyboardEvent) {
  if (event.key !== 'Tab') return
  if (event.shiftKey && document.activeElement === sourceCloseButton.value) {
    event.preventDefault()
    const target = sourceFrame.value ?? sourceCloseButton.value
    target?.focus()
  } else if (!event.shiftKey && document.activeElement === sourceCloseButton.value && !sourceFrame.value) {
    event.preventDefault()
  }
}

function focusSourceStart() {
  sourceCloseButton.value?.focus()
}

function markSourceViewed() {
  if (sourceOpen.value && sourceUrl.value && !sourceError.value) sourceViewed.value = true
}

async function openSource(pageNumber?: number, structured = false) {
  const current = detail.value
  if (!current || (structured ? !current.structure : !current.source)) return
  closeSource(false)
  sourceOpen.value = true
  sourceLoading.value = true
  await nextTick()
  sourceCloseButton.value?.focus()
  const requestId = ++sourceRequestId
  try {
    const endpoint = structured ? 'structured-source-file' : 'source-file'
    const params = structured ? { expectedBatchId: current.structure!.batchId } : { expectedVersionRef: current.source!.documentVersionRef }
    const sourcePath=selectedOfflineCode.value ? `/courses-admin/textbook-reviews/courses/${current.courseId}/offline-sections/${selectedOfflineCode.value}/source-file` : `/courses-admin/textbook-reviews/points/${current.id}/${endpoint}`
    const blob = await request.get(sourcePath, { responseType: 'blob', params }) as Blob
    if (requestId !== sourceRequestId || selectedPointId.value !== current.id) return
    if (blob.type && !blob.type.includes('pdf')) throw new Error('非 PDF 文件')
    sourceUrl.value = `${URL.createObjectURL(blob)}#page=${pageNumber || current.source?.pageNumber || 1}`
  } catch {
    if (requestId === sourceRequestId) sourceError.value = '原书读取失败，暂不能确认来源。'
  } finally {
    if (requestId === sourceRequestId) sourceLoading.value = false
  }
}

async function saveReview(decision: 'pass' | 'problem' | 'pending') {
  if (!detail.value || saving.value) return
  if (decision === 'problem' && !note.value.trim()) {
    saveError.value = '请写明发现的问题或缺失原因。'
    return
  }
  if (decision === 'pass' && !canSubmitPass.value) return
  const current = detail.value
  selectedStructurePoint.value = ''
  const pointId = current.id
  const savedSelectionEpoch = selectionEpoch
  saveError.value = ''
  saveSuccess.value = false
  saving.value = true
  try {
    await request.post(`/courses-admin/textbook-reviews/points/${pointId}/review`, {
      decision,
      note: note.value.trim(),
      expectedRevision: detail.value.review.revision,
      ...(decision === 'pass' && sourceConfirmed.value ? { confirmedBindingId: current.source?.bindingId } : {}),
    })
    if (selectedPointId.value !== pointId || selectionEpoch !== savedSelectionEpoch) return
    sourceConfirmed.value = false
    sourceViewed.value = false
    note.value = ''
    saveSuccess.value = true
    await Promise.all([loadDetail(pointId), loadBooks()])
  } catch (error: unknown) {
    if (selectedPointId.value !== pointId || selectionEpoch !== savedSelectionEpoch) return
    const status = (error as { response?: { status?: number } })?.response?.status
    saveError.value = status === 409 ? '复核版本已变化，请刷新详情后重试；备注已保留。' : '复核未保存，请重试；备注已保留。'
  } finally {
    saving.value = false
  }
}

onMounted(() => { void loadBooks() })
onUnmounted(() => { ++listRequestId; ++detailRequestId; closeSource(false) })
</script>

<style scoped>
.textbook-review{color:#263b33;background:#f4f6f4;min-height:100%;padding:12px 16px;box-sizing:border-box;font-size:14px}.textbook-review *{box-sizing:border-box}.page-topbar{display:flex;align-items:center;gap:20px;max-width:1500px;margin:0 auto 10px;flex-wrap:wrap}.page-topbar h1{font-size:20px;line-height:1.3;margin:0;white-space:nowrap}.toolbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0}.toolbar label{font-size:13px;color:#52675a}.toolbar select{width:150px;min-width:0;max-width:100%;height:36px;padding:7px 9px;border:1px solid #d6e0d9;border-radius:6px;background:#fff;color:inherit}.toolbar #review-book{width:240px}.textbook-review > .notice{max-width:1500px;margin:0 auto 10px;padding:10px 12px;border-radius:6px}.workspace{display:grid;grid-template-columns:250px minmax(0,1fr);gap:12px;max-width:1500px;margin:auto}.tree,.paper{background:#fff;border:1px solid #e0e7e1;border-radius:9px}.tree{align-self:start;position:sticky;top:15px;max-height:calc(100vh - 30px);overflow:auto;padding:18px 13px}.tree h2{font-size:14px;margin:0 8px 14px}.book-root{font-weight:700;color:#426049;margin:16px 8px}.tree-row{min-width:0}.chapter-label{font-size:13px;font-weight:650;color:#647a6a;padding:12px 8px 7px}.point-button{display:flex;align-items:start;gap:9px;width:100%;text-align:left;border:0;background:transparent;padding:9px 8px;line-height:1.6;font-size:13px}.point-button.active{background:#e9f3ed;color:#1d6b47;font-weight:650}.dot{width:7px;height:7px;border-radius:50%;background:#c9d2ca;flex:none;margin-top:7px}.dot.pass{background:#31845c}.dot.problem{background:#c4813c}.dot.needs_re_review{background:#bb7333}.main{min-width:0}.paper{overflow:hidden}.paper-head{padding:16px 26px;border-bottom:1px solid #e8ece8;display:flex;justify-content:space-between;align-items:start;gap:15px}.head-actions{display:flex;gap:8px;flex-wrap:wrap}.paper-head h2{font-size:22px;margin:0}.muted{color:#839087;font-size:12px;line-height:1.6}.reading{max-width:980px;margin:0;padding:16px 26px 28px;font-size:16px;line-height:1.95;overflow-x:auto}.rich-body{white-space:normal;overflow-wrap:anywhere}.rich-body :deep(pre),.rich-body :deep(.katex-display),.rich-body :deep(table){max-width:100%;overflow-x:auto}.rich-body :deep(p){margin:10px 0}.rich-body :deep(h2),.rich-body :deep(h3){line-height:1.5;color:#233e2d}.body-end{text-align:center;color:#9aa598;font-size:12px;margin:30px 0 0}.review{padding:20px 26px;background:#fafcf9;border-top:1px solid #e1e8e0}.review-heading{display:flex;justify-content:space-between;gap:12px;align-items:center}.review-heading h3{font-size:15px;margin:0 0 12px}.source-status{border:1px solid #dce7dd;background:#f5f9f5;border-radius:6px;padding:12px 15px;line-height:1.6;margin-bottom:14px}.source-status.warning{border-color:#ead7bf;background:#fff9f1}.source-status p{margin:5px 0 0;color:#647a6a}.source-confirm{display:flex;align-items:start;gap:9px;line-height:1.6;margin-bottom:10px}.source-confirm input{margin-top:4px}.note-label{display:block;font-weight:600;margin:15px 0 7px}.review textarea{display:block;width:100%;resize:vertical;border:1px solid #dce4dc;border-radius:6px;padding:10px 12px;background:#fff;color:inherit}.actions{display:flex;gap:9px;flex-wrap:wrap;margin-top:12px}.next{margin-left:auto}button{font:inherit;cursor:pointer;border:1px solid #d6e0d9;border-radius:6px;background:#fff;color:inherit;padding:9px 13px}button:hover{background:#edf4ee}button.primary{background:#28734f;border-color:#28734f;color:#fff}button.primary:hover{background:#205f42}button:disabled{opacity:.48;cursor:default}button:focus-visible,select:focus-visible,textarea:focus-visible,input:focus-visible{outline:3px solid #9bbfa9;outline-offset:2px}.notice{padding:15px;background:#f6f8f5;line-height:1.7}.error{color:#a1512d}.feedback{margin:12px 0 0;color:#28734f}.source-mask{position:fixed;inset:0;z-index:100;background:#17291f60;display:flex;justify-content:flex-end}.source-drawer{width:min(720px,96vw);height:100%;background:#fff;padding:22px;box-shadow:-8px 0 40px #11251c20;overflow:auto;display:flex;flex-direction:column}.drawer-head{display:flex;align-items:center;justify-content:space-between;gap:15px}.drawer-head h2{font-size:19px}.source-frame{width:100%;min-height:65vh;flex:1;border:1px solid #e1e5dd;margin-top:14px}@media(max-width:850px){.textbook-review{padding:12px}.page-topbar{align-items:stretch;gap:9px}.toolbar{display:grid;grid-template-columns:auto minmax(0,1fr);gap:7px 8px}.toolbar select,.toolbar #review-book{width:100%;max-width:none}.toolbar .muted{grid-column:1 / -1}.workspace{grid-template-columns:minmax(0,1fr)}.tree{position:static;max-height:260px}.paper-head{padding:16px 20px;flex-direction:column}.reading{padding:16px 20px 24px;font-size:16px}.review{padding:20px}.next{margin-left:0}.source-drawer{width:100vw}}
.focus-return { position: absolute; width: 1px; height: 1px; overflow: hidden; opacity: 0; }
</style>

<style scoped>
.structured-content { padding: 24px; }
.page-previews figure { display:inline-block; width:min(100%,340px); margin:12px; vertical-align:top; }
.page-previews img { width:100%; height:auto; display:block; margin-top:8px; }
.semantic-point { border:1px solid #dfe7e2; border-radius:6px; padding:14px; margin:14px 0; line-height:1.8; }
.semantic-point h4 { margin:0 0 8px; }
.semantic-point small { color:#61716a; font-weight:normal; }
.structure-block { border-top: 1px solid #dfe7e2; padding: 20px 0; }
.structure-block header { display:flex; gap:12px; flex-wrap:wrap; align-items:center; margin-bottom:12px; }
.structure-block header span,.question-relation { color:#61716a; font-size:14px; }
.structure-block figure { display:inline-block; margin:12px 18px 12px 0; max-width:100%; }
.structure-block img { max-width:100%; max-height:330px; object-fit:contain; }
.structured-content details p { overflow-wrap:anywhere; }
.legacy-body { padding:20px; border-top:1px solid #dfe7e2; }
</style>
