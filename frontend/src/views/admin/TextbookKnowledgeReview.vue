<template>
  <div class="textbook-review">
    <header class="page-topbar">
      <h1>教材识别复核</h1>
      <div class="toolbar">
        <label for="review-grade">年级</label>
        <select id="review-grade" v-model="selectedGradeId" :disabled="loadingBooks || !reviewFacets.length" @change="chooseGrade">
          <option :value="null">全部年级</option>
          <option v-for="grade in gradeOptions" :key="grade.id" :value="grade.id">{{ grade.name }}</option>
        </select>
        <label for="review-subject">学科</label>
        <select id="review-subject" v-model="selectedSubjectId" :disabled="loadingBooks || !reviewFacets.length" @change="chooseSubject">
          <option :value="null">全部学科</option>
          <option v-for="subject in subjectOptions" :key="subject.id" :value="subject.id">{{ subject.name }}</option>
        </select>
        <label for="review-book">教材</label>
        <select id="review-book" v-model="selectedBookKey" :disabled="loadingBooks || !reviewEntries.length" @change="chooseBook">
          <option v-for="entry in reviewEntries" :key="entry.key" :value="entry.key">{{ entry.title }}</option>
        </select>
        <span v-if="loadingBooks" class="muted">正在读取教材…</span>
      </div>
    </header>

    <div v-if="listError" class="notice error" role="alert">{{ listError }} <button type="button" @click="loadBooks">重试</button></div>

    <div v-if="structuredBookError && !isStructuredDocument" class="notice error structured-book-error" role="alert">{{ structuredBookError }} <button type="button" @click="loadBooks">重读新版</button></div>
    <div v-if="!loadingBooks && !reviewEntries.length && !listError && !isStructuredDocument" class="notice">{{ reviewFacets.length ? '当前筛选条件下没有教材。' : '当前权限范围内暂无教材。' }}</div>
    <section v-else-if="isStructuredDocument" class="native-version-review paper" aria-label="结构化新版教材">
      <header class="native-version-head"><div><h2>{{ structuredBook?.title || '结构化新版教材' }}</h2><p>结构化新版 · 待人工复核 · 不评分</p></div><el-button :loading="loadingBooks || loadingStructuredDocument" @click="loadBooks">重新读取新版</el-button></header>
      <p class="notice">这是结构化教材文档，独立于原课程知识点复核记录；本页阅读不会提交人工核准或评分。</p>
      <p v-if="loadingStructuredDocument || loadingBooks" class="notice" role="status">正在读取结构化新版教材…</p>
      <p v-else-if="structuredBookError || structuredDocumentError" class="notice error" role="alert">{{ structuredBookError || structuredDocumentError }}</p>
      <template v-else-if="structuredDocument">
        <p class="native-version-summary">{{ structuredDocument.counts.chapters }} 个目录分组 · {{ structuredDocument.counts.lessons }} 个单元 · {{ structuredDocument.counts.knowledgePoints }} 个 AI 知识点</p>
        <p class="muted">当前版本：{{ structuredDocument.versionRef }}。原书 PDF 暂无法从此入口打开；下方保留原文、原页位置、配图和题目。</p>
        <p v-if="structuredSourceNotice" class="notice" role="status">{{ structuredSourceNotice }}</p>
        <StructuredTextbookReader :key="structuredDocument.versionRef" :textbook="structuredDocument.textbook" :contents="structuredDocument.contents" @source-page="showStructuredSourceLimit" />
      </template>
    </section>
    <div v-else-if="filteredBooks.length" class="workspace">
      <aside class="tree" :class="{ 'mobile-tree-collapsed': !mobileChapterTreeOpen }" aria-label="教材章节与知识点">
        <el-button class="mobile-tree-toggle" link :aria-expanded="mobileChapterTreeOpen" @click="mobileChapterTreeOpen = !mobileChapterTreeOpen"><span class="chapter-selection-label">章节：{{ detail?.name || selectedBook?.courseName || '选择教材小节' }}</span><span class="chapter-action">{{ mobileChapterTreeOpen ? '收起' : '选择' }}</span></el-button>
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
              <div class="head-actions"><el-button :loading="loadingDetail" @click="refreshDetail">刷新详情</el-button><el-button ref="sourceTriggerButton" class="source-trigger" plain :disabled="!detail.source && !detail.structure" :aria-expanded="detail.structure ? showSourceComparison : sourceOpen" @click="toggleSourceComparison">{{ detail.structure ? (showSourceComparison ? '收起原书对照' : '原书对照') : '对照教材原书 ↗' }}</el-button></div>
            </div>
            <section v-if="detail.structure" class="structured-content" aria-label="教材结构候选">
              <div class="structured-layout" :class="{ 'with-source': showSourceComparison }">
              <aside v-if="showSourceComparison" class="structure-source-panel" aria-label="PDF 原书页对照">
                <div class="source-panel-copy">
                  <h4>PDF 原书页对照</h4>
                  <p>已保存的整页预览用于和当前正文、OCR 原文同屏复核；预览不替代清晰原 PDF。</p>
                  <p v-if="!currentStructurePagePreview">当前正文对应页尚无已保存的整页预览，请打开清晰 PDF 原书进行人工核对。</p>
                  <div v-if="sourceComparisonBlocks.length" class="source-block-select"><label for="source-block">对照内容</label><el-select id="source-block" :model-value="currentSourceBlock?.key" @change="selectSourceBlock"><el-option v-for="(block, index) in sourceComparisonBlocks" :key="block.key" :value="block.key" :label="`${index + 1}. ${block.column} · ${roleLabel(block.role)} · 第 ${(block.sourcePages || [block.pageNumber]).join('、')} 页`" /></el-select></div>
                  <p v-if="currentSourceBlock" class="source-location">原书物理页：{{ (currentSourceBlock.sourcePages || [currentSourceBlock.pageNumber]).join('、') }}</p>
                  <el-button ref="sourcePdfTriggerButton" class="source-pdf-trigger" type="primary" plain :disabled="currentStructurePage === null" @click="openCurrentSource">打开清晰 PDF 原书</el-button>
                </div>
                <details class="source-record">
                  <summary>识别记录与来源版本</summary>
                  <template v-if="currentSourceBlock">
                    <p>{{ currentSourceBlock.column }} · {{ roleLabel(currentSourceBlock.role) }} · {{ currentSourceBlock.state === 'source_checked' ? '已对照原页，待人工确认' : '自动候选，未校对' }}</p>
                    <div class="ocr-source" :class="{ changed: blockHasSourceDifference(currentSourceBlock) }"><h5>OCR 原文<span v-if="blockHasSourceDifference(currentSourceBlock)"> · 与规范正文有差异</span></h5><div v-if="currentSourceBlock.sourceText" class="rich-body" v-html="renderRichMarkdown(currentSourceBlock.sourceText)"></div><p v-else class="muted">本候选未保存独立 OCR 原文；请对照原 PDF。</p></div>
                    <aside v-if="blockHasEditorialIssues(currentSourceBlock)" class="source-editorial-issues"><strong>规范整理记录</strong><ul><li v-for="issue in currentSourceBlock.sourceEditorialIssues || []" :key="issue">{{ issue }}</li></ul></aside>
                    <div v-for="question in sourceBlockQuestions" :key="question.key" class="question-source-record"><p>{{ question.kind === 'example' ? '原例题' : question.kind === 'worked_activity' ? '原书活动与推理' : '练习' }} · 类型：{{ questionTypeLabel(question.type) }}</p><p>对应知识点：{{ question.knowledgePointKeys.length ? question.knowledgePointKeys.map(pointName).join('；') : detail.structure.reviewReferences?.length ? '复用既有知识点，逐题关联待核' : '尚未归属' }} · 关系待人工确认</p><p>{{ question.answerState === 'original_solution' ? '原书完整解答已关联' : question.answerState === 'original_partial' ? '原书提供部分思考/解答，完整答案缺失' : '原书未提供解答' }} · AI答案未生成 · 不可评分</p></div>
                  </template>
                  <ul><li v-for="issue in detail.structure.issues" :key="issue">{{ issue }}</li></ul><p>{{ detail.structure.source.bindingScope === 'course_source_anchor' ? '原书身份锚（本节点无课时绑定）' : '课程绑定' }}：{{ detail.structure.source.bindingDocumentVersionRef }}；候选OCR版本：{{ detail.structure.source.contentDocumentVersionRef }}；候选规范清单：{{ detail.structure.source.manifestHash }}；原PDF：{{ detail.structure.source.pdfHash }}</p>
                </details>
                <figure v-if="currentStructurePagePreview">
                  <img :src="currentStructurePagePreview.imageData" :alt="`原书第 ${currentStructurePagePreview.pageNumber} 页预览`" loading="lazy" />
                  <figcaption>原书第 {{ currentStructurePagePreview.pageNumber }} 页</figcaption>
                </figure>
                <div v-if="currentSourceBlock" class="source-page-list">
                  <el-button v-for="pageNumber in currentSourceBlock.sourcePages || [currentSourceBlock.pageNumber]" :key="pageNumber" type="primary" text size="small" :class="{ active: currentStructurePage === pageNumber }" @click="selectStructurePage(pageNumber)">第 {{ pageNumber }} 页</el-button>
                </div>
              </aside>
              <div class="structured-body">
              <div class="structured-head">
                <div><h3>{{ selectedContentPoint?.name || '教材内容结构' }}</h3><p v-if="isGrade9ReviewableTextbook" class="candidate-state"><strong>候选状态：</strong>待人工复核 · 教材可调用 · 不自动评分</p><p v-else class="candidate-state"><strong>候选状态：</strong>待人工复核 · 未入库 · 不可评分</p></div>
                <div class="content-actions"><el-button v-if="selectedStructurePoint || selectedTeachingThemeKey" type="primary" link @click="showWholeStructure">查看本节全部内容</el-button></div>
              </div>
              <section v-if="teachingThemes.length > 1" class="teaching-theme-selector" aria-label="教学主题目录">
                <div class="teaching-theme-head"><h4>教学主题 <span>({{ teachingThemes.length }})</span></h4><p>先选择教学主题，再核对其知识点、原书正文、教材图和题目。全部仍待人工复核。</p></div>
                <div class="teaching-theme-list">
                  <button v-for="theme in teachingThemes" :key="theme.key" type="button" class="teaching-theme-item" :class="{ active: selectedTeachingThemeKey === theme.key }" :aria-pressed="selectedTeachingThemeKey === theme.key" @click="selectTeachingTheme(theme)">
                    <span class="teaching-theme-order">{{ theme.order }}</span><span class="teaching-theme-name"><strong>{{ theme.name }}</strong><small>原书第 {{ sourcePageSpan(teachingThemeSourcePages(theme)) }} 页 · {{ teachingThemePoints(theme).length }} 个知识点</small></span>
                  </button>
                </div>
              </section>
              <section v-if="detail.structure.knowledgePoints.length" class="knowledge-outline" aria-label="本节知识点目录">
                <label class="mobile-point-select" for="content-point">知识点 <el-select id="content-point" v-model="selectedStructurePoint" @change="chooseStructurePoint"><el-option label="本节全部知识点" value="" /><el-option v-for="point in visibleStructurePoints" :key="point.key" :value="point.key" :label="point.name" /></el-select></label>
                <div class="knowledge-outline-head"><h4>本节知识点 <span>({{ visibleStructurePoints.length }})</span></h4><p v-if="selectedTeachingTheme">当前主题：{{ selectedTeachingTheme.name }} · 原书第 {{ sourcePageSpan(teachingThemeSourcePages(selectedTeachingTheme)) }} 页。点击一个知识点，只查看它关联的原书内容、插图和题目。</p><p v-else>点击一个知识点，只查看它关联的原书内容、插图和题目。</p></div>
                <div class="knowledge-outline-list">
                  <button v-for="(point, index) in visibleStructurePoints" :key="point.key" type="button" class="knowledge-outline-item" :class="{ active: selectedStructurePoint === point.key }" :aria-pressed="selectedStructurePoint === point.key" @click="selectStructurePoint(point)">
                    <span class="knowledge-index">{{ index + 1 }}</span><span class="knowledge-name"><strong>{{ point.name }}</strong><small>{{ pointBlocks(point).length }} 个内容段落</small></span>
                  </button>
                </div>
              </section>
              <p v-else-if="!detail.structure.reviewReferences?.length" class="notice structure-warning">本节尚未形成可复核的知识点关系；当前只显示原书栏目，不能据此视为结构化完成。</p>
              <section v-if="detail.structure.reviewReferences?.length" class="semantic-point review-reference-point"><h4>复用已学知识点 · 关联待核</h4><p>本节点是复习或实践，以下引用对应教学小节的知识点候选，不另造定义。每道题都保留“复用知识点，逐题关联待核”的状态，不把这种引用当作已入库关系；完整讲解请从左侧打开所列小节。</p><ul><li v-for="reference in detail.structure.reviewReferences" :key="reference.knowledgePointKey">{{ reference.sectionCode }} · {{ reference.name }} · 待人工复核</li></ul></section>
              <nav class="content-module-tabs" role="tablist" aria-label="知识点内容模块">
                <button v-for="module in contentModules" :id="`content-tab-${module.id}`" :key="module.id" type="button" role="tab" :aria-selected="selectedContentModule === module.id" aria-controls="content-module-panel" :tabindex="selectedContentModule === module.id ? 0 : -1" @click="selectedContentModule = module.id" @keydown="moveContentTab($event, module.id)">{{ module.label }} <span>{{ module.blocks.length + (module.id === 'explanation' ? pointExplanationCount : 0) }}</span></button>
              </nav>
              <section id="content-module-panel" role="tabpanel" :aria-labelledby="`content-tab-${selectedContentModule}`" tabindex="0">
              <section v-for="point in visibleSemanticPoints" v-if="selectedContentModule === 'explanation' || selectedContentModule === 'original'" :key="point.key" class="semantic-point" aria-label="知识讲解摘要" v-show="point.aiExplanation || (point.definition && !visibleStructureBlocks.some(block => block.role === 'explanation'))">
                <h4 v-if="!selectedStructurePoint">{{ point.name }}</h4>
                <template v-if="point.aiExplanation"><p class="muted">AI整理 · 待人工确认</p><p><strong>学习目标：</strong>{{ point.aiExplanation.goal }}</p><div class="rich-body" v-html="renderRichMarkdown(point.aiExplanation.text)"></div></template>
                <div v-else-if="point.definition" class="rich-body" v-html="renderRichMarkdown(point.definition)"></div>
              </section>
              <figure v-for="figure in unboundPointFigures" :key="figure.key" class="point-figure">
                <img v-if="figure.imageData" :src="figure.imageData" :alt="figure.caption" />
                <figcaption>{{ figure.caption }}</figcaption>
                <el-button v-if="!figure.imageData" link @click="openSource(figure.pageNumber, true)">查看配图原页</el-button>
              </figure>
              <p v-if="!activeContentModule?.blocks.length && !moduleHasPointExplanation" class="module-empty">当前知识点尚无{{ activeContentModule?.label }}内容，可切换其他选项卡或查看本节全部内容。</p>
              <article v-for="block in activeContentModule?.blocks || []" :key="block.key" class="structure-block" :data-source-key="block.key" @click="selectSourceBlock(block.key)">
                <header><strong>{{ block.column }}</strong><span>{{ roleLabel(block.role) }}</span></header>
                <div class="structure-block-copy">
                    <div class="normalized-body rich-body" v-html="renderRichMarkdown(block.text)"></div>
                </div>
                <figure v-for="figure in blockFigures(block.figureKeys, block.key)" :key="figure.key">
                  <img v-if="figure.imageData" :src="figure.imageData" :alt="figure.caption" />
                  <figcaption>{{ figure.caption }}{{ figure.labels.length ? ` · 图内标注：${figure.labels.join('、')}` : '' }}</figcaption>
                  <el-button v-if="!figure.imageData" link type="primary" size="small" @click="openSource(figure.pageNumber, true)">配图区域待核，查看原页</el-button>
                </figure>
                <section v-for="question in blockQuestions(block.key)" :key="question.key" class="question-relation" aria-label="题目结构候选">
                  <p v-if="question.optional">{{ question.sourceMarker }}原书选做</p>
                  <div v-if="question.stem && !questionStemMatchesBlock(question, block)" class="question-stem rich-body"><strong>题干：</strong><span v-html="renderRichMarkdown(question.stem)"></span></div>
                  <details v-if="question.parts?.length"><summary>子问结构 · {{ question.parts.length }} 项</summary><div v-for="part in question.parts" :key="part.key" :style="{ marginLeft: part.parentKey ? '20px' : '0' }"><strong>{{ part.label }}<span v-if="part.optional">{{ part.sourceMarker }}选做</span>：</strong><span v-html="renderRichMarkdown(part.text)"></span></div></details><ul v-if="question.options?.length"><li v-for="option in question.options" :key="option.key">{{ option.key }}. {{ option.text }}</li></ul><details v-if="question.originalSolutionText"><summary>原书部分解答</summary><div v-html="renderRichMarkdown(question.originalSolutionText)"></div></details><details v-if="question.procedureSteps?.length"><summary>原书操作步骤（属于同一道题）</summary><ol><li v-for="step in question.procedureSteps" :key="step">{{ step }}</li></ol></details>
                  <figure v-for="figure in questionFigures(question, block.key)" :key="figure.key"><img v-if="figure.imageData" :src="figure.imageData" :alt="figure.caption" /><figcaption>{{ figure.caption }}{{ figure.labels.length ? ` · 图内标注：${figure.labels.join('、')}` : '' }}</figcaption><el-button v-if="!figure.imageData" link @click="openSource(figure.pageNumber, true)">查看题目配图原页</el-button></figure>
                </section>
                <section v-for="solution in activeContentModule?.solutions.get(block.key) || []" :key="solution.key" class="original-solution" :data-source-key="solution.key" aria-label="本题原书解答" @click.stop="selectSourceBlock(solution.key)">
                  <h5>原书解答</h5><div class="rich-body" v-html="renderRichMarkdown(solution.text)"></div>
                  <figure v-for="figure in blockFigures(solution.figureKeys, solution.key)" :key="figure.key"><img v-if="figure.imageData" :src="figure.imageData" :alt="figure.caption" /><figcaption>{{ figure.caption }}</figcaption><el-button v-if="!figure.imageData" link @click="openSource(figure.pageNumber, true)">查看配图原页</el-button></figure>
                </section>
              </article>
              </section>
              </div>
              </div>
            </section>
            <details v-if="detail.structure && !selectedOfflineCode" class="legacy-body"><summary>查看原先保存的知识点正文与复核记录（不代表结构候选已通过）</summary><div class="rich-body" v-html="renderedDescription"></div></details>
            <div v-if="!detail.structure" class="reading" aria-label="知识点完整正文">
              <p v-if="isGrade9ReviewableTextbook" class="candidate-state"><strong>候选状态：</strong>待人工复核 · 教材可调用 · 不自动评分</p>
              <div v-if="detail.bodyState === 'missing' || !detail.description?.trim()" class="notice">正文缺失／不足以复核。可标记“有问题”并说明缺漏，暂不能通过。</div>
              <div v-else class="rich-body" v-html="renderedDescription"></div>
              <p class="body-end">— 本知识点正文结束 —</p>
            </div>
            <section v-if="!selectedOfflineCode && canEditLegacyKnowledgeReview" class="review" aria-label="复核这个知识点">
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
            <p v-else-if="!selectedOfflineCode" class="notice review-read-only" role="status">当前教师身份仅可查看教材候选与原书；旧知识点审批仅授权管理员可操作。</p>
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
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import request from '@/api/request'
import { renderRichMarkdown } from '@/utils/richMarkdown'
import { useAuthStore } from '@/stores/auth'
import { textbookContentModules, textbookPointBlocks, isWholePageTextbookFigure, type TextbookContentModuleId } from '@/utils/textbookContentModules'
import StructuredTextbookReader from '@/components/textbook/StructuredTextbookReader.vue'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from '@/modules/auth-session'
import { readStructuredReviewBook, readStructuredReviewContent, structuredReviewSource as defaultStructuredReviewSource, structuredReviewSources, type StructuredReviewBook } from './structured-textbook-review'
import 'katex/dist/katex.min.css'

