<template>
  <div class="wrongbook-page" :class="{ 'detail-open': mobileDetail && selected, 'mobile-book-home': !mobileListOpen && !scheduledReview && !reflectionRange, 'scheduled-review': scheduledReview, 'due-review-mode': reviewDueOnly }">
    <WrongQuestionReflection
      v-if="reflectionRange && !scheduledReview"
      :range="reflectionRange"
      :state="reflectionState"
      @range="openReflection"
      @practice="openScheduledReview"
      @preview="selectQuestion($event, true)"
      @back="closeReflection"
      @retry="loadReflection(reflectionRange)"
    />
    <template v-else>
    <ElButton v-if="mobileViewport && !isPreview && !scheduledReview && !reviewDueOnly" native-type="button" class="reflection-entry" data-testid="wrong-question-reflection-entry" :disabled="submitting || archiving" @click="openReflection('today')">复盘错题</ElButton>
    <section class="mobile-book-overview" aria-label="错题本首页">
    <section class="mobile-capture-entry" aria-label="拍题学习">
      <button type="button" class="mobile-capture-button" :disabled="submitting" @click="openCapture"><Camera aria-hidden="true" />录入错题</button>
      <div class="capture-history"><button v-if="latestDraft" class="quiet" type="button" @click="resumeCapture">继续上次整理</button><button v-if="!isPreview" type="button" class="quiet source-history-toggle" :aria-expanded="sourcesOpen" aria-controls="upload-source-list" @click="toggleSources">上传记录</button></div>
    </section>
    <div class="mobile-book-statuses" aria-label="按题目状态查看">
      <button v-for="status in statuses.slice(0, 3)" :key="status.value" type="button" :disabled="loadState !== 'ready'" @click="openMobileList(status.value)"><span>{{ status.label }}</span><small>{{ loadState === 'ready' ? (status.value === 'saved' ? savedQuestions.length : wrongList.filter(q => q.isResolved === (status.value === 'resolved')).length) + ' 道' : '—' }} <span aria-hidden="true">›</span></small></button>
    </div>
    <section class="mobile-subject-books" aria-label="我的错题本"><div class="notebook-heading"><h2>按学科查看</h2><button class="quiet" type="button" aria-label="新建错题本" @click="openCreateNotebook">＋ 新建</button></div>
      <p v-if="notebookState === 'failed'" role="alert">错题本目录暂时无法加载。<button type="button" class="quiet" @click="loadNotebooks">重试</button></p>
      <template v-for="group in mobileBookGroups" :key="group.label">
      <h3 v-if="group.label">{{ group.label }}</h3>
      <div class="mobile-book-grid">
      <button v-for="book in group.books" :key="book.key" :data-notebook-id="book.id" type="button" class="mobile-subject-book" :disabled="loadState !== 'ready'" @click="openBook(book)"><strong>{{ book.label }}</strong><small>{{ loadState === 'ready' ? book.count + ' 道' : '—' }}</small><Reading aria-hidden="true" /></button>
    </div></template></section>
    </section>
    <div v-if="mobileListOpen && !scheduledReview" class="mobile-list-heading"><button type="button" class="quiet mobile-back-icon" aria-label="返回错题本" @click="returnToMobileHome">← 错题本</button><strong v-if="!reviewDueOnly">{{ currentNotebookLabel }}</strong></div>
    <div v-if="reviewDueOnly && !scheduledReview" class="due-review-heading">
      <h2>待回顾错题</h2>
      <router-link data-testid="wrong-question-review-clear-filter" :to="{ path: '/student/wrong-book', query: { status: 'resolved', book: 'list' } }">清除筛选</router-link>
    </div>
    <section class="book-toolbar" :aria-label="archiveMode ? '整理错题' : '筛选错题'">
      <div v-if="!archiveMode" class="command-bar">
        <div class="statuses" role="group" aria-label="题目状态"><button v-for="status in mobileViewport ? statuses : statuses.slice(0, 3)" :key="status.value" type="button" :aria-pressed="filterStatus === status.value" :class="{ active: filterStatus === status.value }" :disabled="submitting || archiving" @click="changeStatus(status.value)">{{ !mobileViewport && status.value === 'saved' ? '收藏' : status.label }} <span>{{ loadState === 'ready' ? statusCount(status.value) : '—' }}</span></button></div>
        <div class="header-actions">
          <div class="book-filters" ref="filterBox" @keydown.esc="!mobileViewport && closeFilters()">
            <button v-if="!mobileViewport" type="button" class="quiet filter-toggle" :aria-expanded="filtersOpen" @click="filtersOpen = !filtersOpen">
              {{ filterStatus === 'all' ? '全部' : '筛选' }}<span v-if="filterCount"> · {{ filterCount }}</span> ▾
            </button>
            <div v-show="mobileViewport || filtersOpen" class="filter-panel">
              <button v-if="!mobileViewport" type="button" class="secondary all-questions" :aria-pressed="filterStatus === 'all'" :disabled="submitting" @click="changeStatus('all')">全部题目 · <span>{{ statusCount('all') }}</span></button>
              <el-select ref="notebookPicker" class="notebook-picker" popper-class="wrongbook-picker-menu" :model-value="notebookSelection" :teleported="false" filterable aria-label="选择或搜索错题本" placeholder="全部错题本" no-match-text="没有匹配的错题本" :disabled="submitting || archiving" :loading="notebookState === 'loading'" @change="changeNotebook">
                <el-option label="全部错题本" value="" />
                <el-option-group label="按学科（自动分类）"><el-option v-for="book in subjectOptions" :key="book.value" :label="book.label" :value="book.value" /></el-option-group>
                <el-option-group v-if="!isPreview" label="个人错题本（手动整理）"><el-option v-for="book in notebooks" :key="book.id" :label="`${book.name}（个人本）`" :value="String(book.id)" /><el-option label="未加入个人本" value="unfiled" /></el-option-group>
                <template #footer>
                  <button v-if="notebookState === 'failed'" type="button" class="quiet" @click="loadNotebooks">目录加载失败，重试</button>
                  <button type="button" class="quiet create-notebook-option" data-testid="create-notebook-option" @click="createFromPicker">＋ 新建错题本</button>
                  <ElButton v-if="!isPreview" native-type="button" class="quiet create-notebook-option" data-testid="list-archive-start" :disabled="loadState !== 'ready' || !filteredList.length || submitting || archiving" @click="beginListArchive">整理错题</ElButton>
                </template>
              </el-select>
              <el-select v-if="filterStatus !== 'saved' && knowledgePointGroups.length" class="knowledge-point-picker" popper-class="wrongbook-picker-menu" :model-value="knowledgePointFilter" :teleported="false" filterable aria-label="按知识点筛选" placeholder="全部知识点" no-match-text="没有匹配的知识点" :disabled="submitting || archiving" @change="changeKnowledgePoint">
                <el-option label="全部知识点" value="" />
                <el-option v-for="point in knowledgePointGroups" :key="point.ref" :label="point.label" :value="point.ref"><span>{{ point.label }} · {{ point.summary }}</span></el-option>
              </el-select>
              <div v-if="!mobileViewport" class="filter-footer">
                <button type="button" class="quiet" :disabled="submitting" @click="resetFilters">重置</button>
                <button type="button" class="secondary" @click="closeFilters">完成</button>
              </div>
            </div>
          </div>
          <button type="button" class="secondary capture-action upload" :disabled="submitting || archiving" @click="openCapture">{{ mobileViewport ? '录入错题' : '拍题' }}</button>
          <ElButton v-if="!mobileViewport && !isPreview && !scheduledReview && !reviewDueOnly" native-type="button" class="reflection-entry primary" data-testid="wrong-question-reflection-entry" :disabled="submitting || archiving" @click="openReflection('today')">复盘错题</ElButton>
        </div>
      </div>
    <section v-else class="list-archive" aria-label="将所选题目加入错题本">
      <strong>已选 {{ archiveIds.length }} 题</strong>
      <ElSelect v-model="archiveTarget" aria-label="所选题目的目标错题本" placeholder="选择个人错题本" :teleported="false" :disabled="archiving || notebookState !== 'ready'">
        <ElOption v-for="book in notebooks" :key="book.id" :value="String(book.id)" :label="book.name" />
      </ElSelect>
      <ElButton native-type="button" data-testid="list-archive-submit" :disabled="archiving || !archiveIds.length || !archiveTarget" @click="archiveListQuestions()">加入已有错题本</ElButton>
      <ElButton native-type="button" data-testid="list-archive-create" :disabled="archiving || !archiveIds.length" @click="createForList">新建错题本并加入</ElButton>
      <ElButton native-type="button" data-testid="list-archive-cancel" :disabled="archiving" @click="resetListArchive">取消选题</ElButton>
      <p v-if="archiveError" role="alert">{{ archiveError }}</p>
    </section>
    </section>
    <p v-if="archiveMessage" class="archive-message" role="status">{{ archiveMessage }}</p>
    <p v-if="!reviewDueOnly && !scheduledReview && loadState === 'ready' && missingCollectedQuestions" class="page-message" role="alert" data-testid="collection-read-incomplete">本次收录的题目和学科分类尚未核对完整。<ElButton native-type="button" :disabled="submitting || archiving" @click="loadWrongQuestions">重试读取分类</ElButton></p>
    <section v-if="!reviewDueOnly && !scheduledReview && !isPreview && sourcesOpen" id="upload-source-list" class="upload-sources" aria-label="上传记录"><p v-if="sourcesError" role="alert">{{ sourcesError }}<button type="button" class="quiet" @click="loadSources(false)">重试加载</button></p><p v-if="sourcesLoading" role="status">正在读取上传记录…</p><p v-if="!sourcesLoading && !sourcesError && !sources.length">还没有上传组。拍照或上传题图后，可从这里继续核对与学习。</p><button v-for="item in sources" :key="item.id" type="button" class="quiet source-group" @click="openSource(item)"><strong>{{ item.name || '本次上传' }}</strong><span>{{ item.pages.length }} 张图片 · {{ item.candidates.length }} 道题 · 已收录 {{ item.candidates.filter(candidate => candidate.status === 'collected').length }} 道</span><small>{{ item.mode === 'collect' ? '识别题目' : item.mode === 'solve' ? '直接解答' : '解题' }}</small></button><button v-if="sourcesNextOffset !== null" type="button" class="quiet" :disabled="sourcesLoading" @click="loadSources(true)">查看更多上传组</button></section>
    <div v-if="loadState === 'loading' || (reflectionRange && reflectionState.status === 'loading')" class="page-message" role="status">正在读取错题…</div>
    <div v-else-if="loadState === 'failed' || (reflectionRange && reflectionState.status === 'failed')" class="page-message" role="alert"><h2>错题暂时没有加载出来</h2><p>请检查网络后重试。</p><button type="button" class="primary" @click="reloadPractice">重新加载</button></div>
    <section v-else-if="scheduledReview && !selected" class="page-message" role="status">
      <h2>{{ reflectionRange ? '这道错题暂时无法重做' : '这道错题没有可回顾的安排' }}</h2>
      <button type="button" class="primary" :data-testid="reflectionRange ? 'wrong-question-reflection-return' : undefined" @click="returnToList">{{ reviewReturnLabel }}</button>
    </section>
    <div v-else class="book-workspace" :class="{ 'mobile-detail': mobileDetail && selected, 'browsing': !selected }">
      <aside v-show="!selected" ref="questionList" class="question-list" :aria-label="reviewDueOnly ? '待回顾错题' : filterStatus === 'saved' ? '收藏题目录' : '错题目录'" :data-testid="reviewDueOnly && !scheduledReview ? 'wrong-question-review-due-list' : undefined">
        <div v-if="reviewDueOnly && !filteredList.length" class="list-empty" role="status">暂无到期错题</div>
        <div v-else-if="!filteredList.length && !filteredSaved.length && !missingCollectedQuestions && !incompleteSavedList" class="list-empty"><h3>{{ (wrongList.length || savedQuestions.length) ? '没有符合条件的题目' : '还没有收录错题' }}</h3><p>{{ filterStatus === 'pending' && savedQuestions.length ? '已录入的收藏题可在「收藏题」中查看。' : (wrongList.length || savedQuestions.length) ? '试试其他错题本、学科或状态。' : '录入题目后，会显示在这里。' }}</p><button v-if="!wrongList.length || notebookFilter" type="button" class="primary" @click="openCapture">录入错题</button></div>
        <component
          :is="!archiveMode && question.reviewSchedule?.next ? 'article' : 'button'"
          v-for="question in pageQuestions" :key="question.id"
          class="question-row" :class="{ selected: archiveMode ? archiveIds.includes(question.id) : selectedId === question.id }"
          :data-testid="reviewDueOnly && !scheduledReview ? 'wrong-question-review-due-item' : undefined"
          :data-wrong-question-id="reviewDueOnly ? question.id : undefined"
          :type="!archiveMode && question.reviewSchedule?.next ? undefined : 'button'"
          :aria-pressed="!archiveMode && question.reviewSchedule?.next ? undefined : archiveMode ? archiveIds.includes(question.id) : selectedId === question.id"
          :disabled="!archiveMode && question.reviewSchedule?.next ? undefined : submitting || archiving"
          @click="archiveMode ? toggleArchiveQuestion(question.id) : !question.reviewSchedule?.next && openCard(question)"
        >
          <span v-if="archiveMode" class="archive-check">{{ archiveIds.includes(question.id) ? '☑ 已选' : '☐ 选择此题' }}</span>
          <div class="card-meta"><span>{{ question.subject || '未分类' }} · <time>{{ formatDate(question.createdAt) }}</time></span><span v-if="mobileViewport || filterStatus === 'all'" class="card-status" :class="{ resolved: question.isResolved }">{{ question.isResolved ? '已订正' : '待订正' }}</span></div>
          <div v-if="!mobileViewport && !isPreview && question.errorOccurrenceCount !== undefined" class="card-counts">
            <span>待订正 {{ question.wrongCount }} 次</span>
            <span>累计错 {{ question.errorOccurrenceCount }} 次</span>
          </div>
          <div class="card-preview" :class="{ 'with-image': !isPreview && question.hasSourceImage }">
            <div v-if="question.title.trim() && question.title !== '上传的原题（请查看图片）'" class="card-stem rich-copy" v-html="renderListMarkdown(mobileViewport || question.hasSourceImage ? question.title : photoCardDisplayTitle(question.title, question.options))" />
            <WrongQuestionThumbnail v-if="!isPreview && question.hasSourceImage" :wrong-question-id="question.id" />
            <template v-else>
              <div v-for="option in question.options" :key="option.label" class="card-option"><span>{{ option.label }}.</span><span class="rich-copy" v-html="renderListMarkdown(option.content)" /></div>
              <span v-if="!question.title.trim()" class="card-missing">题目内容暂缺</span>
            </template>
          </div>
          <div class="card-knowledge-tags" aria-label="知识点标签"><span v-for="point in question.knowledgePoints.slice(0, 2)" :key="point">{{ point }}</span><small v-if="question.knowledgePoints.length && question.knowledgePointStatus === 'pending'">待确认</small></div>
          <small v-if="question.coachingCompletedAt" class="coaching-summary">本次辅导已结束</small>
          <div v-if="!archiveMode && question.reviewSchedule" class="review-schedule" data-testid="wrong-question-review-dates">
            <p>{{ reviewDates(question.reviewSchedule) }}</p>
            <div v-if="question.reviewSchedule.next" class="review-row-actions">
              <button type="button" class="quiet" :disabled="submitting || archiving" @click="selectQuestion(question.id, true)">查看错题详情</button>
              <button type="button" class="secondary" data-testid="wrong-question-review-start" :disabled="submitting || archiving" @click="openScheduledReview(question.id)">{{ question.reviewSchedule.next.isDue ? '开始回顾' : '提前回顾' }}</button>
            </div>
          </div>
        </component>
        <section v-if="!archiveMode && (pageSaved.length || incompleteSavedList || (mobileViewport && savedError))" class="saved-question-section" aria-label="收藏题">
          <h3>收藏题</h3>
          <p v-if="incompleteSavedList && savedLoading" role="status">正在读取收藏题…</p>
          <p v-else-if="savedError" role="alert">{{ savedError }} <button type="button" @click="loadSavedQuestions()">重试</button></p>
          <component :is="mobileViewport ? 'article' : 'button'" v-for="item in pageSaved" :key="item.id" class="question-row" :type="mobileViewport ? undefined : 'button'" @click="!mobileViewport && openSavedDetail(item.id)">
            <div class="card-meta"><span>{{ item.card.subject || '未分类' }}</span><span class="card-status">收藏题 · {{ item.assessment.verdict === 'correct' ? '答对' : item.assessment.verdict === 'wrong' ? '答错' : '待判断' }}</span></div>
            <div class="card-stem rich-copy" v-html="renderListMarkdown(mobileViewport ? item.card.title : photoCardDisplayTitle(item.card.title, item.card.options))" />
            <div v-for="option in item.card.options" :key="option.label" class="card-option"><span>{{ option.label }}.</span><span class="rich-copy" v-html="renderListMarkdown(option.content)" /></div>
            <button v-if="mobileViewport" type="button" class="primary" :disabled="!!savedBusy" @click="learnSavedQuestion(item)">{{ savedBusy === item.id ? '正在打开…' : item.sessionId ? '继续 AI 辅导' : '跟 AI 教练学习' }}</button>
          </component>
        </section>
        <nav v-if="paginateDesktop && pageCount > 1" class="book-pagination" aria-label="错题分页">
          <button type="button" class="quiet" :disabled="currentPage <= 1 || archiving || submitting" @click="changePage(currentPage - 1)">上一页</button>
          <span v-if="incompleteSavedList" aria-live="polite">第 {{ currentPage }} 页 · 仅显示已读取的题目</span>
          <span v-else aria-live="polite">第 {{ currentPage }} / {{ pageCount }} 页 · 共 {{ pageItemCount }} 题</span>
          <button type="button" class="quiet" :disabled="currentPage >= pageCount || archiving || submitting" @click="changePage(currentPage + 1)">下一页</button>
        </nav>
      </aside>

      <article v-if="selected" class="question-detail" aria-label="错题详情">
        <div class="detail-top"><button type="button" class="quiet back-button mobile-back-icon" :aria-label="reviewReturnLabel" :disabled="submitting" @click="returnToList">← {{ reviewReturnLabel }}</button><button v-if="!mobileViewport && !scheduledReview" type="button" class="quiet" :disabled="submitting" @click="selectQuestion(selected.id, true)">查看错题详情</button><span>{{ selected.subject || '未分类' }} / {{ wrongQuestionTypeLabel(selected.questionType) }}</span><span class="status-pill" :class="{ resolved: selected.isResolved }">{{ selected.isResolved ? '已订正' : '待订正' }}</span></div>
        <div class="detail-content">
          <div ref="detailHeading" class="question-heading" tabindex="-1"><h2 v-if="scheduledReview">{{ reflectionRange ? '重做这道错题' : '错题回顾' }}</h2><template v-else><h2>作答这道题</h2></template><div v-if="!isPreview && selected.hasSourceImage" class="question-heading-actions"><button type="button" class="quiet source-image-button" :aria-expanded="showSourceImage" @click="showSourceImage = !showSourceImage">{{ showSourceImage ? '收起原题' : '查看原题' }}</button></div></div>
          <p v-if="scheduledReview && !reviewResult && !reflectionReceipt && selected.reviewSchedule" class="review-schedule" data-testid="wrong-question-review-dates">{{ reviewDates(selected.reviewSchedule) }}</p>
          <template v-if="!scheduledReview">
            <section v-if="selected.knowledgePoints.length" class="knowledge-context" :class="`status-${selected.knowledgePointStatus}`" aria-label="关联知识点">
              <div class="knowledge-context-heading"><span>关联知识点</span><strong>{{ selected.knowledgePointStatus === 'matched' ? '已关联' : selected.knowledgePointStatus === 'pending' ? '待确认' : '待补充' }}</strong></div>
              <div v-if="selected.knowledgePoints.length" class="knowledge-chips"><span v-for="point in selected.knowledgePoints" :key="point">{{ point }}</span></div>
              <p>{{ selected.knowledgePointStatus === 'matched' ? '已从题库知识点目录关联，可据此回看同类题。' : '题目识别到了这些知识点，后台核对后会自动归档。' }}</p>
            </section>
          </template>
          <WrongQuestionSourceImage v-if="!isPreview && showSourceImage && selected.hasSourceImage" :key="selected.id" :wrong-question-id="selected.id" :has-source-image="selected.hasSourceImage" wrong-book-preview />
          <div class="question-stem rich-copy" v-html="renderRichMarkdown((scheduledReview ? reviewQuestion?.title : selected.title || reviewQuestion?.title) || (scheduledReview ? '' : '题目内容暂缺'))" />

          <section v-if="uploadedTraining" class="uploaded-training" aria-label="上传错题变式训练">
            <p class="training-kicker">AI 变式训练 · 第 {{ uploadedTraining.attempt }} 轮</p><h3>完成 5 题，全部答对才算掌握</h3>
            <form @submit.prevent="submitUploadedTraining">
              <fieldset :disabled="trainingBusy"><article v-for="(item, index) in uploadedTraining.questions" :key="item.id" class="training-card"><strong>变式 {{ index + 1 }}</strong><div class="rich-copy" v-html="renderRichMarkdown(item.title)" /><div v-if="item.options.length" class="answer-options"><label v-for="option in item.options" :key="option.label" class="answer-option" :class="{ chosen: uploadedAnswers[item.id] === option.label }"><input v-model="uploadedAnswers[item.id]" type="radio" :name="`uploaded-${item.id}`" :value="option.label" /><span class="option-letter">{{ option.label }}</span><div class="rich-copy" v-html="renderRichMarkdown(option.content)" /></label></div><label v-else class="text-answer">答案<textarea v-model="uploadedAnswers[item.id]" rows="3" /></label></article></fieldset>
              <p v-if="trainingMessage" class="training-message" :class="{ success: trainingMastered }">{{ trainingMessage }}</p><button type="submit" class="primary" :disabled="trainingBusy || !allUploadedAnswered">{{ trainingBusy ? '正在判定…' : '提交本轮训练' }}</button>
            </form>
          </section>

          <section v-if="!uploadedTraining" class="review-workspace" aria-label="重新练习">
            <p v-if="reviewState === 'loading'" role="status">正在加载题目…</p>
            <div v-else-if="reviewState === 'failed'" role="alert"><p>题目加载失败，请重试。</p><button type="button" class="secondary" @click="startReview(selected)">重新加载题目</button></div>
            <form v-else-if="!reviewResult && !reflectionReceipt && reviewQuestion" :data-testid="reflectionRange ? 'wrong-question-reflection-form' : scheduledReview ? 'wrong-question-review-form' : undefined" @submit.prevent="submitReview">
              <fieldset :disabled="submitting"><legend class="sr-only">填写本次答案</legend>
                <div v-if="displayedOptions.length" class="answer-options"><p class="answer-help">{{ displayedQuestionType === 'multiple_choice' ? '选择所有符合题意的选项' : '选择一个答案' }}</p><label v-for="option in displayedOptions" :key="option.label" class="answer-option" :class="{ chosen: displayedQuestionType === 'multiple_choice' ? chosenAnswers.includes(option.label) : singleAnswer === option.label }"><input v-if="displayedQuestionType === 'multiple_choice'" v-model="chosenAnswers" type="checkbox" :value="option.label" /><input v-else v-model="singleAnswer" type="radio" name="correction-answer" :value="option.label" /><span class="option-letter">{{ option.label }}</span><div class="rich-copy" v-html="renderRichMarkdown(option.content)" /></label></div>
                <label v-else class="text-answer">本次答案<textarea v-model="textAnswer" rows="5" placeholder="填写最终答案" /></label>
              </fieldset>
              <p v-if="multiAnswer.unsupported" class="error-message" role="alert">这道题的多选答案格式暂不支持提交，请先返回列表选择其他题目。</p>
              <p v-if="submitError" class="error-message" role="alert">{{ submitError }}</p>
              <div class="detail-actions practice-actions">
                <button v-if="!reviewConflict" type="submit" class="primary" :disabled="submitting || !answer.trim()">{{ submitting ? '正在提交…' : submitError ? '重试提交' : '提交答案' }}</button>
                <button v-else type="button" class="secondary" :disabled="reviewScheduleLoading" @click="refreshReviewSchedule">重新读取回顾安排</button>
                <button type="button" class="quiet" :data-testid="reflectionRange ? 'wrong-question-reflection-return' : undefined" :disabled="submitting" @click="returnToList">{{ reviewReturnLabel }}</button>
              </div>
              <p v-if="reviewScheduleError" class="error-message" role="alert">{{ reviewScheduleError }}</p>
            </form>
            <div v-if="reflectionReceipt?.status === 'pending'" class="review-result" role="status" data-testid="wrong-question-reflection-result" data-status="pending">
              <h3>{{ reflectionStatusLabels.pending }}</h3>
              <p>本次作答已保存，订正和到期状态保持原样。</p>
              <p>本次作答</p>
              <div class="rich-copy" v-html="renderRichMarkdown(formatWrongQuestionAnswer(reflectionReceipt.submittedAnswer || '', reviewQuestion?.options || []))" />
              <button type="button" class="primary" data-testid="wrong-question-reflection-return" :disabled="submitting" @click="returnToList">{{ reviewReturnLabel }}</button>
            </div>
            <div v-if="reviewResult" class="review-result" aria-live="polite" :data-testid="reflectionReceipt ? 'wrong-question-reflection-result' : undefined" :data-status="reflectionReceipt?.status">
              <h3 :class="reviewResult.isCorrect ? 'result-correct' : 'result-wrong'">{{ reflectionReceipt ? reflectionStatusLabels[reflectionReceipt.status] : reviewResult.isCorrect ? '这次答对了' : '还差一点，再看看思路' }}</h3>
              <p v-if="reflectionReceipt">{{ reviewResult.resolved ? '本次作答已保存。' : '本次作答已保存，本题仍待订正。' }}</p>
              <p v-else-if="scheduledReview">{{ reviewResult.isCorrect ? '本次回顾已完成。' : '本题已回到待订正。再次订正成功后会重新安排回顾。' }}</p>
              <p v-else>{{ reviewResult.resolved ? '本题已订正，之后仍可在「已订正」中回顾。' : reviewResult.isCorrect ? '这次作答正确，本题当前仍为待订正。' : '本题仍在待订正中，你可以看完解析后再试一次。' }}</p>
              <p v-if="reviewScheduleLoading" role="status">正在读取回顾安排…</p>
              <p v-else-if="reviewScheduleError" class="error-message" role="alert">{{ reviewScheduleError }} <button type="button" class="quiet" @click="refreshReviewSchedule">重新读取回顾安排</button></p>
              <p v-else-if="selected.reviewSchedule" class="review-schedule" data-testid="wrong-question-review-dates">{{ reviewDates(selected.reviewSchedule) }}</p>
              <p v-else-if="!scheduledReview && reviewResult.resolved" class="review-schedule">这道题目前没有自动回顾安排。</p>
              <dl class="answer-comparison" aria-label="作答对照">
                <div><dt>本次作答</dt><dd class="rich-copy" v-html="renderRichMarkdown(formatWrongQuestionAnswer(reflectionReceipt?.submittedAnswer ?? answer, reviewQuestion?.options || []))" /></div>
                <div class="correct-answer"><dt>正确答案</dt><dd class="rich-copy" v-html="renderRichMarkdown(reviewResult.correctAnswer ? formatWrongQuestionAnswer(reviewResult.correctAnswer, reviewQuestion?.options || []) : '暂未提供答案')" /></div>
                <div class="original-answer"><dt>原作答</dt><dd class="rich-copy" v-html="renderRichMarkdown(formatWrongQuestionAnswer(selected.userAnswer, selected.options))" /></div>
              </dl>
              <p v-if="selected.errorReason && selected.errorReason !== '练习错误'">已记录错因：{{ selected.errorReason }}</p>
              <section v-if="showAnalysis" class="analysis-panel" aria-label="答案与解析">
                <h3>题目解析</h3><div class="rich-copy" v-html="renderRichMarkdown(reviewResult.analysis || '这道题暂未提供解析。')" />
                <button type="button" class="secondary" :disabled="aiState === 'loading'" @click="askAiAnalysis(selected)">{{ aiState === 'loading' ? '正在分析…' : aiState === 'failed' ? '重试 AI 分析' : 'AI 深度分析' }}</button>
                <p v-if="aiState === 'failed'" role="alert">AI 分析暂时不可用，请稍后重试。</p><div v-if="aiAnalysis" class="ai-analysis rich-copy" v-html="renderRichMarkdown(aiAnalysis)" />
              </section>
              <div class="detail-actions practice-actions result-actions">
                <button type="button" class="secondary" :aria-expanded="showAnalysis" @click="showAnalysis = !showAnalysis">{{ showAnalysis ? '收起解析' : '查看解析' }}</button>
                <button v-if="!scheduledReview" type="button" class="quiet" @click="startReview(selected)">再做一次</button>
                <button v-if="scheduledReview" type="button" class="primary" :data-testid="reflectionReceipt ? 'wrong-question-reflection-return' : 'wrong-question-review-return'" :disabled="(reviewDueOnly || !!reflectionReceipt) && submitting" @click="returnToList">{{ reviewReturnLabel }}</button>
                <button v-else type="button" class="primary" @click="nextQuestion">{{ nextInFilter ? '下一题' : '返回列表' }}<span v-if="nextInFilter" aria-hidden="true"> →</span></button>
              </div>
            </div>
            <button v-if="reviewState === 'loading' || reviewState === 'failed'" type="button" class="quiet" :data-testid="reflectionRange ? 'wrong-question-reflection-return' : undefined" @click="returnToList">{{ reviewReturnLabel }}</button>
          </section>

          <details v-if="!reviewResult && !reflectionReceipt && (selected.sourceCourseName || selected.sourceLessonTitle)" class="question-context" aria-label="题目来源"><summary>题目来源</summary><dl><template v-if="selected.sourceCourseName"><dt>来源课程</dt><dd>{{ selected.sourceCourseName }}</dd></template><template v-if="selected.sourceLessonTitle"><dt>来源课时</dt><dd>{{ selected.sourceLessonTitle }}</dd></template></dl></details>
        </div>
      </article>
    </div>
    </template>
  </div>
  <NotebookCreateDialog :open="createNotebookOpen" @close="createNotebookOpen = false; createArchiveIds = []" @created="notebookCreated" />
  <el-drawer v-if="!scheduledReview" :model-value="!!viewedQuestion || !!viewedSavedQuestion" direction="rtl" title="错题详情" class="notebook-detail-drawer" size="min(640px, 100vw)" append-to-body :show-close="false" :before-close="closeQuestionDetail" @open="keepCompletionVisible">
    <template #header>
      <div v-if="mobileViewport" class="notebook-detail-header" @keydown.esc="closeDetailMore">
        <button type="button" class="quiet notebook-detail-back mobile-back-icon" aria-label="关闭错题详情" @click="closeQuestionDetail">← 错题本</button>
        <strong>{{ isPreview ? '示例体验' : '题目' }}</strong>
        <template v-if="!isPreview">
          <button ref="detailMoreTrigger" type="button" class="quiet notebook-more" data-testid="move-question-menu" aria-label="更多" :aria-expanded="detailMoreOpen" aria-controls="notebook-detail-more" @click="detailMoreOpen = !detailMoreOpen">···</button>
          <div v-show="detailMoreOpen" id="notebook-detail-more" class="notebook-detail-more">
            <p data-testid="question-notebook">{{ notebooks.find(b => b.id === viewedQuestion?.notebookId)?.name || '未归档' }}</p>
            <label>移动到其他本<select v-model="moveTarget" aria-label="移入错题本" :disabled="moving"><option value="">请选择</option><option v-for="book in notebooks" :key="book.id" :value="String(book.id)">{{ book.name }}</option></select></label>
            <button type="button" class="quiet" data-testid="move-question-submit" :disabled="moving || !moveTarget" @click="moveQuestion">{{ moving ? '移动中…' : '移动' }}</button>
            <ElButton native-type="button" class="quiet create-question-notebook" :disabled="moving" @click="createForQuestion">新建错题本并归档</ElButton>
            <p v-if="moveError" role="alert">{{ moveError }}</p>
          </div>
        </template>
      </div>
      <div v-else class="desktop-drawer-header"><strong>题目</strong><button type="button" class="quiet notebook-detail-back" aria-label="关闭错题详情" @click="closeQuestionDetail">×</button></div>
    </template>
    <section v-if="!mobileViewport && desktopDrawerQuestion" aria-label="查看错题" class="notebook-question-detail desktop-drawer-question question-content">
      <PhotoQuestionStem class="rich-copy" :text="desktopDrawerQuestion.title && desktopDrawerQuestion.title !== '上传的原题（请查看图片）' ? photoCardDisplayTitle(desktopDrawerQuestion.title, desktopDrawerQuestion.options) : '暂未识别出题面'" />
      <div v-for="option in desktopDrawerQuestion.options" :key="option.label" class="desktop-drawer-option"><strong>{{ option.label }}.</strong><div class="rich-copy" v-html="renderRichMarkdown(option.content)" /></div>
      <details v-if="reflectionRange && viewedQuestion && (viewedQuestion.analysis || viewedQuestion.correctAnswer)" class="detail-fold notebook-analysis" aria-label="答案解析"><summary>答案解析</summary><div v-if="viewedQuestion.correctAnswer" class="rich-copy" v-html="renderRichMarkdown(viewedQuestion.correctAnswer)" /><div v-if="viewedQuestion.analysis" class="rich-copy" v-html="renderRichMarkdown(viewedQuestion.analysis)" /></details>
    </section>
    <section v-else-if="mobileViewport && viewedQuestion" aria-label="查看错题" class="notebook-question-detail">
      <p class="detail-meta"><span class="subject">{{ viewedQuestion.subject || '未分类' }}<template v-if="!viewedQuestion.knowledgePoints.length && viewedQuestion.sourceLessonTitle"> · {{ viewedQuestion.sourceLessonTitle }}</template></span><small v-if="viewedQuestion.coachingCompletedAt">本次辅导已结束</small></p>
      <div v-if="!mobileViewport || !viewedQuestion.hasSourceImage || viewedQuestion.title !== '上传的原题（请查看图片）'" class="rich-copy" v-html="renderRichMarkdown(viewedQuestion.title)" />
      <div v-for="option in viewedQuestion.options" :key="option.label" class="rich-copy"><strong>{{ option.label }}</strong><div v-html="renderRichMarkdown(option.content)" /></div>
      <p v-if="viewedQuestion.sourceCourseName || viewedQuestion.sourceLessonTitle">{{ viewedQuestion.sourceCourseName }} {{ viewedQuestion.sourceLessonTitle }}</p>
      <details v-if="!isPreview && viewedQuestion.hasSourceImage" class="detail-fold source-image-fold"><summary>原题图片<WrongQuestionThumbnail class="fold-thumb" :wrong-question-id="viewedQuestion.id" /></summary><WrongQuestionSourceImage :wrong-question-id="viewedQuestion.id" :has-source-image="true" wrong-book-preview /></details>
      <div v-if="viewedQuestion.hasSourceImage && !isPreview" class="detail-fold split-repair">
        <ElButton native-type="button" :disabled="splittingQuestion" @click="splitViewedQuestion">{{ splittingQuestion ? '正在准备原图…' : '按小题重新整理' }}</ElButton>
        <p>原题和已有学习记录会保留；重新识别后可逐题核对。</p>
        <p v-if="splitQuestionError" role="alert">{{ splitQuestionError }}</p>
      </div>
      <details v-if="!isPreview" class="detail-fold knowledge-fold"><summary>知识点<span class="fold-status" :class="'status-' + viewedQuestion.knowledgePointStatus">{{ knowledgePointStatusLabel(viewedQuestion) }}</span><span v-if="viewedQuestion.knowledgePoints.length" class="fold-tags">{{ viewedQuestion.knowledgePoints.slice(0, 2).join(' · ') }}{{ viewedQuestion.knowledgePoints.length > 2 ? '…' : '' }}</span></summary><WrongQuestionKnowledgeTags :key="viewedQuestion.id" :wrong-question-id="viewedQuestion.id" :has-source-image="viewedQuestion.hasSourceImage" @updated="updateKnowledgeTags(viewedQuestion.id, $event)" /></details>
      <details class="detail-fold desktop-original-answer"><summary>原作答</summary><div class="rich-copy" v-html="renderRichMarkdown(viewedQuestion.userAnswer || '未记录作答')" /></details>
      <details v-if="viewedQuestion.analysis || viewedQuestion.correctAnswer" class="detail-fold notebook-analysis" aria-label="答案解析"><summary>答案解析</summary><div v-if="viewedQuestion.correctAnswer" class="rich-copy" v-html="renderRichMarkdown(viewedQuestion.correctAnswer)" /><div v-if="viewedQuestion.analysis" class="rich-copy" v-html="renderRichMarkdown(viewedQuestion.analysis)" /></details>
    </section>
    <template #footer>
      <template v-if="!mobileViewport && desktopDrawerQuestion">
        <p v-if="viewedSavedQuestion && failedSavedOpen === viewedSavedQuestion.id" role="alert">{{ savedOpenMessage }}</p>
        <button type="button" class="primary notebook-learn" data-testid="learn-question" :disabled="openingViewedSaved" :aria-busy="openingViewedSaved" @click="viewedSavedQuestion ? learnSavedQuestion(viewedSavedQuestion) : learnViewedQuestion()">{{ openingViewedSaved ? '正在打开…' : '跟着学习' }}</button>
      </template>
      <template v-else-if="mobileViewport"><button v-if="viewedQuestion" type="button" class="primary notebook-learn" data-testid="learn-question" @click="learnViewedQuestion">{{ isPreview ? '登录后学习' : viewedQuestion.coachingStarted ? '继续学习' : '跟 AI 教练学习' }}</button></template>
    </template>
  </el-drawer>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { isAxiosError } from 'axios'
