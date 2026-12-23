<template>
  <main ref="workspaceElement" class="photo-study" :class="{ 'is-manual': manualSingle, 'is-capture': stage === 'capture', 'is-review': stage === 'review', 'is-inline': inlineTeacher && !!batch?.pages.length, 'is-desktop-record': desktopPageFlow, 'is-mobile-solve': showMobileSolve }" @dragover.prevent @drop.prevent="dropFiles" @paste="pasteFile">
    <PhotoCamera v-if="stage === 'capture' && mobile && (manualSingle || cameraVisible) && !initializing && !batchLoadFailed" :mode="mode" :manual-single="manualSingle" :single-question="singleQuestion" @range="singleQuestion=$event" :count="batch?.pages.length || 0" :page-urls="batch?.pages.map(page => imageUrls[page.id] || '') || []" :busy="busy || captureSubmitting || uploadLocked" :status="activity" :error="uploadSelectionError || error" :failed-uploads="activeOperation ? 0 : failedUploads.length" @retry-upload="retryUploads" @discard-uploads="discardCaptureUploads" @capture="(file, rect) => uploadFiles([file], rect)" @select="uploadFiles" @close="closeCamera" @finish="value => value ? submitCapture(value) : finishCapture()" @preview="previewCapturedPage" @intent="chooseIntent" :direct-solve="mobileDirectEntry" :automatic-solve="mobileSolve" />
    <PhotoSingleCrop v-if="singleDraft" :image-url="singleDraft.url" :width="singleDraft.width" :height="singleDraft.height" :waiting="!singleDraft.pageId && busy" :locked="singleSubmitting || !!singleDraft.confirmed && busy" :editing-locked="!!singleDraft.intent" :error="error" @confirm="confirmSingleCrop" @close="closeSingleCrop" />
    <header class="photo-header"><button type="button" @click="close">← 返回</button><h1>{{ stage === 'capture' ? '拍题' : mode === 'collect' ? '识别题目' : mode === 'solve' ? '直接解答' : '拍题' }}</h1><span v-if="batch && stage !== 'review'">{{ batch.pages.length }} 页</span><button v-if="!mobile && stage === 'capture' && !batch" type="button" class="source-history-toggle" :disabled="initializing || busy || referenceRouteChanging" :aria-expanded="sourcesOpen" aria-controls="upload-source-list" @click="toggleSources">上传记录</button></header>
    <section v-if="!mobile && stage === 'capture' && !batch && sourcesOpen" id="upload-source-list" class="upload-sources" aria-label="上传记录"><p v-if="sourcesError" role="alert">{{ sourcesError }}<button type="button" class="quiet" @click="loadSources(false)">重试加载</button></p><p v-if="sourcesLoading" role="status">正在读取上传记录…</p><p v-if="!sourcesLoading && !sourcesError && !sources.length">还没有上传组。拍照或上传题图后，可从这里继续核对与学习。</p><button v-for="item in sources" :key="item.id" type="button" class="quiet source-group" :disabled="busy || referenceRouteChanging" @click="openSource(item)"><strong>{{ item.name || '本次上传' }}</strong><span>{{ item.pages.length }} 张图片 · {{ item.candidates.length }} 道题 · 已收录 {{ item.candidates.filter(candidate => candidate.status === 'collected').length }} 道</span><small>{{ item.mode === 'collect' ? '识别题目' : item.mode === 'solve' ? '直接解答' : '解题' }}</small></button><button v-if="sourcesNextOffset !== null" type="button" class="quiet" :disabled="sourcesLoading" @click="loadSources(true)">查看更多上传组</button></section>
    <div v-if="(mobile || (route.query.flow !== 'incremental' && !desktopRecordFlow) || (stage === 'capture' && !batch?.pages.length)) && !(desktopPageSolve && batch?.pages.length) && !manualSingle && mode !== 'solve' && !initializing && !batchLoadFailed && !showCollectionResult" class="capture-intent" role="group" aria-label="拍题用途"><button type="button" :aria-pressed="mode === 'teacher'" :disabled="busy || pendingTranscribeRecovery || captureSubmitting || !!pending.length || !!saveError || batch?.candidates.some(item => item.source)" @click="chooseIntent('teacher')">解题</button><button type="button" :aria-pressed="mode === 'collect'" :disabled="busy || pendingTranscribeRecovery || captureSubmitting || !!pending.length || !!saveError" @click="chooseIntent('collect')">识别题目</button></div>
    <p v-if="initializing" class="notice" role="status">正在检查未完成的整理…</p>
    <section v-if="batch?.status === 'completed' && (manualSingle || batch.candidates.some(item => item.source))" class="notice" aria-label="整理已完成"><p>{{ manualSingle ? '本批次已完成整理。' : compactCollection ? `本次收录已结束，已收录的${collectionSavedCount}题已保留${collectionUncollectedCount ? `；其余${collectionUncollectedCount}题本次未收录` : ''}。` : '本批次已完成核对，确认结果与已收录错题均已保存。' }}</p><button type="button" @click="goNotebook">{{ manualSingle ? '返回待订正' : '返回错题本' }}</button></section>
    <section v-else-if="batchLoadFailed" class="notice error" role="alert" aria-label="批次读取失败"><p>原批次暂时无法读取，图片与学习记录仍保留。请重试原批次，或明确开始新一批。</p><button type="button" :disabled="initializing" @click="loadRequestedBatch">重试读取原批次</button><button type="button" :disabled="initializing" @click="startNewAfterLoadFailure">保留原批次，开始新一批</button></section>
    <template v-else>
    <section v-if="stage === 'draft-choice'" class="draft-choice"><h2>未完成的整理</h2><p>已保存的图片、题框和核对内容可以继续使用。</p><div v-for="(item,index) in drafts" :key="item.id"><button type="button" @click="resumeDraft(item)">继续第 {{ index + 1 }} 批 · {{ notebooks.find(book => book.id === item.targetNotebookId)?.name || '未分类' }}（{{ item.pages.length }} 张图片）</button></div><div><button v-if="nextDraftOffset !== null" type="button" :disabled="loadingDrafts" @click="loadMoreDrafts">{{ loadingDrafts ? '正在加载…' : '查看更多未完成批次' }}</button><button type="button" @click="startNew">开始新一批</button></div></section>
    <section v-if="structureConfirmation" class="notice leave-choice" role="alertdialog" aria-modal="true" aria-label="确认纠正识别"><p>纠正后保留旧题与学习历史，新题面需要{{ desktopTeacher ? '重新识别' : '重新识别和核对' }}。旧版本收录与完成结果退出当前有效统计，不增加一次答错。</p><button type="button" :disabled="busy" @click="structureConfirmation=null">取消，保留当前版本</button><button type="button" :disabled="busy" @click="confirmStructureRevision">确认纠正，建立新版本</button></section>
    <section v-if="leaveTarget" ref="leaveDialog" class="notice leave-choice" role="alertdialog" aria-modal="true" aria-label="离开拍题" @keydown="onLeaveKeydown"><p>{{ leaveTarget.kind === 'mode' ? (unsaved ? '请先保存题面修改，再切换模式。本次图片与核对内容会保留。' : '切换模式后将保留本次图片，并按新模式继续核对。') : saving || activeOperation || serverAgentRunning ? '正在保存，请等待完成后再离开。' : unsaved ? '本地修改尚未保存。继续编辑，或放弃未保存修改后离开。' : '修改已保存，可以离开。' }}</p><button type="button" @click="leaveTarget=null">继续编辑</button><button type="button" :disabled="saving || activeOperation || serverAgentRunning || (leaveTarget.kind === 'mode' && (busy || unsaved))" @click="discardAndLeave">{{ leaveTarget.kind === 'mode' ? '确认切换，保留图片' : unsaved ? '放弃未保存修改' : '离开' }}</button></section>
    <input ref="fileInput" type="file" :multiple="!manualSingle && (!mobileAtEntry || mode === 'collect' || !singleQuestion)" :accept="PHOTO_IMAGE_ACCEPT" hidden :disabled="uploadLocked" aria-label="选择题图" @change="chooseFiles" />
    <section v-if="stage === 'capture' && !batch?.pages.length && !initializing && !batchLoadFailed" class="desktop-upload" aria-label="上传题图"><div class="upload-target"><UploadFilled class="upload-icon" aria-hidden="true" /><strong>拍照或上传题图</strong><p v-if="manualSingle">也可粘贴图片 · JPEG、PNG、WebP、HEIC · 较大图片将自动优化</p><button type="button" :disabled="uploadLocked || busy || !!pending.length || !!saveError" @click="fileInput?.click()">选择图片</button></div></section>
    <section v-if="stage === 'capture' && batch?.pages.length && !manualSingle && !inlineTeacher && !desktopPageSolve && !mobileSolve" class="capture-pages" :class="{ 'collect-capture': mode === 'collect' }" aria-label="本次图片">
      <div class="capture-toolbar"><div v-if="batch.pages.length > 1" class="capture-thumbnails" role="group" aria-label="切换题图"><button v-for="(page,index) in batch.pages" :key="page.id" type="button" :aria-pressed="pageId === page.id" :aria-label="`查看第 ${index + 1} 张图片`" @click="selectPage(page.id)"><img :src="imageUrls[page.id]" :alt="`第 ${index + 1} 张图片`" /><span>{{ index + 1 }}</span></button></div><button type="button" :disabled="uploadLocked || busy || !!pending.length || !!saveError || !!failedUploads.length" @click="openCaptureInput">{{ mobile ? '继续拍' : '继续添加图片' }}</button></div>
      <p v-if="activeOperation" role="status" class="capture-progress">{{ activity }}</p>
      <PhotoRegionPicker v-if="currentPage && imageStates[currentPage.id] === 'ready'" :page="currentPage" :image-url="imageUrls[currentPage.id]" :candidates="batch.candidates" :candidate-id="candidateId" :saving="busy || pendingTranscribeRecovery || pending.length > 0 || !!saveError || cardDirty" :add-label="mode === 'collect' ? '添加题框（可多题）' : undefined" simple @select-candidate="selectCandidate" @change-region="saveRegion" @add-region="addRegion" @split-region="splitCandidateFrame" @add-material="addMaterial" />
      <div v-else-if="currentPage" class="notice" role="status">{{ imageStates[currentPage.id] === 'failed' ? '原图加载失败，暂不能调整题框。' : '正在加载原图…' }} <button v-if="imageStates[currentPage.id] === 'failed'" type="button" @click="loadImage(currentPage.id, true)">重试加载原图</button></div>
      <div v-if="currentPage && !busy && !pageCandidates.length" class="notice" role="status">{{ mode === 'collect' ? '图片已保存，点击下方识别全部题目。' : '未能自动框出题目，可以在原图上手动框选。' }}<button v-if="mode !== 'collect'" type="button" :disabled="!!pending.length || !!saveError" @click="retryLocate">重试自动框选</button></div>
      <div class="capture-next"><ElButton v-if="mode === 'collect'" native-type="button" :disabled="busy || pendingTranscribeRecovery || singleCropOpening || !currentPage || imageStates[currentPage.id] !== 'ready' || !!pending.length || !!saveError || !!failedUploads.length" @click="cropCurrentPage">框选单题</ElButton><button v-if="mode === 'collect'" type="button" class="capture-recognize" :disabled="initializing || busy || captureSubmitting || !currentPage || imageStates[currentPage.id] !== 'ready' || !!pending.length || !!saveError || !!failedUploads.length" @click="submitCapture('collect')">{{ batch?.candidates.length ? '识别题框和剩余图片' : '识别全部题目' }}</button><button v-else type="button" :disabled="busy || !!pending.length || !!saveError || !!failedUploads.length" @click="finishCapture()">继续解答</button><ElButton v-if="mode === 'collect' && currentPage && imageStates[currentPage.id] === 'ready'" native-type="button" @click="previewIndex = batch.pages.findIndex(page => page.id === currentPage!.id)">放大原图</ElButton></div>
    </section>
    <section v-if="inlineTeacher && batch?.pages.length" class="capture-pages inline-workspace" :class="{ 'has-study': showInlineStudy }" :aria-label="desktopTeacher ? '拍题解题' : '拍题与核对'">
      <div class="capture-toolbar"><div v-if="batch.pages.length > 1" class="capture-thumbnails" role="group" aria-label="切换题图"><button v-for="(page,index) in batch.pages" :key="page.id" type="button" :disabled="busy || !!pending.length || !!saveError" :aria-pressed="pageId === page.id" :aria-label="`查看第 ${index + 1} 张图片`" @click="selectTeacherPage(page.id)"><img :src="imageUrls[page.id]" :alt="`第 ${index + 1} 张图片`" /><span>{{ index + 1 }}</span></button></div><button type="button" :disabled="uploadLocked || busy || !!pending.length || !!saveError || !!failedUploads.length" @click="openCaptureInput">{{ mobile ? '继续拍' : '继续添加图片' }}</button></div>
      <div class="original-panel"><PhotoRegionPicker v-if="currentPage && imageStates[currentPage.id] === 'ready'" :page="currentPage" :image-url="imageUrls[currentPage.id]" :candidates="batch.candidates" :candidate-id="candidateId" :saving="busy || pendingTranscribeRecovery || pending.length > 0 || !!saveError || cardDirty" :simple="!adjusting" :activate-on-select="!adjusting" :desktop-solve="desktopTeacher" @select-candidate="selectCandidate" @activate-candidate="selectForReview" @change-region="saveRegion" @add-region="addRegion" @split-region="splitCandidateFrame" @add-material="addMaterial" /><div v-else-if="currentPage" class="notice" role="status">{{ imageStates[currentPage.id] === 'failed' ? '原图加载失败' : '正在加载原图…' }} <button v-if="imageStates[currentPage.id] === 'failed'" type="button" @click="loadImage(currentPage.id, true)">重试</button></div><span v-if="activeOperation && !adjusting" class="capture-wait" role="status" aria-live="polite"><span>{{ desktopTeacher ? activity || '正在处理题图' : '正在处理题图' }}</span></span><div v-if="currentPage && imageStates[currentPage.id] === 'ready' && !busy && !pageCandidates.length" class="capture-retry"><button type="button" :disabled="!!pending.length || !!saveError" @click="retryLocate">重新框选</button></div>
      </div>
      <section v-if="showInlineStudy" class="inline-study" :class="{ 'has-solve-nav': desktopTeacher && !adjusting && batch.candidates.length > 1 }" :aria-label="desktopTeacher ? '识别题目' : '题目核对'">
        <nav v-if="desktopTeacher && !adjusting && batch.candidates.length > 1" class="solve-question-nav" aria-label="切换解题题目">
          <button v-for="(item, index) in batch.candidates" :key="item.id" type="button" :aria-pressed="item.id === candidateId" :aria-label="`第 ${index + 1} 题`" :disabled="busy || pendingTranscribeRecovery || !!pending.length || !!saveError || cardDirty || !!failedUploads.length" @click="selectForReview(item.id)">{{ index + 1 }}</button>
        </nav>
        <PhotoBatchReview v-if="stage === 'review' && currentCandidate" :key="reviewKey" :batch="reviewBatch!" :candidate-id="candidateId" :notebooks="notebooks" :busy="busy || pendingTranscribeRecovery || pending.length > 0 || !!saveError" simple :desktop-actions="desktopTeacher" @editing="adjusting=$event" :filter="reviewFilter" @select="id => adjusting ? selectCandidate(id) : selectForReview(id)" @recognize="id => desktopTeacher || adjusting ? recognize(id) : selectForReview(id)" @continue="resumeCapture" @save-card="saveCard" @learn="confirmLearning" @resume="resumeLearning" @start-recognized="id => resumeLearning(id, true)" @structure="changeStructure" @regions="(id, regions) => queue(id, { regions })" @reorder="reorderQuestions" @filter="setReviewFilter" @dirty-state="cardDirty=$event" />
      </section>
    </section>
    <section v-if="(failedUploads.length || uploadRecoveryBlocked) && !activeOperation" class="notice error" role="alert" :data-testid="uploadRecoveryBlocked ? 'capture-upload-recovery-blocked' : undefined"><p>{{ uploadRecoveryBlocked ? '待上传图片无法恢复，已停止重试。请恢复本地存储后刷新，或明确移除后重新选择图片。' : `${failedUploads.length} 张图片尚未确认上传，重试或明确移除后才能开始。` }}</p><button type="button" :disabled="busy || uploadRecoveryBlocked" @click="retryUploads">重试未完成图片</button><button type="button" data-testid="discard-capture-uploads" :disabled="busy" @click="discardCaptureUploads">移除未完成图片</button></section>
    <section v-if="previewPage" class="image-preview" role="dialog" aria-modal="true" aria-label="图片预览"><button type="button" @click="previewIndex=null">关闭预览，继续添加</button><img :src="imageUrls[previewPage.id]" alt="当前预览图片" /><button v-if="!manualSingle && !wholePageVisible" type="button" :disabled="busy" @click="adjustPreview">调整题目范围</button><button type="button" :disabled="busy || !!batch?.candidates.length" @click="changePages(previewIndex!,'remove')">移除此图</button></section>
    <p v-if="activeOperation && !showMobileSolve && !inlineTeacher && !(desktopPageFlow && stage === 'review' && (activeTranscribe || serverAgentRunning || pendingTranscribeRecovery || activity.startsWith('正在识别第'))) && (stage !== 'capture' || !batch?.pages.length || manualSingle)" role="status" class="notice">{{ activity }}</p>
    <div v-if="notebookError && stage === 'review' && mode === 'collect'" class="notice" role="status">错题本目录暂时无法读取，拍题和学习可以继续。<button type="button" :disabled="loadingNotebooks" @click="loadNotebooks">重试目录</button></div>
    <section v-if="!showMobileSolve && !(desktopPageFlow && (stage === 'review' || desktopPageSolve && stage === 'capture')) && (activeTranscribe || serverAgentRunning || pendingTranscribeRecovery)" class="notice" aria-label="整页识别进度" role="status"><p>{{ transcribeReadbackPending ? '正在核对本次识别结果…' : '正在识别整页题目，结果会保存在本次上传中。' }}</p><ElButton class="photo-agent-action" native-type="button" :disabled="cancellingTranscribe" @click="cancelTranscribe()">{{ cancellingTranscribe ? '正在停止…' : '停止整页识别' }}</ElButton></section>
    <section v-if="!showMobileSolve && !desktopPageFlow && activeTranscribe && transcriptionPreview" class="notice photo-transcription-preview" aria-label="识别内容预览"><p>正在识别，完成后可逐题核对。</p><div class="photo-first-question" v-html="renderRichMarkdown(transcriptionFirst || transcriptionPreview)" /><div v-if="transcriptionFirst && transcriptionPreview.length > transcriptionFirst.length" v-html="renderRichMarkdown(transcriptionPreview.slice(transcriptionFirst.length).trimStart())" /></section>
    <section v-if="!showMobileSolve && !transcribeReadbackPending && currentPage?.agent && ['failed', 'uncertain', 'cancelled'].includes(currentPage.agent.status) && !serverAgentRunning && !(desktopPageFlow && (scopeBusy || scopeError))" class="notice error" aria-label="整页识别未完成"><p>{{ currentPage.agent.message || '整页识别未完成，请在原图上人工框选题目。' }}</p><ElButton v-if="desktopPageFlow" class="photo-agent-action" native-type="button" :disabled="scopeBusy || cardDirty" @click="retryDesktopRecognition">重新识别</ElButton><template v-else><ElButton class="photo-agent-action" native-type="button" :disabled="busy || pendingTranscribeRecovery || hasLocalChanges()" @click="manualFallback">人工框选题目</ElButton><ElButton v-if="!pageCandidates.length" native-type="button" :disabled="busy || !!pending.length" @click="retryLocate">重试整页识别</ElButton></template></section>
    <section v-if="recognitionSyncPending" class="notice error" role="alert" aria-label="识别结果同步失败"><p>题目已识别，结果暂未同步。</p><button type="button" :disabled="activeOperation" @click="retryReadRecognition">重试读取识别结果</button></section>
    <p v-if="uploadSelectionError" class="notice error" role="alert">{{ uploadSelectionError }}</p>
    <div v-if="error && !recognitionSyncPending && (!showCollectionResult || saveError) && (!collectionProblems.length || saveError) && !(desktopPageFlow && currentPage?.agent && ['failed', 'uncertain', 'cancelled'].includes(currentPage.agent.status))" class="notice error" role="alert">{{ error }} <button v-if="!transcribeReadbackPending" type="button" :disabled="desktopPageFlow ? scopeBusy || cardDirty : busy" @click="desktopPageFlow ? retryDesktopRecognition() : retryPending()">{{ desktopPageFlow ? '重新识别' : saveError ? '重试保存' : '关闭提示' }}</button></div>
    <div v-if="(saveError || latest) && batch" class="notice" role="status"><span v-if="saveError">本地修改尚未保存。</span><button type="button" :disabled="busy || saving" @click="checkLatest">查看服务端最新版本</button><button v-if="latest" type="button" :disabled="busy || saving" @click="replaceWithLatest">{{ unsaved ? '放弃本地未保存修改并载入最新版本' : '载入最新版本并重新核对' }}</button></div>
    <section v-if="stage === 'crop' && !cameraSubmitting && manualSingle && batch && currentPage" class="manual-crop">
      <div v-if="!currentCandidate" class="notice" role="status">图片已保存，题框尚未建立。<button type="button" :disabled="busy" @click="retryManualCandidate">重试创建题框</button></div>
      <PhotoRegionPicker v-if="currentCandidate && imageStates[currentPage.id] === 'ready'" :page="currentPage" :image-url="imageUrls[currentPage.id]" :candidates="batch.candidates" :candidate-id="candidateId" :saving="busy || pendingTranscribeRecovery || pending.length > 0 || !!saveError || cardDirty" manual-single @select-candidate="selectCandidate" @change-region="saveRegion" @add-region="addRegion" @split-region="splitCandidateFrame" @add-material="addMaterial" />
      <div v-else-if="currentCandidate" class="notice" role="status">{{ imageStates[currentPage.id] === 'failed' ? '原图加载失败，暂不能裁剪。' : '正在加载原图…' }} <button v-if="imageStates[currentPage.id] === 'failed'" type="button" @click="loadImage(currentPage.id, true)">重试加载原图</button></div>
      <div class="crop-actions-panel">
      <p class="crop-hint">拖动选框，调整四角</p>
      <button class="manual-primary" type="button" :disabled="busy || !!pending.length || !!saveError || imageStates[currentPage.id] !== 'ready' || !currentCandidate || currentCandidate.status === 'collected'" @click="confirmCrop">{{ currentCandidate?.status === 'failed' ? '重试' : '确认' }}</button>
      <button v-if="currentCandidate && collectedCount > 0" type="button" :disabled="busy || !!pending.length || !!saveError" @click="discardCurrent">放弃当前未收录题框</button>
      <p v-if="pending.length || saveError" class="notice" role="status">{{ saveError ? '题框保存失败，请重试保存后再确认。' : '正在保存题框，完成后可确认。' }}</p>
      </div>
    </section>
    <section v-if="stage === 'review' && !showCollectionResult && (batch?.modelBudget?.paused || batch?.candidates.some(item => item.error?.includes('10分钟预算') || item.error?.includes('45秒')))" class="notice" aria-label="识别已暂停"><p>{{ inlineTeacher ? '识别已暂停，点选题框可重试。' : desktopPageFlow && batch?.modelBudget?.paused ? '整批识别已暂停，原图与已识别题目已保留。请在原图上框选需要补扫的题目。' : '识别已暂停，已完成题目与原图均已保存。可先核对可用题，或继续处理未完成题。' }}</p><button v-if="!inlineTeacher && !(desktopPageFlow && batch?.modelBudget?.paused)" type="button" :disabled="busy" @click="finishCapture(undefined, true)">继续识别未完成题目</button></section>
    <p v-if="!showMobileSolve && compactCollection && !desktopPageFlow && stage === 'review' && batch?.status === 'draft'" class="collection-progress" role="status">已收录 {{ collectionSavedCount }} 道 · 待处理 {{ remainingCollectionCandidates.length }} 道 · 当前勾选 {{ remainingCollectionCandidates.filter(item => item.selected).length }} 道</p>
    <p v-if="collectionExitError" class="collection-exit-error" role="alert">{{ collectionExitError }}</p>
    <section v-if="showCollectionResult" class="notice collection-result" aria-label="收录结果" aria-live="polite">
      <h2 role="status">已加入{{ collectionSavedCount }}题</h2>
      <p v-if="collectionFailedCount" role="alert">{{ collectionFailedCount }}题未加入<template v-if="!collectionReceipt?.pendingRead && error">：{{ error }}</template></p>
      <p v-else-if="collectionUnconfirmedCount" role="alert">{{ collectionUnconfirmedCount }}题收录结果尚未确认</p>
      <p v-if="collectionReceipt?.pendingRead" role="status">收录结果已保留，列表暂未同步。</p>
      <div class="collection-result-actions"><button v-if="!compactCollection || batch?.status !== 'draft' || collectionReceipt?.pendingRead" type="button" :disabled="busy || !!collectionExitAction" @click="collectionReceipt?.pendingRead ? goNotebook(true) : pauseCollection()">查看错题本</button><button v-if="collectionReceipt?.pendingRead || collectionProblems.some(item => item.unknown)" class="collection-retry-read" type="button" :disabled="busy" @click="retryReadCollection">重试读取收录结果</button><button v-else-if="remainingCollectionCandidates.length && !collectionProblems.some(item => item.unknown)" class="collection-continue" type="button" :disabled="busy || !!collectionExitAction || !!pending.length || !!saveError" @click="continueCollectionReview">{{ collectionFailedCount || collectionUnconfirmedCount ? `继续核对并重试${remainingCollectionCandidates.length}题` : `继续核对剩余${remainingCollectionCandidates.length}题` }}</button><ElButton v-if="batch?.status === 'draft' && unprocessedCollectionPages.length && !collectionReceipt?.pendingRead" native-type="button" :disabled="busy || !!collectionExitAction || !!pending.length || !!saveError" @click="resumeUnprocessedPage">处理剩余图片</ElButton><ElButton v-if="!collectionReceipt?.pendingRead && batch?.status === 'completed'" class="collection-view" native-type="button" :disabled="busy" @click="continueCollectionReview">查看本次上传</ElButton><template v-if="compactCollection && batch?.status === 'draft'"><ElButton data-testid="photo-pause-collection" native-type="button" :disabled="busy || !!collectionExitAction" @click="pauseCollection">暂存退出</ElButton><ElButton data-testid="photo-end-collection" native-type="button" :disabled="busy || !!collectionExitAction || saving" @click="requestEndCollection">结束本次</ElButton></template></div>
    </section>
    <section v-if="collectionProblems.length" class="notice collection-problems" aria-label="待处理题目">
      <div v-for="problem in collectionProblems" :key="problem.id"><p role="alert">第 {{ batch?.candidates.findIndex(item => item.id === problem.id)! + 1 }} 题{{ problem.message }}</p><div class="collection-problem-actions"><ElButton native-type="button" :disabled="busy || !!collectionExitAction || cardDirty || problem.unknown" @click="editCollectionProblem(problem.id)">修改此题</ElButton><ElButton native-type="button" :disabled="busy || !!collectionExitAction || cardDirty || !!pending.length || !!saveError || problem.unknown" @click="skipCollectionProblem(problem.id)">跳过此题</ElButton><ElButton v-if="problem.duplicate" native-type="button" :disabled="busy || !!collectionExitAction" @click="pauseCollection">查看错题本</ElButton></div></div>
    </section>
    <ElDialog v-model="endCollectionVisible" title="结束本次收录" aria-label="结束本次收录" :append-to-body="false" width="min(520px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!collectionExitAction" :show-close="!collectionExitAction">
      <p>已收录的 {{ collectionSavedCount }} 道题会保留。剩余 {{ remainingCollectionCandidates.length }} 道题本次不再收录。</p><p v-if="hasLocalChanges()">尚未保存的修改会被放弃。</p><p v-if="error" role="alert">{{ error }}</p>
      <template #footer><ElButton native-type="button" :disabled="!!collectionExitAction" @click="endCollectionVisible = false">继续处理</ElButton><ElButton data-testid="photo-confirm-end-collection" native-type="button" :disabled="busy || !!collectionExitAction || saving" @click="endCollection">确认结束</ElButton></template>
    </ElDialog>
    <div v-if="stage === 'review' && !mobileQuestionView && !desktopPageSolve && !manualSingle && batch && currentPage && !activeTranscribe && !serverAgentRunning && !transcribeReadbackPending && !['failed', 'uncertain', 'cancelled'].includes(currentPage.agent?.status || '') && !batch.candidates.some(item => photoCandidateOnPage(item, currentPage!.id))" class="notice recognition-recovery" aria-label="整页识别失败">{{ mode === 'collect' ? '整页识别未完成，请在原图上人工框选题目。' : '未找到题目。' }} <button type="button" :disabled="busy || !!pending.length" @click="retryLocate">{{ mode === 'collect' ? '重试整页识别' : '重试自动定位' }}</button><button v-if="mode === 'collect'" type="button" :disabled="busy || pendingTranscribeRecovery || !!pending.length" @click="manualFallback">人工框选题目</button></div>
    <PhotoMobileSolve v-if="showMobileSolve && batch && currentPage"
      :batch="batch" :page="currentPage" :image="imageUrls[currentPage.id]" :image-failed="imageStates[currentPage.id] === 'failed'"
      :candidate="currentCandidate" :answer="mobileAnswer" :busy="busy || hasLocalChanges()" :status="mobileCollection && activity.startsWith('正在识别第') ? '正在同步识别结果…' : activity" :preview-pages="mobileCollection && (activeTranscribe !== null || serverAgentRunning)" :linked-images="mobileCollection ? imageUrls : undefined" :error="recognitionSyncPending ? '题目已识别，结果暂未同步。' : error || (!currentCandidate && mobileCollection ? currentPage.agent?.message || '' : '')" :sync-pending="recognitionSyncPending" :collection-sync-pending="mobileCollection && !!collectionReceipt?.pendingRead" @retry-collection-read="retryReadCollection" :can-save="!!currentCandidate && currentCandidate.selected && !!collectionVerification(currentCandidate) && !(mobileCollection && collectionReceipt?.pendingRead)" :can-ask="!!currentCandidate && (!!currentCandidate.sessionId || !!currentCandidate.wrongQuestionId || !!sourceVerification(currentCandidate))"
      @page="selectPage" @question="selectCandidate" @capture="resumeCapture" @close="close" @retry="retryMobileSolve" @image-retry="loadImage(currentPage.id, true)" @edit="mobileSolveEdit = true"
      @save="currentCandidate && collect([currentCandidate.id])" @ask="askMobileCoach" />
    <button v-if="mobileQuestionView && stage === 'review' && mobileSolveEdit" type="button" class="mobile-solve-back" :disabled="busy || hasLocalChanges()" @click="mobileSolveEdit = false">返回解题结果</button>
    <section v-if="(stage === 'review' || desktopPageSolve && stage === 'capture') && !showCollectionResult && !manualSingle && !inlineTeacher && (!mobileQuestionView || mobileSolveEdit) && batch && batch.pages.length" class="photo-workspace">
      <div class="original-panel"><button v-if="desktopPageSolve" class="collection-capture" type="button" :disabled="busy || scopeBusy || uploadLocked" @click="openCaptureInput">继续添加图片</button><button v-if="desktopPageSolve && currentPage && !currentPage.agent" class="collection-capture" type="button" :disabled="busy || scopeBusy || pendingTranscribeRecovery" @click="finishCapture()">识别题目</button><button v-if="compactCollection && !desktopRecordFlow" class="collection-capture" type="button" :disabled="busy || !!collectionExitAction || !!pending.length || !!saveError || cardDirty || batch.status !== 'draft'" @click="resumeCapture">继续补拍</button><div v-if="batch.pages.length > 1" class="page-switch" role="group" aria-label="题图页码"><button v-for="(page,index) in batch.pages" :key="page.id" type="button" :aria-pressed="pageId === page.id" @click="selectPage(page.id)">第 {{ index + 1 }} 页</button></div><PhotoScopePicker v-if="desktopPageFlow && currentPage && imageStates[currentPage.id] === 'ready'" :key="currentPage.id" :image-url="imageUrls[currentPage.id]" :width="currentPage.width" :height="currentPage.height" :value="scopeFor(currentPage)" :disabled="scopeBusy || cardDirty" :error="scopeError" :reset-key="scopeResetKey" :question-frames="currentPage.agent?.questionFrames" :candidates="desktopPageCandidates" :candidate-id="candidateId" :page-id="currentPage.id" @change="queueScope" @select="selectCandidate" /><div v-else-if="currentPage && wholePageVisible && imageStates[currentPage.id] === 'ready'" class="whole-page-original"><img :src="imageUrls[currentPage.id]" alt="本页原图，供逐题核对" /><ElButton class="photo-agent-action" native-type="button" @click="previewIndex = batch.pages.findIndex(page => page.id === currentPage!.id)">放大查看整页原图</ElButton></div><PhotoRegionPicker v-else-if="currentPage && imageStates[currentPage.id] === 'ready'" :page="currentPage" :image-url="imageUrls[currentPage.id]" :candidates="batch.candidates" :candidate-id="candidateId" :saving="busy || pendingTranscribeRecovery || pending.length > 0 || !!saveError || cardDirty" :simple="!adjusting && mode !== 'solve'" @select-candidate="selectCandidate" @change-region="saveRegion" @add-region="addRegion" @split-region="splitCandidateFrame" @add-material="addMaterial" /><div v-else-if="currentPage" class="notice" role="status">{{ imageStates[currentPage.id] === 'failed' ? '原图加载失败，暂不能编辑题框。' : '正在加载原图…' }} <button v-if="imageStates[currentPage.id] === 'failed'" type="button" @click="loadImage(currentPage.id, true)">重试加载原图</button></div><div v-if="adjusting && currentPage && imageStates[currentPage.id] === 'ready'" class="zoom-actions"><button type="button" @click="zoom = Math.max(1, zoom - .25)">缩小原图</button><span>{{ Math.round(zoom * 100) }}%</span><button type="button" @click="zoom = Math.min(3, zoom + .25)">放大原图</button></div><div v-if="currentPage && imageStates[currentPage.id] === 'ready' && zoom > 1" class="zoom-window"><img :src="imageUrls[currentPage.id]" alt="放大的当前题图" :style="{ width: `${zoom * 100}%` }" /></div></div>
      <PhotoDesktopRecord v-if="desktopPageFlow && reviewBatch" :key="reviewKey" :batch="reviewBatch" :candidate-id="candidateId" :page-id="pageId" :image-url="currentPage ? imageUrls[currentPage.id] : ''" :learning="desktopPageSolve" :learning-busy="busy || scopeBusy || pendingTranscribeRecovery || pending.length > 0 || !!saveError" @learn="(id, resume) => resumeLearning(id, !resume)" @preview-page="id => previewIndex = batch!.pages.findIndex(page => page.id === id)" :saving="recordingCandidate" :record-state="candidateId ? desktopRecords.get(candidateId)?.state : undefined" :notebooks="notebooks" :target-saving="desktopRecordTargetSaving" :target-locked="recordReadPending" @target="setDesktopRecordTarget" :error="recordErrorCandidate === candidateId ? recordError : ''" :running="serverAgentRunning || !!activeTranscribe || pendingTranscribeRecovery" @select="selectCandidate" @record="recordDesktopCandidate" @edit="editDesktopAnswer" @dirty-state="cardDirty = $event"><template #progress><span v-if="activeTranscribe || serverAgentRunning || pendingTranscribeRecovery" class="desktop-recognition-progress" aria-label="整页识别进度" role="status">{{ transcribeReadbackPending ? '正在核对本次识别结果…' : '正在识别…' }} <button class="photo-agent-action" type="button" :disabled="cancellingTranscribe" @click="cancelTranscribe()">{{ cancellingTranscribe ? '正在停止…' : '停止整页识别' }}</button></span></template></PhotoDesktopRecord>
      <PhotoBatchReview v-else :key="reviewKey" :batch="reviewBatch!" :candidate-id="candidateId" :notebooks="notebooks" :busy="busy || pendingTranscribeRecovery || !!collectionExitAction || pending.length > 0 || !!saveError" :pause-busy="busy || !!collectionExitAction || pending.length > 0 || !!saveError" :manual-single="manualSingle" :edit-request="collectionEditRequest" @pause-collection="pauseCollection" @end-collection="requestEndCollection" :simple="mode !== 'solve'" @editing="adjusting=$event" :target-locked="collectedCount > 0" :filter="reviewFilter" @select="selectCandidate" @toggle="toggleSelected" @recognize="recognize" @collect="collect" @review-whole-page="reviewWholePage" @complete-reviewed="completeReviewed" @continue="resumeCapture" @recrop="stage='crop'" @target="setTarget" @create-notebook="createNotebook" @save-card="saveCard" @learn="confirmLearning" @resume="resumeLearning" @verify="confirmForCollection" @solve="directSolve" @structure="changeStructure" @regions="(id, regions) => queue(id, { regions })" @reorder="reorderQuestions" @filter="setReviewFilter" @dirty-state="cardDirty=$event" />
      <button v-if="manualSingle && collectedCount > 0 && currentCandidate?.status !== 'collected'" type="button" :disabled="busy || !!pending.length || !!saveError || cardDirty" @click="discardCurrent">放弃当前未收录题框</button>
    </section>
    <section v-if="stage === 'review' && manualSingle && batch && !showCollectionResult" class="manual-review">
      <PhotoBatchReview :key="reviewKey" :batch="reviewBatch!" :candidate-id="candidateId" :notebooks="[]" :busy="busy || pending.length > 0 || !!saveError" manual-single @select="selectCandidate" @recognize="recognize" @collect="collect" @recrop="stage='crop'" @start-study="currentCandidate && openCropCoach(currentCandidate)" @save-card="saveCard" @dirty-state="cardDirty=$event" />
    </section>
    <section v-if="stage === 'review' && mode === 'solve' && (!mobileSolve || mobileSolveEdit) && candidateId && directAnswers[candidateId]" class="notice" aria-label="直接解答结果"><h2>完整答案和过程</h2><div v-html="renderRichMarkdown(directAnswers[candidateId].answer)" /><div v-html="renderRichMarkdown(directAnswers[candidateId].explanation)" /><p>继续学习时，请先对照原图核对，再点击“确认题目，转同题四步学习”。</p></section>
    <section v-if="stage === 'collected' && manualSingle && batch?.status === 'draft'" class="manual-result" aria-label="收录结果"><div v-if="currentPage && imageStates[currentPage.id] === 'ready'" class="original-panel"><img class="manual-original" :src="imageUrls[currentPage.id]" alt="本次上传的原页" /></div><div class="notice" role="status">已收录 {{ collectedCount }} 道</div><div class="manual-actions"><button type="button" :disabled="busy || !!pending.length || !!saveError" @click="continueManual">继续裁下一题</button><button class="manual-primary" type="button" :disabled="busy || !!pending.length || !!saveError" @click="completeManual">完成整理</button></div></section>
    <div v-if="stage === 'review' && !compactCollection && batch && collectionMessage" class="notice" role="status">{{ collectionMessage }} <button type="button" @click="goNotebook">查看错题本</button></div>
    </template>
  </main>