type ReviewStatus = 'pass' | 'problem' | 'pending' | 'needs_re_review'
type Point = { id: number; parentId: number; name: string; sortOrder: number; status: ReviewStatus; bodyState: 'present' | 'missing' }
type Chapter = { id: number; parentId: number | null; title: string; type: string; sortOrder: number; knowledgePoints: Point[]; children: Chapter[] }
type Counts = { total: number; pass: number; problem: number; pending: number; needsReReview: number; missingBody: number }
type Book = { courseId: number; courseName: string; gradeId: number; gradeName: string; subjectId: number; subjectName: string; textbookId: number; textbookName: string; counts: Counts; chapters: Chapter[]; offlineSections?: { sectionCode: string; title: string }[] }
type BookPage = { page: number; pageSize: number; total: number; hasMore: boolean; items: Book[] }
type SourceReason = null | 'no_binding' | 'multiple_bindings' | 'stale_version' | 'wrong_knowledge_base' | 'no_section' | 'source_file_missing'
type TeachingTheme = { key: string; order: number; name: string; knowledgePointKeys: string[]; state: 'pending_human_review' }
type Structure = { source: { bindingDocumentVersionRef: string; bindingScope?: string; contentDocumentVersionRef: string; manifestHash: string; pdfHash: string }; batchId: string; knowledgePoints: { key: string; name: string; blockKeys: string[]; figureKeys?: string[]; definition?: string; sourceReview?: string; aiExplanation?: { label: string; text: string; goal: string } }[]; blocks: { key: string; pageNumber: number; role: string; column: string; text: string; sourceText?: string; sourceEditorialIssues?: string[]; figureKeys: string[]; state: string; sourcePages?: number[] }[]; figures: { key: string; kind?: 'crop' | 'page_preview'; caption: string; pageNumber: number; labels: string[]; imageData?: string }[]; questions: { key: string; blockKeys: string[]; knowledgePointKeys: string[]; kind?: string; type?: string; stem?: string; answerState?: string; solutionBlockKeys?: string[]; figureKeys?: string[]; analysisBlockKeys?:string[]; optional?:boolean;sourceMarker?:string; parts?: {key:string;label:string;text:string;parentKey?:string;optional?:boolean;sourceMarker?:string}[]; options?: {key:string;text:string}[]; originalSolutionText?:string; procedureSteps?:string[] }[]; issues: string[]; exampleSolutions?: { exampleBlockKey: string; solutionBlockKey: string }[]; pagePreviews?: { pageNumber: number; imageData: string }[]; reviewReferences?: { sectionCode: string; knowledgePointKey: string; name: string }[]; teachingThemes?: TeachingTheme[] }
type StructurePoint = Structure['knowledgePoints'][number]
type Detail = { structure?: Structure | null; id: number; name: string; courseId: number; chapterId: number; path: { id: number; title: string; type: string }[]; description: string | null; bodyState: 'present' | 'missing'; sourcePrecision: 'lesson_candidate' | 'ambiguous' | 'missing'; sourceReason: SourceReason; source: null | { bindingId: number; documentId: number; documentVersionId: number; documentVersionRef: string; sectionVersionRef: string; pageNumber: number | null }; canPass: boolean; review: { status: ReviewStatus; revision: number; reviewedAt: string | null } }
type TreeRow = { key: string; depth: number; chapter?: Chapter; point?: Point }