import { ElButton, ElSelect, ElOption, ElOptionGroup, ElMessage, useZIndex, type SelectInstance } from 'element-plus'
import { Camera, Reading } from '@element-plus/icons-vue'
import { photoCardDisplayTitle } from '@/modules/photo-study-display'
import PhotoQuestionStem from '@/components/photo-study/PhotoQuestionStem.vue'
import { wrongQuestionCoachRoute } from '@/modules/wrong-question-coach-route'
import WrongQuestionSourceImage from './components/WrongQuestionSourceImage.vue'
import WrongQuestionThumbnail from './components/WrongQuestionThumbnail.vue'
import WrongQuestionKnowledgeTags from './components/WrongQuestionKnowledgeTags.vue'
import WrongQuestionReflection from './components/WrongQuestionReflection.vue'
import NotebookCreateDialog from './components/NotebookCreateDialog.vue'
import { decodeNotebooks, WRONG_QUESTION_SUBJECTS, type WrongQuestionNotebook } from '@/modules/wrong-question-notebooks'
import type { BatchView } from '@/modules/photo-study'
import request from '@/api/request'
import { getWrongQuestionReflection } from '@/api/student'
import { photoStudyApi, type PhotoSavedQuestion } from '@/api/photo-study'
import { trackProductEvent } from '@/modules/product-analytics'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from '@/modules/auth-session'
import { encodeLegacyMultiChoiceAnswer, decodeReviewOutcome, decodeReviewQuestion, decodeWrongQuestionList, formatWrongQuestionAnswer, groupWrongQuestionsByKnowledgePoint, prioritizeWrongQuestions, wrongQuestionTypeLabel, type ReviewOutcome, type ReviewQuestion, type WrongQuestionItem, type WrongQuestionReviewSchedule } from '@/modules/wrong-question-correction'
import { renderRichMarkdown } from '@/utils/richMarkdown'
import { decodeReflectionSubmission, reflectionStatusLabels, type ReflectionRange, type ReflectionReceipt, type ReflectionState } from '@/modules/wrong-question-reflection'
import 'katex/dist/katex.min.css'