</template>
<script setup lang="ts">
import { renderRichMarkdown } from '@/utils/richMarkdown'
import { timePhotoStep, beginPhotoStep, photoResponseTrace, recordPhotoBusinessOutcome } from '@/modules/photo-study-timing'
import { createPhotoTranscriptionStream, photoCombinedTranscriptionEnabled, photoStreamPreviewEnabled } from '@/modules/photo-study-stream'
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { UploadFilled } from '@element-plus/icons-vue'
import { ElButton, ElDialog } from 'element-plus'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router'
import PhotoSingleCrop from '@/components/photo-study/PhotoSingleCrop.vue'
import PhotoCamera from '@/components/photo-study/PhotoCamera.vue'
import PhotoRegionPicker from '@/components/photo-study/PhotoRegionPicker.vue'
import PhotoBatchReview from '@/components/photo-study/PhotoBatchReview.vue'
import PhotoDesktopRecord from '@/components/photo-study/PhotoDesktopRecord.vue'
import PhotoScopePicker from '@/components/photo-study/PhotoScopePicker.vue'
import PhotoMobileSolve from '@/components/photo-study/PhotoMobileSolve.vue'
import { wrongQuestionCoachRoute } from '@/modules/wrong-question-coach-route'
import { photoStudyApi } from '@/api/photo-study'
import { createPhotoSaveQueue } from '@/modules/photo-study-save'
import { canEditPhotoRegion, loadDecodedPhotoImage } from '@/modules/photo-study-image'
import { PHOTO_IMAGE_ACCEPT, preparePhotoUpload, preparedPhotoImageSize } from '@/modules/photo-upload-image'
import { captureImageTransferIdentity, createPhotoCaptureUploads, type PhotoCaptureUpload } from '@/modules/wrong-question-learning-session'
import { photoRouteDecision } from '@/modules/photo-study-navigation'
import { PHOTO_TRANSCRIPTION_TIMEOUT, canCorrectRecordedPhotoAnswer, decodePhotoReviewCard, validPhotoChoiceAnswer, validPhotoChoiceOptions, photoCandidateOnPage, photoWholePageStudyReady, photoCollectionIntent, photoError, photoEntryMode, photoSourceReady, photoReferenceReady, type BatchView, type BatchViewState, type CandidateView, type CollectionIntent, type CollectionResult, type EditableCard, type PhotoMode, type PhotoVerification, type PhotoFilter, type Rect, type Region, type PhotoAssessment, type PhotoReviewCommand } from '@/modules/photo-study'
import { decodeNotebooks, type WrongQuestionNotebook } from '@/modules/wrong-question-notebooks'
const route = useRoute(), router = useRouter()
const sourcesOpen = ref(false)
const sourcesLoading = ref(false)
const sourcesError = ref('')
const sources = ref<BatchView[]>([])
const sourcesNextOffset = ref<number | null>(null)
async function toggleSources() {
  sourcesOpen.value = !sourcesOpen.value
  if (sourcesOpen.value && !sources.value.length) await loadSources(false)
}
async function loadSources(more: boolean) {
  if (sourcesLoading.value || !captureIdentityCurrent()) return
  sourcesLoading.value = true
  sourcesError.value = ''
  try {
    const response = await photoStudyApi.sources(more ? sourcesNextOffset.value ?? 0 : 0)
    if (disposed || !captureIdentityCurrent()) return
    if (!Array.isArray(response.items)) throw new Error('invalid')
    sources.value = more ? [...sources.value, ...response.items] : response.items
    sourcesNextOffset.value = response.nextOffset
  } catch {
    if (!disposed && captureIdentityCurrent()) sourcesError.value = '上传组暂时无法读取，请重试。'
  } finally {
    sourcesLoading.value = false
  }
}
async function openSource(item: BatchView) {
  if (busy.value || referenceRouteChanging.value || !captureIdentityCurrent()) return
  const failure = await router.push({ path: '/student/photo-study', query: {
    batch: item.id, mode: item.mode, returnTo: returnTo.value,
    collectionStyle: item.collectionStyle === 'manual_single' ? 'manual_single' : undefined,
    flow: item.contractVersion === 3 ? 'incremental' : undefined,
  } })
  if (failure || disposed || !captureIdentityCurrent() || batch.value?.id !== item.id) return
  if (manualSingle.value) await resumeSavedMap()
  else void loadNotebooks()
}
const mobileQuery = window.matchMedia('(max-width: 768px)')
const mobile = ref(mobileQuery.matches)
function updateMobile() { mobile.value = mobileQuery.matches }
const mobileAtEntry = mobileQuery.matches
const validMode = (value: unknown, query = route.query): PhotoMode =>
  mobileAtEntry && !query.batch && !query.notebook && !query.collectionStyle && (value == null || value === 'teacher' && query.returnTo === '/student/mobile-tools') ? 'solve' : photoEntryMode(value, Number(query.notebook) || null)