const selectedContentModule = ref<TextbookContentModuleId>('explanation')
const showSourceComparison = ref(false)
const selectedStructurePoint = ref('')
const mobileChapterTreeOpen = ref(false)
const selectedTeachingThemeKey = ref('')
const selectedStructurePage = ref<number | null>(null)
const selectedSourceBlockKey = ref('')
const route = useRoute()
const router = useRouter()
// A registered document is fixed for this page load; course switching stays independent.
const structuredReviewSource = structuredReviewSources.find(source => String(source.documentId) === route.query.reviewDocument) ?? defaultStructuredReviewSource
const authStore = useAuthStore()
const selectedOfflineCode = ref('')
const books = ref<Book[]>([])
const selectedGradeId = ref<number | null>(null)
const selectedSubjectId = ref<number | null>(null)
const selectedCourseId = ref<number | null>(null)
const selectedDocumentId = ref<number | null>(null)
const structuredBook = ref<StructuredReviewBook | null>(null)
const structuredBookError = ref('')
const structuredDocument = ref<ReturnType<typeof readStructuredReviewContent> | null>(null)
const structuredDocumentError = ref('')
const loadingStructuredDocument = ref(false)
const structuredSourceNotice = ref('')
const isStructuredDocument = computed(() => selectedDocumentId.value === structuredReviewSource.documentId)
const selectedBookKey = computed({
  get: () => isStructuredDocument.value ? `document:${structuredReviewSource.documentId}` : selectedCourseId.value === null ? '' : `course:${selectedCourseId.value}`,
  set: (key: string) => {
    selectedDocumentId.value = key === `document:${structuredReviewSource.documentId}` ? structuredReviewSource.documentId : null
    selectedCourseId.value = /^course:[1-9]\d*$/.test(key) ? Number(key.slice('course:'.length)) : null
  },
})
const selectedPointId = ref<number | null>(null)
const detail = ref<Detail | null>(null)
const isGrade9ReviewableTextbook = computed(() => detail.value?.courseId === 78 || detail.value?.courseId === 81)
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
const sourceTriggerButton = ref<{ $el?: HTMLElement } | null>(null)
const sourcePdfTriggerButton = ref<{ $el?: HTMLElement } | null>(null)
const sourceCloseButton = ref<HTMLButtonElement | null>(null)
const sourceFrame = ref<HTMLIFrameElement | null>(null)
let listRequestId = 0
let detailRequestId = 0
let sourceRequestId = 0
let selectionEpoch = 0
let routeSelectionRestored = false
let listController: AbortController | undefined
let structuredController: AbortController | undefined
let structuredRequestId = 0

const reviewFacets = computed(() => [...books.value, ...(structuredBook.value ? [structuredBook.value] : [])])
const gradeOptions = computed(() => [...new Map(reviewFacets.value.map(book => [book.gradeId, { id: book.gradeId, name: book.gradeName }])).values()])
const subjectOptions = computed(() => [...new Map(reviewFacets.value.filter(book => selectedGradeId.value === null || book.gradeId === selectedGradeId.value).map(book => [book.subjectId, { id: book.subjectId, name: book.subjectName }])).values()])
const filteredBooks = computed(() => books.value.filter(book => (selectedGradeId.value === null || book.gradeId === selectedGradeId.value) && (selectedSubjectId.value === null || book.subjectId === selectedSubjectId.value)))
const filteredStructuredBook = computed(() => structuredBook.value
  && (selectedGradeId.value === null || structuredBook.value.gradeId === selectedGradeId.value)
  && (selectedSubjectId.value === null || structuredBook.value.subjectId === selectedSubjectId.value) ? structuredBook.value : null)