const props = defineProps<{ previewItems?: WrongQuestionItem[] }>()
const emit = defineEmits<{ 'login-required': [] }>()
const isPreview = computed(() => props.previewItems !== undefined)
function openCapture() { if (isPreview.value) { emit('login-required'); return }; void router.push({ path: '/student/photo-study', query: { mode: mobileViewport.value ? 'collect' : 'teacher', flow: 'incremental', notebook: selectedNotebookId.value ? String(selectedNotebookId.value) : undefined, returnTo: route.fullPath } }) }
function resumeCapture() { if (latestDraft.value) void router.push({ path: '/student/photo-study', query: { mode: 'collect', collectionStyle: latestDraft.value.collectionStyle === 'manual_single' ? 'manual_single' : undefined, flow: latestDraft.value.contractVersion === 3 ? 'incremental' : undefined, batch: latestDraft.value.id, returnTo: route.fullPath } }) }

type Status = 'pending' | 'resolved' | 'saved' | 'all'
const route = useRoute()
const router = useRouter()
const reflectionRange = computed<ReflectionRange | null>(() => {
  if (isPreview.value || route.query.reflection === undefined) return null
  if (route.query.reflection === 'week' || route.query.reflection === 'month') return route.query.reflection
  return 'today'
})
const reflectionState = ref<ReflectionState>({ status: 'loading' })
let reflectionRun = 0
const reviewDueOnly = computed(() => !isPreview.value && !reflectionRange.value && route.query.reviewDue === '1')
const scheduledReview = computed(() => !isPreview.value && route.query.review !== undefined)
const scheduledId = computed(() => typeof route.query.review === 'string' ? route.query.review : null)
const reviewReturnLabel = computed(() => reflectionRange.value ? '返回复盘' : scheduledReview.value && route.query.from === 'today' ? '返回今日学习'
  : scheduledReview.value && route.query.from === 'home' ? '返回首页' : '返回列表')