const mode = ref<PhotoMode>(validMode(route.query.mode))
const requestedNotebook = computed(() => { const value = Number(route.query.notebook); return Number.isSafeInteger(value) && value > 0 ? value : null })
const returnTo = computed(() => typeof route.query.returnTo === 'string' && route.query.returnTo.startsWith('/student/') && !route.query.returnTo.startsWith('//') ? route.query.returnTo : mobile.value && mode.value === 'solve' ? '/student/mobile-tools' : '/student/wrong-book')
const stage = ref<'capture' | 'draft-choice' | 'crop' | 'review' | 'collected'>('capture'), batch = ref<BatchView | null>(null), drafts = ref<BatchView[]>([]), nextDraftOffset = ref<number | null>(null), loadingDrafts = ref(false), latest = ref<BatchView | null>(null)
watch(() => batch.value?.id, () => {
  sourcesOpen.value = false
  sources.value = []
  sourcesNextOffset.value = null
})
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
const batchLoadFailed = ref(false)
const uploadLocked = computed(() => (batch.value?.contractVersion || 1) >= 2 && batch.value?.status === 'completed')
const activeOperation = ref(false), recognitionSyncPending = ref(false)
const recognizingCandidateId = ref<string | null>(null), recognizedCandidate = ref<CandidateView | null>(null)
// A returned card is readable, but writes wait for the authoritative batch revision.
const serverAgentRunning = computed(() => batch.value?.pages.some(page => page.agent?.status === 'running') === true)
const busy = computed({ get: () => activeOperation.value || recognitionSyncPending.value || serverAgentRunning.value, set: (value: boolean) => { activeOperation.value = value } })
const reviewBatch = computed<BatchView | null>(() => batch.value && ({ ...batch.value, candidates: batch.value.candidates.map(item => recognizedCandidate.value?.id === item.id ? recognizedCandidate.value : recognizingCandidateId.value === item.id ? { ...item, status: 'recognizing' as const } : item) }))
const collectionReceipt = ref<{ batchId: string; results: Array<CollectionResult & { savedQuestionId?: string }>; candidateIds: string[]; pendingRead: boolean } | null>(null), collectionReviewOpen = ref(false)
const collectionProblems = ref<Array<{ id: string; message: string; duplicate?: boolean; unknown?: boolean }>>([]), collectionAttempted = ref(false)
const collectionEditRequest = ref<{ id: string; key: number }>(), collectionExitAction = ref<'pause' | 'end' | null>(null), endCollectionVisible = ref(false)
const collectionExitError = ref('')
let endCollectionIntent: { batchId: string; revision: number; requestId: string } | null = null
let collectionExitGeneration = 0
const initializing = ref(true), activity = ref(''), error = ref(''), saveError = ref(''), collectionMessage = ref(''), cardDirty = ref(false), saving = ref(false)
const patchQueue = createPhotoSaveQueue(async (batchId, candidate, intent) => { await viewSavePromise; if (disposed || !captureIdentityCurrent() || batch.value?.id !== batchId) throw new Error('页面或登录身份已变化，已停止保存。'); return photoStudyApi.patchCandidate(batchId, candidate, intent.patch, intent.requestId).catch(cause => { throw new Error(photoError(cause)) }) }, view => { batch.value = view }, message => { saveError.value = message; if (message) error.value = message }, () => { saving.value = patchQueue.saving })
const pending = patchQueue.pending
const unsaved = computed(() => !!singleDraft.value || saving.value || !!saveError.value || cardDirty.value || !!pending.length || viewPending.value)
const hasLocalChanges = () => patchQueue.hasUnsaved || cardDirty.value || !!singleDraft.value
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
const captureSubmitting = ref(false)
let captureSubmitEpoch = 0
const cameraVisible = ref(true)
const failedUploads = ref<PhotoCaptureUpload[]>([]), uploadRecoveryBlocked = ref(false), uploadSelectionError = ref('')
// Local selection is never a persisted candidate until the original upload is acknowledged.
const singleQuestion = ref(false), singleSubmitting = ref(false), singleCropOpening = ref(false)
let cropOpeningGeneration = 0
watch([mode, stage, pageId, busy, captureSubmitting], () => { cropOpeningGeneration++ }, { flush: 'sync' })
type SingleDraft = { url: string; width: number; height: number; batchId: string; requestId: string; beforePageIds: string[]; pageId?: string; confirmed?: Rect; intent?: { view: BatchView; regions: Region[]; requestId: string; previousIds: string[] }; candidateId?: string }
const singleDraft = ref<SingleDraft | null>(null)
function closeSingleCrop() {
  if (singleSubmitting.value) return
  const draft = singleDraft.value
  singleDraft.value = null
  if (draft) URL.revokeObjectURL(draft.url)
  void nextTick(() => workspaceElement.value?.querySelector<HTMLButtonElement>('.photo-header button')?.focus())
}
async function cropCurrentPage() {
  const page = currentPage.value, view = batch.value
  if (!page || !view || busy.value || pendingTranscribeRecovery.value || singleCropOpening.value || imageStates[page.id] !== 'ready') return
  singleCropOpening.value = true
  const generation = cropOpeningGeneration
  try {
    const response = await fetch(imageUrls[page.id])
    if (!response.ok) throw new Error('原图暂时无法打开，请重试。')
    const blob = await response.blob()
    if (disposed || generation !== cropOpeningGeneration || !captureIdentityCurrent() || batch.value?.id !== view.id || pageId.value !== page.id || stage.value !== 'capture' || mode.value !== 'collect' || busy.value || pendingTranscribeRecovery.value || captureSubmitting.value) return
    singleDraft.value = { url: URL.createObjectURL(blob), width: page.width, height: page.height, batchId: view.id, requestId: crypto.randomUUID(), beforePageIds: view.pages.map(item => item.id), pageId: page.id }
  } catch (cause) {
    if (!disposed && generation === cropOpeningGeneration && captureIdentityCurrent() && batch.value?.id === view.id && pageId.value === page.id && stage.value === 'capture' && mode.value === 'collect') error.value = photoError(cause)
  } finally { singleCropOpening.value = false }
}
async function previewSingleUpload(file: File, view: BatchView, requestId: string) {
  if (singleDraft.value?.requestId === requestId) return
  const url = URL.createObjectURL(file), image = new Image()
  try {
    image.src = url; await image.decode()
    if (disposed || !captureIdentityCurrent()) { URL.revokeObjectURL(url); return }
    singleDraft.value = { url, width: image.naturalWidth, height: image.naturalHeight, batchId: view.id, requestId, beforePageIds: view.pages.map(page => page.id) }
    cameraVisible.value = false
  } catch (cause) { URL.revokeObjectURL(url); throw cause }
}
async function confirmSingleCrop(rect: Rect) {
  const draft = singleDraft.value
  if (!draft || singleSubmitting.value || pendingTranscribeRecovery.value || disposed || !captureIdentityCurrent()) return
  draft.confirmed = draft.intent ? draft.confirmed : { ...rect }
  if (!await waitForViewSave()) return
  if (disposed || !captureIdentityCurrent() || singleDraft.value !== draft || singleSubmitting.value || pendingTranscribeRecovery.value) return
  if (busy.value) return // upload finally resumes this exact intent
  if (failedUploads.value.length) { await retryUploads(); return }
  if (!draft.pageId || !batch.value || batch.value.id !== draft.batchId) { error.value = '原图尚未保存，请重试上传后再识别。'; return }
  const current = () => !disposed && captureIdentityCurrent() && singleDraft.value === draft && batch.value?.id === draft.batchId
  singleSubmitting.value = true; busy.value = true; error.value = ''; activity.value = '正在识别这一题…'
  try {
    if (!draft.candidateId) {
      if (!draft.intent) {
        const page = batch.value.pages.find(page => page.id === draft.pageId)!
        const area = draft.confirmed!
        const x = Math.max(0, Math.min(page.width - 1, Math.round(area.x * page.width)))
        const y = Math.max(0, Math.min(page.height - 1, Math.round(area.y * page.height)))
        draft.intent = { view: batch.value, requestId: crypto.randomUUID(), previousIds: batch.value.candidates.map(item => item.id), regions: [{ pageId: page.id, rect: { x, y, width: Math.max(1, Math.min(page.width - x, Math.round(area.width * page.width))), height: Math.max(1, Math.min(page.height - y, Math.round(area.height * page.height))) } }] }
      }
      const intent = draft.intent
      let view: BatchView
      try { view = await photoStudyApi.addCandidate(intent.view, intent.regions, intent.requestId) }
      catch (cause) {
        if (!current()) return
        if ((cause as { response?: { status?: number } }).response?.status !== 409) throw cause
        // A definite rejection did not create this candidate. Unknown replies
        // keep the original intent; only a confirmed conflict refreshes it.
        const latest = await photoStudyApi.batch(draft.batchId)
        if (!current()) return
        setBatch(latest)
        if (latest.status !== 'draft' || !latest.pages.some(page => page.id === draft.pageId)) throw cause
        draft.intent = undefined
        throw new Error('题图已更新，已保留选框，请再次确认。')
      }
      if (!current()) return
      const added = view.candidates.filter(item => !intent.previousIds.includes(item.id) && item.regions.some(region => region.pageId === draft.pageId))
      if (added.length !== 1) throw new Error('题框结果尚未确认，请重试读取，避免重复创建。')
      draft.candidateId = added[0].id; setBatch(view)
    }
    if (batch.value.acquisitionStatus !== 'ended') {
      let view: BatchView
      try { view = await photoStudyApi.acquisition(batch.value, 'end') }
      catch (cause) {
        if (!current()) return
        // A lost response must not leave the next attempt on a stale revision.
        view = await photoStudyApi.batch(draft.batchId)
        if (!current()) return
        setBatch(view)
        if (view.acquisitionStatus !== 'ended') throw cause
      }
      if (!current()) return
      setBatch(view)
    }
    const candidate = batch.value.candidates.find(item => item.id === draft.candidateId)
    if (!candidate) throw new Error('题框暂未同步，请重试。')
    selectCandidate(candidate.id, false); pageId.value = draft.pageId
    // Existing V2 recognition returns source_ready; reference generation remains background work.
    stage.value = 'review'
    singleDraft.value = null; URL.revokeObjectURL(draft.url)
    const result = await recognizeCandidate(candidate)
    if (result.error) error.value = result.error
    stage.value = 'review'
  } catch (cause) { if (!disposed && captureIdentityCurrent()) error.value = photoError(cause) }
  finally { singleSubmitting.value = false; busy.value = false; activity.value = '' }
}
const captureIdentityCurrent = captureImageTransferIdentity()
let captureTransferRevision = 0
let uploadIntent: ReturnType<typeof createPhotoCaptureUploads> | undefined, uploadIntentBatch: string | undefined
function captureUploads(id: string) {
  if (uploadIntentBatch !== id) { uploadIntent?.dispose(); uploadIntent = createPhotoCaptureUploads(id); uploadIntentBatch = id }
  return uploadIntent!
}
async function restoreCaptureUploads(view: BatchView) {
  const intent = captureUploads(view.id), revision = ++captureTransferRevision
  const current = () => !disposed && revision === captureTransferRevision && batch.value?.id === view.id && uploadIntent === intent && captureIdentityCurrent()
  busy.value = true; failedUploads.value = []; uploadRecoveryBlocked.value = false
  try {
    const restored = await intent.restore()
    if (!current() || !intent.isCurrent()) return
    failedUploads.value = restored
    if (restored.length) stage.value = 'capture'
  } catch (cause) {
    if (current()) { uploadRecoveryBlocked.value = true; error.value = photoError(cause) }
  } finally { if (current()) busy.value = false }
}
async function discardCaptureUploads() {
  if (busy.value) return
  const intent = uploadIntent, batchId = batch.value?.id, revision = ++captureTransferRevision
  const current = () => !disposed && revision === captureTransferRevision && batch.value?.id === batchId && uploadIntent === intent && captureIdentityCurrent()
  busy.value = true
  try { await intent?.clear(); if (current()) { failedUploads.value = []; uploadRecoveryBlocked.value = false; error.value = '' } }
  catch (cause) { if (current()) error.value = photoError(cause) }
  finally { if (current()) busy.value = false }
}
const cameraRegions = new Map<string, Rect>()
const currentPage = computed(() => batch.value?.pages.find(page => page.id === pageId.value) || batch.value?.pages[0])
const manualSingle = computed(() => batch.value?.collectionStyle === 'manual_single' || (!batch.value && route.query.collectionStyle === 'manual_single'))
const mobileDirectEntry = computed(() => mobile.value && (mode.value === 'solve' || route.query.returnTo === '/student/mobile-tools'))
const mobileSolve = computed(() => mobileAtEntry && mobile.value && !manualSingle.value && mode.value === 'solve')
const mobileCollection = computed(() => {
  if (!mobileAtEntry || !mobile.value || manualSingle.value || mode.value !== 'collect' || typeof route.query.returnTo !== 'string') return false
  const origin = router.resolve(returnTo.value)
  // Reorganizing an existing entry opens from its detail drawer for batch review.
  return origin.path === '/student/wrong-book' && !origin.query.detail
})
const mobileQuestionView = computed(() => mobileSolve.value || mobileCollection.value)
const mobileCollectionSinglePage = computed(() => mobileCollection.value && batch.value?.pages.length === 1 && !batch.value.pages[0]?.agent)
const mobileSolveEdit = ref(false)
const showMobileSolve = computed(() => mobileQuestionView.value && stage.value === 'review' && !!currentPage.value && !mobileSolveEdit.value)
const mobilePagePicks = new Map<string, string>()
const compactCollection = computed(() => mode.value === 'collect' && !manualSingle.value)
const desktopRecordFlow = computed(() => !mobile.value && compactCollection.value && (batch.value ? batch.value.contractVersion === 3 : route.query.flow === 'incremental'))
const desktopPageSolve = computed(() => mode.value === 'teacher' && batch.value?.contractVersion === 3 && !manualSingle.value)
const desktopPageFlow = computed(() => desktopRecordFlow.value || desktopPageSolve.value)
const recordingCandidate = ref<string | null>(null), recordErrorCandidate = ref<string | null>(null), recordError = ref('')
const desktopRecordTargetSaving = ref(false)
// Keep the exact write identity until a batch read resolves it. A reconnect can only read.
const desktopRecords = reactive(new Map<string, {
  revision: number; batchRevision: number; notebookId: BatchView['targetNotebookId']
  requestId: string; state: 'unknown' | 'saved' | 'retry'
}>())
const recordReadPending = computed(() => [...desktopRecords.values()].some(intent => intent.state !== 'retry'))
let desktopRevisionIntent: {
  batchId: string
  batchRevision: number
  candidate: Pick<CandidateView, 'id' | 'revision'>
  notebookId: BatchView['targetNotebookId']
  answer: string | null
  requestId: string
} | null = null
const scopeBusy = ref(false), scopeError = ref(''), scopeResetKey = ref(0), pageScopes = reactive<Record<string, Rect>>({})
let scopeTimer: ReturnType<typeof setTimeout> | null = null, scopeGeneration = 0
function scopeFor(page: { id: string; width: number; height: number; agent?: { region?: Rect } | null }): Rect { return pageScopes[page.id] || page.agent?.region || { x: 0, y: 0, width: page.width, height: page.height } }
const structureConfirmation = ref<{ batch: BatchView; candidates: CandidateView[]; groups: Array<{ regions: Region[] }>; requestId: string } | null>(null)
const workspaceElement = ref<HTMLElement | null>(null)
let scrollContainer: HTMLElement | null = null
const reviewFilter = ref<PhotoFilter>('all')
let viewTimer: ReturnType<typeof setTimeout> | null = null
let viewSavePromise: Promise<void> | null = null
let uncertainViewBatch: string | null = null
let referenceTimer: ReturnType<typeof setTimeout> | null = null
let referenceGeneration = 0, referenceReading = false
const referenceRouteChanging = ref(false)
const viewPending = ref(false)
const adjusting = ref(mode.value === 'solve')
const directAnswers = reactive<Record<string, { answer: string; explanation: string }>>({})
const mobileAnswer = computed(() => {
  const item = currentCandidate.value
  const reviewed = mobileCollection.value && item?.recognitionEvidence?.complete === true ? item.review?.current : null
  if (reviewed?.correctAnswer && reviewed.analysis) return { answer: reviewed.correctAnswer, explanation: reviewed.analysis }
  return item && mobileAnswerRevisions.get(item.id) === item.revision ? directAnswers[item.id] : undefined
})
const mobileAnswerRevisions = reactive(new Map<string, number>())
let lastMobileAttempt = '', mobileQuestionInFlight = false
const previewIndex = ref<number | null>(null)
const previewPage = computed(() => previewIndex.value === null ? null : batch.value?.pages[previewIndex.value])
const currentCandidate = computed(() => batch.value?.candidates.find(item => item.id === candidateId.value))
const pageCandidates = computed(() => batch.value?.candidates.filter(item => photoCandidateOnPage(item, currentPage.value?.id)) || [])
const desktopPageCandidates = computed(() => pageCandidates.value.filter(item => item.source?.kind === 'whole_page' && !!item.card && !!currentPage.value?.agent?.visibleCandidateIds?.includes(item.id)))
const wholePageVisible = computed(() => pageCandidates.value.some(item => item.source?.kind === 'whole_page') && !adjusting.value)
const inlineTeacher = computed(() => !manualSingle.value && mode.value === 'teacher' && !desktopPageSolve.value)
const desktopTeacher = computed(() => !mobileAtEntry && inlineTeacher.value)
const showInlineStudy = computed(() => stage.value === 'review' && !!currentCandidate.value)