const reviewEntries = computed(() => [
  ...(filteredStructuredBook.value ? [{ key: `document:${structuredReviewSource.documentId}`, title: `${filteredStructuredBook.value.title} · 结构化新版` }]
    : isStructuredDocument.value && !structuredBook.value ? [{ key: `document:${structuredReviewSource.documentId}`, title: '结构化新版教材（暂不可读取）' }] : []),
  ...filteredBooks.value.map(book => ({ key: `course:${book.courseId}`, title: `${book.textbookName}（${book.courseName}） · 原课程记录` })),
])
const selectedBook = computed(() => filteredBooks.value.find(book => book.courseId === selectedCourseId.value) ?? null)
const teachingThemes = computed(() => {
  const structure = detail.value?.structure
  return structure ? availableTeachingThemes(structure) : []
})
const selectedTeachingTheme = computed(() => teachingThemes.value.find(theme => theme.key === selectedTeachingThemeKey.value))
const visibleStructurePoints = computed(() => {
  const structure = detail.value?.structure
  return structure && selectedTeachingTheme.value ? teachingThemePoints(selectedTeachingTheme.value) : structure?.knowledgePoints || []
})
const visibleStructureBlocks = computed(() => {
  const structure=detail.value?.structure
  if (!structure) return []
  if (!selectedStructurePoint.value) return structure.blocks
  const point=structure.knowledgePoints.find(point=>point.key===selectedStructurePoint.value)
  return point ? pointBlocks(point) : []
})
const selectedContentPoint = computed(() => detail.value?.structure?.knowledgePoints.find(point => point.key === selectedStructurePoint.value))
const contentModules = computed(() => {
  const structure = detail.value?.structure
  const links = [...(structure?.exampleSolutions || [])]
  for (const question of structure?.questions || []) {
    for (const parent of question.blockKeys) for (const solution of question.solutionBlockKeys || []) links.push({ exampleBlockKey: parent, solutionBlockKey: solution })
  }
  return textbookContentModules(visibleStructureBlocks.value, links, structure?.questions || [])
})
const activeContentModule = computed(() => contentModules.value.find(module => module.id === selectedContentModule.value))
const sourceComparisonBlocks = computed(() => {
  const module = activeContentModule.value
  const keys = new Set([...(module?.blocks.map(block => block.key) || []), ...[...(module?.solutions.values() || [])].flat().map(block => block.key)])
  if (!keys.size && moduleHasPointExplanation.value) for (const point of visibleSemanticPoints.value) for (const key of point.blockKeys) keys.add(key)
  return visibleStructureBlocks.value.filter(block => keys.has(block.key))
})
const currentSourceBlock = computed(() => sourceComparisonBlocks.value.find(block => block.key === selectedSourceBlockKey.value) ?? sourceComparisonBlocks.value[0])
const sourceBlockQuestions = computed(() => detail.value?.structure?.questions.filter(question => [...question.blockKeys, ...(question.analysisBlockKeys || []), ...(question.solutionBlockKeys || [])].includes(currentSourceBlock.value?.key || '')) || [])
const unboundPointFigures = computed(() => {
  const firstReadingModule = contentModules.value.find(module => (module.id === 'explanation' && pointExplanationCount.value > 0) || module.blocks.length)?.id || 'explanation'
  if (![firstReadingModule, 'original'].includes(selectedContentModule.value)) return []
  const visibleKeys = new Set(visibleStructureBlocks.value.map(block => block.key))
  const blockKeys = new Set([...visibleStructureBlocks.value.flatMap(block => block.figureKeys), ...(detail.value?.structure?.questions || []).filter(question => question.blockKeys.some(key => visibleKeys.has(key))).flatMap(question => question.figureKeys || [])])
  return visibleSemanticPoints.value.flatMap(point => pointFigures(point)).filter((figure, index, all) => !blockKeys.has(figure.key) && !isWholePageTextbookFigure(figure) && all.findIndex(item => item.key === figure.key) === index)
})
const pointExplanationCount = computed(() => visibleSemanticPoints.value.filter(point => point.aiExplanation || (point.definition && !visibleStructureBlocks.value.some(block => block.role === 'explanation'))).length)
const moduleHasPointExplanation = computed(() => ['explanation', 'original'].includes(selectedContentModule.value) && pointExplanationCount.value > 0)
watch([selectedStructurePoint, () => detail.value?.structure], () => {
  selectedContentModule.value = 'explanation'
  showSourceComparison.value = false
  selectedSourceBlockKey.value = ''
  selectedStructurePage.value = null
  if (!contentModules.value.find(module => module.id === 'explanation')?.blocks.length && !moduleHasPointExplanation.value) selectedContentModule.value = contentModules.value.find(module => module.blocks.length)?.id || 'explanation'
})
watch(selectedContentModule, () => { selectedSourceBlockKey.value = ''; selectedStructurePage.value = null })
function moveContentTab(event: KeyboardEvent, id: TextbookContentModuleId) {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
  event.preventDefault()
  const ids = contentModules.value.map(module => module.id)
  const index = ids.indexOf(id)
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? ids.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + ids.length) % ids.length
  selectedContentModule.value = ids[next]
  nextTick(() => document.getElementById(`content-tab-${ids[next]}`)?.focus())
}
const visiblePagePreviews = computed(() => { const point = selectedContentPoint.value; const pages = new Set(point ? pointSourcePages(point) : []); return detail.value?.structure?.pagePreviews?.filter(page=>!point || pages.has(page.pageNumber)) || [] })
const currentStructurePage = computed(() => selectedStructurePage.value ?? currentSourceBlock.value?.pageNumber ?? visiblePagePreviews.value[0]?.pageNumber ?? null)
const currentStructurePagePreview = computed(() => currentStructurePage.value === null ? null : visiblePagePreviews.value.find(page => page.pageNumber === currentStructurePage.value) ?? null)
const visibleSemanticPoints = computed(() => detail.value?.structure?.knowledgePoints.filter(point=>!selectedStructurePoint.value || point.key === selectedStructurePoint.value) || [])
function availableTeachingThemes(structure: Structure) {
  const availablePointKeys = new Set(structure.knowledgePoints.map(point => point.key))
  return [...(structure.teachingThemes || [])]
    .filter(theme => theme.knowledgePointKeys.some(key => availablePointKeys.has(key)))
    .sort((left, right) => left.order - right.order)
}
function teachingThemePoints(theme: TeachingTheme) {
  const pointByKey = new Map((detail.value?.structure?.knowledgePoints || []).map(point => [point.key, point]))
  return theme.knowledgePointKeys.flatMap(key => {
    const point = pointByKey.get(key)
    return point ? [point] : []
  })
}
function teachingThemeSourcePages(theme: TeachingTheme) {
  const structure = detail.value?.structure
  if (!structure) return []
  const points = teachingThemePoints(theme)
  const pointKeys = new Set(points.map(point => point.key))
  const blockKeys = new Set(points.flatMap(point => point.blockKeys))
  for (const question of structure.questions) {
    if (question.knowledgePointKeys.some(key => pointKeys.has(key))) {
      for (const key of [...question.blockKeys, ...(question.analysisBlockKeys || [])]) blockKeys.add(key)
    }
  }
  const figureKeys = new Set(points.flatMap(point => point.figureKeys || []))
  const pages = new Set<number>()
  for (const block of structure.blocks) {
    if (!blockKeys.has(block.key)) continue
    for (const page of block.sourcePages || [block.pageNumber]) pages.add(page)
    for (const key of block.figureKeys) figureKeys.add(key)
  }
  for (const figure of structure.figures) if (figureKeys.has(figure.key)) pages.add(figure.pageNumber)
  return [...pages].sort((left, right) => left - right)
}
function sourcePageSpan(pages: number[]) {
  if (!pages.length) return '待定位'
  const lastPage = pages[pages.length - 1]
  return pages[0] === lastPage ? `${pages[0]}` : `${pages[0]}–${lastPage}`
}
function selectTeachingTheme(theme: TeachingTheme) {
  selectedTeachingThemeKey.value = theme.key
  const point = teachingThemePoints(theme)[0]
  selectedStructurePoint.value = point?.key ?? ''
  selectStructurePage(point ? pointSourcePages(point)[0] ?? null : null)
}
function showWholeStructure() {
  selectedTeachingThemeKey.value = ''
  selectedStructurePoint.value = ''
  resetStructurePage(detail.value?.structure)
}
function pointFigures(point: StructurePoint) { return detail.value?.structure?.figures.filter(figure => (point.figureKeys || []).includes(figure.key)) || [] }
function pointBlocks(point: StructurePoint) {
  const structure = detail.value?.structure
  return structure ? textbookPointBlocks(structure.blocks, point, structure.questions, structure.exampleSolutions || []) : []
}
function pointSourcePages(point: StructurePoint) {
  const structure = detail.value?.structure
  if (!structure) return []
  const blocks = pointBlocks(point)
  const keys = new Set(blocks.map(block => block.key))
  const figures = new Set([...(point.figureKeys || []), ...blocks.flatMap(block => block.figureKeys), ...structure.questions.filter(question => question.blockKeys.some(key => keys.has(key))).flatMap(question => question.figureKeys || [])])
  const pages = new Set([...blocks.flatMap(block => block.sourcePages || [block.pageNumber]), ...structure.figures.filter(figure => figures.has(figure.key)).map(figure => figure.pageNumber)])
  return [...pages].sort((left, right) => left - right)
}