const wrongList = ref<WrongQuestionItem[]>([])
const savedQuestions = ref<PhotoSavedQuestion[]>([])
const savedError = ref('')
const openingSaved = ref(new Set<string>())
const savedBusy = computed(() => openingSaved.value.values().next().value)
const savedLoading = ref(false), failedSavedOpen = ref<string | null>(null)
const savedOpenMessage = '辅导暂时无法打开，请重试。'
// These return markers request a read check; only the authenticated list owns
// the question and subject facts, never the URL or recognition draft.
const collectedQuestionIds = ref(typeof route.query.collected === 'string' ? route.query.collected.split(',').map(Number).filter(id => Number.isSafeInteger(id) && id > 0) : [])
const missingCollectedQuestions = computed(() => collectedQuestionIds.value.some(id => !wrongList.value.some(question => question.id === id)))
const loadState = ref<'loading' | 'ready' | 'failed'>('loading')
const filterSubject = ref(typeof route.query.subject === 'string' ? route.query.subject : '')
const filterStatus = ref<Status>('pending')
const notebooks = ref<WrongQuestionNotebook[]>([])
const notebookState = ref<'loading' | 'ready' | 'failed'>('loading')
const createNotebookOpen = ref(false)
const createArchiveQuestionId = ref<number | null>(null)
const archiveMode = ref(false), archiveIds = ref<number[]>([]), archiveTarget = ref(''), archiving = ref(false), archiveError = ref(''), archiveMessage = ref('')
const createArchiveIds = ref<number[]>([])
function resetListArchive() { archiveMode.value = false; archiveIds.value = []; archiveTarget.value = ''; archiveError.value = ''; createArchiveIds.value = [] }
function beginListArchive() { if (submitting.value || archiving.value) return; notebookPicker.value?.blur(); filtersOpen.value = false; resetListArchive(); archiveMessage.value = ''; archiveMode.value = true }
function toggleArchiveQuestion(id: number) { if (archiving.value || createNotebookOpen.value) return; archiveIds.value = archiveIds.value.includes(id) ? archiveIds.value.filter(value => value !== id) : [...archiveIds.value, id] }
function createForList() { if (archiving.value || !archiveIds.value.length) return; createArchiveQuestionId.value = null; createArchiveIds.value = [...archiveIds.value]; createNotebookOpen.value = true }
async function archiveListQuestions(ids = [...archiveIds.value]) {
  const target = Number(archiveTarget.value)
  if (archiving.value || !ids.length || !notebooks.value.some(book => book.id === target) || ids.some(id => !wrongList.value.some(q => q.id === id))) return
  const epoch = captureSessionEpoch()
  archiving.value = true; archiveError.value = ''; archiveMessage.value = ''
  try {
    await request.patch(`/student/wrong-question-notebooks/${target}/questions`, { wrongQuestionIds: ids })
    if (!current(epoch)) return
    // Only the server-confirmed ownership changes; retain original learning facts.
    wrongList.value = wrongList.value.map(q => ids.includes(q.id) ? { ...q, notebookId: target } : q)
    const name = notebooks.value.find(book => book.id === target)?.name || '所选错题本'
    resetListArchive()
    await Promise.all([loadWrongQuestions(), loadNotebooks()])
    if (current(epoch)) archiveMessage.value = `已将 ${ids.length} 题加入“${name}”。${loadState.value === 'failed' || notebookState.value === 'failed' ? '目录暂未同步，请刷新核对。' : ''}`
  } catch { if (current(epoch)) archiveError.value = '归本结果未确认，所选题目已保留，请重试或刷新核对。' }
  finally { if (current(epoch)) archiving.value = false }
}
const sourcesOpen = ref(false), sourcesLoading = ref(false), sourcesError = ref(''), sources = ref<BatchView[]>([]), sourcesNextOffset = ref<number | null>(null)
async function toggleSources() { sourcesOpen.value = !sourcesOpen.value; if (sourcesOpen.value && !sources.value.length) await loadSources(false) }
async function loadSources(more: boolean) { if (sourcesLoading.value || isPreview.value) return; const epoch = captureSessionEpoch(); sourcesLoading.value = true; sourcesError.value = ''; try { const response = await photoStudyApi.sources(more ? sourcesNextOffset.value || 0 : 0); if (!current(epoch)) return; if (!Array.isArray(response.items)) throw new Error('invalid'); sources.value = more ? [...sources.value, ...response.items] : response.items; sourcesNextOffset.value = response.nextOffset } catch { if (current(epoch)) sourcesError.value = '上传组暂时无法读取，请重试。' } finally { sourcesLoading.value = false } }
function openSource(item: BatchView) { void router.push({ path: '/student/photo-study', query: { batch: item.id, mode: item.mode, collectionStyle: item.collectionStyle === 'manual_single' ? 'manual_single' : undefined, flow: item.contractVersion === 3 ? 'incremental' : undefined, returnTo: route.fullPath } }) }
const latestDraft = ref<BatchView | null>(null)
const notebookFilter = computed(() => typeof route.query.notebook === 'string' ? route.query.notebook : '')
const notebookPicker = ref<SelectInstance>()
const notebookSelection = computed(() => notebookFilter.value || (filterSubject.value ? `subject:${filterSubject.value}` : ''))
const subjectOptions = computed(() => {
  const options = subjects.value.filter(Boolean).map(subject => ({ value: `subject:${subject}`, label: subject === '未分类' ? '未分类错题（学科）' : `${subject}（学科）` }))
  // Keep bookmarked legacy subject links visible until the student chooses a notebook.
  if (filterSubject.value && !options.some(option => option.value === `subject:${filterSubject.value}`)) options.push({ value: `subject:${filterSubject.value}`, label: `${filterSubject.value}（按学科）` })
  return options
})
const selectedNotebookId = computed(() => {
  const id = Number(notebookFilter.value)
  return Number.isSafeInteger(id) && id > 0 && notebooks.value.some(book => book.id === id) ? id : null
})
const currentNotebookLabel = computed(() => notebookFilter.value === 'unfiled' ? '未归档' : notebooks.value.find(b => String(b.id) === notebookFilter.value)?.name || (filterSubject.value === '未分类' ? '未分类错题' : filterSubject.value || '我的错题'))
let notebookRun = 0
async function loadNotebooks() {
  if (isPreview.value) { notebookState.value = 'ready'; return }
  const epoch = captureSessionEpoch(), run = ++notebookRun
  notebookState.value = 'loading'
  try {
    const response = await request.get('/student/wrong-question-notebooks')
    if (!current(epoch) || run !== notebookRun) return
    notebooks.value = decodeNotebooks(unwrap(response)); notebookState.value = 'ready'
  } catch { if (current(epoch) && run === notebookRun) { notebooks.value = []; notebookState.value = 'failed' } }
}
async function loadDraft() {
  if (isPreview.value) return
  const epoch = captureSessionEpoch()
  try {
    const value = await photoStudyApi.draft()
    if (current(epoch)) latestDraft.value = value
  } catch {
    if (current(epoch)) latestDraft.value = null
  sources.value = []; sourcesOpen.value = false; sourcesError.value = ''
  }
}
function openCreateNotebook() { if (archiving.value) return; createArchiveIds.value = []; createArchiveQuestionId.value = null; if (isPreview.value) emit('login-required'); else createNotebookOpen.value = true }
function createForQuestion() { if (!viewedQuestion.value || moving.value) return; createArchiveIds.value = []; createArchiveQuestionId.value = viewedQuestion.value.id; createNotebookOpen.value = true }
async function notebookCreated(book: WrongQuestionNotebook) {
  createNotebookOpen.value = false
  notebooks.value = [...notebooks.value.filter(b => b.id !== book.id), book]
  if (createArchiveIds.value.length) { const ids = [...createArchiveIds.value]; createArchiveIds.value = []; archiveTarget.value = String(book.id); await archiveListQuestions(ids); return }
  if (createArchiveQuestionId.value && viewedQuestion.value?.id === createArchiveQuestionId.value) { createArchiveQuestionId.value = null; moveTarget.value = String(book.id); await moveQuestion(); return }
  await router.push({query:{...route.query, book:'list', notebook:String(book.id), subject:undefined, status:'all', detail:undefined, page:undefined}})
  void loadNotebooks()
}
function createFromPicker() { notebookPicker.value?.blur(); openCreateNotebook() }
async function changeNotebook(value: string) {
  if (archiving.value) return
  const subject = value.startsWith('subject:') ? value.slice(8) : undefined
  await router.push({query:{...route.query, book:'list', notebook:subject ? undefined : value || undefined, subject, status:filterStatus.value, detail:undefined, page:undefined}})
}
async function changeKnowledgePoint(value: string) {
  if (submitting.value || archiving.value) return
  await router.push({ query: { ...route.query, knowledgePoint: value || undefined, status: filterStatus.value, detail: undefined, page: undefined } })
}
function openBook(book: {id?: number; key:string; subject?:string}) {
  if (isPreview.value) { void openMobileList('pending', book.subject); return }
  void router.push({query:{...route.query,book:'list',notebook:book.id ? String(book.id) : book.key === 'unfiled' ? 'unfiled' : undefined,subject:book.subject || undefined,status:'all',detail:undefined,page:undefined}})
}
const viewedQuestion = computed(() => wrongList.value.find(q => String(q.id) === route.query.detail))
const splittingQuestion = ref(false), splitQuestionError = ref('')
async function splitViewedQuestion() {
  const question = viewedQuestion.value
  if (!question?.hasSourceImage || splittingQuestion.value || isPreview.value) return
  const epoch = captureSessionEpoch(), questionId = question.id, notebookId = question.notebookId || null
  const requestId = `split-old-${questionId}-${notebookId || 'unfiled'}`
  const stillCurrent = () => current(epoch) && viewedQuestion.value?.id === questionId
  splittingQuestion.value = true; splitQuestionError.value = ''
  try {
    const image = await request.get(`/student/wrong-questions/${questionId}/source-image`, { responseType: 'blob' }) as unknown as Blob
    if (!stillCurrent()) return
    if (!(image instanceof Blob) || !image.size || image.size > 10 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp'].includes(image.type)) throw new Error('invalid image')
    const created = await photoStudyApi.create('collect', notebookId, undefined, requestId)
    if (!stillCurrent()) return
    let batch = await photoStudyApi.batch(created.id)
    if (!stillCurrent()) return
    if (!batch.pages.length && batch.status === 'draft') {
      const file = new File([image], '原题图片', { type: image.type })
      batch = await photoStudyApi.page(batch.id, file, `${requestId}-page`)
    }
    if (!stillCurrent()) return
    if (!batch.pages.length) throw new Error('image not saved')
    await router.push({ path: '/student/photo-study', query: { mode: 'collect', batch: batch.id, returnTo: route.fullPath } })
  } catch { if (stillCurrent()) splitQuestionError.value = '原题暂时无法重新整理，请重试；原记录和学习历史未改变。' }
  finally { splittingQuestion.value = false }
}
function updateKnowledgeTags(id: number, value: { labels: string[]; status: 'matched' | 'pending' | 'missing' }) {
  wrongList.value = wrongList.value.map(question => question.id === id ? { ...question, knowledgePoints: value.labels, knowledgePointStatus: value.status } : question)
}
const moveTarget = ref(''), moving = ref(false), moveError = ref(''), detailMoreOpen = ref(false)
const mobileViewport = ref(window.matchMedia('(max-width: 768px)').matches)
const { nextZIndex } = useZIndex()
function keepCompletionVisible() {
  if (mobileViewport.value) return
  // Returning can restore the drawer after the success message has already mounted.
  const feedback = document.querySelector<HTMLElement>('[data-student-garden] .coaching-completion-feedback')
  if (feedback) feedback.style.zIndex = String(nextZIndex())
}
const detailMoreTrigger = ref<HTMLButtonElement>()
function updateMobileViewport() {
  const mobile = window.matchMedia('(max-width: 768px)').matches
  if (mobile !== mobileViewport.value) filtersOpen.value = false
  mobileViewport.value = mobile
  detailMoreOpen.value = false
}
function closeDetailMore(event: KeyboardEvent) {
  if (!detailMoreOpen.value) return
  event.stopPropagation()
  detailMoreOpen.value = false
  detailMoreTrigger.value?.focus()
}
watch(() => route.query.detail, () => { moveTarget.value = ''; moveError.value = ''; detailMoreOpen.value = false; splitQuestionError.value = '' })
async function moveQuestion() {
  const question = viewedQuestion.value, target = Number(moveTarget.value)
  if (!question || moving.value || !Number.isSafeInteger(target) || target < 1) return
  const epoch = captureSessionEpoch()
  moving.value = true; moveError.value = ''
  try {
    await request.patch(`/student/wrong-question-notebooks/${target}/questions`, {wrongQuestionIds:[question.id]})
    if (!current(epoch)) return
    await Promise.all([loadWrongQuestions(), loadNotebooks()])
  } catch { if (current(epoch)) moveError.value = '移动未确认，请重试或刷新核对。' }
  finally { moving.value = false }
}
function closeQuestionDetail() { void router.replace({query:{...route.query,detail:undefined}}) }
function learnViewedQuestion() {
  if (isPreview.value) { emit('login-required'); return }
  const target = wrongQuestionCoachRoute(viewedQuestion.value?.id)
  if (target) void router.push({...target, query:{returnTo:route.fullPath}})
}
const mobileListOpen = computed(() => reviewDueOnly.value || route.query.book === 'list' || typeof route.query.subject === 'string')
async function openMobileList(status: Status, subject = '') {
  await router.push({ query: { ...route.query, book: 'list', subject: subject || undefined, status, notebook:undefined, detail:undefined, page:undefined } })
}
async function returnToMobileHome() {
  await router.push({ query: { ...route.query, book: undefined, subject: undefined, status: undefined, notebook:undefined, detail:undefined, reviewDue:undefined, page:undefined } })
}
const selectedId = ref<number | null>(null)
const mobileDetail = ref(false)
const showAnalysis = ref(false)
const showSourceImage = ref(false)
const filtersOpen = ref(false)
const filterBox = ref<HTMLElement>()
const filterCount = computed(() => Number(!!notebookSelection.value) + Number(!!knowledgePointFilter.value))
function closeFilters() {
  filtersOpen.value = false
  filterBox.value?.querySelector('button')?.focus()
}
function outsideFilters(event: Event) {
  if (!filtersOpen.value) return
  if (event.target instanceof Node && !filterBox.value?.contains(event.target)) filtersOpen.value = false
}
function resetFilters() {
  void router.replace({ query: { ...route.query, notebook: undefined, subject: undefined, knowledgePoint: undefined,
    status: filterStatus.value === 'all' ? 'pending' : filterStatus.value, detail: undefined, page: undefined } })
}
const statuses: { value: Status; label: string }[] = [{ value: 'pending', label: '待订正' }, { value: 'resolved', label: '已订正' }, { value: 'saved', label: '收藏题' }, { value: 'all', label: '全部' }]
const subjects = computed(() => ['', ...new Set([...WRONG_QUESTION_SUBJECTS, ...wrongList.value.map(q => q.subject || '未分类'), ...savedQuestions.value.map(q => q.card.subject || '未分类'), '未分类'])])
const mobileBooks = computed<Array<{key:string; id?:number; subject?:string; label:string; count:number}>>(() => isPreview.value
  ? [...new Set(['数学', '语文', '英语', '科学', ...subjects.value.filter(Boolean)])].map(subject => ({key:subject,subject,label:subject,count:wrongList.value.filter(q => (q.subject || '未分类') === subject).length})).concat({key:'all',subject:'',label:'全部',count:wrongList.value.length})
  : [...subjects.value.filter(Boolean).map(subject => ({key:`subject:${subject}`,subject,label:subject === '未分类' ? '未分类错题' : subject,count:wrongList.value.filter(q => (q.subject || '未分类') === subject).length + savedQuestions.value.filter(q => (q.card.subject || '未分类') === subject).length})), ...notebooks.value.map(book => ({key:String(book.id),id:book.id,label:book.name,count:book.count + savedQuestions.value.filter(q => q.notebookId === book.id).length})), {key:'unfiled',label:'未归档',count:wrongList.value.filter(q => q.notebookId == null).length + savedQuestions.value.filter(q => q.notebookId == null).length}, {key:'all',label:'全部',count:wrongList.value.length + savedQuestions.value.length}])
const mobileBookGroups = computed(() => [
  { label: '', books: mobileBooks.value.filter(book => book.subject !== undefined || book.key === 'all') },
  { label: '个人错题本（手动整理）', books: mobileBooks.value.filter(book => book.id !== undefined || book.key === 'unfiled').map(book => book.key === 'unfiled' ? { ...book, label: '未加入个人本' } : book) },
].filter(group => group.books.length))
const savedInBook = computed(() => savedQuestions.value.filter(item =>
  (!filterSubject.value || (item.card.subject || '未分类') === filterSubject.value)
  && (!notebookFilter.value || (notebookFilter.value === 'unfiled' ? item.notebookId == null : String(item.notebookId) === notebookFilter.value))))
const filteredSaved = computed(() => reviewDueOnly.value || (filterStatus.value !== 'saved' && filterStatus.value !== 'all') || knowledgePointFilter.value ? [] : savedInBook.value)
let savedReadRun = 0
async function loadSavedQuestions(stillViewing?: () => boolean) {
  if (isPreview.value) return
  const epoch = captureSessionEpoch(), run = ++savedReadRun
  // 桌面列表重试时仍能打开已读取的题，辅导失败后的新回读优先。
  const ownsRead = () => current(epoch) && (mobileViewport.value || run === savedReadRun)
  savedLoading.value = true
  try {
    const items = await photoStudyApi.favorites()
    if (!ownsRead() || (stillViewing && !stillViewing())) return
    savedQuestions.value = items.filter(item => !!item.card && !!item.assessment)
    savedError.value = ''
  } catch { if (ownsRead() && (!stillViewing || stillViewing())) savedError.value = '收藏题暂时没有加载出来。' }
  finally { if (ownsRead()) savedLoading.value = false }
}
async function learnSavedQuestion(item: PhotoSavedQuestion) {
  const mobile = mobileViewport.value
  if (mobile ? savedBusy.value : openingSaved.value.has(item.id)) return
  const epoch = captureSessionEpoch(), origin = router.currentRoute.value
  // Closing and reopening even the same question is a different navigation.
  const stillViewing = () => current(epoch) && (mobile ||
    (router.currentRoute.value === origin && viewedSavedQuestion.value?.id === item.id))
  openingSaved.value.add(item.id)
  failedSavedOpen.value = null
  if (mobile) savedError.value = ''
  try {
    const sessionId = item.sessionId || (await photoStudyApi.teacher(item.id, { requestId: crypto.randomUUID(), expectedRevision: item.revision, expectedBatchRevision: item.batchRevision })).sessionId
    // A late success can be reused on the next explicit click, only on the original list item.
    if (!mobile && current(epoch) && !item.sessionId && savedQuestions.value.includes(item)) item.sessionId = sessionId
    if (stillViewing()) await router.push({ name: 'StudentPhotoSessionCoach', params: { sessionId }, query: { returnTo: route.fullPath, candidate: item.id } })
  } catch {
    if (!stillViewing()) return
    await loadSavedQuestions(stillViewing)
    if (!stillViewing()) return
    if (mobile) savedError.value = savedOpenMessage
    else failedSavedOpen.value = item.id
  } finally { if (current(epoch)) openingSaved.value.delete(item.id) }
}
const questionsInBook = computed(() => wrongList.value.filter(q => (!filterSubject.value || (q.subject || '未分类') === filterSubject.value)
  && (!notebookFilter.value || (notebookFilter.value === 'unfiled' ? q.notebookId == null : String(q.notebookId) === notebookFilter.value))))
const knowledgePointGroups = computed(() => mobileViewport.value || isPreview.value ? [] : groupWrongQuestionsByKnowledgePoint(questionsInBook.value))
const knowledgePointFilter = computed(() => filterStatus.value === 'saved' ? '' : knowledgePointGroups.value.find(point => point.ref === route.query.knowledgePoint)?.ref ?? '')
const matchingQuestions = computed(() => {
  const ref = knowledgePointFilter.value
  return ref ? questionsInBook.value.filter(question => question.catalogKnowledgePoints?.some(point => point.ref === ref)) : questionsInBook.value
})
const filteredList = computed(() => {
  if (reviewDueOnly.value) {
    return wrongList.value
      .filter(question => question.isResolved && question.reviewSchedule?.next?.isDue)
      .sort((a, b) => (a.reviewSchedule?.next?.dueDate ?? '').localeCompare(b.reviewSchedule?.next?.dueDate ?? '') || a.id - b.id)
  }
  const questions = matchingQuestions.value.filter(q => filterStatus.value !== 'saved' && (filterStatus.value === 'all' || q.isResolved === (filterStatus.value === 'resolved')))
  return mobileViewport.value || isPreview.value ? questions : prioritizeWrongQuestions(questions)
})
const questionList = ref<HTMLElement | null>(null)
const pageSize = 24
const paginateDesktop = computed(() => !mobileViewport.value && !isPreview.value && !reviewDueOnly.value)
function savedCountUnknown(status: Status) {
  return paginateDesktop.value && (savedLoading.value || !!savedError.value)
    && (status === 'saved' || (status === 'all' && !knowledgePointFilter.value))
}
const incompleteSavedList = computed(() => !archiveMode.value && savedCountUnknown(filterStatus.value))
const pageItemCount = computed(() => filteredList.value.length + (archiveMode.value ? 0 : filteredSaved.value.length))
const pageCount = computed(() => Math.max(1, Math.ceil(pageItemCount.value / pageSize)))
const currentPage = computed(() => {
  const queryPage = route.query.page
  const page = typeof queryPage === 'string' && /^[1-9]\d*$/.test(queryPage) ? Number(queryPage) : 1
  return Number.isSafeInteger(page) ? Math.min(page, pageCount.value) : 1
})
const pageStart = computed(() => (currentPage.value - 1) * pageSize)
const pageQuestions = computed(() => paginateDesktop.value
  ? filteredList.value.slice(pageStart.value, pageStart.value + pageSize)
  : filteredList.value)
const pageSaved = computed(() => {
  if (!paginateDesktop.value) return filteredSaved.value
  const start = pageStart.value - filteredList.value.length
  return filteredSaved.value.slice(Math.max(0, start), Math.max(0, start + pageSize))
})
// Opening a drawer changes the route but leaves the same 24 previews in view.
// Keep only this page's rendered sources, never an answer or a student ID.
const listMarkdown = new Map<string, string>()
watch([pageQuestions, pageSaved], () => listMarkdown.clear())
function renderListMarkdown(source: string) {
  if (!paginateDesktop.value) return renderRichMarkdown(source)
  const html = listMarkdown.get(source)
  if (html !== undefined) return html
  const rendered = renderRichMarkdown(source)
  listMarkdown.set(source, rendered)
  return rendered
}
async function changePage(page: number) {
  if (page < 1 || page > pageCount.value || submitting.value || archiving.value) return
  const failure = await router.replace({ query: { ...route.query, page: page === 1 ? undefined : String(page) } })
  if (!failure) questionList.value?.scrollIntoView({ block: 'start' })
}
const viewedSavedQuestion = computed(() => mobileViewport.value ? undefined : savedQuestions.value.find(item => 'saved:' + item.id === route.query.detail))
const openingViewedSaved = computed(() => !!viewedSavedQuestion.value && openingSaved.value.has(viewedSavedQuestion.value.id))
const desktopDrawerQuestion = computed(() => viewedSavedQuestion.value?.card || viewedQuestion.value)
function openSavedDetail(id: string) {
  failedSavedOpen.value = null
  void router.push({ query: { ...route.query, detail: 'saved:' + id } })
}
const selected = computed(() => wrongList.value.find(q => q.id === selectedId.value))
const nextInFilter = computed(() => {
  const index = wrongList.value.findIndex(q => q.id === selectedId.value)
  const visibleIds = new Set(filteredList.value.map(q => q.id))
  return wrongList.value.slice(index + 1).find(q => q.id !== selectedId.value && visibleIds.has(q.id))
    || wrongList.value.slice(0, Math.max(0, index)).find(q => visibleIds.has(q.id))
})
const detailHeading = ref<HTMLElement | null>(null)
const reviewState = ref<'idle' | 'loading' | 'ready' | 'failed'>('idle')
const reviewQuestion = ref<ReviewQuestion | null>(null)
const singleAnswer = ref('')
const chosenAnswers = ref<string[]>([])
const textAnswer = ref('')
const displayedOptions = computed(() => !scheduledReview.value && selected.value?.options.length ? selected.value.options : reviewQuestion.value?.options || [])
const displayedQuestionType = computed(() => (!scheduledReview.value && selected.value?.questionType) || reviewQuestion.value?.type || '')
const multiAnswer = computed(() => {
  if (displayedQuestionType.value !== 'multiple_choice') return { answer: '', unsupported: false }
  if (scheduledReview.value) return { answer: chosenAnswers.value.join(','), unsupported: false }
  try {
    return { answer: encodeLegacyMultiChoiceAnswer(chosenAnswers.value, displayedOptions.value, selected.value?.correctAnswer || ''), unsupported: false }
  } catch { return { answer: '', unsupported: true } }
})
const answer = computed(() => displayedQuestionType.value === 'multiple_choice' ? multiAnswer.value.answer : !displayedOptions.value.length ? textAnswer.value : singleAnswer.value)
const reviewResult = ref<ReviewOutcome | null>(null)
const reflectionReceipt = ref<ReflectionReceipt | null>(null)
const submitting = ref(false)
const submitError = ref('')
const reviewConflict = ref(false)
const reviewScheduleLoading = ref(false)
const reviewScheduleError = ref('')
const reviewIntent = ref<Pick<WrongQuestionReviewSchedule, 'cycleId' | 'completedThrough'> | null>(null)
const aiState = ref<'idle' | 'loading' | 'failed'>('idle')
const aiAnalysis = ref('')
const uploadedTraining = ref<{ attempt: number; questions: Array<{ id: number; title: string; options: Array<{ label: string; content: string }> }> } | null>(null)
const uploadedAnswers = ref<Record<number, string>>({})
const trainingBusy = ref(false)
const trainingMessage = ref('')
const trainingMastered = ref(false)
const allUploadedAnswered = computed(() => !!uploadedTraining.value && uploadedTraining.value.questions.every(item => uploadedAnswers.value[item.id]?.trim()))
const submissionKeys = new Map<string, string>()
const viewedQuestions = new Set<number>()
let listRun = 0
let reviewRun = 0
let aiRun = 0
let disposed = false

function unwrap(value: unknown): unknown {
  return typeof value === 'object' && value !== null && 'data' in value ? value.data : value
}
function current(epoch: number) { return !disposed && isSessionEpochCurrent(epoch) }
const statusCounts = computed(() => {
  const total = matchingQuestions.value.length
  const resolved = matchingQuestions.value.filter(question => question.isResolved).length
  const saved = savedInBook.value.length
  return { pending: total - resolved, resolved, saved, all: total + (knowledgePointFilter.value ? 0 : saved) }
})
function statusCount(status: Status) { return savedCountUnknown(status) ? '—' : statusCounts.value[status] }
function formatDate(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' })
}
function reviewDates(schedule: WrongQuestionReviewSchedule) {
  const dates = `第 3 天 ${schedule.firstDate} · 第 7 天 ${schedule.finalDate}`
  if (!schedule.next) return `${dates} · 回顾已完成`
  return `${dates} · ${schedule.next.isDue ? '待回顾' : '可提前回顾'}`
}
function knowledgePointStatusLabel(question: WrongQuestionItem) {
  return question.knowledgePointStatus === 'matched' ? '已关联' : question.knowledgePointStatus === 'pending' ? '待确认' : '待补充'
}
function resetReview() {
  ++aiRun
  aiState.value = 'idle'
  aiAnalysis.value = ''
  showAnalysis.value = false
  showSourceImage.value = false
  ++reviewRun
  reviewState.value = 'idle'
  reviewQuestion.value = null
  singleAnswer.value = ''
  chosenAnswers.value = []
  textAnswer.value = ''
  reviewResult.value = null
  reflectionReceipt.value = null
  submitError.value = ''
  reviewConflict.value = false
  reviewScheduleLoading.value = false
  reviewScheduleError.value = ''
  reviewIntent.value = null
  submissionKeys.clear()
  uploadedTraining.value = null
  uploadedAnswers.value = {}
  trainingMessage.value = ''
  trainingMastered.value = false
}
function recordQuestionView(id: number) {
  if (isPreview.value || viewedQuestions.has(id)) return
  viewedQuestions.add(id)
  trackProductEvent('wrong_book', 'question_viewed', id)
}
function selectQuestion(id: number | null, openMobile = false) {
  if (submitting.value) return
  if (openMobile && id !== null && (!isPreview.value || window.matchMedia('(max-width: 768px)').matches)) {
    const epoch = captureSessionEpoch()
    void router.push({query:{...route.query,detail:String(id)}}).then(failure => {
      if (!failure && current(epoch) && viewedQuestion.value?.id === id) recordQuestionView(id)
    })
    return
  }
  resetReview()
  selectedId.value = id
  if (id !== null) recordQuestionView(id)
  mobileDetail.value = openMobile && id !== null
  if (selected.value) void startReview(selected.value)
  if (openMobile) revealQuestion()
}
function revealQuestion() {
  void nextTick(() => {
    detailHeading.value?.scrollIntoView({ block: 'start' })
    detailHeading.value?.focus({ preventScroll: true })
  })
}
function openScheduledReview(id: number) {
  void router.push({ query: { ...route.query, detail: undefined, review: String(id) } })
}
function openReflection(range: ReflectionRange) {
  void router.push({ query: { ...route.query, detail: undefined, review: undefined, reflection: range } })
}
function closeReflection() {
  void router.push({ query: { ...route.query, detail: undefined, review: undefined, reflection: undefined } })
}
async function loadReflection(range: ReflectionRange | null) {
  const run = ++reflectionRun
  reflectionState.value = { status: 'loading' }
  if (!range) return
  const epoch = captureSessionEpoch()
  try {
    const overview = await getWrongQuestionReflection(range)
    if (!current(epoch) || run !== reflectionRun) return
    reflectionState.value = { status: 'ready', overview }
    if (scheduledReview.value) syncSelection()
  } catch {
    if (current(epoch) && run === reflectionRun) reflectionState.value = { status: 'failed' }
  }
}
function returnToList() {
  if (!scheduledReview.value) {
    const position = listPosition
    listPosition = undefined
    selectQuestion(null)
    if (position) void nextTick(() => { position.container.scrollTop = position.top })
    return
  }
  if (reflectionRange.value) {
    void router.replace({ query: { ...route.query, review: undefined } })
    return
  }
  if (route.query.from === 'today') { void router.push('/student/dashboard#today-learning'); return }
  if (route.query.from === 'home') {
    void router.push(route.query.home === 'mobile' ? '/student/mobile-tools' : '/student/dashboard')
    return
  }
  const refreshDueList = reviewDueOnly.value && !!reviewScheduleError.value
  void router.replace({ query: { ...route.query, review: undefined } }).then(() => {
    if (refreshDueList) void loadWrongQuestions()
  })
}
function syncSelection() {
  if (submitting.value) return
  if (!scheduledReview.value || loadState.value !== 'ready') { selectQuestion(null); return }
  const question = wrongList.value.find(item => String(item.id) === scheduledId.value)
  if (!question) { selectQuestion(null); return }
  const next = question?.reviewSchedule?.next
  if (reflectionRange.value) {
    const state = reflectionState.value
    const canPractice = state.status === 'ready'
      && state.overview.range === reflectionRange.value
      && state.overview.items.some(item => item.id === question.id && item.questionId === question.questionId && item.canPractice)
    if (!canPractice) { selectQuestion(null); return }
    if (selectedId.value === question.id) return
  } else {
    const requiresDue = reviewDueOnly.value || route.query.from === 'home' || route.query.from === 'today'
    if (!question.isResolved || !next || (requiresDue && !next.isDue)) { selectQuestion(null); return }
  }
  selectQuestion(question.id)
  mobileDetail.value = true
  revealQuestion()
}
watch(() => route.query.review, () => {
  if (reflectionRange.value && scheduledReview.value) { void loadWrongQuestions(); return }
  syncSelection()
})
function changeStatus(status: Status) {
  if (archiving.value) return
  if (!isPreview.value && status !== filterStatus.value) {
    void router.replace({ query: { ...route.query, status, detail: undefined, page: undefined } })
    return
  }
  resetListArchive()
  archiveMessage.value = ''
  filterStatus.value = status
  syncSelection()
}
watch([
  () => route.query.book,
  () => route.query.subject,
  () => route.query.status,
  () => route.query.notebook,
  () => route.query.knowledgePoint,
  () => route.query.reviewDue,
], () => {
  resetListArchive(); archiveMessage.value = ''
  filterSubject.value = typeof route.query.subject === 'string' ? route.query.subject : ''
  filterStatus.value = route.query.status === 'all' ? 'all' : route.query.status === 'resolved' ? 'resolved' : route.query.status === 'saved' ? 'saved' : 'pending'
  syncSelection()
}, { immediate: true })

async function loadWrongQuestions() {
  if (submitting.value) return
  const run = ++listRun
  const epoch = captureSessionEpoch()
  loadState.value = 'loading'
  selectQuestion(null)
  try {
    if (isPreview.value) {
      wrongList.value = props.previewItems || []; loadState.value = 'ready'; syncSelection(); return
    }
    const response = await request.get('/student/wrong-questions')
    if (!current(epoch) || run !== listRun) return
    wrongList.value = decodeWrongQuestionList(unwrap(response))
    if (!subjects.value.includes(filterSubject.value) && !mobileBooks.value.some(book => book.subject === filterSubject.value)) filterSubject.value = ''
    loadState.value = 'ready'
    syncSelection()
  } catch {
    if (!current(epoch) || run !== listRun) return
    wrongList.value = []
    loadState.value = 'failed'
  }
}
function reloadPractice() {
  void loadWrongQuestions()
  if (reflectionRange.value && reflectionState.value.status === 'failed') void loadReflection(reflectionRange.value)
}
let listPosition: { container: Element; top: number } | undefined
function openCard(question: WrongQuestionItem) {
  if (!mobileViewport.value && !isPreview.value && filterStatus.value === 'pending' && question.canCorrectOriginal) {
    if (!selected.value) {
      const scroller = questionList.value?.closest('.content-body') || document.scrollingElement
      if (scroller) listPosition = { container: scroller, top: scroller.scrollTop }
    }
    selectQuestion(question.id)
    mobileDetail.value = true
    revealQuestion()
  } else {
    selectQuestion(question.id, true)
  }
}
async function startReview(question: WrongQuestionItem) {
  if (submitting.value) return
  resetReview()
  const run = ++reviewRun
  const epoch = captureSessionEpoch()
  reviewState.value = 'loading'
  try {
    if (scheduledReview.value) {
      const schedule = question.reviewSchedule
      if (schedule?.next) reviewIntent.value = { cycleId: schedule.cycleId, completedThrough: schedule.completedThrough }
      else if (!reflectionRange.value) return
    }
    if (isPreview.value) {
      reviewQuestion.value = { id: question.questionId, title: question.title, type: question.questionType, options: question.options }
      reviewState.value = 'ready'; return
    }
    const response = await request.get(`/student/questions/${question.questionId}`)
    if (!current(epoch) || run !== reviewRun || selectedId.value !== question.id) return
    reviewQuestion.value = decodeReviewQuestion(unwrap(response), question.questionId)
    reviewState.value = 'ready'
    if (!scheduledReview.value) void loadUploadedTraining(question.id)
  } catch {
    if (current(epoch) && run === reviewRun) reviewState.value = 'failed'
  }
}
async function loadUploadedTraining(wrongQuestionId: number) {
  try {
    const value = unwrap(await request.get(`/student/wrong-questions/${wrongQuestionId}/upload-training`)) as any
    if (scheduledReview.value || selectedId.value !== wrongQuestionId || !value || !Array.isArray(value.questions) || value.questions.length !== 5) return
    uploadedTraining.value = value
    uploadedAnswers.value = {}
  } catch { /* Regular wrong questions do not have an upload-training set. */ }
}
async function submitUploadedTraining() {
  const wrong = selected.value
  if (!wrong || !uploadedTraining.value || trainingBusy.value || !allUploadedAnswered.value) return
  trainingBusy.value = true
  trainingMessage.value = ''
  try {
    const outcome = unwrap(await request.post(`/student/wrong-questions/${wrong.id}/upload-training`, { answers: uploadedTraining.value.questions.map(item => ({ questionId: item.id, answer: uploadedAnswers.value[item.id] })) })) as any
    trainingMastered.value = outcome?.mastered === true
    trainingMessage.value = trainingMastered.value ? '5 题全部正确，这道错题已标记为已掌握。' : '本轮已记录，AI 已生成下一轮 5 题，请继续练习。'
    await loadWrongQuestions()
    if (!trainingMastered.value) await loadUploadedTraining(wrong.id)
  } catch { trainingMastered.value = false; trainingMessage.value = '提交失败，答案仍保留，请重试。' } finally { trainingBusy.value = false }
}
async function refreshReviewSchedule() {
  const question = selected.value
  if (!question || reviewScheduleLoading.value) return
  const epoch = captureSessionEpoch()
  const run = reviewRun
  reviewScheduleError.value = ''
  reviewScheduleLoading.value = true
  try {
    const response = await request.get('/student/wrong-questions')
    if (!current(epoch) || run !== reviewRun) return
    const latestQuestions = decodeWrongQuestionList(unwrap(response))
    const latest = latestQuestions.find(item => item.id === question.id)
    if (!latest) throw new Error('wrong_question_missing')
    if (reviewDueOnly.value) wrongList.value = latestQuestions
    else question.reviewSchedule = latest.reviewSchedule
    if (reviewConflict.value) {
      const intent = reviewIntent.value
      const schedule = latest.reviewSchedule
      const unchanged = intent
        ? latest.isResolved && schedule?.next && intent.cycleId === schedule.cycleId && intent.completedThrough === schedule.completedThrough
        : reflectionRange.value && !schedule?.next
      if (unchanged) {
        reviewConflict.value = false
      } else {
        submitError.value = '这道题的回顾安排已经变更。你的答案仍保留在本页，请从入口重新打开最新安排。'
      }
    }
  } catch {
    if (current(epoch) && run === reviewRun) reviewScheduleError.value = '暂时无法读取回顾安排，请重试读取。'
  } finally {
    if (current(epoch) && run === reviewRun) reviewScheduleLoading.value = false
  }
}
async function submitReview() {
  if (isPreview.value) { emit('login-required'); return }
  const question = selected.value
  const reflection = !!reflectionRange.value
  const intent = reviewIntent.value
  if (submitting.value || reviewConflict.value || reviewResult.value || reflectionReceipt.value || !answer.value.trim() || !question || reviewState.value !== 'ready' || (scheduledReview.value && !reflection && !intent)) return
  const epoch = captureSessionEpoch()
  const run = reviewRun
  const submittedAnswer = answer.value
  let key = submissionKeys.get(submittedAnswer)
  if (!key) { key = crypto.randomUUID(); submissionKeys.set(submittedAnswer, key) }
  let reflectionSaved = false
  submitting.value = true
  submitError.value = ''
  try {
    const response = await request.post(`/student/wrong-questions/${question.id}/review`, {
      answer: submittedAnswer,
      ...(reflection ? { reflection: true } : {}),
      ...(intent ? { review: intent } : {}),
    }, { headers: { 'Idempotency-Key': key } })
    if (!current(epoch) || run !== reviewRun || selectedId.value !== question.id) return
    const result = unwrap(response)
    const submitted = reflection ? decodeReflectionSubmission(result) : null
    reflectionReceipt.value = submitted?.receipt ?? null
    reflectionSaved = !!submitted
    submissionKeys.clear()
    if (submitted && !submitted.outcome) return
    const outcome = submitted?.outcome ?? decodeReviewOutcome(result)
    reviewResult.value = outcome
    question.isResolved = outcome.resolved
    if (outcome.resolved) delete question.canCorrectOriginal
    question.wrongCount = outcome.wrongCount
    if (reflection || intent || outcome.resolved) await refreshReviewSchedule()
  } catch (error) {
    if (!current(epoch) || run !== reviewRun) return
    reviewConflict.value = (reflection || !!intent) && isAxiosError(error) && error.response?.status === 409
    submitError.value = reviewConflict.value
      ? '本次回顾未得到确认，你的答案已保留。请重新读取回顾安排。'
      : '暂未收到提交结果，你的答案已保留，请重试。'
  } finally {
    if (!disposed && run === reviewRun) {
      submitting.value = false
      if ((reflection || intent) && String(question.id) !== scheduledId.value) syncSelection()
      if (reflectionSaved && current(epoch) && reflectionRange.value && !scheduledReview.value) {
        void loadReflection(reflectionRange.value)
      }
    }
  }
}
function nextQuestion() {
  const next = nextInFilter.value
  if (next) openCard(next)
  else returnToList()
}
async function askAiAnalysis(question: WrongQuestionItem) {
  if (isPreview.value) { emit('login-required'); return }
  if (!reviewResult.value || selectedId.value !== question.id || aiState.value === 'loading') return
  const run = ++aiRun
  const epoch = captureSessionEpoch()
  aiState.value = 'loading'
  aiAnalysis.value = ''
  try {
    const response = await request.post(`/student/wrong-questions/${question.id}/ai-analysis`, { questionTitle: question.title, questionType: question.questionType, userAnswer: answer.value, correctAnswer: reviewResult.value.correctAnswer, options: reviewQuestion.value?.options || question.options, analysis: reviewResult.value.analysis })
    if (!current(epoch) || run !== aiRun || selectedId.value !== question.id) return
    const result = unwrap(response)
    if (!result || typeof result !== 'object' || !('analysis' in result) || typeof result.analysis !== 'string' || !result.analysis.trim()) throw new Error('empty_analysis')
    aiAnalysis.value = result.analysis
    aiState.value = 'idle'
  } catch {
    if (current(epoch) && run === aiRun) aiState.value = 'failed'
  }
}
const unsubscribe = subscribeSessionEpoch(() => {
  collectedQuestionIds.value = []
  resetListArchive(); archiveMessage.value = ''; archiving.value = false
  ++listRun
  ++notebookRun
  ++reflectionRun
  reflectionState.value = { status: 'loading' }
  notebooks.value = []
  notebookState.value = 'loading'
  createNotebookOpen.value = false
  latestDraft.value = null
  sources.value = []; sourcesOpen.value = false; sourcesError.value = ''
  submitting.value = false
  selectQuestion(null)
  wrongList.value = []; savedQuestions.value = []; savedError.value = ''; openingSaved.value.clear()
  savedLoading.value = false; failedSavedOpen.value = null
  loadState.value = 'loading'
})
watch([reflectionRange, scheduledReview], ([range, active], previous) => {
  if (!active || range !== previous?.[0]) void loadReflection(range)
}, { immediate: true })
onMounted(() => { document.addEventListener('pointerdown', outsideFilters); window.addEventListener('resize', updateMobileViewport); void loadSavedQuestions(); void loadWrongQuestions(); void loadNotebooks(); void loadDraft() })
onUnmounted(() => { document.removeEventListener('pointerdown', outsideFilters); window.removeEventListener('resize', updateMobileViewport); disposed = true; ++listRun; ++reviewRun; ++reflectionRun; ++aiRun; unsubscribe() })
</script>

<style scoped>
.scheduled-review .book-toolbar,.due-review-mode .book-toolbar { display:none; }
.reflection-entry { justify-self:end; min-height:44px; }
.due-review-heading { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px 12px; margin-bottom:12px; }
.due-review-heading h2 { margin:0; font-size:20px; }
.due-review-heading a { display:inline-flex; align-items:center; min-height:44px; padding:0 8px; color:var(--color-brand-ink); }
.due-review-heading a:focus-visible { outline:3px solid var(--color-focus-ring); outline-offset:3px; }
.review-schedule { color:var(--color-text-secondary); font-size:13px; line-height:1.6; }
.review-schedule p { margin:0; }
.review-row-actions { display:flex; flex-wrap:wrap; align-items:center; gap:4px 10px; margin-top:8px; }
.review-row-actions button { min-height:44px; }
.list-archive { display:flex; flex-wrap:wrap; align-items:center; gap:12px; min-width:0; }
.list-archive .el-select { width:240px; max-width:100%; min-width:0; }
.list-archive :deep(.el-select__wrapper), .list-archive :deep(.el-select-dropdown__item), .list-archive .el-button, [data-testid=list-archive-start] { min-height:44px; }
.list-archive .el-button { margin-left:0; white-space:normal; height:auto; }
.list-archive p { flex-basis:100%; margin:0; color:var(--color-danger); }
.archive-check { color:var(--color-secondary-dark); font-weight:600; }
.archive-message { color:var(--color-text-primary); }
.list-archive :deep(.el-select__wrapper.is-focused), .list-archive .el-button:focus-visible { outline:2px solid var(--color-focus-ring); outline-offset:2px; }
@media(max-width:768px) { .list-archive { gap:8px; padding:12px; } .list-archive .el-select { width:100%; } .list-archive .el-button { flex:1 1 120px; } }
.capture-history{display:flex;gap:8px;justify-content:flex-start}.upload-sources{display:grid;gap:10px;padding:12px;border:1px solid var(--color-border);border-radius:10px}.source-history-toggle{white-space:nowrap}.upload-sources>div{display:grid;gap:8px}.upload-sources .source-group{display:flex;gap:12px;justify-content:space-between;flex-wrap:wrap;padding:14px;text-align:left}.source-group span{font-size:14px}.source-group small{color:var(--color-text-secondary)}

.notebook-heading { display:flex; justify-content:space-between; align-items:center; gap:12px; }
.notebook-heading button { min-height:44px; white-space:nowrap; }
.notebook-picker, .knowledge-point-picker { width:200px; min-width:0; --el-border-color:var(--color-control-border); --el-border-color-hover:var(--color-secondary); --el-color-primary:var(--color-secondary-dark); }
.notebook-picker :deep(.el-select__wrapper), .knowledge-point-picker :deep(.el-select__wrapper) { min-height:44px; border-radius:var(--radius-button); background:var(--color-bg-card); }
.notebook-picker :deep(.el-select__placeholder), .knowledge-point-picker :deep(.el-select__placeholder) { color:var(--color-text-primary); }
.notebook-picker :deep(.el-select__input:focus-visible), .knowledge-point-picker :deep(.el-select__input:focus-visible) { outline:none; }
:global(.wrongbook-picker-menu) { max-width:calc(100vw - 32px); --el-color-primary:var(--color-secondary-dark); }
:global(.wrongbook-picker-menu .el-select-dropdown__item) { min-height:44px; display:flex; align-items:center; }
:global(.wrongbook-picker-menu .el-select-dropdown__item span) { overflow:hidden; text-overflow:ellipsis; }
.create-notebook-option { width:100%; min-height:44px; text-align:left; color:var(--color-secondary-dark); }
.notebook-detail-back { min-height:44px; justify-self:start; }
.notebook-detail-header { display:grid; grid-template-columns:auto 1fr 44px; align-items:center; width:100%; position:relative; gap:8px; text-align:center; }
.notebook-more { width:44px; min-height:44px; font-size:24px; }
.notebook-detail-more { position:absolute; top:100%; right:0; z-index:5; width:min(260px,calc(100vw - 32px)); box-sizing:border-box; padding:16px; text-align:left; border:1px solid var(--color-border); border-radius:12px; background:var(--color-bg-card,#fff); box-shadow:0 8px 24px rgb(0 0 0 / 12%); font-size:16px; }
.notebook-detail-more select { display:block; width:100%; min-height:44px; margin:8px 0; font:inherit; }
.notebook-detail-more button { min-height:44px; }
.notebook-learn { width:100%; min-height:50px; border-radius:14px; }
/* 折叠区：原题图片 / 知识点 / 答案解析 默认收起，保持详情首屏轻量 */
.split-repair { padding: 14px 16px; }
.split-repair p { margin: 8px 0 0; line-height: 1.5; }
.detail-fold { border:1px solid var(--color-border); border-radius:14px; background:var(--color-bg-card,#fff); overflow:hidden; transition:border-color .16s ease; }
.detail-fold[open] { border-color:color-mix(in srgb, var(--color-secondary) 40%, var(--color-border)); }
.detail-fold > summary { display:flex; align-items:center; gap:10px; min-height:56px; padding:10px 16px; font-size:15px; font-weight:600; cursor:pointer; list-style:none; }
.detail-fold > summary::-webkit-details-marker { display:none; }
.detail-fold > summary::after { content:''; margin-left:auto; flex:0 0 auto; width:8px; height:8px; border-right:2px solid var(--color-text-secondary); border-bottom:2px solid var(--color-text-secondary); transform:rotate(45deg); translate:0 -2px; transition:transform .18s ease, translate .18s ease; }
.detail-fold[open] > summary::after { transform:rotate(225deg); translate:0 2px; }
@media(hover:hover) { .detail-fold > summary:hover { background:color-mix(in srgb, var(--color-secondary-bg) 36%, transparent); } }
.detail-fold > summary:focus-visible { outline:3px solid var(--color-focus-ring); outline-offset:-3px; }
.detail-fold[open] > summary { border-bottom:1px solid color-mix(in srgb, var(--color-border) 55%, transparent); }
.detail-fold > :not(summary) { margin:14px 16px 16px; }
.source-image-fold > summary .fold-thumb { flex:0 0 auto; width:96px; height:60px; overflow:hidden; border:1px solid color-mix(in srgb, var(--color-border) 70%, transparent); border-radius:10px; background:var(--color-secondary-bg); }
.source-image-fold > summary .fold-thumb :deep(img) { width:100%; height:100%; max-height:none; object-fit:cover; }
.source-image-fold > summary .fold-thumb :deep(> span) { display:block; padding:4px; font-size:11px; }
.fold-status { flex:0 0 auto; padding:2px 9px; border-radius:999px; background:var(--color-secondary-bg); color:var(--color-secondary-dark); font-size:12px; font-weight:400; line-height:1.6; }
.fold-status.status-pending { background:#fff0d6; color:#956117; }
.fold-status.status-missing { background:#edf0ea; color:#73806d; }
.fold-tags { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:var(--color-text-secondary); font-size:13px; font-weight:400; }
.detail-meta { display:flex; align-items:center; justify-content:space-between; gap:10px; padding:0 2px; color:var(--color-text-secondary); font-size:13px; }
.detail-meta .subject { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-weight:600; color:var(--color-text-primary); }
.detail-meta small { flex:0 0 auto; display:inline-flex; align-items:center; gap:6px; padding:3px 10px; border-radius:999px; background:var(--color-secondary-bg); color:var(--color-secondary-dark); font-size:12px; }
.detail-meta small::before { content:''; width:6px; height:6px; border-radius:50%; background:var(--color-success,#527436); }
@media(max-width:768px) {
  :global(.notebook-detail-drawer .el-drawer__header) { padding:8px 16px; margin-bottom:0; border-bottom:1px solid var(--color-border); overflow:visible; }
  :global(.notebook-detail-drawer .el-drawer__body) { padding:16px; min-height:0; }
  :global(.notebook-detail-drawer .el-drawer__footer) { padding:12px 16px max(12px,env(safe-area-inset-bottom)); border-top:1px solid var(--color-border); }
  .notebook-detail-header { grid-template-columns:44px 1fr 44px; }
  .notebook-detail-back { width:44px; padding:0; }
  .desktop-original-answer { display:none; }
  .notebook-question-detail :deep(.original-image) { margin:0; padding:0; border:0; }
  .notebook-question-detail :deep(.original-image .heading) { display:none; }
  .notebook-question-detail :deep(.preview img) { max-height:min(36dvh,280px); }
  .notebook-detail-header > strong { font-size:18px; }
  .notebook-detail-header .notebook-more { font-size:24px; }
  .notebook-learn { background:var(--color-mobile-notebook-soft) !important; color:var(--color-mobile-notebook-action) !important; border:0; box-shadow:none; }
}
.notebook-question-detail { display:grid; gap:14px; color:var(--color-text-primary); font-size:16px; line-height:1.75; overflow-wrap:anywhere; padding-bottom:env(safe-area-inset-bottom); }
.notebook-question-detail p { margin:0; }
.notebook-question-detail summary { cursor:pointer; }
.notebook-question-detail button { min-height:44px; }
.create-question-notebook.el-button { height:auto; min-height:44px; max-width:100%; margin-left:0; white-space:normal; text-align:left; transition-property:background-color,border-color,color; }
.create-question-notebook.el-button:focus-visible { outline:3px solid var(--color-focus-ring); outline-offset:3px; }
.notebook-question-detail select { display:block; max-width:100%; min-height:44px; margin:8px 0; font:inherit; }
@media (max-width:768px) { :global(.notebook-detail-drawer.el-drawer) { width:100vw !important; } .notebook-question-detail { color:var(--color-mobile-notebook-ink); } .notebook-question-detail .primary { background:var(--color-mobile-notebook-soft); color:var(--color-mobile-notebook-action); border:0; box-shadow:none; } }
.wrongbook-page { width: 100%; min-width: 0; color: var(--color-text-primary); display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; align-items: center; container: wrongbook / inline-size; }
.book-toolbar, .book-workspace, .page-message { grid-column: 1 / -1; }
.notebook-mobile{display:none}
button, input, textarea, select { font: inherit; }
button { cursor: pointer; }
button:disabled { cursor: default; opacity: .55; }
button:focus-visible, input:focus-visible, textarea:focus-visible, select:focus-visible { outline: 3px solid #4f7d26; outline-offset: 3px; }
.primary, .secondary, .quiet { border-radius: 10px; padding: 10px 17px; font-weight: 600; font-size: 14px; border: 1px solid transparent; }
.primary { background: #ee8500; color: #fff; }
.primary:hover:not(:disabled) { background: #cf7100; }
.secondary { background: #fff; border-color: #dbe4d0; color: #526740; }
.quiet { background: transparent; color: #68765d; }
.book-toolbar { display: grid; gap: 10px; padding: 4px 0 16px; border-bottom: 1px solid var(--color-border); }
.command-bar { display: flex; align-items: center; justify-content: space-between; gap: 20px; min-width: 0; }
.header-actions { display: flex; align-items: center; justify-content: flex-end; gap: 10px; min-width: 0; }
.header-actions .primary, .header-actions .secondary, .header-actions .quiet { white-space: nowrap; }
.start-correction { min-height:44px; padding: 10px 18px; border:0; box-shadow:var(--shadow-primary); }
.start-correction span { margin-left: 10px; }
.statuses { display: flex; align-items: center; gap: 4px; flex-shrink: 0; }
.statuses button { display: flex; align-items: center; justify-content: center; gap: 6px; min-height: 44px; padding: 8px 12px; white-space: nowrap; color: var(--color-text-secondary); background: transparent; border: 1px solid transparent; border-radius: var(--radius-button); font-size: 14px; transition: background-color .16s ease, color .16s ease, box-shadow .16s ease, transform .16s ease; }
.statuses button:hover:not(:disabled) { background: var(--color-secondary-bg); color: var(--color-secondary-dark); }
.statuses button.active { background: var(--color-secondary-bg); border-color: var(--color-border); color: var(--color-secondary-dark); font-weight: 700; box-shadow: none; }
.statuses button:active:not(:disabled) { transform: scale(.97); }
.statuses span { color: inherit; font-size: 13px; font-variant-numeric: tabular-nums; }
@media (prefers-reduced-motion: reduce) { .statuses button { transition: none; }.statuses button:active:not(:disabled) { transform: none; } }
.capture-action { min-height:44px; padding:10px 16px; border-color:var(--color-border); background:var(--color-secondary-bg); color:var(--color-secondary-dark); }
.capture-action:hover:not(:disabled) { border-color:var(--color-secondary); background:color-mix(in srgb, var(--color-secondary-bg) 76%, var(--color-secondary)); color:var(--color-secondary-dark); }
.book-workspace { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; align-items: start; }
.question-list { min-width: 0; background: #fff; border: 1px solid #e0e8d8; border-radius: 14px; overflow: hidden; }
.book-pagination { grid-column: 1 / -1; display: flex; align-items: center; justify-content: center; gap: 12px; padding: 12px 0; }
.question-row { display: block; width: 100%; padding: 18px; text-align: left; border: 0; border-bottom: 1px solid #edf0e8; border-left: 3px solid transparent; color: inherit; background: #fff; }
.question-row:last-child { border-bottom: 0; }
.question-row:hover:not(:disabled) { background: #f9fbf5; }
.question-row.selected { background: #f4f8ec; border-left-color: #e88a0b; }
.row-meta, .row-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 11px; color: #7d8971; }
.state-dot { white-space: nowrap; color: #9b660e; }
.state-dot::before { content: ''; display: inline-block; width: 5px; height: 5px; border-radius: 50%; background: currentColor; margin-right: 5px; vertical-align: middle; }
.state-dot.resolved { color: #5d8241; }
.row-title { display: flex; align-items: baseline; gap: 10px; margin: 12px 0; font-size: 14px; line-height: 1.65; }
.row-number { font-size: 11px; color: #9ba48f; flex: 0 0 auto; }
.row-title .rich-copy { min-width: 0; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.row-foot > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.row-foot time { white-space: nowrap; }
.question-detail { background: #fff; border: 1px solid #dfe7d6; border-radius: 14px; min-width: 0; position: sticky; top: 18px; }
.detail-top { display: flex; align-items: center; gap: 12px; border-bottom: 1px solid #edf0e8; padding: 16px 24px; font-size: 12px; color: #7d8972; }
.status-pill { margin-left: auto; border-radius: 20px; background: #fff2db; color: #9a620a; padding: 4px 9px; white-space: nowrap; }
.status-pill.resolved { background: #edf5e5; color: #527436; }
.detail-content { padding: 24px; }
.question-heading { scroll-margin-top: 18px; outline: none; display: flex; align-items: center; gap: 12px; margin-bottom: 20px; }
.question-heading h2 { font-size: 16px; font-weight: 600; margin: 0; }
.question-heading-actions { margin-left: auto; display: flex; align-items: center; gap: 12px; }
.question-heading-actions > span { font-size: 11px; color: #88937d; white-space: nowrap; }
.source-image-button { padding: 6px 0; font-size: 12px; white-space: nowrap; }
.knowledge-context { margin: 0 0 20px; padding: 14px 16px; border: 1px solid #dbe8cf; border-left: 4px solid #6d9a43; border-radius: 10px; background: #f7faf3; }
.knowledge-context.status-pending { border-color: #efd9aa; border-left-color: #d5901e; background: #fffaf0; }
.knowledge-context.status-missing { border-color: #e4e8df; border-left-color: #a6afa0; background: #fafbf9; }
.knowledge-context-heading { display: flex; align-items: center; justify-content: space-between; gap: 12px; color: #445a34; font-size: 13px; font-weight: 700; }
.knowledge-context-heading strong { border-radius: 999px; padding: 3px 8px; background: #e7f1dd; color: #47702b; font-size: 11px; white-space: nowrap; }
.status-pending .knowledge-context-heading strong { background: #fff0d6; color: #956117; }
.status-missing .knowledge-context-heading strong { background: #edf0ea; color: #73806d; }
.knowledge-chips { display: flex; flex-wrap: wrap; gap: 7px; margin-top: 10px; }
.knowledge-chips span { border-radius: 999px; padding: 4px 9px; background: #fff; border: 1px solid #cfe0bd; color: #47692f; font-size: 12px; line-height: 1.4; }
.status-pending .knowledge-chips span { border-color: #ecd29d; color: #8a641f; }
.knowledge-context p { margin: 9px 0 0; color: #718065; font-size: 12px; line-height: 1.7; }
.question-stem { font-size: 17px; line-height: 1.85; margin-bottom: 20px; }
.rich-copy { overflow-wrap: anywhere; min-width: 0; }
.rich-copy :deep(p) { margin: 0 0 .65em; }
.rich-copy :deep(p:last-child) { margin-bottom: 0; }
.rich-copy :deep(img) { max-width: 100%; height: auto; }
.rich-copy :deep(pre), .rich-copy :deep(.katex-display) { overflow-x: auto; max-width: 100%; }
.option-letter { flex: 0 0 18px; font-weight: 600; color: #687e51; }
.answer-comparison { margin: 18px 0; border: 1px solid #e0e8d8; border-radius: 10px; overflow: hidden; }
.answer-comparison > div { display: grid; grid-template-columns: 76px minmax(0, 1fr); gap: 14px; padding: 12px 16px; }
.answer-comparison > div + div { border-top: 1px solid #e0e8d8; }
.answer-comparison dt { color: #68765d; font-size: 12px; }
.answer-comparison dd { margin: 0; }
.answer-comparison .correct-answer { background: #f2f7eb; }
.answer-comparison .original-answer { color: #976040; background: #fcf5ef; }
.detail-actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-top: 22px; }
.practice-actions { background: #fff; padding: 12px 0; border-top: 1px solid #e0e8d8; }
.result-actions .primary { margin-left: auto; }
.analysis-panel { margin-top: 24px; padding: 18px; border-radius: 10px; background: #f5f8ef; font-size: 14px; line-height: 1.8; }
.analysis-panel h3, .question-context h3 { font-size: 13px; margin: 14px 0 10px; }
.analysis-panel h3:first-child { margin-top: 0; }
.analysis-panel button { margin-top: 18px; }
.ai-analysis { margin-top: 18px; border-top: 1px solid #dce5cf; padding-top: 16px; }
.uploaded-training { margin: 0 0 24px; padding: 18px; border: 1px solid #d7e4c9; border-radius: 12px; background: #f5f9ee; }
.uploaded-training h3 { margin: 4px 0 14px; font-size: 16px; }.training-kicker { margin: 0; color: #66854d; font-size: 12px; font-weight: 700; }.training-card { display: grid; gap: 10px; margin: 12px 0; padding: 14px; border: 1px solid #dfe7d6; border-radius: 10px; background: #fff; }.training-card > strong { color: #6c8058; font-size: 12px; }.training-message { color: #a04d31; }.training-message.success { color: #4b7b2a; }
.question-context { border-top: 1px solid #edf0e8; padding-top: 10px; margin-top: 28px; font-size: 12px; color: #76826a; }
.question-context summary { cursor: pointer; font-weight: 600; padding: 6px 0; }
.question-context dl { display: grid; grid-template-columns: 60px minmax(0, 1fr); gap: 8px 14px; line-height: 1.7; }
.question-context dt { color: #8e9883; }
.question-context dd { margin: 0; overflow-wrap: anywhere; }
.question-context small { display: block; margin-top: 4px; color: #9a782a; }
.page-message, .list-empty, .detail-placeholder { text-align: center; padding: 50px 20px; color: #7b8970; }
.page-message h2, .list-empty h3 { font-size: 17px; }
.page-message p, .list-empty p { font-size: 13px; line-height: 1.8; }
.review-workspace fieldset { border: 0; margin: 0; padding: 0; min-width: 0; }
.answer-help { font-size: 12px; color: #819172; margin: 0 0 12px; }
.answer-options { display: grid; gap: 10px; }
.answer-option { display: flex; align-items: baseline; gap: 10px; border: 1px solid #dfe7d6; border-radius: 10px; padding: 13px; cursor: pointer; font-size: 14px; line-height: 1.7; }
.answer-option.chosen { background: #fff7e8; border-color: #e5a142; }
.answer-option input { accent-color: #dc8100; flex: 0 0 auto; }
.text-answer { display: grid; gap: 10px; font-size: 13px; }
.text-answer textarea { box-sizing: border-box; width: 100%; padding: 14px; border: 1px solid #cfdcc0; border-radius: 10px; resize: vertical; font-size: 15px; color: #394b2d; }
.review-result { font-size: 14px; line-height: 1.8; }
.review-result h3 { font-size: 20px; margin-top: 0; }
.review-result h4 { margin-bottom: 8px; }
.result-correct { color: #4b7b2a; }
.result-wrong, .error-message { color: #b05430; }
.back-button { display: inline-flex; }
.command-bar { flex-wrap:wrap; }
.header-actions { flex-wrap:wrap; }
@media (min-width:769px) {
  .browsing .question-list { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); align-items:stretch; gap:18px; border:0; background:transparent; overflow:visible; }
  .browsing .list-empty { grid-column:1 / -1; }
  .browsing .saved-question-section { grid-column:1 / -1; display:grid; grid-template-columns:subgrid; }
  .saved-question-section > :is(h3, p) { grid-column:1 / -1; margin:0; }
  /* Leave both ends of the 640px drawer header free for its title and close button. */
  :global(body:has(.notebook-detail-drawer.open) .el-message.coaching-completion-feedback) {
    left:calc(100% - 320px);
    max-width:460px;
  }
  .desktop-drawer-header { width:100%; display:flex; align-items:center; justify-content:space-between; }
  .desktop-drawer-header strong { font-size:18px; }
  .desktop-drawer-header button { min-width:44px; font-size:22px; }
  .desktop-drawer-question { gap:12px; }
  .desktop-drawer-option { display:grid; grid-template-columns:2ch minmax(0,1fr); column-gap:10px; align-items:baseline; }
  .desktop-drawer-option :deep(p) { margin:0; }
  .browsing .question-row { position:relative; display:flex; flex-direction:column; gap:18px; min-width:0; padding:20px; border:1px solid var(--color-border); border-radius:var(--radius-lg); background:var(--color-bg-card); }
  .browsing .question-row:hover { border-color:var(--color-secondary); }
  .browsing .row-meta { position:absolute; top:10px; right:12px; }
  .browsing .state-dot { padding:2px 7px; border-radius:var(--radius-md); background:var(--color-primary-bg); color:var(--color-warning); font-size:12px; line-height:1.5; }
  .browsing .state-dot::before { display:none; }
  .browsing .state-dot.resolved { background:var(--color-secondary-bg); color:var(--color-success); }
  .browsing .row-foot { width:100%; font-size:12px; }
  .browsing .row-title { min-height:120px; margin:0; font-size:16px; align-items:flex-start; }
  .browsing .row-title .rich-copy { -webkit-line-clamp:5; }
  .browsing .row-foot { margin-top:auto; }
}
@media (min-width:769px) and (max-width:1023px) { .browsing .question-list { grid-template-columns:minmax(0,1fr); } }
@media (min-width:1440px) { .browsing .question-list { grid-template-columns:repeat(3,minmax(0,1fr)); } }
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
@container wrongbook (max-width: 840px) {
  .notebook-mobile{display:flex;align-items:end;gap:8px;min-width:0;flex-wrap:wrap}.notebook-mobile label{display:grid;gap:4px;flex:1;min-width:0}.notebook-mobile select{box-sizing:border-box;width:100%;min-height:44px;padding:8px;border:1px solid var(--color-control-border);border-radius:10px;background:var(--color-bg-card);color:var(--color-text-primary)}.notebook-mobile button{min-height:44px;white-space:nowrap}.notebook-mobile p[role=alert]{flex-basis:100%;margin:0;color:var(--el-color-danger)}
  .command-bar { align-items: stretch; flex-direction: column; gap: 12px; }
  .header-actions { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.5fr); gap: 8px; }
  .statuses { width: 100%; }
  .statuses button { flex: 1; min-width: 0; min-height: 44px; padding: 8px 6px; }
  .notebook-picker { width:100%; grid-column:1 / -1; }
  .header-actions button { min-height: 44px; }
  .detail-open .book-toolbar { display: none; }
  .book-workspace { display: block; }
  .question-detail { display: none; position: static; }
  .mobile-detail .question-list { display: none; }
  .mobile-detail .question-detail { display: block; }
  .back-button { display: inline-block; padding: 0; font-size: 12px; }
  .detail-top { padding: 14px 16px; flex-wrap: wrap; }
  .detail-content { padding: 18px 16px; }
  .question-heading { align-items: flex-start; }
  .question-heading-actions > span { font-size: 10px; }
  .question-stem { font-size: 16px; }
  .detail-placeholder { display: none; }
  .answer-comparison > div { gap: 10px; padding: 10px 12px; }
  .result-actions { gap: 6px; }
  .result-actions button { padding: 9px 10px; }
}
.mobile-book-overview,.mobile-list-heading,.mobile-capture-entry,.mobile-question-meta,.mobile-knowledge-tags { display:none; }
@media (max-width:768px) {
  .wrongbook-page { padding-bottom:24px; }
  .mobile-book-home .mobile-book-overview { display:block; }
  .mobile-book-home .book-toolbar,.mobile-book-home .book-workspace { display:none; }
  .mobile-capture-entry { display:grid; gap:4px; }
  .mobile-capture-button { display:flex; flex-direction:row-reverse; align-items:center; justify-content:space-between; gap:16px; width:100%; min-height:152px; padding:28px; border:0; border-radius:26px; background:#e1f2e9; color:#253c31; font:inherit; font-weight:700; font-size:25px; cursor:pointer; }
  .mobile-capture-button svg { width:56px; height:56px; color:#7cad93; }
  .mobile-book-statuses { display:flex; margin-top:16px; background:#fff; border-radius:20px; }
  .mobile-book-statuses button { flex:1; min-width:0; padding:18px 20px; min-height:90px; border:0; background:transparent; color:#253c31; text-align:left; font:inherit; font-size:17px; cursor:pointer; }
  .mobile-book-statuses button+button { border-left:1px solid #eff3f0; }
  .mobile-book-statuses small { display:block; margin-top:8px; font-size:14px; color:#708378; }
  .mobile-book-statuses small span { float:right; }
  .mobile-subject-books { margin-top:28px; }
  .mobile-subject-books h2 { margin:0 0 16px; font-size:20px; color:#253c31; }
  .mobile-book-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:12px; }
  .mobile-subject-book { display:flex; flex-direction:column; align-items:flex-start; min-width:0; min-height:132px; padding:17px 12px; border:0; border-right:4px solid #f0f6f2; border-radius:16px 24px 24px 16px; background:#e1f0e7; color:#253c31; font:inherit; text-align:left; cursor:pointer; }
  .mobile-subject-book:nth-child(2n) { background:#edf3e6; }
  .mobile-subject-book:nth-child(3n) { background:#e9f1ec; }
  .mobile-subject-book strong { font-size:17px; overflow-wrap:anywhere; }
  .mobile-subject-book small { margin-top:5px; font-size:12px; color:#637d6d; }
  .mobile-subject-book svg { align-self:flex-end; width:32px; height:32px; margin-top:18px; color:#8bb69e; }
  .mobile-list-heading { display:flex; align-items:center; justify-content:space-between; margin-bottom:16px; gap:12px; color:#253c31; }
  .mobile-list-heading button { min-height:44px; }
  .mobile-book-overview button:focus-visible { outline:3px solid #3d806a; outline-offset:3px; }
  .mobile-book-overview button:disabled { opacity:.55; cursor:default; }
  .mobile-capture-entry > .quiet { background:#fff; border-radius:12px; min-height:44px; }
  .book-toolbar { border:0; padding:0 0 12px; }
  .command-bar { flex-direction:column; align-items:stretch; gap:8px; }
  .statuses { width:auto; flex:1; gap:20px; background:transparent; border:0; }
  .statuses button { flex:none; position:relative; min-height:48px; padding:8px 0; background:transparent; border:0; border-radius:0; color:#77828a; }
  .statuses button.active { background:transparent; box-shadow:none; color:#253630; }
  .statuses button.active::after { content:''; position:absolute; height:3px; width:24px; bottom:0; left:50%; transform:translateX(-50%); background:#3d806a; border-radius:3px; }
  .statuses button:last-child { display:none; }
  .statuses button span { background:transparent; font-size:12px; color:#77828a; }
  .header-actions { display:block; }
  .header-actions .upload,.header-actions .start-correction,.header-actions .source-history-toggle { display:none; }
  .notebook-picker { width:100%; }
  .notebook-picker :deep(.el-select__input), .notebook-picker :deep(.el-select__placeholder) { font-size:16px; }
  .question-list { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); align-items:stretch; gap:12px; border:0; background:transparent; border-radius:0; overflow:visible; }
  .list-empty { grid-column:1 / -1; }
  .row-meta .state-dot,.row-number,.row-foot { display:none; }
  .row-meta .mobile-question-meta { display:none; }
  .question-row,.question-row.selected { display:flex; flex-direction:column; min-width:0; gap:10px; padding:12px; border:0; border-radius:16px; background:#fff; box-shadow:none; color:#253630; }
  .question-row::before { display:none; }
  .question-row:active { background:#eaf5ef; }
  .row-meta { display:none; }
  .row-title { display:-webkit-box; -webkit-line-clamp:7; -webkit-box-orient:vertical; overflow:hidden; height:196px; font-size:15px; line-height:28px; overflow-wrap:anywhere; }
  .question-row :deep(.question-thumbnail) { height:196px; overflow:hidden; }
  .question-row :deep(.question-thumbnail img) { height:196px; object-fit:contain; }
  .question-row:focus-visible { outline:3px solid #3d806a; outline-offset:3px; }
  :global([data-student-garden][data-student-style] .wrongbook-page .book-toolbar),
  :global([data-student-garden][data-student-style] .wrongbook-page .question-list) { background:transparent; border:0; box-shadow:none; padding:0; }
  :global([data-student-garden][data-student-style] .wrongbook-page .question-row.selected) { background:#fff; box-shadow:none; border:0; }
  :global([data-student-garden][data-student-style] .wrongbook-page .question-list .question-row:hover:not(:disabled)) { background:#fff; }
  :global([data-student-garden][data-student-style] .wrongbook-page .statuses button.active) { background:transparent; border:0; color:#253630; }
  :global([data-student-garden][data-student-style] .wrongbook-page .page-message .primary) { background:#326f5c; color:#fff; border-color:#326f5c; }
  .mobile-capture-button:focus-visible { outline:3px solid var(--color-focus-ring); outline-offset:3px; }
}
.question-row .card-meta { display:flex; width:100%; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; color:var(--color-text-secondary); font-size:12px; }
.question-row .card-counts { display:flex; width:100%; flex-wrap:wrap; gap:6px 12px; color:var(--color-text-secondary); font-size:12px; }
.question-row .card-status { padding:3px 8px; border-radius:20px; background:var(--color-primary-bg); color:var(--color-warning); white-space:nowrap; }
.question-row .card-status.resolved { background:var(--color-secondary-bg); color:var(--color-success); }
.question-row .card-preview { position:relative; width:100%; height:248px; min-width:0; overflow:hidden; font-size:17px; line-height:1.85; overflow-wrap:anywhere; }
.question-row .card-preview:not(.with-image)::after { content:''; position:absolute; bottom:0; left:0; right:0; height:24px; background:linear-gradient(transparent,var(--color-bg-card)); pointer-events:none; }
.question-row .card-stem { margin-bottom:12px; }
.question-row .card-stem :deep(p), .question-row .card-option :deep(p) { margin:0; }
.question-row .card-option { display:flex; align-items:baseline; gap:8px; margin-top:8px; }
.question-row .card-option .rich-copy { min-width:0; }
.question-row .card-preview.with-image { display:flex; flex-direction:column; gap:10px; }
.question-row .card-preview.with-image .card-stem { flex:0 0 auto; display:-webkit-box; -webkit-line-clamp:3; -webkit-box-orient:vertical; overflow:hidden; margin:0; }
.question-row .card-preview :deep(.question-thumbnail) { flex:1; min-height:0; height:100%; overflow:hidden; }
.question-row .card-preview :deep(.question-thumbnail img) { width:100%; height:100%; max-height:248px; object-fit:contain; }
.question-row .card-knowledge-tags { display:flex; flex-wrap:wrap; align-items:center; gap:6px; width:100%; min-height:28px; margin-top:auto; text-align:left; }
.question-row .card-knowledge-tags > span { max-width:100%; padding:4px 8px; border-radius:6px; background:var(--color-secondary-bg); color:var(--color-secondary-dark); font-size:12px; line-height:20px; overflow-wrap:anywhere; }
.question-row .card-knowledge-tags small { font-size:11px; color:var(--color-warning); }
.question-row .card-missing { color:var(--color-text-secondary); }
@media(max-width:768px) {
  .question-row .card-meta { font-size:11px; }
  .question-row .card-status { padding:2px 6px; font-size:11px; }
  .question-list > .question-row { grid-column:1 / -1; }
  .question-list > .question-row .card-preview { height:auto; font-size:15px; line-height:1.8; }
  .question-list > .question-row .card-preview::after { content:none; }
  .question-list > .question-row .card-stem:last-child { margin-bottom:0; }
  .question-list > .question-row .card-preview.with-image .card-stem { display:block; }
  .question-list > .question-row .card-preview :deep(.question-thumbnail) { flex:none; height:auto; }
  .question-list > .question-row .card-preview :deep(.question-thumbnail img) { height:auto; max-height:280px; }
  .question-row .card-knowledge-tags { gap:4px; min-height:24px; }
  .question-row .card-knowledge-tags > span { padding:3px 6px; font-size:11px; line-height:18px; }
}

.book-filters, .filter-panel { display: contents; }
@media (min-width:769px) {
  .book-toolbar .header-actions .reflection-entry { border:0; margin:0; }
  .book-toolbar .command-bar, .book-toolbar .header-actions, .book-toolbar .statuses {
    display:flex; flex-flow:row nowrap; width:auto; align-items:center; gap:clamp(2px, 1cqw, 10px);
  }
  .book-toolbar .statuses button, .book-toolbar .header-actions > button, .book-toolbar .filter-toggle {
    flex:none; min-height:44px; padding:6px clamp(6px, 1cqw, 14px); white-space:nowrap;
  }
  .book-toolbar:has(.filter-toggle[aria-expanded=true]) { position:relative; z-index:31; }
  .book-filters { display:block; position:relative; }
  .book-filters .filter-panel {
    display:grid; gap:12px; position:absolute; top:calc(100% + 6px); right:0; z-index:30;
    width:268px; padding:16px; background:white; border:1px solid var(--color-border);
    border-radius:14px; box-shadow:0 10px 32px #243c261a;
  }
  .filter-panel .notebook-picker, .filter-panel .knowledge-point-picker { width:100%; min-width:0; }
  .filter-footer { display:flex; justify-content:space-between; }
  .filter-panel [aria-pressed=true] { outline:2px solid var(--color-secondary-dark); }
  @container wrongbook (max-width:600px) {
    .book-toolbar .statuses span { display:none; }
    .book-toolbar .statuses button, .book-toolbar .header-actions > button, .book-toolbar .filter-toggle { padding-inline:5px; font-size:13px; }
    .book-filters .filter-panel { right:-80px; }
  }
}
</style>
<style scoped src="./wrongQuestionContent.css" />