const collectedCount = computed(() => batch.value?.candidates.filter(item => item.status === 'collected' && (item.wrongQuestionId || item.savedQuestionId)).length || 0)
const collectionSavedIds = computed(() => new Set([...(batch.value?.candidates.filter(item => item.status === 'collected' && (item.wrongQuestionId || item.savedQuestionId)).map(item => item.id) || []), ...(collectionReceipt.value && collectionReceipt.value.batchId === batch.value?.id ? collectionReceipt.value.results.filter(item => (item.wrongQuestionId || item.savedQuestionId) && !item.error).map(item => item.candidateId) : [])]))
const collectionSavedCount = computed(() => collectionSavedIds.value.size)
const collectionUncollectedCount = computed(() => batch.value?.candidates.filter(item => item.status !== 'collected' && !item.wrongQuestionId && !item.savedQuestionId).length || 0)
const collectionFailedCount = computed(() => collectionProblems.value.filter(item => !item.unknown).length || (collectionReceipt.value && collectionReceipt.value.batchId === batch.value?.id ? collectionReceipt.value.results.filter(item => item.error).length : 0))
const collectionUnconfirmedCount = computed(() => collectionProblems.value.filter(item => item.unknown).length + (collectionReceipt.value && collectionReceipt.value.batchId === batch.value?.id ? collectionReceipt.value.candidateIds.filter(id => !collectionReceipt.value!.results.some(item => item.candidateId === id && (item.wrongQuestionId || item.savedQuestionId || item.error))).length : 0))
const remainingCollectionCandidates = computed(() => batch.value?.candidates.filter(item => !collectionSavedIds.value.has(item.id) && item.status !== 'excluded' && item.review?.decision !== 'excluded') || [])
const unprocessedCollectionPages = computed(() => batch.value?.pages.filter(page => !batch.value!.candidates.some(item => photoCandidateOnPage(item, page.id))) || [])
const showCollectionResult = computed(() => !desktopRecordFlow.value && (compactCollection.value || manualSingle.value && collectionReceipt.value?.pendingRead) && stage.value === 'review' && !adjusting.value && !collectionReviewOpen.value && (collectionAttempted.value || collectionSavedCount.value > 0 || !!collectionReceipt.value && collectionReceipt.value.batchId === batch.value?.id))
function continueCollectionReview() { if (busy.value || collectionExitAction.value || collectionReceipt.value?.pendingRead) return; collectionEditRequest.value = undefined; collectionReviewOpen.value = true; const next = remainingCollectionCandidates.value.find(item => collectionProblems.value.some(problem => problem.id === item.id)) || remainingCollectionCandidates.value[0]; if (next) selectCandidate(next.id); reviewFilter.value = 'all' }
async function editCollectionProblem(id: string) { if (busy.value || collectionExitAction.value || cardDirty.value) return; collectionReviewOpen.value = true; selectCandidate(id); collectionEditRequest.value = { id, key: (collectionEditRequest.value?.key || 0) + 1 }; await nextTick(); workspaceElement.value?.querySelector('.candidate-card.active textarea')?.scrollIntoView({ block: 'center' }) }
function skipCollectionProblem(id: string) { if (busy.value || collectionExitAction.value || hasLocalChanges()) return; toggleSelected(id, false); collectionProblems.value = collectionProblems.value.filter(item => item.id !== id); error.value = '' }
async function retryReadCollection() {
  const receipt = collectionReceipt.value
  if (!batch.value || busy.value || collectionExitAction.value || (!receipt?.pendingRead && !collectionProblems.value.some(item => item.unknown))) return
  const id = batch.value.id, current = () => !disposed && captureIdentityCurrent() && batch.value?.id === id
  busy.value = true
  try {
    const view = await photoStudyApi.batch(id)
    if (!current()) return
    setBatch(view)
    if (receipt?.batchId === id) receipt.pendingRead = false
    collectionProblems.value = collectionProblems.value.filter(problem => !collectionSavedIds.value.has(problem.id)).map(problem => problem.unknown ? { id: problem.id, message: '尚未收录，请继续核对后重试。' } : problem)
    error.value = ''
    if (!receipt?.results.some(item => item.error) && !collectionUnconfirmedCount.value) collectionIntent = null
  } catch (cause) { if (current()) error.value = photoError(cause) }
  finally { if (current()) busy.value = false }
  if (current() && (batch.value?.status === 'completed' || receipt && !receipt.pendingRead && !receipt.results.some(item => item.error) && !collectionUnconfirmedCount.value && (!compactCollection.value || !remainingCollectionCandidates.value.length && !unprocessedCollectionPages.value.length))) await goNotebook()
}
async function createManualCandidate(pageId: string, fresh = false) {
  if (!await waitForViewSave()) return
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
function selectCandidate(id: string, persist = true) { if (persist && cardDirty.value && currentCandidate.value?.source && id !== candidateId.value) return; candidateId.value = id; const item = batch.value?.candidates.find(candidate => candidate.id === id); if (item && !mobileCollection.value && !photoCandidateOnPage(item, pageId.value)) pageId.value = item.source?.pageId || item.regions[0]?.pageId || pageId.value; if (persist) { if (mobileSolve.value && item && pageId.value) mobilePagePicks.set(pageId.value, id); scheduleViewState() } }
function queue(id: string, patch: { regions?: Region[]; selected?: boolean; card?: EditableCard | null }) { if (busy.value || pendingTranscribeRecovery.value || pending.length || saveError.value || batch.value?.candidates.find(candidate => candidate.id === id)?.wrongQuestionId || ((patch.regions !== undefined || patch.card !== undefined) && batch.value?.candidates.find(candidate => candidate.id === id)?.sessionId)) return; patchQueue.enqueue(id, patch) }
function saveRegion(id: string, index: number, rect: Rect) { const item = batch.value?.candidates.find(candidate => candidate.id === id); const region = item?.regions[index]; if (!item || !region || !canEditPhotoRegion(imageStates[region.pageId])) return; queue(id, { regions: item.regions.map((current, i) => i === index ? { ...current, rect } : current) }) }
function toggleSelected(id: string, selected: boolean) { queue(id, { selected }) }
function saveCard(id: string, card: EditableCard) { queue(id, { card }) }
function retryPending() { if (!saveError.value) { error.value = ''; return }; error.value = ''; patchQueue.retry() }
async function checkLatest() { if (!batch.value) return; try { latest.value = await photoStudyApi.batch(batch.value.id) } catch (cause) { error.value = photoError(cause) } }
function replaceWithLatest() { if (!latest.value || patchQueue.saving || busy.value || recordingCandidate.value) return; patchQueue.discard(); desktopRevisionIntent = null; recordError.value = ''; cardDirty.value = false; collectionIntent = null; collectionChecks.clear(); learningIntent = null; reviewKey.value++; error.value = ''; setBatch(latest.value); latest.value = null }
function setBatch(view: BatchView, traceId?: string) {
  const responseTraceId = traceId || photoResponseTrace(view)
  const finishRender = responseTraceId ? beginPhotoStep('batch_vue_flush', responseTraceId) : () => {}
  const firstLoad = batch.value?.id !== view.id
  if (firstLoad) {
    desktopRevisionIntent = null
    desktopRecords.clear()
    recordingCandidate.value = null
    recordErrorCandidate.value = null
    recordError.value = ''
  } else if (desktopRecords.size && view.revision >= batch.value!.revision) {
    for (const [id, intent] of desktopRecords) {
      const item = view.candidates.find(candidate => candidate.id === id)
      if (!item || item.savedQuestionId || item.wrongQuestionId || item.revision !== intent.revision ||
          view.targetNotebookId !== intent.notebookId || view.status !== 'draft' || item.revisionNeedsReview) {
        desktopRecords.delete(id)
        if (recordErrorCandidate.value === id) {
          recordError.value = item?.savedQuestionId || item?.wrongQuestionId ? '' : '题目或目标错题本已更新，请核对后重新录入。'
        }
      }
    }
  }
  if (firstLoad && mobileQuestionView.value) { mobileSolveEdit.value = false; mobilePagePicks.clear(); mobileAnswerRevisions.clear(); lastMobileAttempt = '' }
  if (firstLoad) { recognizedCandidate.value = null; recognizingCandidateId.value = null; recognitionSyncPending.value = false; collectionReceipt.value = null; collectionReviewOpen.value = false; collectionProblems.value = []; collectionAttempted.value = false; collectionEditRequest.value = undefined; collectionExitAction.value = null; collectionExitError.value = ''; endCollectionVisible.value = false; endCollectionIntent = null; collectionExitGeneration++ }
  if (firstLoad) { reviewFilter.value = view.viewState?.filter || 'all'; pageId.value = view.viewState?.pageId || pageId.value; candidateId.value = typeof route.query.candidate === 'string' ? route.query.candidate : view.viewState?.selectedCandidateId || null }
  if (batch.value?.id === view.id) patchQueue.reconcile(view)
  else patchQueue.load(view)
  pageId.value = view.pages.find(page => page.id === pageId.value)?.id || view.pages[0]?.id || null
  if (view.collectionStyle === 'manual_single') candidateId.value = view.candidates.find(candidate => candidate.id === candidateId.value && candidate.selected && candidate.status !== 'collected' && candidate.regions.some(region => region.pageId === pageId.value))?.id || [...view.candidates].reverse().find(candidate => candidate.selected && candidate.status !== 'collected' && candidate.regions.some(region => region.pageId === pageId.value))?.id || [...view.candidates].reverse().find(candidate => candidate.status === 'collected' && candidate.regions.some(region => region.pageId === pageId.value))?.id || null
  else if (mobileQuestionView.value) {
    const onPage = view.candidates.filter(item => photoCandidateOnPage(item, pageId.value) || mobileCollection.value && item.regions.some(region => region.pageId === pageId.value))
    const selected = view.candidates.find(item => item.id === candidateId.value)
    if (firstLoad && selected && typeof route.query.candidate === 'string') selectCandidate(selected.id, false)
    else candidateId.value = onPage.find(item => item.id === candidateId.value)?.id || onPage.find(item => pageId.value && item.id === mobilePagePicks.get(pageId.value))?.id || onPage[0]?.id || (mobileCollection.value ? selected?.id || view.candidates[0]?.id : null) || null
    if (pageId.value && candidateId.value) mobilePagePicks.set(pageId.value, candidateId.value)
  }
  else candidateId.value = view.candidates.find(candidate => candidate.id === candidateId.value)?.id || ((viewPending.value && !candidateId.value && !view.candidates.some(candidate => photoCandidateOnPage(candidate, pageId.value!)) || firstLoad && view.viewState?.pageId && !view.viewState.selectedCandidateId) ? null : view.candidates.find(candidate => !candidate.wrongQuestionId)?.id || view.candidates[0]?.id || null)
  if (firstLoad && desktopRecordFlow.value && typeof route.query.candidate === 'string' && !view.candidates.some(item => item.id === route.query.candidate)) {
    const previousId = route.query.candidate
    const successor = view.candidates.find(item => item.source?.kind === 'whole_page' && item.lineage?.predecessorIds?.includes(previousId))
    candidateId.value = successor?.id || candidateId.value
  }
  if (candidateId.value) selectCandidate(candidateId.value, false)
  if (view.collectionStyle === 'manual_single') { const current = view.candidates.find(item => item.id === candidateId.value); stage.value = view.status === 'completed' || current?.status === 'collected' ? 'collected' : view.pages.length ? 'crop' : 'capture' }
  else stage.value = view.acquisitionStatus === 'collecting' || (!view.candidates.length && !view.acquisitionStatus) ? 'capture' : view.pages.length ? 'review' : 'capture'
  if (firstLoad && view.collectionStyle !== 'manual_single' && view.pages.length) {
    cameraVisible.value = false
    if (mobileSolve.value && view.candidates.length) stage.value = 'review'
  }
  view.pages.forEach(page => { void loadImage(page.id) })
  void nextTick(() => finishRender(disposed ? 'cancelled' : 'success'))
  if (firstLoad && view.viewState?.scrollTop) void nextTick(() => (scrollContainer || window).scrollTo({ top: view.viewState!.scrollTop || 0, behavior: 'auto' }))
}
const pendingReference = computed(() => batch.value?.status === 'draft' && batch.value.candidates.some(item => item.status === 'source_ready' && (item.referenceStatus === 'pending' || item.referenceStatus === 'running')))
function pauseReferenceRefresh() {
  referenceGeneration++
  if (referenceTimer) clearTimeout(referenceTimer)
  referenceTimer = null
}
function scheduleReferenceRefresh() {
  if (disposed || referenceReading || referenceTimer || !pendingReference.value || initializing.value || busy.value || saving.value || referenceRouteChanging.value) return
  referenceTimer = setTimeout(() => { referenceTimer = null; void refreshReference() }, 1000)
}
async function refreshReference() {
  if (!batch.value || disposed || referenceReading || !pendingReference.value || initializing.value || busy.value || saving.value || referenceRouteChanging.value) return
  const batchId = batch.value.id, generation = referenceGeneration
  referenceReading = true
  try {
    const view = await photoStudyApi.batch(batchId)
    if (!disposed && generation === referenceGeneration && batch.value?.id === batchId && view.id === batchId && !busy.value && !saving.value && !referenceRouteChanging.value) patchQueue.reconcile(view)
  } catch { /* A background read can retry without replacing the user's edits or operation error. */ }
  finally { referenceReading = false; scheduleReferenceRefresh() }
}
watch([() => batch.value?.id, () => batch.value?.revision, pendingReference, busy, saving, initializing, referenceRouteChanging], () => { pauseReferenceRefresh(); scheduleReferenceRefresh() }, { flush: 'sync' })
const stopReferenceNavigation = router.afterEach((_to, _from, failure) => { if (failure && !disposed) referenceRouteChanging.value = false })
async function loadImage(id: string, retry = false) {
  if (!retry && imageStates[id]) return
  const attempt = (imageAttempts[id] || 0) + 1
  imageAttempts[id] = attempt
  imageStates[id] = 'loading'
  try {
    const traceId = crypto.randomUUID()
    const url = await timePhotoStep('preview_download_decode', () => loadDecodedPhotoImage(() => photoStudyApi.image(id, traceId)), traceId)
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
async function ensureBatch() { if (batch.value && batch.value.mode === mode.value && batch.value.status === 'draft') return batch.value; const created = await photoStudyApi.create(mode.value, requestedNotebook.value, manualSingle.value ? 'manual_single' : undefined, undefined, (!mobileAtEntry && mode.value === 'teacher' && !manualSingle.value) || (!mobile.value && mode.value === 'collect' && route.query.flow === 'incremental')); if (disposed || !captureIdentityCurrent()) throw new Error('登录身份已变化，已停止上传。'); setBatch(created); await updateRoute(created); return created }
async function uploadFiles(files: File[], cameraRect?: Rect, retry = false) {
  let finishTiming: Array<(outcome: string) => void> = []
  try {
  if (!await waitForViewSave()) return
  if (!captureIdentityCurrent() || uploadRecoveryBlocked.value || uploadLocked.value || batchLoadFailed.value || initializing.value || busy.value || pending.length || saveError.value || (!retry && failedUploads.value.length) || !files.length || (manualSingle.value && stage.value !== 'capture')) return
  uploadSelectionError.value = ''
  const uploads = files
  const singleUpload = !manualSingle.value && ((mobileAtEntry && mode.value === 'teacher' && singleQuestion.value) || !!singleDraft.value)
  if (singleUpload && files.length !== 1) { error.value = '框选单题一次请选择一张图片。'; return }
  let reviewCandidateId: string | undefined
  if (!retry && !manualSingle.value && (batch.value?.pages.length || 0) + uploads.length > 3) { error.value = '每批最多 3 张图片，请移除多余图片后再添加。'; return }
  if (manualSingle.value && files.length > 1) { error.value = '历史单题整理一次只能添加一张图片。'; return }
  const intents: PhotoCaptureUpload[] = retry ? [...failedUploads.value] : uploads.map(file => ({ file, requestId: crypto.randomUUID(), cameraRect }))
  const uploadTraces = new Map(intents.map(intent => [intent.requestId, crypto.randomUUID()]))
  finishTiming = intents.map(intent => beginPhotoStep('upload_interaction', uploadTraces.get(intent.requestId)))
  busy.value = true; cameraSubmitting.value = !!cameraRect; error.value = ''
  try {
    if (!retry) {
      activity.value = '正在检查图片…'
      try {
        for (const intent of intents) {
          intent.file = await timePhotoStep('image_prepare', () => preparePhotoUpload(intent.file, step => {
            activity.value = step === 'convert' ? '正在转换图片…' : '正在优化图片…'
          }, { normalizeFormat: true }), uploadTraces.get(intent.requestId))
          if (disposed || !captureIdentityCurrent()) return
        }
      } catch (cause) {
        if (!disposed && captureIdentityCurrent()) uploadSelectionError.value = photoError(cause)
        return
      }
    }
    failedUploads.value = [...intents]
    let view = await ensureBatch()
    if (disposed || !captureIdentityCurrent()) return
    const durable = captureUploads(view.id)
    if (singleUpload) await previewSingleUpload(intents[0].file, view, intents[0].requestId)
    await timePhotoStep('local_image_save', () => durable.save(intents), intents.map(intent => uploadTraces.get(intent.requestId)!))
    if (disposed || !durable.isCurrent()) return
    if (!manualSingle.value && view.acquisitionStatus === 'ended') { view = await photoStudyApi.acquisition(view, 'resume'); if (disposed || !durable.isCurrent()) return; if (transcribeIntents.size) captureResumed = true; setBatch(view) }
    const uploadedPageIds: string[] = []
    for (const intent of intents) {
      activity.value = `正在保存图片 ${uploadedPageIds.length + 1} / ${intents.length}…`
      if (!manualSingle.value && transcribeIntents.size) captureResumed = true
      const beforeUploadRevision = view.revision
      view = await photoStudyApi.page(view.id, intent.file, intent.requestId, uploadTraces.get(intent.requestId))
      if (disposed || !durable.isCurrent() || batch.value?.id !== view.id) return
      const draft = singleUpload ? singleDraft.value : null
      const uploadedPageId = view.uploadedPageId
      if (uploadedPageId) view = await photoStudyApi.batch(view.id)
      if (disposed || !durable.isCurrent()) return
      const confirmed = uploadedPageId && view.pages.find(page => page.id === uploadedPageId)
      const page = confirmed
      if (!page) { if (uploadedPageId) setBatch(view); throw new Error('无法确认本次上传的原图，请重新读取批次后框选。') }
      if (transcribeIntents.size && view.revision > beforeUploadRevision) captureResumed = true
      const remaining = failedUploads.value.filter(item => item.requestId !== intent.requestId)
      await timePhotoStep('local_image_save', () => durable.save(remaining), uploadTraces.get(intent.requestId))
      if (disposed || !durable.isCurrent()) return
      failedUploads.value = remaining
      if (draft) draft.pageId = page.id
      const decoded = draft || preparedPhotoImageSize(intent.file)
      // After acknowledgement, reuse the decoded upload only when its dimensions
      // match the stored page. Refresh and mismatched images use the server copy.
      if (decoded && confirmed && !imageStates[page.id] && page.width === decoded.width && page.height === decoded.height) {
        imageUrls[page.id] = URL.createObjectURL(intent.file)
        imageStates[page.id] = 'ready'
      }
      setBatch(view, uploadTraces.get(intent.requestId))
      pageId.value = page.id
      uploadedPageIds.push(page.id)
      if (view.collectionStyle === 'manual_single') {
        activity.value = '正在建立题框…'
        if (intent.cameraRect) {
          const x = Math.min(page.width - 1, Math.max(0, Math.round(intent.cameraRect.x * page.width)))
          const y = Math.min(page.height - 1, Math.max(0, Math.round(intent.cameraRect.y * page.height)))
          cameraRegions.set(page.id, { x, y, width: Math.max(1, Math.min(page.width - x, Math.round(intent.cameraRect.width * page.width))), height: Math.max(1, Math.min(page.height - y, Math.round(intent.cameraRect.height * page.height))) })
        }
        await createManualCandidate(page.id)
        stage.value = 'crop'
        if (intent.cameraRect && currentCandidate.value) await prepareManualReview(currentCandidate.value)
        break
      }
      cameraVisible.value = false
    }
    if (view.collectionStyle !== 'manual_single' && !singleUpload) {
      stage.value = 'capture'
      if (mode.value !== 'collect' && !desktopPageSolve.value && !mobileSolve.value) await locatePages(uploadedPageIds)
      const lastPageId = uploadedPageIds.at(-1)
      if (lastPageId) selectPage(lastPageId)
      const uploadedCandidates = batch.value?.candidates.filter(item => !item.sessionId && !item.wrongQuestionId && item.regions.some(region => uploadedPageIds.includes(region.pageId))) || []
      if (mode.value === 'teacher' && !error.value) reviewCandidateId = desktopTeacher.value ? (uploadedCandidates.find(item => photoCandidateOnPage(item, lastPageId)) || uploadedCandidates[0])?.id : uploadedCandidates.length === 1 ? uploadedCandidates[0].id : undefined
    }
  } catch (cause) { error.value = photoError(cause) }
  finally { busy.value = false; cameraSubmitting.value = false; activity.value = '' }
  if (singleUpload && singleDraft.value?.confirmed && !failedUploads.value.length && !error.value) await confirmSingleCrop(singleDraft.value.confirmed)
  else if (mobileSolve.value && !singleUpload && !failedUploads.value.length && !error.value) await finishCapture()
  else if (reviewCandidateId) await finishCapture(reviewCandidateId)
  else if (desktopPageFlow.value && !singleUpload && !failedUploads.value.length && !error.value && batch.value?.pages.length) await finishCapture()
  } finally { finishTiming.forEach(end => end(error.value || uploadSelectionError.value ? 'failed' : failedUploads.value.length ? 'incomplete' : 'settled')) }
}
async function retryUploads() { if (!failedUploads.value.length) return; await uploadFiles(failedUploads.value.map(item => item.file), undefined, true) }
async function submitCapture(value: 'teacher' | 'collect') {
  if (initializing.value || !batch.value?.pages.length || busy.value || captureSubmitting.value || hasLocalChanges() || failedUploads.value.length || uploadRecoveryBlocked.value) return
  const submitEpoch = ++captureSubmitEpoch
  captureSubmitting.value = true
  error.value = ''
  try {
    if (mode.value !== value) await completeModeSwitch(value)
    if (mode.value === value && !error.value) await finishCapture()
  } finally { if (submitEpoch === captureSubmitEpoch) captureSubmitting.value = false }
}
async function adjustPreview() {
  if (!previewPage.value || busy.value || hasLocalChanges()) return
  pageId.value = previewPage.value.id
  previewIndex.value = null
  if (stage.value !== 'capture') adjusting.value = true
  if (!busy.value && !error.value && !batch.value?.candidates.some(item => item.regions.some(region => region.pageId === pageId.value))) await addRegion()
}
const transcribeIntents = new Map<string, { revision: number; requestId: string; endAcquisition: boolean; traceIds: string[]; rejected?: boolean; stopRequested?: boolean }>()
const activeTranscribe = ref<{ pageId: string; requestId: string } | null>(null)
const transcriptionPreview = ref('')
const transcriptionFirst = ref('')
const transcriptionStream = createPhotoTranscriptionStream()
onUnmounted(() => transcriptionStream.dispose())
let firstTranscriptionContent: ((outcome: string) => void) | undefined
let firstTranscriptionTraceId: string | undefined
let checkPreviewVisibility: (() => void) | undefined
let previewObserver: IntersectionObserver | undefined
watch(previewIndex, value => { if (value === null) checkPreviewVisibility?.() })
const onPhotoVisibilityChange = () => { if (document.visibilityState === 'visible') checkPreviewVisibility?.() }
onMounted(() => document.addEventListener('visibilitychange', onPhotoVisibilityChange))
onUnmounted(() => document.removeEventListener('visibilitychange', onPhotoVisibilityChange))
const cancellingTranscribe = ref(false)
const pendingTranscribeRecovery = ref(false)
const transcribeReadbackPending = computed(() => pendingTranscribeRecovery.value && error.value === PHOTO_TRANSCRIPTION_TIMEOUT.timeoutErrorMessage)
let transcribeGeneration = 0
let transcribeAttempt = 0
let captureRunEpoch = 0
let captureResumed = false
let captureStopRequested = false
let agentTimer: ReturnType<typeof setTimeout> | null = null
function retryDesktopRecognition() { if (currentPage.value && !scopeBusy.value && !cardDirty.value) queueScope(scopeFor(currentPage.value)) }
function queueScope(rect: Rect) {
  if (!currentPage.value || scopeBusy.value) return
  const page = currentPage.value, generation = ++scopeGeneration
  if (scopeTimer) clearTimeout(scopeTimer)
  scopeTimer = setTimeout(() => { scopeTimer = null; void applyScope(page.id, rect, generation) }, 650)
}
async function applyScope(page: string, rect: Rect, generation: number) {
  if (!batch.value || scopeBusy.value || disposed || !captureIdentityCurrent()) return
  scopeBusy.value = true; scopeError.value = ''
  const batchId = batch.value.id
  try {
    if (!await waitForViewSave()) return
    if (activeTranscribe.value || serverAgentRunning.value || pendingTranscribeRecovery.value) await cancelTranscribe()
    if (disposed || generation !== scopeGeneration || batch.value?.id !== batchId || !captureIdentityCurrent()) return
    if (activeTranscribe.value || serverAgentRunning.value || pendingTranscribeRecovery.value) throw new Error('当前识别尚未停止，请重试。')
    error.value = ''
    const fresh = await photoStudyApi.batch(batchId)
    if (disposed || generation !== scopeGeneration || batch.value?.id !== batchId || !captureIdentityCurrent()) return
    if (desktopPageFlow.value && fresh.modelBudget?.paused) {
      const source = fresh.pages.find(item => item.id === page)
      if (!source || (rect.x === 0 && rect.y === 0 && rect.width === source.width && rect.height === source.height)) {
        throw new Error('整批识别已暂停，请只框选需要补扫的题目。')
      }
      pageScopes[page] = rect
      setBatch(fresh); pageId.value = page
      captureStopRequested = false
      busy.value = true
      try { await transcribePages([page], page) } finally { busy.value = false }
      return
    }
    const next = await photoStudyApi.reselectPage(page, fresh, crypto.randomUUID())
    if (disposed || generation !== scopeGeneration || batch.value?.id !== batchId || !captureIdentityCurrent()) return
    if (desktopPageSolve.value && rect.x === 0 && rect.y === 0 && rect.width === currentPage.value?.width && rect.height === currentPage.value?.height) delete pageScopes[page]; else pageScopes[page] = rect
    setBatch(next); pageId.value = page; error.value = ''
    // The new recognition may take time; users can adjust the selection again while it runs.
    if (viewTimer) clearTimeout(viewTimer)
    viewTimer = null
    scopeBusy.value = false
    const capture = finishCapture()
    if (viewPending.value) scheduleViewState()
    await capture
  } catch (cause) { if (!disposed && generation === scopeGeneration && captureIdentityCurrent()) { scopeError.value = photoError(cause); scopeResetKey.value++ } }
  finally { if (generation === scopeGeneration) scopeBusy.value = false }
}
async function submitDesktopRevision(id: string, revision: number, answer: string | null) {
  if (recordingCandidate.value || !batch.value || !captureIdentityCurrent() || !desktopRecordFlow.value || candidateId.value !== id) return
  const batchId = batch.value.id, notebookId = batch.value.targetNotebookId
  const stillCurrent = () => !disposed && captureIdentityCurrent() && batch.value?.id === batchId
  const readBatch = () => photoStudyApi.batch(batchId).catch(() => null)
  const keepLatest = (view: BatchView | null) => {
    if (view && stillCurrent() && view.id === batchId && view.revision >= batch.value!.revision) latest.value = view
  }
  const applyResult = (view: BatchView) => {
    if (!stillCurrent() || view.id !== batchId || view.revision < batch.value!.revision) return false
    const result = answer === null
      ? view.candidates.find(item => item.id === id && !!item.savedQuestionId && !item.revisionNeedsReview)
      : view.candidates.find(item => item.lineage?.predecessorIds?.includes(id) && item.card?.userAnswer === answer)
    if (!result) return false
    if (candidateId.value === id) candidateId.value = result.id
    setBatch(view)
    if (candidateId.value === result.id && result.id !== id) scheduleViewState()
    desktopRevisionIntent = null
    latest.value = null
    return true
  }
  recordingCandidate.value = id; recordErrorCandidate.value = id; recordError.value = ''
  try {
    if (!await waitForViewSave(batchId) || !stillCurrent() || candidateId.value !== id) return
    const outstanding = desktopRevisionIntent
    if (outstanding && (outstanding.batchId !== batchId || outstanding.candidate.id !== id
      || outstanding.candidate.revision !== revision || outstanding.notebookId !== notebookId || outstanding.answer !== answer)) {
      recordError.value = '上一次提交结果待核对，请用原作答重试，或查看服务端最新版本。'
      keepLatest(await readBatch())
      return
    }
    if (outstanding) {
      const fresh = await readBatch()
      if (!stillCurrent() || candidateId.value !== id || (fresh && applyResult(fresh))) return
      if (fresh && fresh.revision > outstanding.batchRevision) {
        desktopRevisionIntent = null
        keepLatest(fresh)
        recordError.value = '题目内容已更新，请核对服务端最新版本。'
        return
      }
    }
    const view = batch.value!, current = view.candidates.find(item => item.id === id)
    if (!outstanding && (!current || current.revision !== revision || view.targetNotebookId !== notebookId || view.status !== 'draft'
      || (answer === null ? !current.revisionNeedsReview : !canCorrectRecordedPhotoAnswer(current, view)))) {
      recordError.value = '题目内容已更新，请核对服务端最新版本。'
      keepLatest(await readBatch())
      return
    }
    const intent = outstanding || { batchId, batchRevision: view.revision, candidate: { id, revision }, notebookId, answer, requestId: crypto.randomUUID() }
    desktopRevisionIntent = intent
    let failure: unknown
    try {
      if (intent.answer === null) {
        await photoStudyApi.recordCandidate(intent.candidate, { revision: intent.batchRevision }, intent.requestId, true)
      } else {
        const result = await photoStudyApi.editCandidateAnswer(intent.candidate, { revision: intent.batchRevision }, intent.answer, intent.requestId, true)
        if (applyResult(result)) return
      }
    } catch (cause) { failure = cause }
    if (!stillCurrent()) return
    const fresh = await readBatch()
    if (!stillCurrent() || (fresh && applyResult(fresh))) return
    const status = (failure as { response?: { status?: number } } | undefined)?.response?.status
    if (status && status >= 400 && status < 500 && status !== 408 && status !== 429) {
      desktopRevisionIntent = null
      recordError.value = photoError(failure)
      keepLatest(fresh)
    } else {
      recordError.value = answer === null ? '录入结果暂未确认，请重试核对结果。' : '纠正结果暂未确认，作答仍保留在编辑框。请用相同作答重试。'
      if (fresh && fresh.revision > batch.value!.revision) keepLatest(fresh)
    }
  } finally { if (!disposed && recordingCandidate.value === id) recordingCandidate.value = null }
}
async function editDesktopAnswer(id: string, answer: string, confirmProtectedRevision: boolean, revision: number) {
  if (confirmProtectedRevision) return submitDesktopRevision(id, revision, answer)
  if (recordingCandidate.value || !batch.value || !captureIdentityCurrent()) return
  const current = batch.value.candidates.find(item => item.id === id)
  if (!current || current.revision !== revision || current.savedQuestionId || current.wrongQuestionId || current.sessionId || current.coachingCompleted || current.revisionNeedsReview) return
  const batchId = batch.value.id
  recordingCandidate.value = id; recordErrorCandidate.value = id; recordError.value = ''
  try {
    const view = await photoStudyApi.editCandidateAnswer(current, batch.value, answer, crypto.randomUUID())
    if (!disposed && captureIdentityCurrent() && batch.value?.id === batchId && view.revision >= batch.value.revision) setBatch(view)
  } catch (cause) {
    try {
      const view = await photoStudyApi.batch(batchId)
      if (!disposed && captureIdentityCurrent() && batch.value?.id === batchId) {
        if (view.revision >= batch.value.revision) setBatch(view)
        if (view.candidates.find(item => item.id === id)?.card?.userAnswer !== answer) recordError.value = photoError(cause)
      }
    } catch { recordError.value = '修改结果暂未确认，请稍后刷新查看。' }
  } finally { if (!disposed && captureIdentityCurrent()) recordingCandidate.value = null }
}
async function checkDesktopRecords(batchId: string) {
  const view = await photoStudyApi.batch(batchId)
  if (disposed || !captureIdentityCurrent() || batch.value?.id !== batchId || view.id !== batchId ||
      view.revision < batch.value.revision || hasLocalChanges() || desktopRecordTargetSaving.value) return false
  setBatch(view)
  if (uncertainViewBatch === batchId) {
    uncertainViewBatch = null
    if (error.value.startsWith('查看位置未保存')) error.value = ''
  }
  for (const [id, intent] of desktopRecords) {
    if (intent.state === 'saved') continue
    intent.state = 'retry'
    if (recordErrorCandidate.value === id) recordError.value = '尚未查到这道题的录入记录，请重试录入。'
  }
  if (!recordReadPending.value && viewPending.value) scheduleViewState()
  return true
}
async function resumeDesktopRecords() {
  if (disposed || !captureIdentityCurrent() || !desktopRecordFlow.value || recordingCandidate.value ||
      !batch.value || hasLocalChanges() || desktopRecordTargetSaving.value) return
  const waiting = [...desktopRecords].find(([, intent]) => intent.state !== 'retry')
  if (!waiting) return
  const [id] = waiting
  recordingCandidate.value = id
  const batchId = batch.value.id
  try { await checkDesktopRecords(batchId) }
  catch {
    if (!disposed && captureIdentityCurrent() && batch.value?.id === batchId && recordErrorCandidate.value === id) {
      recordError.value = '暂时无法同步，请稍后再核对。'
    }
  }
  finally { if (recordingCandidate.value === id) recordingCandidate.value = null }
}
onMounted(() => window.addEventListener('online', resumeDesktopRecords))
onUnmounted(() => window.removeEventListener('online', resumeDesktopRecords))
async function recordDesktopCandidate(id: string, confirmCorrectedSource: boolean, revision: number) {
  if (desktopRecordTargetSaving.value) return
  if (confirmCorrectedSource) return submitDesktopRevision(id, revision, null)
  if (recordingCandidate.value || !batch.value || !captureIdentityCurrent() || hasLocalChanges()) return
  const displayed = batch.value.candidates.find(item => item.id === id)
  if (!displayed || displayed.revision !== revision || displayed.savedQuestionId || displayed.wrongQuestionId || displayed.revisionNeedsReview) return
  const batchId = batch.value.id, notebookId = batch.value.targetNotebookId
  const stillCurrent = () => !disposed && captureIdentityCurrent() && batch.value?.id === batchId
  const outstanding = desktopRecords.get(id)
  if (outstanding && outstanding.state !== 'retry') return resumeDesktopRecords()
  recordingCandidate.value = id; recordErrorCandidate.value = id; recordError.value = ''
  try {
    if (!await waitForViewSave(batchId) || !stillCurrent()) return
    const record = async (view: BatchView) => {
      const current = view.candidates.find(item => item.id === id)
      if (current?.savedQuestionId || current?.wrongQuestionId) return
      if (!current || current.revisionNeedsReview || current.revision !== revision || view.targetNotebookId !== notebookId || view.status !== 'draft') {
        throw new Error('题目内容已更新，请核对后重新录入。')
      }
      // The server fingerprints both revisions. A changed batch needs a new command.
      const previous = desktopRecords.get(id)
      const requestId = previous && previous.batchRevision === view.revision && previous.revision === revision &&
        previous.notebookId === notebookId ? previous.requestId : crypto.randomUUID()
      desktopRecords.set(id, { revision, batchRevision: view.revision, notebookId, requestId, state: 'unknown' })
      const result = await photoStudyApi.recordCandidate(current, view, requestId)
      const intent = desktopRecords.get(id)
      if (stillCurrent() && intent?.requestId === requestId && result.candidateId === id && result.savedQuestionId) {
        intent.state = 'saved'
      }
    }
    const snapshot = batch.value!
    try { await record(snapshot) }
    catch (cause) {
      if ((cause as { response?: { status?: number } }).response?.status !== 409 || !stillCurrent()) throw cause
      if (!await checkDesktopRecords(batchId) || !stillCurrent() || batch.value!.revision <= snapshot.revision) throw cause
      if (!desktopRecords.has(id)) return
      await record(batch.value!)
    }
    if (stillCurrent()) await checkDesktopRecords(batchId)
  } catch (cause) {
    if (!stillCurrent()) return
    const status = (cause as { response?: { status?: number } }).response?.status
    if (navigator.onLine && await checkDesktopRecords(batchId).catch(() => false)) {
      if (!stillCurrent()) return
      const state = desktopRecords.get(id)?.state
      const item = batch.value!.candidates.find(candidate => candidate.id === id)
      if (status && state === 'retry') recordError.value = photoError(cause)
      if (!state && !item?.savedQuestionId && !item?.wrongQuestionId && !recordError.value) recordError.value = photoError(cause)
    }
  } finally {
    if (stillCurrent()) {
      const state = desktopRecords.get(id)?.state
      if (state === 'unknown') recordError.value = '录入结果尚未确认，联网后会自动核对。'
      if (state === 'saved') recordError.value = '已录入，题目状态暂未同步。请核对进度。'
      recordingCandidate.value = null
    }
  }
}
async function transcribePages(pageIds: string[], selectedRecoveryPage?: string) {
  const generation = ++transcribeGeneration, batchId = batch.value!.id
  const firstContent = firstTranscriptionContent
  const busyDeadline = Date.now() + 45_000
  for (let index = 0; index < pageIds.length; index++) {
    const id = pageIds[index]
    if (disposed || captureStopRequested || generation !== transcribeGeneration || batch.value?.id !== batchId) return
    const page = batch.value.pages.find(item => item.id === id)
    if (id !== selectedRecoveryPage && batch.value.candidates.some(item => photoCandidateOnPage(item, id) && !(desktopPageFlow.value && (item.status === 'collected' || desktopPageSolve.value && !!item.sessionId && !page?.agent?.visibleCandidateIds?.includes(item.id) || item.recognitionEvidence?.source === 'user' && !page?.agent?.visibleCandidateIds?.includes(item.id))))) continue
    if (mobileCollection.value && page?.agent?.status === 'ready') continue
    if (page?.agent?.status === 'running') { stage.value = 'review'; return }
    if (id !== selectedRecoveryPage && desktopPageSolve.value && page?.agent && !transcribeIntents.has(id)) continue
    const intent: { revision: number; requestId: string; endAcquisition: boolean; traceIds: string[]; rejected?: boolean; stopRequested?: boolean } = transcribeIntents.get(id) || { revision: batch.value.revision, requestId: crypto.randomUUID(), endAcquisition: photoCombinedTranscriptionEnabled() && batch.value.acquisitionStatus === 'collecting', traceIds: [] }
    transcribeIntents.set(id, intent)
    const attemptTraceId = crypto.randomUUID()
    transcribeAttempt++
    intent.traceIds.push(attemptTraceId)
    activeTranscribe.value = { pageId: id, requestId: intent.requestId }
    transcriptionPreview.value = ''
    transcriptionFirst.value = ''
    let previewShown = false, resolvePreviewVisible: (() => void) | undefined
    const previewVisible = new Promise<void>(resolve => { resolvePreviewVisible = resolve })
    activity.value = `正在识别第 ${batch.value.pages.findIndex(item => item.id === id) + 1} 页全部题目…`
    let closed = false
    try {
      let reading = false, queued = false
      const current = () => !closed && !disposed && generation === transcribeGeneration && batch.value?.id === batchId
        && activeTranscribe.value?.requestId === intent.requestId && captureIdentityCurrent()
      // One active read plus at most one pending refresh. The final frame supersedes both.
      const refresh = async () => {
        if (reading) { queued = true; return }
        reading = true
        do {
          queued = false
          try {
            const fresh = await photoStudyApi.batch(batchId)
            if (current() && fresh.id === batchId && fresh.revision >= batch.value!.revision) setBatch(fresh)
          } catch { /* The next notification or terminal view can recover this read. */ }
        } while (queued && current())
        reading = false
      }
      const onCandidate = desktopPageFlow.value ? (candidateId: string, snapshot?: BatchView) => {
        if (!current()) return
        if (snapshot && snapshot.id === batchId && snapshot.revision >= batch.value!.revision
          && Array.isArray(snapshot.pages) && snapshot.pages.some(page => page.id === id && page.agent?.requestId === intent.requestId
            && page.agent.visibleCandidateIds?.includes(candidateId))
          && Array.isArray(snapshot.candidates) && snapshot.candidates.some(item => item.id === candidateId && item.source?.pageId === id)) {
          setBatch(snapshot)
        } else void refresh()
      } : undefined
      const view = await (photoStreamPreviewEnabled() || onCandidate ? transcriptionStream.run(id, intent.revision, intent.requestId, (content, first) => {
        if (disposed || generation !== transcribeGeneration || batch.value?.id !== batchId || !captureIdentityCurrent()) return
        transcriptionPreview.value = content
        transcriptionFirst.value = first && content.startsWith(first) ? first : ''
        if (content && !previewShown) {
          previewShown = true
          checkPreviewVisibility = () => { void nextTick(() => {
            if (disposed || generation !== transcribeGeneration || !captureIdentityCurrent() || previewIndex.value !== null || document.visibilityState !== 'visible') return
            const element = workspaceElement.value?.querySelector<HTMLElement>('.photo-first-question')
            element?.parentElement?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
            // Visibility tracking is conservative: if the browser cannot prove that
            // the complete question is unobscured, leave the metric unconfirmed.
            if (!element || !('IntersectionObserver' in window) || !('isVisible' in IntersectionObserverEntry.prototype)) return
            previewObserver?.disconnect()
            previewObserver = new IntersectionObserver(entries => {
              const entry = entries[0] as IntersectionObserverEntry & { isVisible?: boolean }
              const clipped = element.scrollWidth > element.clientWidth + 1 || [...element.querySelectorAll<HTMLElement>('*')].some(node => { if (node.closest('.katex-mathml')) return false; const style = getComputedStyle(node); return ['auto', 'scroll', 'hidden', 'clip'].includes(style.overflowX) && node.scrollWidth > node.clientWidth + 1 })
              if (!clipped && entry?.isVisible && entry.intersectionRatio === 1 && element.isConnected && !disposed && generation === transcribeGeneration && captureIdentityCurrent() && previewIndex.value === null && document.visibilityState === 'visible') {
                firstTranscriptionTraceId = attemptTraceId; firstContent?.('success'); resolvePreviewVisible?.(); checkPreviewVisibility = undefined; previewObserver?.disconnect(); previewObserver = undefined
              }
            }, { threshold: [1], trackVisibility: true, delay: 100 } as IntersectionObserverInit)
            previewObserver.observe(element)
          }) }
          checkPreviewVisibility()
        }
      }, intent.endAcquisition, attemptTraceId, onCandidate, desktopPageFlow.value ? pageScopes[id] || page?.agent?.region : undefined) : photoStudyApi.transcribe(id, intent.revision, intent.requestId, attemptTraceId))
      closed = true
      if (disposed || generation !== transcribeGeneration || batch.value?.id !== batchId || !captureIdentityCurrent()) return
      if (transcriptionPreview.value && document.visibilityState === 'visible') {
        await nextTick()
        await Promise.race([previewVisible, new Promise<void>(resolve => setTimeout(resolve, 250))])
      }
      if (disposed || generation !== transcribeGeneration || batch.value?.id !== batchId || !captureIdentityCurrent()) return
      if (!batch.value || batch.value.id !== view.id || view.revision >= batch.value.revision) setBatch(view, attemptTraceId)
      const actual = view.pages.find(page => page.id === id)?.agent
      const businessOutcome = view.transcribeCancelled ? 'cancelled' : view.transcribeOutcome || (actual && actual.requestId === intent.requestId ? actual.status : 'unknown')
      for (const traceId of intent.traceIds) recordPhotoBusinessOutcome(traceId, businessOutcome)
      if (captureStopRequested) { if (businessOutcome !== 'running') transcribeIntents.delete(id); pendingTranscribeRecovery.value = transcribeIntents.size > 0; break }
      if (businessOutcome === 'running') { pendingTranscribeRecovery.value = true; stage.value = 'review'; break }
      transcribeIntents.delete(id)
      pendingTranscribeRecovery.value = transcribeIntents.size > 0
      const state = view.pages.find(item => item.id === id)?.agent
      if ((desktopPageFlow.value || mobileCollection.value) && (state?.status === 'uncertain' || state?.status === 'failed')) continue
      if (state?.status !== 'ready' && !view.candidates.some(item => photoCandidateOnPage(item, id))) {
        error.value = state?.message || '整页识别未完成，请在原图上人工框选题目。'
        selectPage(id)
        break
      }
    } catch (cause) {
      closed = true
      if (disposed || generation !== transcribeGeneration || batch.value?.id !== batchId || !captureIdentityCurrent()) return
      error.value = photoError(cause)
      const waitError = cause as { kind?: string; code?: string } | undefined
      if (waitError?.kind === 'timeout' || waitError?.code === 'ECONNABORTED' || waitError?.code === 'ETIMEDOUT') {
        // Keep the original request owned by background readback. A failed
        // browser wait cannot establish the result or cancel the server run.
        pendingTranscribeRecovery.value = true
        selectPage(id)
        break
      }
      const status = (cause as { status?: number; response?: { status?: number } })?.status ?? (cause as { response?: { status?: number } })?.response?.status
      if (status === 409 && /本批次正在识别/.test(error.value) && Date.now() < busyDeadline) {
        await new Promise(resolve => setTimeout(resolve, 250))
        while (cancellingTranscribe.value && !disposed && generation === transcribeGeneration && captureIdentityCurrent()) await new Promise(resolve => setTimeout(resolve, 50))
        if (disposed || generation !== transcribeGeneration || !captureIdentityCurrent()) return
        if (intent.stopRequested) { pendingTranscribeRecovery.value = true; selectPage(id); break }
        error.value = ''; index--; continue
      }
      intent.rejected ||= status === 409 && /内容已更新|10分钟预算|补扫次数已用完|请在整批收录中结束采集后识别/.test(error.value)
      try {
        const view = await photoStudyApi.batch(batchId)
        if (disposed || generation !== transcribeGeneration || batch.value?.id !== batchId || !captureIdentityCurrent()) return
        setBatch(view)
        const state = view.pages.find(item => item.id === id)?.agent
        if (state?.requestId === intent.requestId && state.status !== 'running') { for (const traceId of intent.traceIds) recordPhotoBusinessOutcome(traceId, state.status); transcribeIntents.delete(id) }
        if (intent.rejected && state?.requestId !== intent.requestId) transcribeIntents.delete(id)
        if (transcribeIntents.has(id) && (!state || state.requestId !== intent.requestId || state.status === 'running')) { pendingTranscribeRecovery.value = true; scheduleAgentRefresh() }
        if (state?.status === 'ready' && (id !== selectedRecoveryPage || state.requestId === intent.requestId) && view.candidates.some(item => photoCandidateOnPage(item, id))) { error.value = ''; continue }
        if ((desktopPageFlow.value || mobileCollection.value) && state?.requestId === intent.requestId && (state.status === 'uncertain' || state.status === 'failed')) { error.value = ''; continue }
      } catch { pendingTranscribeRecovery.value = true; scheduleAgentRefresh() /* Preserve the original request identity. */ }
      selectPage(id)
      break
    } finally { if (generation === transcribeGeneration) { checkPreviewVisibility = undefined; previewObserver?.disconnect(); previewObserver = undefined; activeTranscribe.value = null; transcriptionPreview.value = '' } }
  }
}
async function cancelTranscribe(onlyUnstarted = false) {
  if (!batch.value || cancellingTranscribe.value) return
  const running = batch.value.pages.find(page => page.agent?.status === 'running')
  const pendingIntent = transcribeIntents.entries().next().value
  const intent = activeTranscribe.value || (pendingIntent ? { pageId: pendingIntent[0], requestId: pendingIntent[1].requestId } : null) || (running?.agent ? { pageId: running.id, requestId: running.agent.requestId } : null)
  if (!intent) return
  const batchId = batch.value.id, generation = transcribeGeneration, attempt = transcribeAttempt
  captureStopRequested = true
  const trackedIntent = transcribeIntents.get(intent.pageId)
  if (trackedIntent && trackedIntent.requestId === intent.requestId) trackedIntent.stopRequested = true
  const currentIntent = () => !disposed && captureIdentityCurrent() && batch.value?.id === batchId && generation === transcribeGeneration && attempt === transcribeAttempt && (activeTranscribe.value?.requestId === intent.requestId || transcribeIntents.get(intent.pageId)?.requestId === intent.requestId || batch.value.pages.some(page => page.id === intent.pageId && page.agent && page.agent.requestId === intent.requestId && page.agent.status === 'running')) && (!transcribeIntents.get(intent.pageId) || transcribeIntents.get(intent.pageId)?.requestId === intent.requestId)
  cancellingTranscribe.value = true
  try {
    const current = await photoStudyApi.batch(batchId)
    if (!currentIntent()) return
    if (onlyUnstarted && current.pages.some(page => page.id === intent.pageId && page.agent && page.agent.requestId === intent.requestId && page.agent.status === 'running')) { setBatch(current); return }
    const view = await photoStudyApi.cancelTranscribe(intent.pageId, current.revision, intent.requestId)
    if (!currentIntent() || view.revision < batch.value!.revision) return
    const tracked = transcribeIntents.get(intent.pageId)
    const actual = view.pages.find(page => page.id === intent.pageId)?.agent
    const outcome = view.transcribeCancelled ? 'cancelled' : view.transcribeOutcome || (actual && actual.requestId === intent.requestId ? actual.status : 'unknown')
    for (const traceId of tracked?.traceIds || []) recordPhotoBusinessOutcome(traceId, outcome)
    transcribeGeneration++; captureRunEpoch++; captureSubmitEpoch++; captureSubmitting.value = false; transcriptionStream.cancel(); transcriptionPreview.value = ''; activeTranscribe.value = null; recognizingCandidateId.value = null; transcribeIntents.delete(intent.pageId); pendingTranscribeRecovery.value = transcribeIntents.size > 0
    if (adjusting.value) patchQueue.reconcile(view)
    else { setBatch(view); stage.value = 'review' }
    busy.value = false; activity.value = ''; error.value = view.transcribeCancelled || outcome === 'cancelled' ? '已停止识别，可重新识别或人工框选。' : ''
    const traceId = photoResponseTrace(view)
    if (traceId) recordPhotoBusinessOutcome(traceId, outcome)
  } catch (cause) { if (currentIntent()) error.value = photoError(cause) }
  finally { cancellingTranscribe.value = false }
}
function scheduleAgentRefresh() {
  if (agentTimer) clearTimeout(agentTimer)
  agentTimer = null
  if (disposed || !captureIdentityCurrent() || (!serverAgentRunning.value && !pendingTranscribeRecovery.value) || activeOperation.value || saving.value || cardDirty.value || !batch.value) return
  const batchId = batch.value.id
  agentTimer = setTimeout(async () => {
    agentTimer = null
    try {
      const view = await photoStudyApi.batch(batchId)
      if (!disposed && captureIdentityCurrent() && batch.value?.id === batchId && !activeOperation.value && !hasLocalChanges()) {
        setBatch(view)
        for (const [pageId, intent] of transcribeIntents) {
          const page = view.pages.find(page => page.id === pageId)
          if (!page) { for (const traceId of intent.traceIds) recordPhotoBusinessOutcome(traceId, 'unknown'); transcribeIntents.delete(pageId); continue }
          const state = page.agent
          if (state?.requestId === intent.requestId && state.status !== 'running') { for (const traceId of intent.traceIds) recordPhotoBusinessOutcome(traceId, state.status); transcribeIntents.delete(pageId) }
          else if (intent.rejected && state?.requestId !== intent.requestId) transcribeIntents.delete(pageId)
          else if (!state || state.requestId !== intent.requestId) {
            const outcome = await photoStudyApi.transcriptionOutcome(pageId, intent.requestId)
            if (disposed || !captureIdentityCurrent() || batch.value?.id !== batchId) return
            if (transcribeIntents.get(pageId) !== intent) continue
            if (outcome.status && outcome.status !== 'running') {
              if (outcome.status === 'ready') {
                const latest = await photoStudyApi.batch(batchId)
                if (disposed || !captureIdentityCurrent() || batch.value?.id !== batchId) return
                if (activeOperation.value || hasLocalChanges() || transcribeIntents.get(pageId) !== intent) throw new Error('等待当前编辑结束后继续恢复')
                const completed = latest.pages.find(page => page.id === pageId)?.agent
                if (completed?.requestId !== intent.requestId || completed.status !== 'ready') continue
                setBatch(latest)
              }
              for (const traceId of intent.traceIds) recordPhotoBusinessOutcome(traceId, outcome.status); transcribeIntents.delete(pageId)
            }
            else if (!outcome.status && view.candidates.some(candidate => photoCandidateOnPage(candidate, pageId))) { for (const traceId of intent.traceIds) recordPhotoBusinessOutcome(traceId, 'unknown'); transcribeIntents.delete(pageId) }
          }
        }
        pendingTranscribeRecovery.value = transcribeIntents.size > 0
        if (!pendingTranscribeRecovery.value && error.value === PHOTO_TRANSCRIPTION_TIMEOUT.timeoutErrorMessage) error.value = ''
      }
    } catch { /* Read again without submitting a second recognition request. */ }
    scheduleAgentRefresh()
  }, 1000)
}
watch([serverAgentRunning, pendingTranscribeRecovery, activeOperation, saving, cardDirty], scheduleAgentRefresh)
async function manualFallback() {
  if (!batch.value || !currentPage.value || busy.value || pendingTranscribeRecovery.value || hasLocalChanges()) return
  adjusting.value = true; stage.value = 'review'; error.value = ''
  if (!pageCandidates.value.some(item => !item.source && !item.wrongQuestionId)) await addRegion()
  else selectCandidate(pageCandidates.value.find(item => !item.source && !item.wrongQuestionId)!.id)
}
const wholeReviewIntents = new Map<string, PhotoReviewCommand>()
async function reviewWholePage(id: string, card: EditableCard, assessment: PhotoAssessment, decision: PhotoReviewCommand['decision']) {
  if (!batch.value || busy.value || pending.length || saveError.value) return
  busy.value = true; error.value = ''; activity.value = '正在保存本题核对…'
  try {
    if (!await waitForViewSave()) return
    const candidate = batch.value?.candidates.find(item => item.id === id)
    if (!batch.value || !candidate?.source) return
    const previous = wholeReviewIntents.get(id)
    const same = previous && previous.expectedRevision === candidate.revision && previous.expectedBatchRevision === batch.value.revision && JSON.stringify([previous.card, previous.assessment, previous.decision]) === JSON.stringify([card, assessment, decision])
    const command: PhotoReviewCommand = same ? previous : { expectedRevision: candidate.revision, expectedBatchRevision: batch.value.revision, requestId: crypto.randomUUID(), card, assessment, decision }
    wholeReviewIntents.set(id, command)
    setBatch(await photoStudyApi.review(id, command)); wholeReviewIntents.delete(id)
  }
  catch (cause) {
    error.value = photoError(cause)
    if (/更新|重新加载/.test(error.value)) { wholeReviewIntents.delete(id); await checkLatest() }
  } finally { busy.value = false; activity.value = '' }
}
async function completeReviewed() {
  if (!await waitForViewSave()) return
  if (!batch.value || busy.value || hasLocalChanges()) return
  if (completionIntent?.batchId !== batch.value.id || completionIntent.revision !== batch.value.revision) completionIntent = { batchId: batch.value.id, revision: batch.value.revision, requestId: crypto.randomUUID() }
  const intent = completionIntent
  busy.value = true; error.value = ''; activity.value = '正在完成本次核对…'
  try { setBatch(await (batch.value?.candidates.some(item => item.source?.kind === 'whole_page') ? photoStudyApi.completeSelection(intent.batchId, intent.revision, intent.requestId) : photoStudyApi.complete(intent.batchId, intent.revision, intent.requestId))); completionIntent = null }
  catch (cause) {
    error.value = photoError(cause)
    try { const view = await photoStudyApi.batch(intent.batchId); setBatch(view); if (view.status === 'completed') { completionIntent = null; error.value = '' } } catch { /* Keep the command identity until the server confirms completion. */ }
  }
  finally { busy.value = false; activity.value = '' }
  if (batch.value?.status === 'completed') await goNotebook()
}
async function locatePages(pageIds: string[]) {
  for (const [index, id] of pageIds.entries()) {
    if (!batch.value || batch.value.candidates.some(item => photoCandidateOnPage(item, id))) continue
    const pageNumber = batch.value.pages.findIndex(page => page.id === id) + 1
    activity.value = `正在自动框选第 ${pageNumber} 页（${index + 1} / ${pageIds.length}）…`
    try { const activePageId = pageId.value; const view = await photoStudyApi.locate(id, batch.value.revision, mobileQuestionView.value); setBatch(view); if (activePageId) selectPage(activePageId) }
    catch (cause) { error.value = photoError(cause); if (/10分钟预算|内容已更新/.test(error.value)) break }
  }
}
async function finishCapture(explicitCandidateId?: string, reopenBudget = false) {
  if (reopenBudget && pendingTranscribeRecovery.value) { await cancelTranscribe(); if (pendingTranscribeRecovery.value) return }
  if (!await waitForViewSave()) return
  if (initializing.value || !batch.value?.pages.length || busy.value || hasLocalChanges() || failedUploads.value.length || uploadRecoveryBlocked.value) return
  const captureEpoch = ++captureRunEpoch
  captureStopRequested = false
  if (mode.value === 'collect') { firstTranscriptionTraceId = undefined; firstTranscriptionContent = beginPhotoStep('recognition_first_content', () => firstTranscriptionTraceId) }
  busy.value = true; error.value = ''; activity.value = '正在准备题目…'
  try {
    const selectedPageId = pageId.value
    const selectedCandidateId = explicitCandidateId
    // Resuming capture changes the batch revision. Fence any uncertain old
    // commands before ending acquisition, then start fresh against that receipt.
    if ((mode.value === 'collect' || desktopPageSolve.value) && !manualSingle.value && batch.value.acquisitionStatus === 'collecting' && captureResumed && transcribeIntents.size) {
      const batchId = batch.value.id
      for (const [pageId, intent] of transcribeIntents) {
        if (!batch.value!.pages.some(page => page.id === pageId)) { for (const traceId of intent.traceIds) recordPhotoBusinessOutcome(traceId, 'unknown'); transcribeIntents.delete(pageId); continue }
        const stopped = await photoStudyApi.cancelTranscribe(pageId, batch.value!.revision, intent.requestId)
        if (disposed || !captureIdentityCurrent() || batch.value?.id !== batchId) return
        setBatch(stopped)
        const state = stopped.pages.find(page => page.id === pageId)?.agent
        const outcome = stopped.transcribeCancelled ? 'cancelled' : stopped.transcribeOutcome || (state?.requestId === intent.requestId ? state.status : 'unknown')
        for (const traceId of intent.traceIds) recordPhotoBusinessOutcome(traceId, outcome)
        transcribeIntents.delete(pageId)
      }
      pendingTranscribeRecovery.value = false
      captureResumed = false
    }
    const pendingRetry = (mode.value === 'collect' || desktopPageSolve.value) && transcribeIntents.size > 0
    const combineAcquisition = photoCombinedTranscriptionEnabled() && mode.value === 'collect' && !manualSingle.value && batch.value.acquisitionStatus === 'collecting' && batch.value.pages.some(page => !batch.value!.candidates.some(item => photoCandidateOnPage(item, page.id)))
    let view = combineAcquisition || pendingRetry || ((mobileSolve.value || desktopTeacher.value || desktopPageSolve.value) && batch.value.acquisitionStatus === 'ended' && !reopenBudget) || (mode.value === 'collect' && batch.value.acquisitionStatus === 'ended' && !reopenBudget) ? batch.value : await photoStudyApi.acquisition(batch.value, 'end'); setBatch(view)
    if (mode.value === 'teacher' && selectedPageId) { selectPage(selectedPageId); if (selectedCandidateId) selectCandidate(selectedCandidateId, false) }
    if (mobileQuestionView.value && selectedPageId) { selectPage(selectedPageId); stage.value = 'review' }
    const pagesToLocate = mode.value === 'teacher' && !desktopPageSolve.value && currentPage.value ? [currentPage.value.id] : view.pages.map(page => page.id)
    if (desktopPageSolve.value) stage.value = 'review'
    if ((mode.value === 'collect' || desktopPageSolve.value) && !manualSingle.value && !mobileCollectionSinglePage.value) { captureResumed = false; await transcribePages(pagesToLocate) }
    else await locatePages(pagesToLocate)
    if (captureStopRequested || captureEpoch !== captureRunEpoch || disposed || !captureIdentityCurrent()) return
    if (serverAgentRunning.value || pendingTranscribeRecovery.value) { stage.value = 'review'; return }
    view = batch.value!
    if (mobileQuestionView.value && !mobileSolveEdit.value) {
      if (!mobileCollection.value && selectedPageId) selectPage(selectedPageId)
      stage.value = 'review'; return
    }
    if (desktopPageSolve.value) {
      if (!error.value && !currentCandidate.value) {
        const first = view.candidates.find(item => item.source?.kind === 'whole_page' && item.card && view.pages.some(page => page.id === item.source?.pageId && page.agent?.visibleCandidateIds?.includes(item.id)))
        if (first?.source) { selectPage(first.source.pageId); selectCandidate(first.id) }
      }
      stage.value = 'review'; return
    }
    if (inlineTeacher.value && !explicitCandidateId) { stage.value = 'capture'; cameraVisible.value = false; return }
    const candidates = mode.value === 'teacher' ? view.candidates.filter(item => item.id === candidateId.value) : view.candidates
    const unfinished = candidates.filter(item => !item.source && (item.status === 'located' || item.status === 'failed' || item.status === 'source_ready' && ['failed', 'unsolvable', 'cancelled'].includes(item.referenceStatus || '')) && !item.sessionId && !item.wrongQuestionId)
    for (const [index, candidate] of unfinished.entries()) {
      if (captureStopRequested || captureEpoch !== captureRunEpoch || disposed || !captureIdentityCurrent() || serverAgentRunning.value || pendingTranscribeRecovery.value) return
      activity.value = `正在识别第 ${view.candidates.findIndex(item => item.id === candidate.id) + 1} 题（${index + 1} / ${unfinished.length}）…`
      try { const result = await recognizeCandidate(candidate, captureEpoch); if (captureStopRequested || captureEpoch !== captureRunEpoch || disposed || !captureIdentityCurrent()) return; if (result.error) error.value = result.error; if (result.error?.includes('10分钟预算')) break } catch (cause) { if (captureStopRequested || captureEpoch !== captureRunEpoch || disposed || !captureIdentityCurrent()) return; error.value = photoError(cause); if (recognitionSyncPending.value || error.value.includes('10分钟预算')) break }
    }
    if (recognitionSyncPending.value) { stage.value = 'review'; return }
    // A student can select or record a question while the rest of the page is streaming.
    const keepSelection = desktopRecordFlow.value && desktopPageCandidates.value.some(item => item.id === candidateId.value)
    if (mode.value === 'collect' && selectedPageId && !error.value && !keepSelection) {
      selectPage(selectedPageId)
      const remaining = batch.value?.candidates.filter(item => item.status !== 'collected' && !item.wrongQuestionId && !item.savedQuestionId) || []
      const next = remaining.find(item => photoCandidateOnPage(item, selectedPageId)) || remaining[0]
      if (next) selectCandidate(next.id)
    }
    const selected = !desktopTeacher.value && mode.value === 'teacher' ? batch.value?.candidates.find(item => item.id === candidateId.value) : null
    if (selected?.sessionId || selected?.wrongQuestionId) { busy.value = false; await resumeLearning(selected.id); return }
    stage.value = 'review'
  } catch (cause) { if (captureEpoch === captureRunEpoch) error.value = photoError(cause) }
  finally { if (captureEpoch === captureRunEpoch) { busy.value = false; activity.value = '' } }
}
function collectionVerification(candidate: CandidateView): PhotoVerification | null {
  if (candidate.source?.kind === 'whole_page') return candidate.review?.decision === 'collect' ? candidate.verification || null : null
  const referencePending = candidate.status === 'source_ready' && (candidate.referenceStatus === 'pending' || candidate.referenceStatus === 'running')
  return photoReferenceReady(candidate) || referencePending ? sourceVerification(candidate) : null
}
function sourceVerification(candidate: CandidateView): PhotoVerification | null {
  const evidence = candidate.recognitionEvidence
  if (!photoSourceReady(candidate) || !evidence) return null
  return { complete: true, structureConfirmed: true, missing: [], answerStatus: evidence.answerStatus, source: evidence.source }
}
// Recheck saved text inside the explicit final action; never reuse its old answer.
function needsEditedRecheck(candidate: CandidateView) { return !candidate.source && !manualSingle.value && candidate.status === 'located' && !!candidate.card && !candidate.sessionId && !candidate.wrongQuestionId }
function reviewedContent(card: EditableCard | null) { return card && JSON.stringify({ title: card.title, type: card.type, subject: card.subject, options: card.options, userAnswer: card.userAnswer }) }
async function recheckEdited(candidate: CandidateView): Promise<CandidateView> {
  if (!needsEditedRecheck(candidate)) return candidate
  const reviewed = reviewedContent(candidate.card)
  activity.value = '正在核验修改后的题目…'
  let result: CandidateView
  try { result = await recognizeCandidate(candidate) }
  catch (cause) { recognitionSyncPending.value = true; throw cause }
  const current = batch.value?.candidates.find(item => item.id === candidate.id)
  if (!current || !sourceVerification(current)) throw new Error(result.error || '题目信息仍不完整，请修改或补拍。')
  if (reviewedContent(current.card) !== reviewed) throw new Error('核验后题目内容有变化，请核对右侧结果再进入学习。')
  return current
}
async function resumeUnprocessedPage() {
  const page = unprocessedCollectionPages.value[0]
  if (!page) return
  await resumeCapture()
  if (stage.value === 'capture') { cameraVisible.value = false; selectPage(page.id) }
}
async function resumeCapture() {
  if (!await waitForViewSave()) return
  if (!batch.value || busy.value || hasLocalChanges()) return
  busy.value = true
  try { setBatch(await photoStudyApi.acquisition(batch.value, 'resume')); captureResumed = true; collectionReviewOpen.value = true; stage.value = 'capture'; cameraVisible.value = mobile.value }
  catch (cause) { error.value = photoError(cause) }
  finally { busy.value = false }
}
async function changePages(index: number, action: 'remove' | 'up' | 'down') {
  if (!await waitForViewSave()) return
  if (!batch.value || batch.value.candidates.length || busy.value || hasLocalChanges()) return
  const ids = batch.value.pages.map(page => page.id)
  if (action === 'remove') ids.splice(index, 1)
  else { const next = index + (action === 'up' ? -1 : 1); if (next < 0 || next >= ids.length) return; [ids[index], ids[next]] = [ids[next], ids[index]] }
  busy.value = true; error.value = ''
  try { setBatch(await photoStudyApi.reorder(batch.value, ids)); previewIndex.value = null }
  catch (cause) { error.value = photoError(cause) }
  finally { busy.value = false }
}
function currentViewState(): BatchViewState {
  return { selectedCandidateId: candidateId.value, pageId: pageId.value, filter: reviewFilter.value, scrollTop: Math.round(scrollContainer?.scrollTop ?? window.scrollY) }
}
function sameViewState(left: BatchViewState, right?: BatchViewState | null) {
  return left.selectedCandidateId === (right?.selectedCandidateId ?? null) && left.pageId === (right?.pageId ?? null) && left.filter === (right?.filter ?? 'all') && left.scrollTop === (right?.scrollTop ?? 0)
}
function scheduleViewState() {
  if (!batch.value || manualSingle.value || disposed) return
  if (!viewSavePromise && !busy.value && sameViewState(currentViewState(), batch.value.viewState)) { viewPending.value = false; if (viewTimer) clearTimeout(viewTimer); viewTimer = null; return }
  viewPending.value = true
  if (viewTimer) clearTimeout(viewTimer)
  viewTimer = setTimeout(() => { viewTimer = null; if (recordReadPending.value) return; if (busy.value || recordingCandidate.value || scopeBusy.value || pendingTranscribeRecovery.value || hasLocalChanges()) scheduleViewState(); else void persistViewState() }, 700)
}
function selectPage(id: string) { if (cardDirty.value && currentCandidate.value?.source && id !== pageId.value) return; pageId.value = id
  if (!currentCandidate.value || !photoCandidateOnPage(currentCandidate.value, id)) {
    const items = batch.value?.candidates.filter(item => photoCandidateOnPage(item, id) || mobileCollection.value && item.regions.some(region => region.pageId === id)) || []
    candidateId.value = (mobileSolve.value ? items.find(item => item.id === mobilePagePicks.get(id))?.id : undefined) || items[0]?.id || (mobileCollection.value ? candidateId.value : null)
  }
  if (mobileQuestionView.value && candidateId.value) mobilePagePicks.set(id, candidateId.value)
  scheduleViewState() }
function openCaptureInput() { if (busy.value) return; if (mobile.value) { stage.value = 'capture'; cameraVisible.value = true } else fileInput.value?.click() }
async function chooseIntent(value: PhotoMode) {
  if (mobileAtEntry && mobile.value && !manualSingle.value && value === 'teacher') value = 'solve'
  if (mode.value === value || pendingTranscribeRecovery.value) return
  await completeModeSwitch(value)
  if (mode.value === 'collect' && !error.value && batch.value?.candidates.some(item => !item.source && ['located', 'failed'].includes(item.status))) { stage.value = 'capture'; cameraVisible.value = false }
}
async function selectForReview(id: string) {
  if (!inlineTeacher.value) { selectCandidate(id); return }
  if (busy.value || pendingTranscribeRecovery.value || captureSubmitting.value || hasLocalChanges() || failedUploads.value.length) return
  selectCandidate(id)
  const item = currentCandidate.value
  if (desktopTeacher.value && (item?.sessionId || item?.wrongQuestionId || item?.card && item.status !== 'located' && item.status !== 'failed')) { stage.value = 'review'; error.value = ''; return }
  await finishCapture(id)
}
async function selectTeacherPage(id: string) {
  if (busy.value || hasLocalChanges()) return
  selectPage(id)
  if (desktopTeacher.value && candidateId.value) await selectForReview(candidateId.value)
}
function closeCamera() { if (mobileSolve.value && batch.value?.pages.length) { if (!busy.value && !failedUploads.value.length) { cameraVisible.value = false; void finishCapture() }; return }; if (!manualSingle.value && batch.value?.pages.length) cameraVisible.value = false; else close() }
function previewCapturedPage(index: number) { const page = batch.value?.pages[index]; if (!page) return; if (manualSingle.value) previewIndex.value = index; else { cameraVisible.value = false; selectPage(page.id) } }
function setReviewFilter(value: PhotoFilter) { reviewFilter.value = value; scheduleViewState() }
async function waitForViewSave(id = batch.value?.id) {
  await viewSavePromise
  if (disposed || !captureIdentityCurrent() || batch.value?.id !== id) return false
  if (id && uncertainViewBatch === id) {
    try {
      const view = await photoStudyApi.batch(id)
      if (disposed || !captureIdentityCurrent() || batch.value?.id !== id) return false
      patchQueue.reconcile(view)
      uncertainViewBatch = null
    } catch (cause) { error.value = '查看位置尚未同步，请重试：' + photoError(cause); return false }
  }
  return true
}
async function persistViewState() {
  if (viewSavePromise) await viewSavePromise
  if (disposed || !captureIdentityCurrent() || !batch.value || !viewPending.value || busy.value || recordingCandidate.value || scopeBusy.value || pendingTranscribeRecovery.value || hasLocalChanges()) return
  if (viewTimer) { clearTimeout(viewTimer); viewTimer = null }
  const viewState = currentViewState()
  if (sameViewState(viewState, batch.value.viewState)) { viewPending.value = false; return }
  const current = batch.value
  const stillCurrent = () => !disposed && captureIdentityCurrent() && batch.value?.id === current.id
  viewSavePromise = (async () => {
    try {
      const view = await photoStudyApi.presentation(current, { viewState })
      if (!stillCurrent()) return
      patchQueue.reconcile(view)
      viewPending.value = !sameViewState(currentViewState(), viewState)
    } catch (cause) { if (stillCurrent()) { uncertainViewBatch = current.id; error.value = '查看位置未保存：' + photoError(cause) } }
  })()
  try { await viewSavePromise }
  finally { viewSavePromise = null; if (stillCurrent() && viewPending.value && !error.value) scheduleViewState() }
}
function recordScroll() { if (stage.value === 'review') scheduleViewState() }
async function reorderQuestions(id: string, direction: number) {
  if (!await waitForViewSave()) return
  if (!batch.value || busy.value || hasLocalChanges()) return
  const ids = batch.value.candidates.map(item => item.id), index = ids.indexOf(id), next = index + direction
  if (index < 0 || next < 0 || next >= ids.length) return
  ;[ids[index], ids[next]] = [ids[next], ids[index]]
  busy.value = true; error.value = ''
  try { setBatch(await photoStudyApi.presentation(batch.value, { candidateIds: ids })) }
  catch (cause) { error.value = photoError(cause) }
  finally { busy.value = false }
}
async function changeStructure(ids: string[], groups: Array<{ regions: Region[] }>) {
  if (!await waitForViewSave()) return
  if (!batch.value || busy.value || hasLocalChanges()) return
  const candidates = batch.value.candidates.filter(item => ids.includes(item.id))
  if (candidates.some(item => item.sessionId || item.wrongQuestionId)) { structureConfirmation.value = { batch: JSON.parse(JSON.stringify(batch.value)), candidates: JSON.parse(JSON.stringify(candidates)), groups: JSON.parse(JSON.stringify(groups)), requestId: crypto.randomUUID() }; return }
  busy.value = true; error.value = ''; activity.value = '正在保存新的题目结构…'
  try { setBatch(await photoStudyApi.structure(batch.value, candidates, groups, crypto.randomUUID())); stage.value = 'review'; reviewFilter.value = 'all'; scheduleViewState() }
  catch (cause) { error.value = photoError(cause) }
  finally { busy.value = false; activity.value = '' }
}
async function confirmStructureRevision() {
  if (!await waitForViewSave()) return
  const intent = structureConfirmation.value
  if (!intent || busy.value || hasLocalChanges()) return
  busy.value = true; error.value = ''; activity.value = '正在建立后继题面…'
  try { setBatch(await photoStudyApi.structure(intent.batch, intent.candidates, intent.groups, intent.requestId, true)); collectionReceipt.value = null; collectionReviewOpen.value = true; structureConfirmation.value = null; stage.value = 'review'; learningIntent = null; reviewFilter.value = 'all'; scheduleViewState() }
  catch (cause) { error.value = photoError(cause) }
  finally { busy.value = false; activity.value = '' }
}
async function retryMobileSolve() {
  if (recognitionSyncPending.value) await retryReadRecognition()
  else await solveMobileQuestion(true)
}
async function solveMobileQuestion(retry = false) {
  const id = candidateId.value, batchId = batch.value?.id
  if (!mobileQuestionView.value || mobileSolveEdit.value || stage.value !== 'review' || mobileQuestionInFlight || busy.value || initializing.value || uploadRecoveryBlocked.value || hasLocalChanges() || failedUploads.value.length) return
  if (!id) {
    if (retry) {
      const reopenBudget = batch.value?.modelBudget?.paused || error.value.includes('10分钟预算')
      await finishCapture(undefined, reopenBudget)
    }
    return
  }
  const current = () => !disposed && captureIdentityCurrent() && batch.value?.id === batchId && candidateId.value === id
  let item = currentCandidate.value
  if (!item || mobileAnswer.value) return
  const key = `${batchId}:${id}:${item.revision}`
  if (!retry && lastMobileAttempt === key) return
  lastMobileAttempt = key
  error.value = ''
  mobileQuestionInFlight = true
  try {
    if (mobileCollection.value && item.source?.kind === 'whole_page') {
      const originPageId = item.source.pageId
      if (item.recognitionEvidence?.complete !== true || !item.regions.some(region => region.role === 'material' && region.pageId !== originPageId)) {
        if (retry) await finishCapture()
        return
      }
      await recognize(id)
      if (!current() || error.value) return
      item = currentCandidate.value
      if (item) lastMobileAttempt = `${batchId}:${id}:${item.revision}`
    } else if (item.status === 'located' || retry && (item.status === 'failed' || item.status === 'needs_review' || item.status === 'source_ready' && ['failed', 'unsolvable', 'cancelled'].includes(item.referenceStatus || ''))) {
      await recognize(id)
      if (!current() || error.value) return
      item = currentCandidate.value
      if (item) lastMobileAttempt = `${batchId}:${id}:${item.revision}`
    }
    if (!item || item.recognitionEvidence?.complete === false || !(item.status === 'ready' || item.status === 'collected' || photoSourceReady(item))) return
    await directSolve(id)
  } finally { mobileQuestionInFlight = false }
}
async function askMobileCoach() {
  const item = currentCandidate.value
  if (!item || busy.value || hasLocalChanges()) return
  if (item.sessionId) { await resumeLearning(item.id, false, true); return }
  if (item.wrongQuestionId) { const target = wrongQuestionCoachRoute(item.wrongQuestionId); if (target) await router.push(target); return }
  const verification = sourceVerification(item)
  if (!verification) return
  await confirmLearning(item.id, verification, true)
}
watch([mobileQuestionView, mobileSolveEdit, stage, busy, initializing, candidateId, () => currentCandidate.value?.revision], () => {
  if (mobileQuestionView.value) void solveMobileQuestion()
}, { flush: 'post' })
async function directSolve(id: string) {
  await persistViewState()
  if (!await waitForViewSave()) return
  const candidate = batch.value?.candidates.find(item => item.id === id)
  if (!candidate || busy.value || hasLocalChanges()) return
  busy.value = true; error.value = ''; activity.value = '正在解答原题…'
  try {
    const result = await photoStudyApi.solve(candidate)
    if (!mobileQuestionView.value || !disposed && captureIdentityCurrent() && currentCandidate.value?.id === id && currentCandidate.value.revision === candidate.revision) {
      directAnswers[id] = result
      if (mobileQuestionView.value) mobileAnswerRevisions.set(id, candidate.revision)
    }
  }
  catch (cause) { error.value = photoError(cause) }
  finally { busy.value = false; activity.value = '' }
}
async function confirmForCollection(id: string, verification: PhotoVerification) {
  await persistViewState()
  if (!await waitForViewSave()) return
  const candidate = batch.value?.candidates.find(item => item.id === id)
  if (!batch.value || !candidate || busy.value || hasLocalChanges()) return
  busy.value = true; error.value = ''; activity.value = '正在保存本题核对…'
  try { setBatch(await photoStudyApi.verify(batch.value, candidate, verification, crypto.randomUUID())) }
  catch (cause) { error.value = photoError(cause) }
  finally { busy.value = false; activity.value = '' }
}
let recognizedStartIntent: { id: string; revision: number; batchRevision: number; requestId: string } | null = null
async function resumeLearning(id: string, useRecognizedSource = false, mobileFollowup = false) {
  await persistViewState()
  if (!await waitForViewSave()) return
  const candidate = batch.value?.candidates.find(item => item.id === id)
  if (!batch.value || !candidate || busy.value || hasLocalChanges()) return
  if (mobileFollowup && (disposed || !captureIdentityCurrent() || candidateId.value !== id)) return
  if (useRecognizedSource && (disposed || !captureIdentityCurrent() || candidateId.value !== id
    || (desktopPageSolve.value ? !photoWholePageStudyReady(candidate, batch.value) : !desktopTeacher.value || !photoSourceReady(candidate)))) return
  const batchId = batch.value.id
  const batchRevision = batch.value.revision
  if (useRecognizedSource && (recognizedStartIntent?.id !== id || recognizedStartIntent.revision !== candidate.revision || recognizedStartIntent.batchRevision !== batchRevision)) recognizedStartIntent = { id, revision: candidate.revision, batchRevision, requestId: crypto.randomUUID() }
  busy.value = true; error.value = ''; activity.value = useRecognizedSource ? '正在开启这道题的学习…' : '正在恢复这道题的学习…'
  try {
    const result = await photoStudyApi.teacher(id, { requestId: useRecognizedSource ? recognizedStartIntent!.requestId : crypto.randomUUID(), expectedRevision: candidate.revision, expectedBatchRevision: batchRevision, ...(useRecognizedSource ? { useRecognizedSource: true } : {}) })
    if ((useRecognizedSource || mobileFollowup) && (disposed || !captureIdentityCurrent() || batch.value?.id !== batchId || candidateId.value !== id)) return
    await openSessionRoute(id, result.sessionId, mobileFollowup)
  } catch (cause) { error.value = photoError(cause) }
  finally { busy.value = false; activity.value = '' }
}
async function openSessionRoute(id: string, sessionId: string, mobileFollowup = false) {
  const target = { name: 'StudentPhotoSessionCoach', params: { sessionId }, query: { returnTo: `/student/photo-study?batch=${batch.value!.id}&candidate=${id}${mobileCollection.value ? `&returnTo=${encodeURIComponent(returnTo.value)}` : ''}`, candidate: id, ...(mobileFollowup ? { mobileFollowup: '1' } : {}) } }
  internalRoutePath = router.resolve(target).fullPath
  try { await router.push(target) } finally { internalRoutePath = null }
}
let learningIntent: { id: string; revision: number; batchRevision: number; verification: PhotoVerification; verifyRequestId: string; teacherRequestId: string; verified?: CandidateView } | null = null
async function confirmLearning(id: string, verification: PhotoVerification, mobileFollowup = false) {
  await persistViewState()
  if (!await waitForViewSave()) return false
  let candidate = batch.value?.candidates.find(item => item.id === id)
  if (!batch.value || !candidate || busy.value || hasLocalChanges()) return false
  const batchId = batch.value.id
  const stillSelected = () => !disposed && captureIdentityCurrent() && batch.value?.id === batchId && candidateId.value === id
  if (mobileFollowup && !stillSelected()) return false
  busy.value = true; error.value = ''; activity.value = mobileFollowup ? '正在进入追问…' : '正在确认题目…'
  try {
    if (needsEditedRecheck(candidate)) {
      candidate = await recheckEdited(candidate)
      verification = { ...verification, answerStatus: candidate.recognitionEvidence!.answerStatus, source: candidate.recognitionEvidence!.source }
    }
    if (!learningIntent || learningIntent.id !== id || (learningIntent.verified ? learningIntent.verified.revision !== candidate.revision : learningIntent.revision !== candidate.revision) || JSON.stringify(learningIntent.verification) !== JSON.stringify(verification)) learningIntent = { id, revision: candidate.revision, batchRevision: batch.value!.revision, verification, verifyRequestId: crypto.randomUUID(), teacherRequestId: crypto.randomUUID() }
    const intent = learningIntent
    if (!intent.verified) { const view = await photoStudyApi.verify({ ...batch.value, revision: intent.batchRevision }, { ...candidate, revision: intent.revision }, verification, intent.verifyRequestId); setBatch(view); intent.verified = view.candidates.find(item => item.id === id)!; intent.batchRevision = view.revision }
    const result = await photoStudyApi.teacher(id, { requestId: intent.teacherRequestId, expectedRevision: intent.verified.revision, expectedBatchRevision: intent.batchRevision })
    if (mobileFollowup && !stillSelected()) return false
    await openSessionRoute(id, result.sessionId, mobileFollowup)
    return true
  } catch (cause) { error.value = photoError(cause); return false }
  finally { busy.value = false; activity.value = '' }
}
async function openCropCoach(candidate: CandidateView) {
  if ((batch.value?.contractVersion || 1) >= 2) { stage.value = 'review'; return }
  let recognized = candidate
  if (recognized.status !== 'ready' && recognized.status !== 'collected') {
    activity.value = '正在识别题目…'
    const result = await recognizeCandidate(recognized)
    if (result.status === 'failed') throw new Error(result.error || '识别不完整，请调整题框后重试。')
    recognized = batch.value?.candidates.find(item => item.id === candidate.id) || result
  }
  if (recognized.status !== 'ready' && recognized.status !== 'collected') throw new Error(recognized.error || '题目识别尚未完成，请重试。')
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
  if (recognized.status !== 'ready' && recognized.status !== 'collected') throw new Error(recognized.error || '题目识别尚未完成，请重试。')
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
  try { setBatch(await (batch.value?.candidates.some(item => item.source?.kind === 'whole_page') ? photoStudyApi.completeSelection(intent.batchId, intent.revision, intent.requestId) : photoStudyApi.complete(intent.batchId, intent.revision, intent.requestId))); completionIntent = null; completed = true }
  catch (cause) {
    error.value = photoError(cause)
    try { const view = await photoStudyApi.batch(intent.batchId); if (!hasLocalChanges()) { setBatch(view); if (view.status === 'completed') { completionIntent = null; completed = true } else if (view.revision !== intent.revision) completionIntent = null } }
    catch { /* Keep the same request identity for an unknown result. */ }
  } finally { busy.value = false; activity.value = '' }
  if (completed) await goNotebook()
}
async function retryLocate() { if (mode.value === 'collect' && !manualSingle.value) { await finishCapture(); return }; if (!batch.value || !currentPage.value || busy.value || pending.length || saveError.value) return; const id = currentPage.value.id; busy.value = true; activity.value = '正在重新框选题目…'; error.value = ''; try { await locatePages([id]); selectPage(id) } finally { busy.value = false; activity.value = '' }; if (desktopTeacher.value && candidateId.value && !error.value) await selectForReview(candidateId.value) }
function chooseFiles(event: Event) { const input = event.target as HTMLInputElement; const files = [...(input.files || [])]; input.value = ''; void uploadFiles(files) }
function dropFiles(event: DragEvent) { const files = [...(event.dataTransfer?.files || [])]; void uploadFiles(files) }
function pasteFile(event: ClipboardEvent) { const files = [...(event.clipboardData?.items || [])].filter(item => item.kind === 'file').map(item => item.getAsFile()).filter((file): file is File => !!file); if (files.length) { event.preventDefault(); void uploadFiles(files) } }
async function addRegion() { if (pendingTranscribeRecovery.value || !await waitForViewSave()) return; if (!batch.value || !currentPage.value || !canEditPhotoRegion(imageStates[currentPage.value.id]) || busy.value || hasLocalChanges()) return; busy.value = true; try { const page = currentPage.value, previousIds = new Set(batch.value.candidates.map(item => item.id)); const view = await photoStudyApi.addCandidate(batch.value, [{ pageId: page.id, rect: { x: 0, y: 0, width: page.width, height: page.height } }]); const added = view.candidates.filter(item => !previousIds.has(item.id)); setBatch(view); if (added.length !== 1) { candidateId.value = null; throw new Error('新题框未能唯一确认，请重新选择题目区域。') }; selectCandidate(added[0].id) } catch (cause) { error.value = photoError(cause) } finally { busy.value = false } }
async function splitCandidateFrame(id: string) {
  if (pendingTranscribeRecovery.value || !await waitForViewSave()) return
  if (!batch.value || !currentPage.value || busy.value || hasLocalChanges()) return
  const candidate = batch.value.candidates.find(item => item.id === id)
  const stems = candidate?.regions.filter(region => region.pageId === currentPage.value!.id && (!region.role || region.role === 'stem')) || []
  if (!candidate || candidate.regions.length !== 1 || stems.length !== 1 || stems[0].rect.height < 2) { error.value = '当前题框不能直接拆分，请先新增题框后调整范围。'; return }
  const original = stems[0], upperHeight = Math.floor(original.rect.height / 2), lowerHeight = original.rect.height - upperHeight
  if (!upperHeight || !lowerHeight) { error.value = '当前题框过小，请先调整范围。'; return }
  const previousIds = new Set(batch.value.candidates.map(item => item.id))
  busy.value = true; error.value = ''; activity.value = '正在拆分题框…'
  try {
    const view = await photoStudyApi.structure(batch.value, [candidate], [
      { regions: [{ ...original, rect: { ...original.rect, height: upperHeight } }] },
      { regions: [{ ...original, rect: { ...original.rect, y: original.rect.y + upperHeight, height: lowerHeight } }] },
    ], crypto.randomUUID())
    setBatch(view)
    const replacements = view.candidates.filter(item => !previousIds.has(item.id))
    if (replacements[0]) selectCandidate(replacements[0].id)
    stage.value = 'review'; reviewFilter.value = 'all'; scheduleViewState()
  } catch (cause) { error.value = photoError(cause) }
  finally { busy.value = false; activity.value = '' }
}
function addMaterial(id: string) { const item = batch.value?.candidates.find(candidate => candidate.id === id), page = currentPage.value; if (!item || !page || !canEditPhotoRegion(imageStates[page.id])) return; queue(id, { regions: [...item.regions, { role: 'material', pageId: page.id, rect: { x: 0, y: 0, width: page.width, height: page.height } }] }) }
async function recognizeCandidate(candidate: CandidateView, captureEpoch?: number) {
  const batchId = batch.value!.id
  const current = () => !disposed && captureIdentityCurrent() && batch.value?.id === batchId && (captureEpoch === undefined || captureEpoch === captureRunEpoch)
  recognizingCandidateId.value = candidate.id
  try {
    const result = await photoStudyApi.recognize(candidate, mobileQuestionView.value)
    if (!current()) throw new Error('页面或登录身份已变化，已停止同步识别结果。')
    recognizedCandidate.value = result
    activity.value = '正在同步识别结果…'
    try { const view = await photoStudyApi.batch(batchId); if (!current()) throw new Error('页面或登录身份已变化，已停止同步识别结果。'); setBatch(view); recognizedCandidate.value = null }
    catch (cause) { if (current()) { recognitionSyncPending.value = true; stage.value = 'review' }; throw cause }
    return result
  } finally { if (captureEpoch === undefined || captureEpoch === captureRunEpoch) recognizingCandidateId.value = null }
}
async function retryReadRecognition() {
  if (!batch.value || !recognitionSyncPending.value || activeOperation.value) return
  busy.value = true; activity.value = '正在同步识别结果…'
  try {
    setBatch(await photoStudyApi.batch(batch.value.id))
    recognitionSyncPending.value = false; recognizedCandidate.value = null; error.value = ''; stage.value = 'review'
  } catch (cause) { error.value = photoError(cause) }
  finally { busy.value = false; activity.value = '' }
}
async function recognize(id: string) { if (pendingTranscribeRecovery.value || !await waitForViewSave()) return; const item = batch.value?.candidates.find(candidate => candidate.id === id); if (!item || busy.value || pending.length || saveError.value) return; busy.value = true; activity.value = '正在识别题目…'; error.value = ''; try { const result = await recognizeCandidate(item); if (result.status === 'failed') error.value = result.error || '识别不完整，请调整题框后重试。' } catch (cause) { error.value = photoError(cause); if (!recognitionSyncPending.value) await checkLatest() } finally { busy.value = false; activity.value = '' } }
async function setDesktopRecordTarget(id: number) {
  if (desktopRecordTargetSaving.value || desktopRecordTargetBlocked()) return
  desktopRecordTargetSaving.value = true
  try { await setTarget(id) }
  finally { desktopRecordTargetSaving.value = false }
}
function desktopRecordTargetBlocked() {
  return !desktopRecordFlow.value || recordReadPending.value || recordingCandidate.value || scopeBusy.value || serverAgentRunning.value || !!activeTranscribe.value || pendingTranscribeRecovery.value
}
async function setTarget(id: number | null) { if (!await waitForViewSave()) return; if (!batch.value || busy.value || pending.length || saveError.value || collectedCount.value || (desktopRecordTargetSaving.value && desktopRecordTargetBlocked())) return; busy.value = true; try { const view = await photoStudyApi.target(batch.value, id); setBatch(view); await updateRoute(view) } catch (cause) { error.value = photoError(cause) } finally { busy.value = false } }
async function createNotebook(name: string) { if (!await waitForViewSave()) return; if (busy.value || pending.length || saveError.value || collectedCount.value) return; busy.value = true; try { const book = await photoStudyApi.createNotebook(name); notebooks.value = [...notebooks.value, book]; if (batch.value) { const view = await photoStudyApi.target(batch.value, book.id); setBatch(view); await updateRoute(view) } } catch (cause) { error.value = photoError(cause) } finally { busy.value = false } }
// A final collection click is the human check. Unknown verify outcomes keep their
// original request identity, so a retry cannot accidentally create a second check.
const collectionChecks = new Map<string, { candidate: CandidateView; batchRevision: number; verification: PhotoVerification; requestId: string }>()
const wholeSubmitKeys = new Map<string, { revision: number; batchRevision: number; key: string }>()
async function collectWholePage(ids: string[]) {
  if (!await waitForViewSave() || collectionExitAction.value) return
  if (!batch.value || busy.value || collectionExitAction.value || hasLocalChanges() || collectionReceipt.value?.pendingRead) return
  const batchId = batch.value.id
  await persistViewState()
  if (!await waitForViewSave(batchId)) return
  if (disposed || !captureIdentityCurrent() || batch.value?.id !== batchId || busy.value || collectionExitAction.value || hasLocalChanges() || recognitionSyncPending.value || latest.value) return
  const current = () => !disposed && captureIdentityCurrent() && batch.value?.id === batchId
  const keepReceipt = (result: CollectionResult & { savedQuestionId?: string }) => {
    const previous = collectionReceipt.value?.batchId === batchId ? collectionReceipt.value : null
    collectionReceipt.value = { batchId, results: [...(previous?.results.filter(item => item.candidateId !== result.candidateId) || []), result], candidateIds: [...new Set([...(previous?.candidateIds || []), result.candidateId])], pendingRead: true }
  }
  collectionProblems.value = []; collectionAttempted.value = true
  const problems = ids.flatMap(id => {
    const item = batch.value!.candidates.find(candidate => candidate.id === id)
    if (!item) return [{ id, fields: ['题目'] }]
    if (item.source?.kind !== 'whole_page') return !needsEditedRecheck(item) && !collectionVerification(item) ? [{ id, fields: ['完整题面'] }] : []
    const card = item.card, review = item.review, fields: string[] = []
    if (!card?.title?.trim()) fields.push('题干')
    if (!card?.type) fields.push('题型')
    if (card && ['single_choice', 'multiple_choice'].includes(card.type) && (card.options.length < 2 || !validPhotoChoiceOptions(card.options))) fields.push('选项')
    if (!card?.userAnswer?.trim()) fields.push('原作答')
    if (!review?.current.correctAnswer.trim()) fields.push('参考答案')
    else if (card && !validPhotoChoiceAnswer(card, review.current.correctAnswer)) fields.push('与选项不匹配的参考答案')
    if (!review?.current.analysis.trim()) fields.push('解题说明')
    if (card && !decodePhotoReviewCard(card) && !fields.length) fields.push('题目信息')
    return fields.length ? [{ id, fields }] : []
  })
  if (problems.length) {
    selectCandidate(problems[0].id)
    error.value = problems.map(problem => `第 ${batch.value!.candidates.findIndex(item => item.id === problem.id) + 1} 题信息不完整：${problem.fields.join('、')}`).join('；') + '。请修改后再收录。'
    collectionProblems.value = problems.map(problem => ({ id: problem.id, message: `信息不完整：${problem.fields.join('、')}。请修改后再收录。` }))
    collectionReviewOpen.value = false
  }
  const blockedIds = new Set(problems.map(problem => problem.id))
  const eligibleIds = ids.filter(id => !blockedIds.has(id))
  if (!eligibleIds.length) return
  collectionReviewOpen.value = true
  const selectRemaining = () => { const next = batch.value?.candidates.find(item => ids.includes(item.id) && item.status !== 'collected'); if (next) selectCandidate(next.id, false) }
  busy.value = true; error.value = ''; activity.value = '正在收录所选题目…'
  let attemptingId: string | null = null
  try {
    for (const id of eligibleIds) {
      attemptingId = id
      let candidate = batch.value!.candidates.find(item => item.id === id)!
      if (candidate.status === 'collected') continue
      if (candidate.source?.kind !== 'whole_page' || candidate.review!.current.verdict === 'wrong') {
        if (candidate.source?.kind !== 'whole_page') {
          await recheckEdited(candidate)
          if (!current()) return
          candidate = batch.value!.candidates.find(item => item.id === id)!
          if (!candidate.verification?.complete || !candidate.verification.structureConfirmed || candidate.verification.missing.length) {
            const verification = sourceVerification(candidate)
            if (!verification) throw new Error('题目信息仍不完整，请修改或补拍。')
            const view = await photoStudyApi.verify(batch.value!, candidate, verification, crypto.randomUUID())
            if (!current()) return
            setBatch(view)
            candidate = batch.value!.candidates.find(item => item.id === id)!
          }
        } else if (candidate.review!.decision !== 'collect') {
          const command = { expectedRevision: candidate.revision, expectedBatchRevision: batch.value!.revision, requestId: crypto.randomUUID(), card: candidate.card!, assessment: candidate.review!.current, decision: 'collect' as const }
          const view = await photoStudyApi.review(id, command)
          if (!current()) return
          setBatch(view)
          candidate = batch.value!.candidates.find(item => item.id === id)!
        }
        const intent = photoCollectionIntent(batch.value!, [id], null)!
        const results = await photoStudyApi.collect(intent)
        if (!current()) return
        if (!results[0]?.wrongQuestionId || results[0].error) throw new Error(results[0]?.error || '收录未完成，请重试')
        keepReceipt(results[0])
      } else {
        const previous = wholeSubmitKeys.get(id)
        const intent = previous?.revision === candidate.revision && previous.batchRevision === batch.value!.revision ? previous : { revision: candidate.revision, batchRevision: batch.value!.revision, key: crypto.randomUUID() }
        wholeSubmitKeys.set(id, intent)
        const result = await photoStudyApi.saveFavorite(candidate, batch.value!, intent.key)
        if (!current()) return
        if (!result.savedQuestionId || result.candidateId !== id) throw new Error('收藏结果暂未确认，请重试读取后再处理。')
        keepReceipt({ candidateId: id, wrongQuestionId: null, savedQuestionId: result.savedQuestionId, error: null })
        wholeSubmitKeys.delete(id)
      }
      const view = await photoStudyApi.batch(batchId)
      if (!current() || !batch.value) return
      setBatch(view)
      if (collectionReceipt.value?.batchId === batchId) collectionReceipt.value.pendingRead = false
    }
    collectionReviewOpen.value = false
    if (!remainingCollectionCandidates.value.length && !unprocessedCollectionPages.value.length && batch.value!.status !== 'completed') setBatch(await photoStudyApi.completeSelection(batch.value!.id, batch.value!.revision, crypto.randomUUID()))
  } catch (cause) {
    if (!current()) return
    error.value = photoError(cause)
    try {
      const view = await photoStudyApi.batch(batchId)
      if (!current() || !batch.value) return
      setBatch(view)
      if (collectionReceipt.value?.batchId === batchId) collectionReceipt.value.pendingRead = false
      if (!eligibleIds.every(id => batch.value!.candidates.some(item => item.id === id && item.status === 'collected'))) { const failed = batch.value.candidates.find(item => item.id === attemptingId && item.status !== 'collected'); if (failed) collectionProblems.value = [...collectionProblems.value.filter(item => item.id !== failed.id), { id: failed.id, message: '：' + error.value, duplicate: error.value.includes('已有相同题目') }]; collectionReviewOpen.value = false; selectRemaining(); return }
      collectionReviewOpen.value = false
      if (!remainingCollectionCandidates.value.length && !unprocessedCollectionPages.value.length && batch.value.status !== 'completed') setBatch(await photoStudyApi.completeSelection(batch.value.id, batch.value.revision, crypto.randomUUID()))
      error.value = ''
    } catch { if (!current()) return; if (collectionReceipt.value?.batchId === batchId) collectionReceipt.value.pendingRead = true; if (attemptingId && !collectionSavedIds.value.has(attemptingId)) collectionProblems.value = [...collectionProblems.value.filter(item => item.id !== attemptingId), { id: attemptingId, message: '收录结果暂未确认，请重试读取后再处理。', unknown: true }]; collectionReviewOpen.value = false; selectRemaining(); return /* Preserve confirmed receipts until an explicit read retry. */ }
  } finally { if (current()) { busy.value = false; activity.value = '' } }
  if (batch.value?.status === 'completed') await goNotebook()
}
async function collect(ids: string[]) {
  if (pendingTranscribeRecovery.value || !await waitForViewSave() || collectionExitAction.value) return
  if (batch.value?.candidates.some(item => item.source?.kind === 'whole_page')) { await collectWholePage(ids); return }
  if (!batch.value || collectionReceipt.value?.pendingRead) return
  const batchId = batch.value.id
  await persistViewState()
  if (!await waitForViewSave(batchId)) return
  if (disposed || !captureIdentityCurrent() || batch.value?.id !== batchId || !ids.length || busy.value || collectionExitAction.value || hasLocalChanges() || recognitionSyncPending.value || latest.value) return
  if (!manualSingle.value || (batch.value.contractVersion || 1) >= 2) {
    const selected = ids.map(id => batch.value!.candidates.find(item => item.id === id))
    if (selected.some(item => !item || !item.selected || (!needsEditedRecheck(item) && !collectionVerification(item)))) return
    busy.value = true; error.value = ''; activity.value = '正在确认题目…'
    let verifyingId: string | null = null
    try {
      // Validate all selected edits before confirming any of them.
      for (const id of ids) await recheckEdited(batch.value!.candidates.find(item => item.id === id)!)
      for (const id of ids) {
        const candidate = batch.value!.candidates.find(item => item.id === id)!
        if (candidate.source?.kind === 'whole_page') { if (candidate.review?.decision !== 'collect') throw new Error('请先确认本题判定，再提交收录。'); continue }
        if (candidate.verification?.complete && candidate.verification.structureConfirmed && !candidate.verification.missing.length) { collectionChecks.delete(id); continue }
        const verification = sourceVerification(candidate)
        if (!verification) throw new Error('题目信息仍不完整，请修改或补拍。')
        const previous = collectionChecks.get(id)
        const intent = previous?.candidate.revision === candidate.revision ? previous : { candidate, batchRevision: batch.value!.revision, verification, requestId: crypto.randomUUID() }
        collectionChecks.set(id, intent)
        verifyingId = id
        setBatch(await photoStudyApi.verify({ ...batch.value!, revision: intent.batchRevision }, intent.candidate, intent.verification, intent.requestId))
        collectionChecks.delete(id)
        verifyingId = null
      }
    } catch (cause) {
      error.value = photoError(cause)
      if (verifyingId && /更新|重新加载/.test(error.value)) { collectionChecks.delete(verifyingId); await checkLatest() }
      return
    }
    finally { busy.value = false; activity.value = '' }
  }
  const intent = collectionIntent = photoCollectionIntent(batch.value, ids, collectionIntent)
  if (!intent) return
  busy.value = true; activity.value = '正在逐题收录…'; error.value = ''; let completed = false
  try {
    const results = await photoStudyApi.collect(intent)
    if (mode.value === 'collect') { collectionReceipt.value = { batchId: intent.batchId, results, candidateIds: intent.candidates.map(item => item.id), pendingRead: true }; collectionReviewOpen.value = false }
    const saved = results.filter(item => item.wrongQuestionId && !item.error).length
    const failures = results.filter(item => item.error)
    collectionMessage.value = `已收录 ${saved} 道，失败 ${failures.length} 道。`
    if (failures.length) {
      error.value = failures.map(item => item.error).join('；')
      if (failures.some(item => /更新|重新加载/.test(item.error || ''))) collectionIntent = null
    }
    setBatch(await photoStudyApi.batch(intent.batchId))
    if (collectionReceipt.value?.batchId === intent.batchId) collectionReceipt.value.pendingRead = false
    if (!failures.length && results.length === intent.candidates.length) collectionIntent = null
    completed = intent.candidates.every(item => results.some(result => result.candidateId === item.id && !!result.wrongQuestionId && !result.error))
  } catch (cause) {
    error.value = photoError(cause)
    if (collectionReceipt.value?.batchId === intent.batchId && collectionReceipt.value.pendingRead) {
      // A received collection receipt survives a failed follow-up read. Only the
      // explicit read retry may sync it; collection must not be submitted again.
    } else if (/更新|重新加载/.test(error.value)) { collectionIntent = null; await checkLatest() }
    else if (!hasLocalChanges()) {
      try {
        const view = await photoStudyApi.batch(intent.batchId); setBatch(view)
        const results = intent.candidates.map(item => view.candidates.find(candidate => candidate.id === item.id)).filter((item): item is CandidateView => !!item).map(item => ({ candidateId: item.id, wrongQuestionId: item.status === 'collected' ? item.wrongQuestionId : null, error: item.status === 'collected' ? null : item.error }))
        if (mode.value === 'collect' && results.some(item => item.wrongQuestionId && !item.error)) { collectionReceipt.value = { batchId: intent.batchId, results, candidateIds: intent.candidates.map(item => item.id), pendingRead: false }; collectionReviewOpen.value = false }
        if (intent.candidates.every(item => view.candidates.find(candidate => candidate.id === item.id)?.status === 'collected' && view.candidates.find(candidate => candidate.id === item.id)?.wrongQuestionId)) { collectionIntent = null; completed = true }
      } catch { /* Keep the original request identity for retry. */ }
    }
  } finally { busy.value = false; activity.value = '' }
  if (completed && !mobileQuestionView.value && (!compactCollection.value || !remainingCollectionCandidates.value.length && !unprocessedCollectionPages.value.length)) await goNotebook()
}
async function goNotebook(viewConfirmedResults: unknown = false) {
  if (disposed || !captureIdentityCurrent()) return
  const receipt = collectionReceipt.value
  const ids = [...new Set([...(batch.value?.candidates.filter(item => item.status === 'collected' && item.wrongQuestionId).map(item => item.wrongQuestionId!) || []), ...(receipt && receipt.batchId === batch.value?.id ? receipt.results.filter(item => item.wrongQuestionId && !item.error).map(item => item.wrongQuestionId!) : [])])]
  const hasSavedQuestion = [...desktopRecords.values()].some(intent => intent.state === 'saved') || batch.value?.candidates.some(item => item.savedQuestionId) || receipt && receipt.batchId === batch.value?.id && receipt.results.some(item => item.savedQuestionId && !item.error)
  const target = { path: '/student/wrong-book', query: { book: 'list', status: hasSavedQuestion ? (ids.length ? 'all' : 'saved') : 'pending', collected: ids.length ? ids.join(',') : undefined, notebook: batch.value?.targetNotebookId ? String(batch.value.targetNotebookId) : undefined } }
  if (viewConfirmedResults === true && receipt && receipt.batchId === batch.value?.id && receipt.pendingRead && collectionSavedCount.value && !busy.value && !saving.value && !saveError.value && !hasLocalChanges()) {
    // Viewing a confirmed record does not promise that the current position saved.
    const path = router.resolve(target).fullPath
    internalRoutePath = path
    try { await router.push(target) } finally { if (internalRoutePath === path) internalRoutePath = null }
  } else await router.push(target)
}
async function pauseCollection() {
  if (!batch.value || busy.value || collectionExitAction.value || saving.value) return
  if (!compactCollection.value || batch.value.status !== 'draft') { await goNotebook(); return }
  if (hasLocalChanges()) { collectionExitError.value = '请先保存或取消当前题的修改；保存失败时请先重试，暂存退出不会放弃这些内容。'; return }
  if (pendingTranscribeRecovery.value) {
    const originalBatch = batch.value.id, originalPage = pageId.value, originalCandidate = candidateId.value
    await cancelTranscribe()
    if (disposed || !captureIdentityCurrent() || batch.value?.id !== originalBatch) return
    if (pendingTranscribeRecovery.value) { collectionExitError.value = '识别状态尚未确认，请先停止识别后再退出。'; return }
    if (originalPage && batch.value.pages.some(page => page.id === originalPage)) { pageId.value = originalPage; candidateId.value = originalCandidate }
  }
  const id = batch.value.id, generation = ++collectionExitGeneration
  const current = () => !disposed && captureIdentityCurrent() && batch.value?.id === id && collectionExitGeneration === generation
  collectionExitAction.value = 'pause'; collectionExitError.value = ''
  try {
    await nextTick()
    if (!current()) return
    viewPending.value = viewPending.value || !sameViewState(currentViewState(), batch.value?.viewState)
    await persistViewState()
    if (!current() || !await waitForViewSave()) return
    if (viewPending.value && !hasLocalChanges()) {
      const view = await photoStudyApi.batch(id)
      if (!current()) return
      patchQueue.reconcile(view)
      viewPending.value = !sameViewState(currentViewState(), view.viewState)
      if (!viewPending.value && error.value.startsWith('查看位置未保存')) error.value = ''
    }
    if (!current() || busy.value || hasLocalChanges() || viewPending.value || saveError.value) { if (current()) collectionExitError.value = '暂存尚未完成，请检查保存提示后重试。'; return }
    await goNotebook()
  } catch (cause) { if (current()) collectionExitError.value = '暂存退出未完成：' + photoError(cause) }
  finally { if (collectionExitGeneration === generation) collectionExitAction.value = null }
}
function requestEndCollection() {
  if (!batch.value || batch.value.status !== 'draft' || busy.value || saving.value || collectionExitAction.value) return
  endCollectionVisible.value = true; collectionExitError.value = ''; error.value = ''
}
async function endCollection() {
  if (!endCollectionVisible.value || !batch.value || batch.value.status !== 'draft' || busy.value || saving.value || collectionExitAction.value) return
  const id = batch.value.id, generation = ++collectionExitGeneration
  const current = () => !disposed && captureIdentityCurrent() && batch.value?.id === id && collectionExitGeneration === generation
  collectionExitAction.value = 'end'; error.value = ''; let completed = false
  try {
    if (!await waitForViewSave() || !current()) return
    busy.value = true; activity.value = '正在结束本次收录…'
    const fresh = await photoStudyApi.batch(id)
    if (!current()) return
    patchQueue.load(fresh); cardDirty.value = false; reviewKey.value++
    if (fresh.status === 'completed') completed = true
    else {
      if (!endCollectionIntent || endCollectionIntent.batchId !== id || endCollectionIntent.revision !== fresh.revision) endCollectionIntent = { batchId: id, revision: fresh.revision, requestId: crypto.randomUUID() }
      const intent = endCollectionIntent
      const view = await photoStudyApi.completeSelection(id, intent.revision, intent.requestId, true)
      if (!current()) return
      setBatch(view); completed = view.status === 'completed'
    }
  } catch (cause) {
    if (!current()) return
    error.value = '结束未确认：' + photoError(cause)
    try { const view = await photoStudyApi.batch(id); if (!current()) return; setBatch(view); completed = view.status === 'completed' } catch { /* Keep the stable command and current page until completion is confirmed. */ }
  } finally {
    if (collectionExitGeneration === generation) { busy.value = false; activity.value = ''; collectionExitAction.value = null }
  }
  if (completed && current()) { endCollectionIntent = null; endCollectionVisible.value = false; collectionProblems.value = []; error.value = ''; if (viewTimer) clearTimeout(viewTimer); viewTimer = null; viewPending.value = false; await goNotebook() }
}
async function completeModeSwitch(value: PhotoMode) {
  if (!await waitForViewSave()) return
  if (busy.value || hasLocalChanges()) return
  busy.value = true; error.value = ''
  try {
    if (batch.value) { const selectedPageId = pageId.value; const view = await photoStudyApi.intention(batch.value, value); mode.value = view.mode; setBatch(view); if (selectedPageId) selectPage(selectedPageId); await updateRoute(view) }
    else {
      mode.value = value
      const query = { ...route.query, mode: value, ...(!mobile.value && value === 'collect' ? { flow: 'incremental' } : {}) }
      await replaceInternalRoute({ path: route.path, query })
    }
  } catch (cause) { error.value = photoError(cause) }
  finally { busy.value = false }
}
function askLeave(target: typeof leaveTarget.value) { returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null; leaveTarget.value = target }
function onLeaveKeydown(event: KeyboardEvent) { if (event.key === 'Escape') { event.preventDefault(); leaveTarget.value = null; return }; if (event.key !== 'Tab') return; const buttons = [...(leaveDialog.value?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') || [])]; if (!buttons.length) return; const first = buttons[0], last = buttons.at(-1)!; if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() } else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() } }
function close() { if (recognitionSyncPending.value && !activeOperation.value && !hasLocalChanges()) { void router.push(returnTo.value); return }; if (activeOperation.value || saving.value || serverAgentRunning.value) { askLeave({ kind: 'close' }); return }; if (compactCollection.value && stage.value === 'review' && batch.value?.status === 'draft') { void pauseCollection(); return }; if (hasLocalChanges()) { askLeave({ kind: 'close' }); return }; void router.push(returnTo.value) }
function discardAndLeave() { if (!leaveTarget.value || patchQueue.saving || activeOperation.value || serverAgentRunning.value) return; const target = leaveTarget.value; if (target.kind === 'mode') { if (busy.value || hasLocalChanges()) return; leaveTarget.value = null; if (target.mode) void completeModeSwitch(target.mode); return }; leaveTarget.value = null; if (viewTimer) clearTimeout(viewTimer); viewPending.value = false; closeSingleCrop(); patchQueue.discard(); cardDirty.value = false; collectionIntent = null; void router.push(target.kind === 'route' ? target.path! : returnTo.value) }
async function resumeSavedMap() {
  if (!manualSingle.value || !currentCandidate.value) return
  if (currentCandidate.value.status === 'ready') { stage.value = 'review'; return }
  if (currentCandidate.value.status !== 'collected') return
  if (mode.value === 'collect') { await goNotebook(); return }
  busy.value = true
  try { await openCropCoach(currentCandidate.value) }
  catch (cause) { error.value = photoError(cause) }
  finally { busy.value = false; activity.value = '' }
}
async function resumeDraft(view: BatchView) {
  if (busy.value || disposed || !captureIdentityCurrent()) return
  busy.value = true
  setBatch(view)
  await restoreCaptureUploads(view)
  if (disposed || batch.value?.id !== view.id || !captureIdentityCurrent()) return
  await updateRoute(view)
  if (disposed || batch.value?.id !== view.id || !captureIdentityCurrent()) return
  await resumeSavedMap()
}
function startNew() { stage.value = 'capture' }
async function loadMoreDrafts() { if (nextDraftOffset.value === null || loadingDrafts.value) return; loadingDrafts.value = true; try { const result = await photoStudyApi.drafts(nextDraftOffset.value); drafts.value.push(...result.items); nextDraftOffset.value = result.nextOffset } catch (cause) { error.value = photoError(cause) } finally { loadingDrafts.value = false } }
async function refreshDrafts() { const result = await photoStudyApi.drafts(0); drafts.value = result.items; nextDraftOffset.value = result.nextOffset; if (result.items.length) stage.value = 'draft-choice' }
function beforeUnload(event: BeforeUnloadEvent) { if (busy.value || hasLocalChanges() || viewPending.value) { event.preventDefault(); event.returnValue = '' } }
onBeforeRouteLeave(async to => { if (pendingTranscribeRecovery.value && internalRoutePath !== to.fullPath && !serverAgentRunning.value && !activeOperation.value) { const id = batch.value?.id, savedPage = pageId.value, savedCandidate = candidateId.value; await cancelTranscribe(true); if (disposed || batch.value?.id !== id || pendingTranscribeRecovery.value) { error.value = '识别状态尚未确认，请先停止识别后再离开。'; return false }; if (savedPage && batch.value?.pages.some(page => page.id === savedPage)) { pageId.value = savedPage; candidateId.value = savedCandidate; viewPending.value = true } }; if (internalRoutePath === to.fullPath || (recognitionSyncPending.value && !activeOperation.value && !hasLocalChanges())) { referenceRouteChanging.value = true; return }; await persistViewState(); if (!busy.value && !hasLocalChanges() && !viewPending.value) { referenceRouteChanging.value = true; return }; askLeave({ kind: 'route', path: to.fullPath }); return false })
onBeforeRouteUpdate(async to => {
  const next = { batch: typeof to.query.batch === 'string' ? to.query.batch : null, mode: validMode(to.query.mode, to.query) }
  const decision = photoRouteDecision({ batch: typeof route.query.batch === 'string' ? route.query.batch : null, mode: mode.value }, next, hasLocalChanges(), activeOperation.value, internalRoutePath === to.fullPath)
  if (decision === 'internal' || decision === 'same') return
  if (pendingTranscribeRecovery.value || cancellingTranscribe.value) { error.value = '请先停止识别再切换草稿。'; return false }
  if (decision === 'block') { askLeave({ kind: 'route', path: to.fullPath }); return false }
  referenceRouteChanging.value = true
  try {
    if (next.batch) { const view = await photoStudyApi.batch(next.batch); recognizedCandidate.value = null; recognitionSyncPending.value = false; patchQueue.discard(); cardDirty.value = false; collectionIntent = null; reviewKey.value++; mode.value = view.mode; setBatch(view); await restoreCaptureUploads(view) }
    else { const result = next.mode === 'collect' && manualSingle.value ? await photoStudyApi.drafts(0) : null; uploadIntent?.dispose(); uploadIntent = undefined; uploadIntentBatch = undefined; failedUploads.value = []; uploadRecoveryBlocked.value = false; recognizedCandidate.value = null; recognitionSyncPending.value = false; patchQueue.discard(); cardDirty.value = false; collectionIntent = null; reviewKey.value++; mode.value = next.mode; pageId.value = null; candidateId.value = null; stage.value = result?.items.length ? 'draft-choice' : 'capture'; if (result) { drafts.value = result.items; nextDraftOffset.value = result.nextOffset } }
  } catch (cause) { error.value = photoError(cause); return false }
  finally { referenceRouteChanging.value = false }
})
async function loadRequestedBatch() {
  const id = typeof route.query.batch === 'string' ? route.query.batch : null
  if (!id) return
  initializing.value = true; error.value = ''
  try {
    const view = await photoStudyApi.batch(id)
    mode.value = view.mode; setBatch(view); batchLoadFailed.value = false
    if ((view.collectionStyle === 'manual_single' ? view.collectionStyle : undefined) !== route.query.collectionStyle) await updateRoute(view)
    await resumeSavedMap()
    await restoreCaptureUploads(view)
    if (!manualSingle.value) void loadNotebooks()
  } catch (cause) { batchLoadFailed.value = !batch.value; error.value = photoError(cause) }
  finally { initializing.value = false }
}
async function startNewAfterLoadFailure() {
  const query = { ...route.query }; delete query.batch; delete query.candidate
  await replaceInternalRoute({ path: route.path, query })
  batchLoadFailed.value = false; error.value = ''; stage.value = 'capture'
}
onMounted(async () => {
  mobileQuery.addEventListener('change', updateMobile); window.addEventListener('beforeunload', beforeUnload)
  scrollContainer = workspaceElement.value?.closest<HTMLElement>('.content-body') || null
  ;(scrollContainer || window).addEventListener('scroll', recordScroll, { passive: true })
  if (typeof route.query.batch === 'string') await loadRequestedBatch()
  else { try { if (mode.value === 'collect' && manualSingle.value) await refreshDrafts() } catch (cause) { error.value = photoError(cause) } finally { initializing.value = false } if (!manualSingle.value) void loadNotebooks() }
})
onUnmounted(() => { if (scopeTimer) clearTimeout(scopeTimer); scopeGeneration++; if (singleDraft.value) URL.revokeObjectURL(singleDraft.value.url); disposed = true; transcribeGeneration++; if (agentTimer) clearTimeout(agentTimer); uploadIntent?.dispose(); pauseReferenceRefresh(); stopReferenceNavigation(); if (viewTimer) clearTimeout(viewTimer); (scrollContainer || window).removeEventListener('scroll', recordScroll); patchQueue.discard(); mobileQuery.removeEventListener('change', updateMobile); window.removeEventListener('beforeunload', beforeUnload); Object.values(imageUrls).forEach(url => URL.revokeObjectURL(url)) })
watch(() => route.query.batch, () => { collectionMessage.value = '' })
watch([() => route.query.batch, mode], () => { uploadSelectionError.value = '' })
watch(() => [pending.length, currentCandidate.value?.selected, collectedCount.value], () => { if (manualSingle.value && (stage.value === 'crop' || stage.value === 'review') && !pending.length && !saveError.value && collectedCount.value && !batch.value?.candidates.some(item => item.selected && item.status !== 'collected')) stage.value = 'collected' })
watch(leaveTarget, async target => { await nextTick(); if (target) leaveDialog.value?.querySelector<HTMLButtonElement>('button')?.focus(); else if (returnFocus?.isConnected) returnFocus.focus() })
</script>
<style scoped>
/* 拍题页使用外层工作区滚动；学习会话仍保留自己的对话滚动。 */
.capture-intent{display:flex;gap:4px;width:max-content;max-width:100%;padding:4px;border-radius:14px;background:var(--color-bg-secondary);justify-self:center}.capture-intent button{min-height:44px;padding:8px 20px;border:0;border-radius:10px;background:transparent;color:var(--color-text-secondary);font:inherit;cursor:pointer}.capture-intent button[aria-pressed=true]{background:var(--color-bg-card);color:var(--color-secondary-dark);font-weight:700;box-shadow:0 1px 4px #0001}
.capture-pages.inline-workspace{max-width:1000px;grid-template-columns:minmax(0,1fr);align-items:start;gap:16px}.inline-workspace.has-study{max-width:none;grid-template-columns:minmax(0,.9fr) minmax(0,1.1fr)}.inline-workspace>.capture-toolbar{grid-column:1/-1}.inline-study{min-width:0}.has-solve-nav :deep(.candidate-top),.has-solve-nav :deep(.candidate-card:not(.active)){display:none}.solve-question-nav{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px}.inline-workspace .solve-question-nav button{box-sizing:border-box;width:36px;height:36px;min-height:36px;padding:0;border-radius:50%}.solve-question-nav button[aria-pressed=true]{background:var(--color-bg-secondary);color:var(--color-secondary-dark);font-weight:700}.inline-workspace>.original-panel{position:relative}.capture-wait{position:absolute;top:16px;right:16px;display:grid;place-items:center;width:40px;height:40px;border-radius:50%;background:var(--color-bg-card);box-shadow:var(--shadow-sm);pointer-events:none}.capture-wait::before{content:'';width:18px;height:18px;border:2px solid var(--color-border);border-top-color:var(--color-primary);border-radius:50%;animation:photo-wait 1s linear infinite}.capture-wait>span{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap}.capture-retry{display:flex;justify-content:center;margin-top:8px}.inline-workspace :deep(.simple-picker .region-stage){height:clamp(300px,65svh,650px)}
@keyframes photo-wait{to{transform:rotate(360deg)}}
.is-mobile-solve .leave-choice{position:fixed;z-index:21;inset:auto 12px max(12px,env(safe-area-inset-bottom));box-shadow:0 2px 24px #0005}
@media(prefers-reduced-motion:reduce){.capture-wait::before{animation:none}}
@media(max-width:768px){.capture-pages.inline-workspace,.inline-workspace.has-study{grid-template-columns:minmax(0,1fr);gap:12px}.inline-workspace :deep(.simple-picker .region-stage){height:clamp(240px,62svh,560px)}.inline-workspace.has-study :deep(.simple-picker .region-stage){height:clamp(180px,35svh,300px)}.capture-intent button{padding:8px 18px}}

:global(.photo-capture.focus-mode .content-body){overflow-y:auto}
.capture-thumbnails{display:flex;justify-content:center;gap:10px;flex-wrap:wrap}.capture-pages{max-width:760px;width:100%;margin:0 auto}.capture-next{justify-content:center}.is-capture .desktop-upload{max-width:760px;width:100%;margin:24px auto 0;box-sizing:border-box;min-height:300px;grid-template-columns:minmax(0,1fr);place-items:center;padding:32px}.is-capture .upload-target{display:grid;justify-items:center;text-align:center;gap:16px}.is-capture .upload-target strong{font-size:22px}.is-capture .upload-target p{font-size:14px;line-height:1.7;margin:0}.is-capture .upload-icon{width:48px;height:48px;color:var(--color-secondary-dark)}
.photo-study{overflow-anchor:none;min-width:0;max-width:1440px;margin:0 auto;display:grid;gap:16px;padding:20px 20px calc(32px + env(safe-area-inset-bottom));color:var(--color-text-primary)}.photo-header{display:flex;align-items:center;gap:16px}.photo-header h1{font-size:24px;margin:0;flex:1;color:var(--color-brand-ink)}.photo-header button,.desktop-upload button,.page-switch button,.zoom-actions button,.draft-choice button,.notice button{min-height:44px;padding:8px 14px;border:1px solid var(--color-control-border);border-radius:10px;background:var(--color-bg-card);color:var(--color-text-primary);font:inherit;cursor:pointer}.desktop-upload{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:16px;padding:16px;border:1px dashed var(--color-control-border);border-radius:16px;background:var(--color-bg-card)}.upload-target p{margin:4px 0 12px;color:var(--color-text-secondary)}.page-switch button[aria-pressed=true]{background:var(--color-primary-bg);border-color:var(--color-primary);font-weight:700}.photo-workspace{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(300px,.8fr);align-items:start;gap:20px}.original-panel{min-width:0}.page-switch,.zoom-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px}.zoom-window{max-height:55vh;overflow:auto;border:1px solid var(--color-border);border-radius:10px}.zoom-window img{display:block;max-width:none}.notice,.draft-choice{padding:16px;border:1px solid var(--color-border);border-radius:12px;background:var(--color-bg-card)}.notice.error{border-color:var(--el-color-danger);color:var(--el-color-danger)}.leave-choice{position:fixed;inset:0;z-index:1100;display:flex;flex-wrap:wrap;align-content:center;justify-content:center;gap:12px;border-radius:0;text-align:center}.leave-choice p{flex-basis:100%;margin:0}.draft-choice div{display:flex;flex-wrap:wrap;gap:10px}button:focus-visible{outline:3px solid var(--color-focus-ring);outline-offset:2px}button:disabled{opacity:.5;cursor:not-allowed}
.capture-next{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.capture-next button{min-width:110px}.capture-next .capture-recognize{background:var(--gradient-sun);border-color:var(--color-primary);font-weight:700}.capture-pages{display:grid;gap:12px}.capture-thumbnails img{width:72px;height:72px;object-fit:cover}.capture-pages button,.image-preview button{min-height:44px;padding:8px 14px;border:1px solid var(--color-control-border);border-radius:10px;background:var(--color-bg-card);font:inherit;color:var(--color-text-primary)}.image-preview{position:fixed;inset:0;z-index:1200;background:#000e;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:16px}.image-preview img{max-width:100%;max-height:70vh;object-fit:contain}
.capture-toolbar{display:flex;align-items:center;justify-content:flex-end;gap:12px;min-width:0}.capture-toolbar>button{flex-shrink:0}.capture-toolbar .capture-thumbnails{justify-content:flex-start;flex:1;flex-wrap:nowrap;overflow-x:auto;min-width:0}.capture-thumbnails button{display:flex;align-items:center;gap:6px;padding:6px;flex-shrink:0}.capture-thumbnails img{width:48px;height:48px;border-radius:4px}.capture-thumbnails button[aria-pressed=true]{border-color:var(--color-secondary-dark);background:var(--color-secondary-bg)}.capture-hint,.capture-progress{margin:0;font-size:14px;line-height:1.6;color:var(--color-text-secondary)}.capture-hint{text-align:center}.capture-next{position:sticky;bottom:0;padding:8px 0 calc(8px + env(safe-area-inset-bottom));background:var(--color-bg-page,var(--color-bg-card));z-index:2}.capture-pages:not(.inline-workspace) :deep(.simple-picker .region-stage){height:clamp(180px,42svh,460px)}.capture-pages :deep(.region-stage){background:var(--color-bg-secondary);border:1px solid var(--color-border)}
.manual-crop{display:grid;gap:16px;min-width:0;max-width:900px}.crop-preview{display:grid;gap:10px;min-width:0;padding:16px;border:1px solid var(--color-border);border-radius:12px;background:var(--color-bg-card)}.crop-preview-frame{position:relative;overflow:hidden;background:var(--color-bg-secondary)}.crop-preview-frame img{position:absolute;max-width:none;object-fit:fill}.manual-primary{min-height:44px;padding:10px 18px;border:0;border-radius:var(--radius-button);background:var(--gradient-sun);color:var(--color-text-on-bright);font:inherit;font-weight:700;cursor:pointer}.manual-primary:disabled{opacity:.5;cursor:not-allowed}

.manual-review{display:grid;gap:16px;min-width:0;width:100%;max-width:760px;margin:0 auto}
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
.photo-study.is-review{width:100%;box-sizing:border-box}
.photo-workspace :deep(.simple-picker .region-stage){height:clamp(300px,60svh,560px)}
@media(max-width:768px){
  .photo-workspace{gap:12px}
  .photo-workspace :deep(.simple-picker .region-stage){height:clamp(180px,32svh,280px)}
}
@media(max-width:768px) and (orientation:landscape){
  .photo-workspace{grid-template-columns:minmax(0,.9fr) minmax(0,1.1fr)}
  .photo-workspace :deep(.simple-picker .region-stage){height:clamp(160px,55svh,220px)}
}
.collection-capture{display:block;margin:0 0 10px auto;min-height:44px;padding:8px 14px;border:1px solid var(--color-control-border);border-radius:10px;background:var(--color-bg-card);color:var(--color-text-primary);font:inherit;cursor:pointer}.collection-result{display:grid;gap:16px;align-content:start}.collection-result h2,.collection-result p{margin:0;overflow-wrap:anywhere}.collection-result h2{font-size:24px;color:var(--color-secondary-dark)}.collection-result-actions{display:flex;gap:10px;flex-wrap:wrap}.collection-result-actions button:first-child{background:var(--gradient-sun);border:0;font-weight:700}.collection-result-actions button{min-height:44px;max-width:100%;overflow-wrap:anywhere}.collection-result p[role=alert]{color:var(--el-color-danger)}
.is-review .recognition-recovery,.is-review section[aria-label='整页识别进度'],.is-review section[aria-label='整页识别未完成']{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 12px}.is-review section[aria-label='整页识别进度'] p,.is-review section[aria-label='整页识别未完成'] p{margin:0}
@media(min-width:769px){.is-review .photo-workspace :deep(.simple-picker .region-stage){height:clamp(160px,38svh,360px)}.is-review{gap:8px}.is-review .whole-page-original img{max-height:42svh}.is-review :deep(.collection-review .question-preview){display:flex;flex-direction:column;max-height:28svh;overflow-y:auto;overscroll-behavior:contain}.is-review :deep(.collection-review .question-preview > *){flex-shrink:0}.is-review :deep(.whole-page-review p){line-height:1.4}}
.whole-page-original{display:grid;gap:10px;min-width:0}.whole-page-original img{display:block;width:100%;max-height:65vh;object-fit:contain;border:1px solid var(--color-border);border-radius:10px}.photo-agent-action.el-button{height:auto;min-height:44px;white-space:normal}.photo-agent-action.el-button:focus-visible{outline:2px solid var(--el-color-primary);outline-offset:2px}@media(max-width:768px){.is-review{gap:8px}.is-review .whole-page-original img{max-height:18svh}.is-review :deep(.whole-page-review p){line-height:1.4}}
.collection-progress{margin:0;line-height:1.6;overflow-wrap:anywhere;color:var(--color-text-secondary)}.collection-exit-error{margin:0;line-height:1.6;color:var(--color-danger);overflow-wrap:anywhere}.collection-problems{display:grid;gap:12px}.collection-problems p{margin:0 0 8px;overflow-wrap:anywhere}.collection-problem-actions{display:flex;flex-wrap:wrap;gap:8px}.collection-problem-actions .el-button{margin:0;min-height:44px;white-space:normal}.collection-result-actions .el-button{margin:0}
.photo-transcription-preview{max-height:30svh;overflow:auto;overflow-wrap:anywhere;flex-shrink:0}@media(min-width:769px){.photo-transcription-preview{max-height:none}}.photo-transcription-preview p{margin:0 0 8px}

@media(min-width:769px){
  .is-desktop-record{gap:8px;max-width:none;padding:12px 20px}
  .is-desktop-record .photo-header{margin:0;gap:12px}
  .is-desktop-record .photo-header h1{font-size:20px}
  .is-desktop-record .photo-workspace{grid-template-columns:minmax(360px,1fr) minmax(360px,1fr);gap:16px;align-items:start}
  .is-desktop-record .original-panel{min-width:0;padding:12px}
}
.upload-sources{display:grid;gap:10px;padding:12px;border:1px solid var(--color-border);border-radius:10px}.source-history-toggle{white-space:nowrap}.upload-sources>div{display:grid;gap:8px}.upload-sources .source-group{display:flex;gap:12px;justify-content:space-between;flex-wrap:wrap;padding:14px;text-align:left}.source-group span{font-size:14px}.source-group small{color:var(--color-text-secondary)}
</style>