function normalizedCandidateText(value?: string) { return (value || '').replace(/\s/g, '') }
function blockHasSourceDifference(block: Structure['blocks'][number]) {
  return Boolean(block.sourceText && normalizedCandidateText(block.sourceText) !== normalizedCandidateText(block.text))
}
function blockHasEditorialIssues(block: Structure['blocks'][number]) { return Boolean(block.sourceEditorialIssues?.length) }
function questionStemMatchesBlock(question: Structure['questions'][number], block: Structure['blocks'][number]) {
  return Boolean(question.stem && normalizedCandidateText(question.stem) === normalizedCandidateText(block.text))
}
function selectStructurePoint(point: StructurePoint) {
  selectedStructurePoint.value = point.key
  selectStructurePage(pointSourcePages(point)[0] ?? null)
}
function chooseStructurePoint() {
  if (!selectedStructurePoint.value) { showWholeStructure(); return }
  const point = visibleStructurePoints.value.find(point => point.key === selectedStructurePoint.value)
  selectStructurePage(point ? pointSourcePages(point)[0] ?? null : null)
}
function selectStructurePage(pageNumber: number | null) {
  selectedStructurePage.value = pageNumber
}
function selectSourceBlock(key: string) {
  const block = sourceComparisonBlocks.value.find(block => block.key === key)
  if (!block) return
  selectedSourceBlockKey.value = key
  selectedStructurePage.value = block.pageNumber
}
function toggleSourceComparison() {
  if (detail.value?.structure) showSourceComparison.value = !showSourceComparison.value
  else openCurrentSource()
}
function resetStructurePage(structure?: Structure | null) {
  selectedStructurePage.value = structure?.pagePreviews?.[0]?.pageNumber ?? structure?.blocks?.[0]?.pageNumber ?? null
}
function blockFigures(keys: string[], ownerKey: string, ownerKind: 'block' | 'question' = 'block') { return detail.value?.structure?.figures.filter(figure=>keys.includes(figure.key) && !isWholePageTextbookFigure(figure) && activeContentModule.value?.figureOwners.get(figure.key)?.kind === ownerKind && activeContentModule.value.figureOwners.get(figure.key)?.key === ownerKey) || [] }
function questionFigures(question: Structure['questions'][number], blockKey: string) { return activeContentModule.value?.questionOwners.get(question.key) === blockKey ? blockFigures(question.figureKeys || [], question.key, 'question') : [] }
function blockQuestions(key: string) { return detail.value?.structure?.questions.filter(question=>question.blockKeys.includes(key)) || [] }
function roleLabel(role: string) { return ({ explanation:'知识讲解', activity:'探究活动', example:'例题', solution:'解答', exercise:'练习', review:'回顾/复习', unclassified:'内容角色待核' } as Record<string,string>)[role] || '待核' }
const renderedDescription = computed(() => detail.value?.description ? renderRichMarkdown(detail.value.description) : '')
const pointOrder = computed(() => selectedBook.value?.chapters.flatMap(chapter => flattenChapter(chapter).flatMap(row => row.point ? [row.point.id] : [])) ?? [])
const nextPointId = computed(() => {
  const index = pointOrder.value.indexOf(selectedPointId.value ?? -1)
  return index >= 0 ? pointOrder.value[index + 1] ?? null : null
})
const canEditLegacyKnowledgeReview = computed(() => authStore.activeRole === 'admin_super' || (
  authStore.activeRole === 'admin_authorized'
  && authStore.permissions.includes('course:view')
  && authStore.permissions.includes('course:edit')
  && authStore.permissions.includes('knowledge_base:view')
))
const canSubmitPass = computed(() => !!(canEditLegacyKnowledgeReview.value && detail.value?.canPass && detail.value.source && sourceViewed.value && sourceConfirmed.value))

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

const reviewQueryKeys = ['reviewGrade', 'reviewSubject', 'reviewCourse', 'reviewPoint', 'reviewOffline'] as const
const structuredReviewQueryKey = 'reviewDocument'

function routeQueryValue(key: typeof reviewQueryKeys[number]) {
  const value = route.query[key]
  return Array.isArray(value) ? value[0] : value
}

function routePositiveId(key: typeof reviewQueryKeys[number]) {
  const value = routeQueryValue(key)
  return typeof value === 'string' && /^[1-9]\d*$/.test(value) ? Number(value) : null
}

function routeOfflineCode() {
  const value = routeQueryValue('reviewOffline')
  return typeof value === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(value) ? value : ''
}

function syncReviewSelection() {
  const pointId = selectedOfflineCode.value ? null : selectedPointId.value
  if (
    routePositiveId('reviewGrade') === selectedGradeId.value
    && routePositiveId('reviewSubject') === selectedSubjectId.value
    && routePositiveId('reviewCourse') === selectedCourseId.value
    && routePositiveId('reviewPoint') === pointId
    && routeOfflineCode() === selectedOfflineCode.value
    && route.query[structuredReviewQueryKey] === (isStructuredDocument.value ? String(structuredReviewSource.documentId) : undefined)
  ) return
  const query = { ...route.query }
  for (const key of [...reviewQueryKeys, structuredReviewQueryKey]) delete query[key]
  if (selectedGradeId.value !== null) query.reviewGrade = String(selectedGradeId.value)
  if (selectedSubjectId.value !== null) query.reviewSubject = String(selectedSubjectId.value)
  if (selectedCourseId.value !== null) query.reviewCourse = String(selectedCourseId.value)
  if (isStructuredDocument.value) query[structuredReviewQueryKey] = String(structuredReviewSource.documentId)
  if (pointId !== null) query.reviewPoint = String(pointId)
  if (selectedOfflineCode.value) query.reviewOffline = selectedOfflineCode.value
  void router.replace({ name: 'TextbookKnowledgeReview', query })
}

function restoreReviewSelection() {
  const gradeId = routePositiveId('reviewGrade')
  selectedGradeId.value = gradeId !== null && reviewFacets.value.some(book => book.gradeId === gradeId) ? gradeId : null
  const subjectId = routePositiveId('reviewSubject')
  selectedSubjectId.value = subjectId !== null && subjectOptions.value.some(subject => subject.id === subjectId) ? subjectId : null
  const courseId = routePositiveId('reviewCourse')
  if ((route.query[structuredReviewQueryKey] === String(structuredReviewSource.documentId)
      && (!structuredBook.value || filteredStructuredBook.value))
    || (courseId === null && (!structuredBook.value || filteredStructuredBook.value))) {
    selectedBookKey.value = `document:${structuredReviewSource.documentId}`
    chooseBook()
    return
  }
  selectedDocumentId.value = null
  selectedCourseId.value = courseId !== null && filteredBooks.value.some(book => book.courseId === courseId)
    ? courseId
    : filteredBooks.value[0]?.courseId ?? null
  const offlineCode = routeOfflineCode()
  if (offlineCode && selectedBook.value?.offlineSections?.some(section => section.sectionCode === offlineCode)) {
    void selectOffline(offlineCode, false)
  } else {
    const pointId = routePositiveId('reviewPoint')
    selectPoint(pointId !== null && pointOrder.value.includes(pointId) ? pointId : pointOrder.value[0] ?? null, false)
  }
  syncReviewSelection()
}

function retainReviewSelection() {
  if (selectedGradeId.value !== null && !reviewFacets.value.some(book => book.gradeId === selectedGradeId.value)) selectedGradeId.value = null
  if (selectedSubjectId.value !== null && !subjectOptions.value.some(subject => subject.id === selectedSubjectId.value)) selectedSubjectId.value = null
  if (isStructuredDocument.value) {
    if (structuredBook.value && !filteredStructuredBook.value) {
      selectedBookKey.value = reviewEntries.value[0]?.key || ''
      chooseBook()
    } else void loadStructuredDocument()
    return
  }
  if (!filteredBooks.value.some(book => book.courseId === selectedCourseId.value)) {
    selectedCourseId.value = filteredBooks.value[0]?.courseId ?? null
    selectPoint(pointOrder.value[0] ?? null)
    return
  }
  if (selectedOfflineCode.value && !selectedBook.value?.offlineSections?.some(section => section.sectionCode === selectedOfflineCode.value)) {
    selectPoint(pointOrder.value[0] ?? null)
    return
  }
  if (!selectedOfflineCode.value && !pointOrder.value.includes(selectedPointId.value ?? -1)) selectPoint(pointOrder.value[0] ?? null)
}

async function loadBooks() {
  const requestId = ++listRequestId, epoch = captureSessionEpoch()
  listController?.abort()
  const controller = new AbortController()
  listController = controller
  loadingBooks.value = true
  listError.value = ''
  structuredBookError.value = ''
  const current = () => requestId === listRequestId && isSessionEpochCurrent(epoch) && !controller.signal.aborted
  try {
    const [legacy, native] = await Promise.allSettled([
      (async () => {
        const all: Book[] = []
        let page = 1, hasMore = true
        while (hasMore) {
          const response = await request.get('/courses-admin/textbook-reviews', { params: { page, pageSize: 20 }, signal: controller.signal }) as { data: BookPage }
          if (!current()) return all
          all.push(...response.data.items)
          hasMore = response.data.hasMore
          page += 1
        }
        return all
      })(),
      request.get(`/knowledge-admin/${structuredReviewSource.knowledgeBaseId}`, { signal: controller.signal })
        .then((response: any) => readStructuredReviewBook(response.data, structuredReviewSource)),
    ])
    if (!current()) return
    books.value = legacy.status === 'fulfilled' ? legacy.value : []
    if (legacy.status === 'rejected') {
      const status = legacy.reason?.response?.status
      listError.value = status === 403 ? '当前身份缺少课程、知识库或教材范围读取授权（HTTP 403）。' : `教材列表读取失败${status ? `（HTTP ${status}）` : ''}，请重试。`
    }
    structuredBook.value = native.status === 'fulfilled' ? native.value : null
    if (native.status === 'rejected') {
      structuredBookError.value = native.reason?.response?.status === 403
        ? '结构化新版教材读取未授权（HTTP 403），未改为显示原课程内容。'
        : '结构化新版教材当前不可读取，请重读新版；原课程记录仍独立保留。'
    }
    if (!routeSelectionRestored) { restoreReviewSelection(); routeSelectionRestored = true }
    else retainReviewSelection()
  } finally { if (current()) loadingBooks.value = false }
}

function chooseGrade() {
  selectedSubjectId.value = null
  selectedBookKey.value = reviewEntries.value[0]?.key || ''
  chooseBook()
}

function chooseSubject() {
  selectedBookKey.value = reviewEntries.value[0]?.key || ''
  chooseBook()
}

function chooseBook() {
  selectPoint(null, false)
  if (isStructuredDocument.value) void loadStructuredDocument()
  else selectPoint(pointOrder.value[0] ?? null, false)
  syncReviewSelection()
}

function clearStructuredDocument() {
  ++structuredRequestId
  structuredController?.abort()
  structuredDocument.value = null
  structuredDocumentError.value = ''
  structuredSourceNotice.value = ''
  loadingStructuredDocument.value = false
}

async function loadStructuredDocument() {
  clearStructuredDocument()
  const book = filteredStructuredBook.value
  if (!isStructuredDocument.value || !book) return
  const requestId = ++structuredRequestId, epoch = captureSessionEpoch()
  const controller = new AbortController()
  structuredController = controller
  loadingStructuredDocument.value = true
  const current = () => requestId === structuredRequestId && isStructuredDocument.value && isSessionEpochCurrent(epoch) && !controller.signal.aborted
  try {
    const response = await request.get(`/knowledge-admin/documents/${book.documentId}/content`, { signal: controller.signal }) as { data: unknown }
    if (!current()) return
    structuredDocument.value = readStructuredReviewContent(response.data, book)
  } catch (error: any) {
    if (current()) structuredDocumentError.value = error?.response?.status === 403
      ? '结构化新版内容读取未授权（HTTP 403），未回退到原课程。'
      : error?.message === '教材版本已变化，请重新读取新版' ? error.message : '结构化新版内容读取失败，请重新读取新版。'
  } finally { if (current()) loadingStructuredDocument.value = false }
}

function showStructuredSourceLimit(pageNumber: number) {
  structuredSourceNotice.value = `已定位到原书第 ${pageNumber} 页。本页暂不能打开 PDF，尚未标记为已核对原书。`
}

function selectPoint(pointId: number | null, sync = true) {
  clearStructuredDocument()
  mobileChapterTreeOpen.value = false
  selectedOfflineCode.value = ''
  selectedTeachingThemeKey.value = ''
  selectedStructurePoint.value = ''
  selectedStructurePage.value = null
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
  if (sync) syncReviewSelection()
  if (pointId !== null) void loadDetail(pointId)
}

function selectInitialStructurePoint(item: Detail) {
  const structure = item.structure
  const firstTheme = structure ? availableTeachingThemes(structure)[0] : undefined
  selectedTeachingThemeKey.value = firstTheme?.key ?? ''
  selectedStructurePoint.value = firstTheme ? teachingThemePoints(firstTheme)[0]?.key ?? '' : structure?.knowledgePoints[0]?.key ?? ''
  const point = structure?.knowledgePoints.find(candidate => candidate.key === selectedStructurePoint.value)
  selectedStructurePage.value = point ? pointSourcePages(point)[0] ?? null : structure?.pagePreviews?.[0]?.pageNumber ?? structure?.blocks[0]?.pageNumber ?? null
}

function pointName(key: string) { return detail.value?.structure?.knowledgePoints.find(p=>p.key===key)?.name || detail.value?.structure?.reviewReferences?.find(p=>p.knowledgePointKey===key)?.name || key }
function questionTypeLabel(type?: string) { return ({calculation:'计算',proof:'证明',construction:'作图',choice:'选择',single_choice:'单项选择',fill:'填空',fill_blank:'填空',true_false:'判断',matching:'匹配',application:'应用',exploration:'探究',classification:'分类',modeling:'建模',short_answer:'解答',unclassified:'原题，类型待人工确认'} as Record<string,string>)[type || 'unclassified'] || type }
function refreshDetail() { if(selectedOfflineCode.value)void selectOffline(selectedOfflineCode.value);else if(selectedPointId.value)void loadDetail(selectedPointId.value) }
async function selectOffline(code: string, sync = true) {
  mobileChapterTreeOpen.value = false
  selectPoint(null, false);selectedOfflineCode.value=code;selectedPointId.value=-1;selectedTeachingThemeKey.value='';selectedStructurePoint.value='';selectedStructurePage.value=null;loadingDetail.value=true
  if (sync) syncReviewSelection()
  const requestId=++detailRequestId
  try{const response=await request.get(`/courses-admin/textbook-reviews/courses/${selectedCourseId.value}/offline-sections/${code}`) as {data:{structure:Structure;courseId:number;title:string}}
    if(requestId!==detailRequestId)return
    detail.value={id:-1,name:`${code} ${response.data.title} · 未建课时绑定`,courseId:response.data.courseId,chapterId:0,path:[],structure:response.data.structure,description:null,bodyState:'present',sourcePrecision:'missing',sourceReason:'no_binding',source:null,canPass:false,review:{status:'pending',revision:0,reviewedAt:null}}
    selectInitialStructurePoint(detail.value)
  }catch{if(requestId===detailRequestId)detailError.value='独立原书内容读取失败，请重试。'}finally{if(requestId===detailRequestId)loadingDetail.value=false}
}

async function loadDetail(pointId: number) {
  const requestId = ++detailRequestId
  selectedTeachingThemeKey.value = ''
  selectedStructurePoint.value = ''
  selectedStructurePage.value = null
  closeSource(false)
  sourceConfirmed.value = false
  sourceViewed.value = false
  loadingDetail.value = true
  detailError.value = ''
  try {
    const response = await request.get(`/courses-admin/textbook-reviews/points/${pointId}`) as { data: Detail }
    if (requestId !== detailRequestId || selectedPointId.value !== pointId) return
    detail.value = response.data
    selectInitialStructurePoint(detail.value)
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
  if (wasOpen && restoreFocus) void nextTick(() => (sourcePdfTriggerButton.value ?? sourceTriggerButton.value)?.$el?.focus())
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

function openCurrentSource() {
  const structured = Boolean(detail.value?.structure)
  void openSource(structured ? currentStructurePage.value ?? undefined : undefined, structured)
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
    sourceUrl.value = `${URL.createObjectURL(blob)}#page=${pageNumber ?? current.source?.pageNumber ?? 1}`
  } catch {
    if (requestId === sourceRequestId) sourceError.value = '原书读取失败，暂不能确认来源。'
  } finally {
    if (requestId === sourceRequestId) sourceLoading.value = false
  }
}

async function saveReview(decision: 'pass' | 'problem' | 'pending') {
  if (!canEditLegacyKnowledgeReview.value || !detail.value || saving.value) return
  if (decision === 'problem' && !note.value.trim()) {
    saveError.value = '请写明发现的问题或缺失原因。'
    return
  }
  if (decision === 'pass' && !canSubmitPass.value) return
  const current = detail.value
  selectedTeachingThemeKey.value = ''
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

const unsubscribeIdentity = subscribeSessionEpoch(() => {
  ++listRequestId
  listController?.abort()
  loadingBooks.value = false
  books.value = []
  structuredBook.value = null
  structuredBookError.value = ''
  selectedGradeId.value = null
  selectedSubjectId.value = null
  routeSelectionRestored = false
  selectedDocumentId.value = null
  selectedCourseId.value = null
  selectPoint(null, false)
  listError.value = '身份已变化，请重新读取教材。'
})
onMounted(() => { void loadBooks() })
onUnmounted(() => { ++listRequestId; ++detailRequestId; listController?.abort(); clearStructuredDocument(); unsubscribeIdentity(); closeSource(false) })
</script>

<style scoped>
.native-version-review{min-width:0;padding:20px;background:var(--color-bg-card);border:1px solid var(--color-border-light);border-radius:12px}.native-version-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap}.native-version-head h2{overflow-wrap:anywhere}.native-version-head p,.native-version-summary{color:var(--color-text-secondary);line-height:1.7}.native-version-review :deep(.structured-reader){min-width:0}@media(max-width:600px){.native-version-review{padding:12px}.native-version-head h2{font-size:20px}}

.textbook-review{color:#263b33;background:#f4f6f4;min-height:100%;padding:12px 16px;box-sizing:border-box;font-size:14px}.textbook-review *{box-sizing:border-box}.page-topbar{display:flex;align-items:center;gap:20px;max-width:1500px;margin:0 auto 10px;flex-wrap:wrap}.page-topbar h1{font-size:20px;line-height:1.3;margin:0;white-space:nowrap}.toolbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0}.toolbar label{font-size:13px;color:#52675a}.toolbar select{width:150px;min-width:0;max-width:100%;height:36px;padding:7px 9px;border:1px solid #d6e0d9;border-radius:6px;background:#fff;color:inherit}.toolbar #review-book{width:240px}.textbook-review > .notice{max-width:1500px;margin:0 auto 10px;padding:10px 12px;border-radius:6px}.workspace{display:grid;grid-template-columns:250px minmax(0,1fr);gap:12px;max-width:1500px;margin:auto}.tree,.paper{background:#fff;border:1px solid #e0e7e1;border-radius:9px}.tree{align-self:start;position:sticky;top:15px;max-height:calc(100vh - 30px);overflow:auto;padding:18px 13px}.tree h2{font-size:14px;margin:0 8px 14px}.book-root{font-weight:700;color:#426049;margin:16px 8px}.tree-row{min-width:0}.chapter-label{font-size:13px;font-weight:650;color:#647a6a;padding:12px 8px 7px}.point-button{display:flex;align-items:start;gap:9px;width:100%;text-align:left;border:0;background:transparent;padding:9px 8px;line-height:1.6;font-size:13px}.point-button.active{background:#e9f3ed;color:#1d6b47;font-weight:650}.dot{width:7px;height:7px;border-radius:50%;background:#c9d2ca;flex:none;margin-top:7px}.dot.pass{background:#31845c}.dot.problem{background:#c4813c}.dot.needs_re_review{background:#bb7333}.main{min-width:0}.paper{overflow:clip}.paper-head{padding:16px 26px;border-bottom:1px solid #e8ece8;display:flex;justify-content:space-between;align-items:start;gap:15px}.head-actions{display:flex;gap:8px;flex-wrap:wrap}.paper-head h2{font-size:22px;margin:0}.muted{color:#839087;font-size:12px;line-height:1.6}.reading{max-width:980px;margin:0;padding:16px 26px 28px;font-size:16px;line-height:1.95;overflow-x:auto}.rich-body{white-space:normal;overflow-wrap:anywhere}.rich-body :deep(pre),.rich-body :deep(.katex-display),.rich-body :deep(table){max-width:100%;overflow-x:auto}.rich-body :deep(p){margin:10px 0}.rich-body :deep(h2),.rich-body :deep(h3){line-height:1.5;color:#233e2d}.body-end{text-align:center;color:#9aa598;font-size:12px;margin:30px 0 0}.review{padding:20px 26px;background:#fafcf9;border-top:1px solid #e1e8e0}.review-heading{display:flex;justify-content:space-between;gap:12px;align-items:center}.review-heading h3{font-size:15px;margin:0 0 12px}.source-status{border:1px solid #dce7dd;background:#f5f9f5;border-radius:6px;padding:12px 15px;line-height:1.6;margin-bottom:14px}.source-status.warning{border-color:#ead7bf;background:#fff9f1}.source-status p{margin:5px 0 0;color:#647a6a}.source-confirm{display:flex;align-items:start;gap:9px;line-height:1.6;margin-bottom:10px}.source-confirm input{margin-top:4px}.note-label{display:block;font-weight:600;margin:15px 0 7px}.review textarea{display:block;width:100%;resize:vertical;border:1px solid #dce4dc;border-radius:6px;padding:10px 12px;background:#fff;color:inherit}.actions{display:flex;gap:9px;flex-wrap:wrap;margin-top:12px}.next{margin-left:auto}button{font:inherit;cursor:pointer;border:1px solid #d6e0d9;border-radius:6px;background:#fff;color:inherit;padding:9px 13px}button:hover{background:#edf4ee}button.primary{background:#28734f;border-color:#28734f;color:#fff}button.primary:hover{background:#205f42}button:disabled{opacity:.48;cursor:default}button:focus-visible,select:focus-visible,textarea:focus-visible,input:focus-visible{outline:3px solid var(--color-focus-ring);outline-offset:2px}.notice{padding:15px;background:#f6f8f5;line-height:1.7}.error{color:#a1512d}.feedback{margin:12px 0 0;color:#28734f}.source-mask{position:fixed;inset:0;z-index:100;background:#17291f60;display:flex;justify-content:flex-end}.source-drawer{width:min(720px,96vw);height:100%;background:#fff;padding:22px;box-shadow:-8px 0 40px #11251c20;overflow:auto;display:flex;flex-direction:column}.drawer-head{display:flex;align-items:center;justify-content:space-between;gap:15px}.drawer-head h2{font-size:19px}.source-frame{width:100%;min-height:65vh;flex:1;border:1px solid #e1e5dd;margin-top:14px}@media(max-width:850px){.textbook-review{padding:12px}.page-topbar{align-items:stretch;gap:9px}.toolbar{display:grid;grid-template-columns:auto minmax(0,1fr);gap:7px 8px}.toolbar select,.toolbar #review-book{width:100%;max-width:none}.toolbar .muted{grid-column:1 / -1}.workspace{grid-template-columns:minmax(0,1fr)}.tree{position:static;max-height:260px}.paper-head{padding:16px 20px;flex-direction:column}.reading{padding:16px 20px 24px;font-size:16px}.review{padding:20px}.next{margin-left:0}.source-drawer{width:100vw}}
.focus-return { position: absolute; width: 1px; height: 1px; overflow: hidden; opacity: 0; }

</style>

<style scoped>
.structured-content { padding: 24px; }
.structured-layout { display:grid; grid-template-columns:minmax(0,1fr) minmax(250px,31%); grid-template-areas:"body source"; gap:20px; align-items:start; }
.structured-body { grid-area:body; min-width:0; }
.structured-head { display:flex; align-items:flex-start; justify-content:space-between; gap:16px; margin-bottom:16px; }
.structured-head h3 { margin:0; font-size:19px; }
.structured-head p { margin:5px 0 0; color:var(--color-text-secondary); font-size:13px; line-height:1.65; }
.structured-head .candidate-state { margin-top:8px; color:var(--color-warning); font-weight:650; }
.structured-head :deep(.el-button) { flex:none; white-space:nowrap; }
.structure-source-panel { grid-area:source; position:sticky; top:12px; padding:13px; border:1px solid var(--color-border-light); border-radius:8px; background:var(--color-bg-secondary); min-width:0; max-height:calc(100vh - 96px); overflow:auto; }
.source-panel-copy h4 { margin:0 0 6px; color:var(--color-brand-ink); font-size:15px; }
.source-panel-copy > p { margin:0 0 10px; color:var(--color-text-secondary); font-size:12px; line-height:1.6; }
.structure-source-panel figure { margin:0 0 10px; }
.structure-source-panel img { display:block; width:100%; max-height:56vh; object-fit:contain; border:1px solid var(--color-border-light); border-radius:4px; background:var(--color-bg-card); }
.structure-source-panel figcaption { margin-top:5px; color:var(--color-text-secondary); font-size:12px; line-height:1.5; }
.source-panel-copy :deep(.el-button) { width:100%; margin:0; }
.source-block-select { display:grid; gap:5px; margin-bottom:8px; color:var(--color-text-secondary); font-size:12px; }
.source-block-select :deep(.el-select) { width:100%; min-width:0; }
.source-record { grid-area:records; margin-top:10px; max-height:34vh; overflow:auto; overflow-wrap:anywhere; font-size:12px; line-height:1.6; }
.source-record summary { cursor:pointer; color:var(--color-text-regular); }
.source-record h5 { margin:8px 0 4px; font-size:12px; }
.source-record ul { padding-left:18px; }
.source-page-list { margin-top:10px; border-top:1px solid var(--color-border-light); padding-top:9px; }
.source-page-list summary { color:var(--color-text-regular); font-size:12px; cursor:pointer; }
.source-page-list > div { display:flex; flex-wrap:wrap; gap:6px; margin-top:8px; }
.source-page-list :deep(.el-button) { margin:0; }
.source-page-list :deep(.el-button.active) { background:var(--color-primary-bg); color:var(--color-primary-dark); font-weight:650; }
.teaching-theme-selector { margin:0 0 12px; padding:12px; border:1px solid var(--color-border-light); border-radius:8px; background:var(--color-bg-secondary); }
.teaching-theme-head { display:flex; align-items:baseline; gap:10px; flex-wrap:wrap; margin:0 0 9px; }
.teaching-theme-head h4 { margin:0; font-size:15px; }
.teaching-theme-head h4 span { color:var(--color-text-secondary); font-weight:500; }
.teaching-theme-head p { margin:0; color:var(--color-text-secondary); font-size:12px; line-height:1.55; }
.teaching-theme-list { display:flex; flex-wrap:wrap; gap:6px; }
.teaching-theme-item { display:flex; flex:1 1 180px; min-width:0; align-items:center; gap:8px; padding:8px 9px; border-color:var(--color-border); background:var(--color-bg-card); text-align:left; }
.teaching-theme-item:hover { background:var(--color-bg-secondary); }
.teaching-theme-item:focus-visible,.knowledge-outline-item:focus-visible { outline:3px solid var(--color-focus-ring); outline-offset:2px; }
.teaching-theme-item.active { border-color:var(--color-primary); background:var(--color-primary-bg); color:var(--color-primary-dark); }
.teaching-theme-order { display:grid; place-items:center; flex:0 0 21px; width:21px; height:21px; border-radius:50%; background:var(--color-bg-secondary); color:var(--color-text-secondary); font-size:11px; font-weight:700; }
.teaching-theme-item.active .teaching-theme-order { background:var(--color-primary); color:var(--color-text-inverse); }
.teaching-theme-name { display:grid; min-width:0; gap:2px; flex:1; }
.teaching-theme-name strong { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:13px; }
.teaching-theme-name small { color:var(--color-text-secondary); font-size:11px; line-height:1.35; }
.knowledge-outline { border:1px solid var(--color-border-light); border-radius:8px; background:var(--color-bg-card); margin:0 0 16px; overflow:hidden; }
.knowledge-outline-head { padding:13px 15px 10px; border-bottom:1px solid var(--color-border-light); }
.knowledge-outline-head h4 { margin:0; font-size:15px; }
.knowledge-outline-head h4 span { color:var(--color-text-secondary); font-weight:500; }
.knowledge-outline-head p { margin:4px 0 0; color:var(--color-text-secondary); font-size:12px; line-height:1.55; }
.knowledge-outline-list { display:grid; grid-template-columns:repeat(auto-fit,minmax(250px,1fr)); gap:1px; background:var(--color-border-light); }
.knowledge-outline-item { display:flex; min-width:0; align-items:center; gap:9px; border:0; border-radius:0; padding:10px 12px; background:var(--color-bg-card); text-align:left; }
.knowledge-outline-item:hover { background:var(--color-bg-secondary); }
.knowledge-outline-item.active { background:var(--color-primary-bg); color:var(--color-primary-dark); }
.knowledge-index { display:grid; place-items:center; flex:0 0 22px; width:22px; height:22px; border-radius:50%; background:var(--color-bg-secondary); color:var(--color-text-secondary); font-size:12px; font-weight:700; }
.knowledge-outline-item.active .knowledge-index { background:var(--color-primary); color:var(--color-text-inverse); }
.knowledge-name { display:grid; min-width:0; gap:2px; flex:1; }
.knowledge-name strong { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:13px; }
.knowledge-name small { color:var(--color-text-secondary); font-size:11px; line-height:1.4; }
.structure-warning { margin:0 0 16px; border-left:3px solid var(--color-warning); }
.page-previews figure { display:inline-block; width:min(100%,340px); margin:12px; vertical-align:top; }
.page-previews img { width:100%; height:auto; display:block; margin-top:8px; }
.semantic-point { border:1px solid var(--color-border-light); border-radius:6px; padding:14px; margin:14px 0; line-height:1.8; }
.semantic-point h4 { margin:0 0 8px; }
.semantic-point small { color:var(--color-text-secondary); font-weight:normal; }
.structure-block { border-top: 1px solid var(--color-border-light); padding: 20px 0; }
.structure-block header { display:flex; gap:12px; flex-wrap:wrap; align-items:center; margin-bottom:12px; }
.structure-block header span,.question-relation { color:var(--color-text-secondary); font-size:14px; }
.structure-block header :deep(.el-button) { margin:0; }
.ocr-source.changed { border-color:var(--color-warning); background:color-mix(in srgb, var(--color-warning) 10%, var(--color-bg-card)); }
.ocr-source.changed h5 { color:var(--color-warning); }
.source-editorial-issues { margin-top:8px; border-left:3px solid var(--color-warning); border-radius:4px; background:color-mix(in srgb, var(--color-warning) 10%, var(--color-bg-card)); padding:9px 11px; color:var(--color-text-regular); font-size:13px; line-height:1.6; }
.source-editorial-issues ul { margin:5px 0 0; padding-left:18px; }
.structure-block figure { display:inline-block; margin:12px 18px 12px 0; max-width:100%; }
.structure-block img { max-width:100%; max-height:330px; object-fit:contain; }
.question-stem { margin:8px 0; border-left:3px solid var(--color-primary); padding:7px 10px; background:var(--color-primary-bg); color:var(--color-text-regular); }
.structured-content details p { overflow-wrap:anywhere; }
.legacy-body { padding:20px; border-top:1px solid var(--color-border-light); }
@container (max-width:1040px) {
  .workspace { grid-template-columns:minmax(0,1fr); }
  .tree { position:static; max-height:200px; }
  .structured-content { padding:16px; }
  .structured-layout { grid-template-columns:minmax(0,1fr) minmax(200px,30%); gap:16px; }
}
@container (max-width:740px) {
  .structured-layout { grid-template-columns:minmax(0,1fr); grid-template-areas:"source" "body"; gap:12px; }
  .structure-source-panel { position:sticky; top:8px; z-index:2; display:grid; grid-template-columns:minmax(0,1fr) 92px; grid-template-areas:"copy preview" "pages pages" "records records"; gap:8px 10px; padding:10px; }
  .source-panel-copy { grid-area:copy; min-width:0; }
  .source-panel-copy h4 { margin:0 0 5px; }
  .source-panel-copy > p:not(.source-location) { display:none; }
  .source-panel-copy :deep(.el-button) { width:100%; }
  .structure-source-panel figure { grid-area:preview; margin:0; }
  .structure-source-panel img { height:100px; max-height:100px; object-fit:contain; }
  .structure-source-panel figcaption { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .source-page-list { grid-area:pages; margin:0; padding-top:7px; }
}
@media(max-width:850px) {
  .paper { overflow:clip; }
  .structured-content { padding:16px; }
  .structured-layout { grid-template-columns:minmax(0,1fr); grid-template-areas:"source" "body"; gap:12px; }
  .structure-source-panel { position:sticky; top:8px; z-index:2; display:grid; grid-template-columns:minmax(0,1fr) 92px; grid-template-areas:"copy preview" "pages pages" "records records"; gap:8px 10px; padding:10px; }
  .source-panel-copy { grid-area:copy; min-width:0; }
  .source-panel-copy h4 { margin:0 0 5px; }
  .source-panel-copy > p:not(.source-location) { display:none; }
  .source-panel-copy :deep(.el-button) { width:100%; }
  .structure-source-panel figure { grid-area:preview; margin:0; }
  .structure-source-panel img { height:100px; max-height:100px; object-fit:contain; }
  .structure-source-panel figcaption { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .source-page-list { grid-area:pages; margin:0; padding-top:7px; }
  .structured-head { align-items:stretch; flex-direction:column; }
  .structured-head :deep(.el-button) { align-self:flex-start; }
  .teaching-theme-selector { padding:11px; }
  .teaching-theme-head { display:block; }
  .teaching-theme-head p { margin-top:4px; }
  .teaching-theme-item { flex-basis:100%; }
  .knowledge-outline-list { grid-template-columns:minmax(0,1fr); }
}

.structured-layout:not(.with-source) { grid-template-columns:minmax(0,1fr); grid-template-areas:"body"; }
.content-actions { display:flex; flex-wrap:wrap; gap:8px; }
.content-module-tabs { position:sticky; top:0; z-index:3; background:var(--color-bg-card); display:flex; gap:4px; overflow-x:auto; border-bottom:1px solid var(--color-border-light); margin:14px 0 0; }
.with-source .content-module-tabs { position:static; }
.content-module-tabs button { flex:none; border:0; border-bottom:2px solid transparent; border-radius:0; padding:10px 12px; background:transparent; color:var(--color-text-secondary); font-size:14px; }
.content-module-tabs button[aria-selected="true"] { color:var(--color-primary); border-bottom-color:var(--color-primary); font-weight:650; }
.content-module-tabs button:focus-visible { outline:2px solid var(--color-focus-ring); outline-offset:-3px; }
.content-module-tabs span { font-size:11px; margin-left:4px; }
.module-empty { padding:22px 0; color:var(--color-text-secondary); }
.original-solution { margin-top:12px; padding:12px 16px; border-left:3px solid var(--color-primary); background:var(--color-bg-secondary); }
.original-solution h5 { margin:0 0 8px; font-size:14px; }
.point-figure { margin:12px 0; }
.point-figure img, .original-solution img { max-width:100%; max-height:320px; object-fit:contain; }
.normalized-body { line-height:1.8; }
.mobile-tree-toggle, .mobile-point-select { display:none; }
.textbook-review :deep(:focus-visible), .textbook-review .el-button:not(:disabled):focus-visible { outline:3px solid var(--color-focus-ring); outline-offset:2px; }
@media(max-width:850px) {
  .content-module-tabs { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:0; overflow:visible; }
  .content-module-tabs button { padding:9px 3px; font-size:12px; white-space:nowrap; }
  .content-module-tabs span { display:none; }
  .mobile-tree-toggle { display:flex; align-items:center; justify-content:space-between; gap:8px; width:100%; border:0; padding:0; background:transparent; color:inherit; text-align:left; }
  .mobile-tree-toggle :deep(> span) { display:flex; justify-content:space-between; width:100%; gap:8px; }
  .chapter-selection-label { min-width:0; overflow:hidden; text-overflow:ellipsis; }
  .chapter-action { flex:none; color:var(--color-primary); }
  .tree > h2 { display:none; }
  .mobile-tree-collapsed > :not(.mobile-tree-toggle) { display:none; }
  .mobile-point-select { display:flex; align-items:center; gap:8px; font-size:13px; }
  .mobile-point-select :deep(.el-select) { min-width:0; flex:1; }
  .knowledge-outline { padding:10px; }
  .knowledge-outline-head, .knowledge-outline-list { display:none; }
}
</style>
