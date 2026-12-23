<template>
<div class="ai-teacher-page" :class="{ 'history-collapsed': !desktopHistoryOpen }" :inert="Boolean(roundState.confirmation)" :aria-hidden="roundState.confirmation ? 'true' : undefined">
  <div class="ai-teacher-layout" :class="{ 'pdf-enabled': pdfEnabled, 'pdf-bound': pdfEnabled && !!pdfReading, 'pdf-split': pdfSplit }">
    <slot name="navigation" />
    <button v-if="pdfEnabled && replySelection?.at && !isLoading && !mobileHistoryOpen" class="selection-explain"
      type="button" :style="replySelection.at" @mousedown.prevent @click="quoteReply(replySelection.index)">解释这句</button>
    <div v-if="!$slots.navigation && mobileHistoryOpen" class="mobile-history-backdrop" aria-hidden="true" @click="mobileHistoryOpen = false"></div>
    <div v-if="!$slots.navigation" ref="historyPanel" class="conversation-sidebar" :class="{ 'mobile-open': mobileHistoryOpen }" :role="mobileHistoryOpen ? 'dialog' : undefined" :aria-modal="mobileHistoryOpen || undefined" aria-label="学习会话" @keydown="handleHistoryKeydown">
      <router-link class="garden-coach-brand" to="/student/dashboard"><img :src="coachLogo" alt="" /><span><strong>向阳学习</strong></span></router-link>
      <div class="sidebar-header">
        <button v-if="newChatInSidebar" type="button" class="new-chat-btn sidebar-new-chat" :disabled="isCreatingSession" @click="startNewSessionDraft(activeLearningProject)"><Plus aria-hidden="true" /><span>{{ isCreatingSession ? '正在创建…' : '新建对话' }}</span></button>
        <button type="button" class="history-collapse" aria-label="收起历史对话" @click="desktopHistoryOpen = false"><Fold /></button>
        <button
          ref="historyClose"
          class="mobile-history-close"
          type="button"
          aria-label="收起会话"
          @click="mobileHistoryOpen = false"
        >
          <Close aria-hidden="true" />
        </button>
      </div>
      <div id="mobile-conversation-drawer" class="conversation-list" :class="{ 'is-empty': sessions.length === 0 }">
        <section class="project-section" aria-label="学习项目">
          <div class="project-list-heading"><span>学习项目 <small>{{ learningProjects.length }}</small></span><button type="button" class="create-project-button" aria-label="创建学习项目" :disabled="isLoading || isCreatingSession" @click="projectEditor = { project: null }"><Plus aria-hidden="true" /></button></div>
          <div v-if="projectsError" role="status">项目暂不可用 <button @click="loadProjects">重试</button></div>
          <p v-else-if="!learningProjects.length" class="project-empty">创建项目，把同一个学习目标的对话放在一起。</p>
          <div v-for="project in learningProjects" :key="project.id" class="learning-project-item">
            <div class="project-row" :class="{active:activeLearningProjectId===project.id}">
              <button class="project-title" :title="project.name" :aria-current="activeLearningProjectId === project.id ? 'true' : undefined" :disabled="isCreatingSession" @click="startNewSessionDraft(project)"><Folder class="folder-icon" aria-hidden="true" /><span>{{project.name}}</span></button>
              <span class="project-session-count" :aria-label="`${projectSessionCounts.get(project.id) ?? 0} 个对话`" :title="`${projectSessionCounts.get(project.id) ?? 0} 个对话`">{{ projectSessionCounts.get(project.id) ?? 0 }} 个对话</span>
              <LearningSidebarMenu class="row-menu" :label="`${project.name}的项目菜单`" :disabled="isLoading || isCreatingSession" :items="[{label:'项目设置',command:'settings'}]" @choose="projectEditor = { project }" />
            </div>
          </div>
        </section>
        <section class="ordinary-history" aria-label="普通对话">
        <div class="project-list-heading"><button type="button" class="ordinary-scope-button" title="开始普通对话" :disabled="isCreatingSession" @click="startNewSessionDraft()">全部对话 <small>{{ recentOrdinarySessions.length }}</small></button><LearningSidebarMenu label="对话管理" :disabled="!sessions.length || isLoading || isCreatingSession || coachSession.listMutationPending.value" :items="[{label:'清空所有对话',command:'clear',danger:true}]" @choose="clearAllSessions" /></div>
        <div id="ordinary-conversations">
        <div v-for="session in visibleOrdinarySessions" :key="session.id" class="conversation-item" :class="{ active: currentSessionId === session.id }">
          <div class="conv-main">
            <input v-if="editingId === session.id" v-model="renameTitle" class="rename-input" aria-label="会话名称" @blur="confirmRename(session.id)" @keyup.enter="confirmRename(session.id)" @keydown.esc.stop.prevent="cancelRename" @click.stop autofocus />
            <button v-else type="button" class="conv-select" :title="`${session.title || '新对话'} · ${formatTime(session.updatedAt)}`" :aria-pressed="currentSessionId === session.id" :aria-label="session.title || '新对话'" :disabled="isCreatingSession" @click="switchSession(session.id)">
            <span class="conv-icon" aria-hidden="true"><ChatDotRound /></span>
            <span class="conv-info">
              <span class="conv-title">{{ coachConversationTitle(session.title || '') }}</span>
              <span class="conv-time">{{ formatTime(session.updatedAt) }}</span>
            </span>
            </button>
          </div>
          <LearningSidebarMenu class="row-menu" :label="`${session.title || '新对话'}的对话菜单`" :disabled="isLoading || isCreatingSession || coachSession.listMutationPending.value" :items="conversationMenuItems" @choose="command => command === 'rename' ? startRename(session) : deleteSession(session.id)" />
        </div>
        <button v-if="recentOrdinarySessions.length > 5" type="button" class="history-more" :aria-expanded="showAllOrdinarySessions" aria-controls="ordinary-conversations" @click="showAllOrdinarySessions = !showAllOrdinarySessions">{{ showAllOrdinarySessions ? '收起' : `查看更多（${recentOrdinarySessions.length - 5}）` }}</button>
        <div v-if="!recentOrdinarySessions.length" class="no-conv">还没有普通对话<br>点击“新建对话”，直接开始提问</div>
        </div>
        </section>
      </div>
      <router-link class="garden-coach-home" to="/student/dashboard"><House aria-hidden="true" />返回学习首页<ArrowRight aria-hidden="true" /></router-link>
    </div>

    <CoachPdfReader
      v-if="pdfEnabled && pdfReading?.visited" v-show="pdfSplit" :key="pdfReading.id"
      :files="pdfReading.files" :active="pdfReading.file" :position="pdfReading.position" :visible="pdfSplit" :highlight="pdfReading.highlight" :read-page="pdf.readPage"
      @close="pdf.show(false)" @scope="pdf.update" @focus="focusCoachComposer" @explain="explainPdfSelection" @hint="startMaterial('请只针对我框选的地方给一个提示，先别告诉我答案。')"
      @resize="keepPdfChatPosition" @original="preview.open({ kind: 'attachment', attachment: $event })"
    />
    <div v-if="$slots.vocabularyDemo" v-show="vocabularyPreviewOpen" class="chat-main vocabulary-preview-surface" :inert="mobileHistoryOpen">
      <div class="chat-header"><div class="chat-header-left"><button type="button" class="round-button secondary" @click="vocabularyPreviewOpen = false">← 返回对话</button><div><div class="chat-header-title">背单词 · Seven老师</div><div class="chat-header-sub">卡片练习 · 前端体验</div></div></div></div>
      <slot name="vocabularyDemo" />
    </div>
    <div v-show="!vocabularyPreviewOpen" class="chat-main" :class="{ 'coach-reading': ordinaryCoach() && !isHistoryMobile, 'coach-start': coachStart }" :inert="mobileHistoryOpen">
      <div class="chat-header">
        <strong class="mobile-coach-title">AI 教练</strong>
        <div class="chat-header-left">
          <button v-if="!$slots.navigation" ref="historyToggle" type="button" class="mobile-history-toggle" aria-label="查看最近对话" :aria-expanded="mobileHistoryOpen" aria-controls="mobile-conversation-drawer" @click="mobileHistoryOpen = true"><Expand aria-hidden="true" /></button>
          <button v-if="!$slots.navigation" type="button" class="history-expand" aria-label="展开历史对话" @click="desktopHistoryOpen = true"><Expand /></button>
          <span class="chat-header-icon" aria-hidden="true">AI</span>
          <div>
            <div class="chat-header-title">{{ activeLearningProject?.name || '普通对话' }} · Seven老师</div>
            <button v-if="selectedKBs.length" type="button" class="chat-header-sub current-textbook" @click="openKbSelector">{{ pdfEnabled && pdfScope && !pdfScope.base.includes('/book-') ? '本轮优先使用上传的 PDF' : '正在使用：' + selectedKBs.map(k => k.name).join('、') }}</button>
            <div v-else class="chat-header-sub">{{ activeLearningProject?.name || '你的学习伙伴，随时提问，一起进步' }}</div>
          </div>
        </div>
        <router-link to="/student/dashboard" class="coach-desktop-return"><Back aria-hidden="true" /><span>返回今日学习</span></router-link>
        <StudentAccountMenu v-if="route.name === 'StudentAiTeacher' && !isHistoryMobile">
          <span class="coach-account-link"><span><Sunny aria-hidden="true" /></span>个人中心</span>
        </StudentAccountMenu>
        <router-link v-else to="/student/profile" class="coach-account-link" aria-label="打开个人中心"><span><Sunny aria-hidden="true" /></span>个人中心</router-link>
        <button v-if="!newChatInSidebar" type="button" class="new-chat-btn" :disabled="isCreatingSession" @click="startNewSessionDraft(activeLearningProject)">
          {{ isCreatingSession ? '正在创建…' : '+ 新建对话' }}
        </button>
        <button type="button" class="mobile-new-chat" aria-label="新建对话" :disabled="isCreatingSession" @click="startNewSessionDraft(activeLearningProject)"><Plus aria-hidden="true" /></button>
      </div>

      <section v-if="activeLearningProject && !currentSessionId" class="project-conversation-panel" aria-label="项目内对话">
        <h2>{{ activeLearningProject.name }}</h2>
        <p class="project-conversation-caption">项目内对话</p>
              <p v-if="!sessions.some(s => s.learningProjectId === activeLearningProject?.id)" class="project-conversations-empty">暂无对话</p>
              <div v-for="s in sessions.filter(s=>s.learningProjectId===activeLearningProject?.id)" :key="s.id" class="project-session-row" :class="{ active: currentSessionId === s.id }">
                <input v-if="editingId===s.id" v-model="renameTitle" class="rename-input" aria-label="会话名称" @blur="confirmRename(s.id)" @keyup.enter="confirmRename(s.id)" @keydown.esc.stop.prevent="cancelRename" />
                <button v-else type="button" class="project-conversation" :class="{active:currentSessionId===s.id}" :aria-current="currentSessionId===s.id ? 'page' : undefined" :title="`${s.title||'新对话'} · ${formatTime(s.updatedAt)}`" :disabled="isCreatingSession" @click="switchSession(s.id)"><span>{{coachConversationTitle(s.title||'')}}</span><small class="session-date">{{formatTime(s.updatedAt)}}</small></button>
                <LearningSidebarMenu class="row-menu" :label="`${s.title || '新对话'}的对话菜单`" :disabled="isLoading || isCreatingSession || coachSession.listMutationPending.value" :items="conversationMenuItems" @choose="command => command === 'rename' ? startRename(s) : deleteSession(s.id)" />
              </div>
      </section>

      <div v-if="sessionHistoryState !== 'ready'" class="task-learning-banner" role="status">
        {{sessionHistoryState === 'loading' ? '正在加载对话…' : '对话未加载成功，请重试后继续发送。'}}
        <button v-if="sessionHistoryState === 'failed' && currentSessionId" @click="switchSession(currentSessionId)">重新加载对话</button>
      </div>
      <div v-if="isLearningRoundReleased && activeTaskId && roundState.round?.state !== 'completed'" class="task-learning-banner">正在完成老师任务：已自动锁定任务教材范围与学习周期。</div>

      <section v-if="!currentSessionId && hasRoutedCoachTarget" class="coach-scope-panel" aria-label="选择学习教材">
        <div class="coach-scope-copy">
          <strong>选择教材</strong>
          <span>选一本教材开始学习，也可以直接在下方提问。</span>
        </div>
        <template v-if="routedCoachEntryState === 'resolving'">
          <div class="coach-scope-empty" aria-live="polite" aria-busy="true">
            <span>正在进入知识点，请稍候…</span>
          </div>
        </template>
        <template v-else-if="routedCoachEntryState === 'unavailable' || routedCoachEntryState === 'failed'">
          <div class="coach-scope-empty" role="status">
            <span>{{ routedCoachEntryState === 'unavailable' ? '没有找到这个知识点对应的教材范围。' : '进入知识点时出现问题。' }}</span>
            <button type="button" :disabled="isCreatingSession || isLoading" @click="retryRoutedKnowledgePointConversation">重试</button>
          </div>
        </template>
        <div v-else-if="kbLoadState === 'loading'" class="coach-scope-empty" role="status">教材加载中…</div>
        <div v-else-if="kbLoadState === 'failed'" class="coach-scope-empty" role="status">
          <span>教材暂时没有加载出来。</span><button type="button" @click="refreshCoachKnowledgeBases">重新加载</button>
        </div>
        <template v-else-if="isHistoryMobile ? availableKBs.length : usableBooks.length">
          <input v-model="kbSearchQuery" type="search" class="coach-material-search" aria-label="搜索教材名称或年级" placeholder="搜索教材名称或年级" maxlength="50" />
          <div class="coach-scope-step">
            <span class="coach-scope-step-label">教材</span>
            <div class="coach-scope-cards">
              <button v-for="kb in filteredCoachKBs" :key="kb.id" type="button" class="coach-scope-card" :disabled="isCreatingSession || isLoading || !kb.studentUsable" @click="enterTextbookConversation(kb)">{{ getKbDisplayName(kb) }}<span v-if="!kb.studentUsable"> · 准备中</span></button>
            </div>
            <p v-if="filteredCoachKBs.length === 0" class="coach-scope-empty" role="status">没有匹配教材，换个名称或年级试试。</p>
          </div>
        </template>
        <div v-else class="coach-scope-empty">
          <span>当前暂无就绪教材。你可以直接提问。</span>
          <button type="button" @click="refreshCoachKnowledgeBases">刷新</button>
        </div>
      </section>

      <section v-if="isLearningRoundReleased && activeCoachSurface === 'dialogue' && hasLearningRoundContext && scopePickerForcedOpen" class="coach-context-entry" aria-label="结构化学习入口">
        <div class="scope-picker-heading">
          <div>
          <strong>选择本次学习范围</strong>
          <p>依次选择课程、课时和知识点。确认后，Seven 会先安排课前小测，再开始本节的苏格拉底式学习。</p>
          </div>
          <button v-if="scopePickerForcedOpen && roundState.round" type="button" class="round-button secondary" @click="closeScopePicker">取消更换</button>
        </div>
        <div v-if="scopePickerState === 'loading'" class="scope-picker-status" aria-busy="true">正在加载可学习课程…</div>
        <div v-else-if="scopePickerState === 'failed'" class="scope-picker-status" role="status">
          <span>课程暂时无法加载。</span>
          <button type="button" class="round-button secondary" @click="loadScopeCourses">重新加载</button>
        </div>
        <div v-else class="scope-picker" aria-label="选择课程和课时">
          <div v-if="!selectedScopeLessonRef || selectedScopeCourse" class="scope-picker-step">
            <span class="scope-picker-label">1. 选择课程</span>
            <div class="scope-card-grid">
              <button
                v-for="course in scopeCourses"
                :key="course.courseRef"
                type="button"
                class="scope-card"
                :class="{ active: selectedScopeCourseRef === course.courseRef }"
                :aria-pressed="selectedScopeCourseRef === course.courseRef"
                @click="selectScopeCourse(course.courseRef)"
              >
                <strong>{{ course.safeTitle }}</strong>
                <span>{{ course.safeGradeName || '未设置年级' }} · {{ course.safeSubjectName }}</span>
                <small>已完成 {{ course.completedLessons }}/{{ course.totalLessons }} 课</small>
              </button>
            </div>
          </div>
          <div v-if="selectedScopeCourse" class="scope-picker-step">
            <span class="scope-picker-label">2. 选择课时</span>
            <p class="scope-picker-course-title">{{ selectedScopeCourse.name }}</p>
            <div v-for="unit in selectedScopeCourse.units" :key="unit.unitRef" class="scope-lesson-unit">
              <strong>{{ unit.title }}</strong>
              <div class="scope-card-grid lessons">
                <button
                  v-for="lesson in unit.lessons"
                  :key="lesson.lessonRef"
                  type="button"
                  class="scope-card lesson-card"
                  :disabled="!lesson.hasContent"
                  @click="selectScopeLesson(lesson.lessonRef)"
                >
                  <strong>{{ lesson.completed ? '✓ ' : '' }}{{ lesson.title }}</strong>
                  <span>{{ lesson.hasContent ? `${lesson.durationMinutes} 分钟` : '内容暂不可用' }}</span>
                </button>
              </div>
            </div>
          </div>
          <div v-if="scopePickerForcedOpen && selectedScopeLessonRef === roundLessonRef && showRoundPreview" class="scope-picker-step scope-knowledge-step">
            <span class="scope-picker-label">3. 选择知识点</span>
            <div class="scope-card-grid knowledge-point-cards" aria-label="选择知识点">
              <button
                v-for="candidate in roundState.preview?.knowledgePointCandidates"
                :key="candidate.knowledgePointRef"
                type="button"
                class="scope-card"
                :class="{ active: selectedRoundKnowledgePoint === candidate.knowledgePointRef }"
                :aria-pressed="selectedRoundKnowledgePoint === candidate.knowledgePointRef"
                @click="selectRoundKnowledgePoint(candidate.knowledgePointRef)"
              >
                <strong>{{ candidate.title }}</strong>
                <span>作为本节学习目标</span>
              </button>
            </div>
            <section
              v-if="roundState.preview?.entryAssessment.kind === 'previous_learning_review_available' && roundState.preview.target.kind === 'knowledge_point' && roundState.preview.target.source === 'self_lesson'"
              class="round-entry-assessment"
              aria-label="上一课复习选择"
            >
              <p>{{ roundState.preview.entryAssessment.prompt }}</p>
              <div class="round-actions">
                <button v-if="canStartLearningRound" type="button" class="round-button secondary" @click="startLearningRound($event)">跳过，开始本节学习</button>
                <button v-if="canStartLearningRound" type="button" class="round-button primary" :disabled="preClassStarting" @click="startPreviousLessonAssessment($event)">{{ preClassStarting ? '正在准备…' : '进行昨日内容小测' }}</button>
              </div>
            </section>
            <p v-else-if="roundState.preview?.entryAssessment.kind === 'first_learning'" class="round-entry-assessment">这是首次学习本课，我们从本节知识点开始。</p>
            <button v-if="canStartLearningRound && roundState.preview?.entryAssessment.kind !== 'previous_learning_review_available'" type="button" class="round-button primary scope-start-button" @click="startLearningRound($event)">确认知识点并开始学习</button>
          </div>
        </div>
      </section>

      <nav v-if="isLearningRoundReleased && hasLearningRoundContext && !scopePickerForcedOpen" class="coach-surface-tabs" aria-label="学习方式">
        <button type="button" :class="{ active: activeCoachSurface === 'dialogue' }" @click="activeCoachSurface = 'dialogue'">对话学习</button>
        <button type="button" :class="{ active: activeCoachSurface === 'assessment' }" @click="activeCoachSurface = 'assessment'">测试中心</button>
      </nav>

      <section v-if="activeCoachSurface === 'assessment' && isLearningRoundReleased && hasLearningRoundContext" class="coach-assessment-surface" aria-label="测试中心">
        <LearningAssessmentWorkspace
          v-if="completedAssessmentContext"
          kind="post_class"
          :title="`${completedAssessmentContext.lessonTitle} · 课后小测`"
          :description="`围绕「${completedAssessmentContext.knowledgePointTitle}」从课程题库抽取选择、填空和解答题；作答与批改会保存。`"
          :learning-round-ref="completedAssessmentContext.roundRef"
          @close="activeCoachSurface = 'dialogue'"
          @completed="handleAssessmentCompleted"
        />
        <section v-else class="assessment-unavailable" role="status">
          <h2>完成本节学习后开启课后小测</h2>
          <p>正式测试会从当前课程、课时和知识点对应的题库中取题，不会占用对话窗口。</p>
          <button type="button" class="round-button primary" @click="activeCoachSurface = 'dialogue'">返回对话学习</button>
        </section>
      </section>

      <section ref="learningRoundPanel" v-if="activeCoachSurface === 'dialogue' && isLearningRoundReleased && hasLearningRoundContext && !scopePickerForcedOpen && roundState.status !== 'disabled'" class="learning-round-panel" aria-live="polite" aria-label="AI 教练学习轮次" tabindex="-1">
        <div class="learning-round-copy">
          <strong>{{ roundTaskRef ? '老师布置的任务' : 'AI 教练学习轮次' }}</strong>
          <p v-if="roundState.status === 'loading'">正在同步本课学习目标…</p>
          <p v-else-if="roundState.status === 'failed'">
            学习目标暂时不可用。
            <button v-if="!roundState.recoveryAction" type="button" class="round-link-button" @click="initializeLearningRound">重试</button>
            <button v-else type="button" class="round-link-button" @click="returnFromLearningRound">返回错题本或课时</button>
          </p>
          <template v-else-if="roundState.round">
            <p>{{ roundTargetText(roundState.round.target) }} · {{ roundPhaseText(roundState.round.phase) }}</p>
            <p>学习路线：{{ completionPathText(roundState.round.target.completionPath) }}</p>
            <button v-if="!roundTaskRef" type="button" class="round-link-button" @click="openScopePicker">选择其他知识点</button>
            <p v-if="roundResultNotice" class="round-result-notice">{{ roundResultNotice }}</p>
            <div class="round-actions">
              <button v-if="roundState.round.primaryAction.code === 'pause_learning'" type="button" class="round-button secondary" @click="pauseLearningRound">暂停本轮</button>
              <button v-else-if="roundState.round.primaryAction.code === 'resume_learning'" type="button" class="round-button primary" @click="resumeLearningRound($event)">继续本轮</button>
            </div>
            <p v-if="roundState.round.primaryAction.code === 'continue_explanation'" class="round-action-hint">
              <template v-if="roundTaskRef">
                先复习本节方法，再完成题卡；提交后可以让 AI 教练讲解你的错因。
                <button v-if="roundState.round.microAssessment" type="button" class="round-link-button" @click="openLearningRoundWorkspace('micro_assessment')">开始 {{ teacherTaskQuestionCount }} 题练习</button>
              </template>
              <template v-else>
                请继续在下方和老师交流本课内容。
                <button v-if="roundState.round.microAssessment" type="button" class="round-link-button" @click="requestLearningRoundMicroAssessment">开始三题微测</button>
              </template>
            </p>
            <section v-if="roundState.round.primaryAction.code === 'continue_explanation' && roundState.round.target.kind === 'knowledge_point'" class="round-socratic-starter" aria-label="苏格拉底式引导">
              <strong>先想一想</strong>
              <p>先不急着看结论。关于「{{ roundState.round.target.knowledgePointTitle }}」，你觉得它要解决什么问题？请先说出你的一个想法。</p>
              <button type="button" class="round-button secondary" @click="focusCoachComposer">写下我的想法</button>
            </section>
            <section v-else-if="roundState.round.primaryAction.code === 'submit_micro_assessment' && roundState.round.microAssessment" class="round-micro-assessment" aria-label="课时微测">
              <p>{{ roundTaskRef ? '老师布置的题目将在独立答题卡完成，提交后会保存作答结果。' : '本次微测将在独立答题页完成，支持选择、填空和判断题。' }}</p>
              <button type="button" class="round-button primary" @click="openLearningRoundWorkspace('micro_assessment')">{{ roundTaskRef ? `进入 ${teacherTaskQuestionCount} 题练习` : '进入三题微测' }}</button>
            </section>
            <section v-else-if="roundState.round.primaryAction.code === 'submit_correction' && roundState.round.correction" class="round-micro-assessment" aria-label="订正练习">
              <p>订正题将在独立答题页完成。</p>
              <button type="button" class="round-button primary" @click="openLearningRoundWorkspace('correction')">进入订正练习</button>
            </section>
            <section v-else-if="roundState.round.primaryAction.code === 'submit_variant_practice' && roundState.round.variantPractice" class="round-micro-assessment" aria-label="变式练习">
              <p>变式题将在独立答题页完成。</p>
              <button type="button" class="round-button primary" @click="openLearningRoundWorkspace('variant_practice')">进入变式练习</button>
            </section>
            <form v-else-if="roundState.round.primaryAction.code === 'explain_reasoning'" class="round-teachback" @submit.prevent="submitLearningRoundTeachback">
              <label class="round-target-label" for="round-teachback">请用自己的话解释本课要点</label>
              <textarea id="round-teachback" v-model="teachbackExplanation" class="round-teachback-input" rows="4" maxlength="12000" placeholder="写下你的理解" />
              <button type="submit" class="round-button primary" :disabled="!canSubmitTeachback">提交阐述</button>
            </form>
            <section v-else-if="roundState.round.primaryAction.code === 'view_spaced_retest'" class="round-micro-assessment" aria-label="课后反思卡">
              <p>本轮已结束。填写反思卡后，系统会生成一条可追踪的行动。</p>
              <button v-if="!showReflectionCard && !reflectionAction" type="button" class="round-button primary" @click="showReflectionCard = true">填写反思卡</button>
              <form v-if="showReflectionCard && !reflectionAction" class="round-teachback" @submit.prevent="submitLearningRoundReflection">
                <label class="round-target-label" for="round-reflection-learned">我学会了什么？</label>
                <textarea id="round-reflection-learned" v-model="reflectionLearned" class="round-teachback-input" rows="3" maxlength="12000" placeholder="用自己的话写下本节最重要的收获" />
                <label class="round-target-label" for="round-reflection-uncertain">我还不确定什么？</label>
                <textarea id="round-reflection-uncertain" v-model="reflectionUncertain" class="round-teachback-input" rows="3" maxlength="12000" placeholder="写下仍需确认的地方" />
                <button type="submit" class="round-button primary" :disabled="!canSubmitReflection || reflectionSubmitting">{{ reflectionSubmitting ? '保存中…' : '生成行动卡' }}</button>
              </form>
              <div v-if="reflectionAction" class="round-reflection-result" role="status">
                <strong>行动卡已生成：{{ reflectionAction.title }}</strong>
                <p>{{ reflectionAction.description }}</p>
                <button type="button" class="round-button secondary" @click="router.push('/student/dashboard')">到今日学习追踪</button>
              </div>
            </section>
          </template>
          <p v-else-if="roundState.preview">学习路线：{{ completionPathText(roundState.preview.target.completionPath) }}</p>
          <template v-if="showRoundPreview && !scopePickerForcedOpen">
            <template v-if="roundState.preview?.target.kind === 'knowledge_point'">
              <span class="scope-picker-label">3. 选择知识点</span>
              <div class="scope-card-grid knowledge-point-cards" aria-label="选择知识点">
                <button
                  v-for="candidate in roundState.preview?.knowledgePointCandidates"
                  :key="candidate.knowledgePointRef"
                  type="button"
                  class="scope-card"
                  :class="{ active: selectedRoundKnowledgePoint === candidate.knowledgePointRef }"
                  :aria-pressed="selectedRoundKnowledgePoint === candidate.knowledgePointRef"
                  @click="selectRoundKnowledgePoint(candidate.knowledgePointRef)"
                >
                  <strong>{{ candidate.title }}</strong>
                  <span>作为本节学习目标</span>
                </button>
              </div>
            </template>
            <section
              v-if="roundState.preview?.entryAssessment.kind === 'previous_learning_review_available' && roundState.preview.target.kind === 'knowledge_point' && roundState.preview.target.source === 'self_lesson'"
              class="round-entry-assessment"
              aria-label="上一课复习选择"
            >
              <p>{{ roundState.preview.entryAssessment.prompt }}</p>
              <div class="round-actions">
                <button v-if="canStartLearningRound" type="button" class="round-button secondary" @click="startLearningRound($event)">跳过，开始本节学习</button>
                <button v-if="canStartLearningRound" type="button" class="round-button primary" :disabled="preClassStarting" @click="startPreviousLessonAssessment($event)">{{ preClassStarting ? '正在准备…' : '进行昨日内容小测' }}</button>
              </div>
            </section>
            <p v-else-if="roundState.preview?.entryAssessment.kind === 'first_learning'" class="round-entry-assessment">这是首次学习本课，我们从本节知识点开始。</p>
            <button v-if="canStartLearningRound && roundState.preview?.entryAssessment.kind !== 'previous_learning_review_available'" type="button" class="round-button primary" @click="startLearningRound($event)">开始本节学习</button>
          </template>
        </div>
      </section>

      <div v-if="activeCoachSurface === 'dialogue' && connectionError" class="connection-error-banner">
        ⚠️ {{ connectionState.failure === 'network' ? '网络连接暂不可用' : '页面数据尚未恢复' }}
        <button class="retry-btn" :disabled="connectionState.status === 'checking' || connectionState.status === 'recovering'" @click="retryConnection">{{ connectionState.status === 'checking' || connectionState.status === 'recovering' ? '正在重试…' : '立即重试' }}</button>
      </div>

      <div v-show="activeCoachSurface === 'dialogue'" v-coach-answers="!isHistoryMobile" class="messages-area" ref="messagesRef">
        <button v-if="coachSession.hasOlderHistory.value" type="button" class="load-earlier" :disabled="coachSession.olderHistoryState.value === 'loading'" @click="loadEarlierMessages">{{ coachSession.olderHistoryState.value === 'loading' ? '正在加载…' : coachSession.olderHistoryState.value === 'failed' ? '加载失败，点击重试' : '加载更早消息' }}</button>
        <div v-for="(msg, i) in messages" :key="msg.id ? 'saved-' + msg.id : 'local-' + i" class="message-row" :class="msg.role"
          :data-status="msg.streaming ? 'streaming' : msg.contentType?.startsWith('process_') ? 'incomplete' : undefined">
          <div class="msg-avatar" aria-hidden="true">{{ msg.role === 'assistant' ? 'AI' : '我' }}</div>
          <div class="msg-bubble">
            <div class="msg-name">{{ msg.role === 'assistant' ? 'Seven老师' : '我' }}</div>
            <div v-if="msg.role === 'user' && editingMessageId === i" class="editing-area">
              <el-input v-model="editContent" type="textarea" :rows="3" aria-label="编辑问题" @keydown="handleEditKeydown($event, i)" />
              <p class="edit-hint">修改后作为新问题发送，保留原记录与附件。<br />回车重新提问 · Shift+回车换行 · Esc 取消</p>
              <div class="edit-actions">
                <el-button size="small" @click="cancelEdit">取消</el-button>
                <el-button size="small" type="primary" @click="confirmEdit(i)">重新提问</el-button>
              </div>
            </div>
            <template v-else>
              <span v-if="pdfEnabled && isLearningSelfAssessment(msg)" class="self-assessment-label">学习自评 · 不计分</span>
              <CoachAgentContent v-if="msg.role === 'assistant' && decodeCoachAgentUi(msg.agentUi)?.presentations.length" :content="msg.content || ''" :agent-ui="msg.agentUi" :conversation="`chat:${currentSessionId}`" :disabled="isLoading || voiceInputState !== 'idle' || sessionHistoryState !== 'ready'" :submit="submitAgentAnswer">
                <template #text="{ text }"><div class="msg-text coach-prose" :data-coach-trace-id="msg.traceId" v-read-aloud="{ message: msg, blocks: readAloudBlocksFor(msg), failed: readAloudBlocksFailedFor(msg), enabled: !msg.streaming && !msg.contentType?.startsWith('process_') }" @mouseup="captureReplySelection($event, i)" @keyup="captureReplySelection($event, i)" v-html="renderMarkdown(msg, messages[i - 1], text)" /></template>
              </CoachAgentContent>
              <div class="msg-text loading-text" v-else-if="msg.streaming && !msg.content && !pdfEnabled"><span class="dot">.</span><span class="dot">.</span><span class="dot">.</span></div>
              <div
                v-else-if="!msg.streaming || msg.content"
                v-read-aloud="{ message: msg, blocks: readAloudBlocksFor(msg), failed: readAloudBlocksFailedFor(msg), enabled: msg.role === 'assistant' && !msg.streaming && !msg.contentType?.startsWith('process_') }"
                class="msg-text"
                :class="{ 'coach-prose': msg.role === 'assistant' }"
                :data-coach-trace-id="msg.traceId"
                @mouseup="captureReplySelection($event, i)"
                @keyup="captureReplySelection($event, i)"
                v-html="messageHtml(msg, messages[i - 1])"
              ></div>
            </template>
            <CoachTriangleExplorer v-if="pdfEnabled && msg.role === 'assistant' && !msg.streaming && !msg.contentType && msg.content
              && !msg.content.includes('[AI_COACH_') && !msg.agentUi?.presentations?.length && messages[i - 1]?.role === 'user'"
              :question="messages[i - 1].content || ''" :reply="msg.content" />
            <CoachReplyWait v-if="pdfEnabled && msg.streaming" :stage="msg.progressStage" :characters="splitAiCoachMessage(msg.content || '').markdown.length"
              :cards="msg.agentUi?.presentations?.length || 0" :material="!!pdfReading || !!selectedKBs.length" />
            <section v-if="msg.role === 'assistant' && coachQuestionForMessage(msg)" class="ai-coach-question-card" aria-label="AI 教练题目">
              <strong v-html="renderQuestionMath(displayCoachQuestion(msg).stem)"></strong>
              <CoachQuestionAnswer :question="displayCoachQuestion(msg)" :class="{ 'ai-coach-fill': coachQuestionForMessage(msg)?.type === 'fill_blank' }" :model-value="coachAnswerDraft(i, msg)" :disabled="isAiCoachQuestionAnswered(msg) || isLoading" @update:model-value="setCoachAnswerDraft(i, msg, $event)" @submit="submitAiCoachAnswer(i, coachQuestionForMessage(msg))" />
              <button type="button" class="ai-coach-submit" :disabled="!isAiCoachAnswerComplete(coachQuestionForMessage(msg)!, coachAnswerDraft(i, msg)) || isAiCoachQuestionAnswered(msg) || isLoading" @click="submitAiCoachAnswer(i, coachQuestionForMessage(msg))">提交答案</button>
              <small v-if="isAiCoachQuestionAnswered(msg)">已作答，Seven 老师的批改见下方对话。</small>
            </section>
            <p v-else-if="incompletePdfCard(msg, i)" class="pdf-card-retry" role="status">
              这张练习卡没生成完整。<button v-if="retryPdfFile(i)" type="button" class="round-link-button" :disabled="isLoading || isUploading || kbSwitchPending || voiceInputState !== 'idle' || sessionHistoryState !== 'ready'" @click="retryPdfCard(i)">再出一次</button><span v-else>可以回复“再出一次”。</span>也可以继续用文字提问。
            </p>
            <AssessmentAnswerCard
              v-if="msg.role === 'assistant' && msg.assessmentCard"
              class="message-assessment-card"
              :assessment-ref="msg.assessmentCard.assessmentRef"
              :title="msg.assessmentCard.title"
              :description="msg.assessmentCard.description"
              :completion-action-label="msg.assessmentCard.continued ? undefined : '查看结果后开始学习'"
              @close="closeInlineAssessmentCard(msg)"
              @continue="continueAfterInlineAssessment(msg)"
            />
            <LearningReportAttachment v-for="report in (msg.attachments || []).filter((att: any) => decodeReportAttachment(att))" :key="`${currentSessionId}-${report.jobId}`" :value="report" />
            <!-- Phase26-A: 消息附件渲染 -->
            <div v-if="msg.attachments?.some((att: any) => att.type !== 'learning_report')" class="msg-attachments">
              <div v-for="(att, j) in msg.attachments.filter((att: any) => att.type !== 'learning_report')" :key="j" class="msg-att-item" :class="'att-' + att.type">
                <GeneratedCoachImage v-if="att.type === 'generated_image'" :key="att.imageId" :session-id="att.sessionId" :image-id="att.imageId" />
                <div v-else-if="att.type === 'image'" class="msg-att-img-wrap">
                  <CoachAttachmentImage :url="att.url" :name="att.fileName" class="msg-att-img" @click="openFilePreview(att)" />
                </div>
                <button v-else-if="pdfEnabled && pdfLocation(att)" type="button" class="pdf-message" @click="openFilePreview(att)" :title="att.fileName">
                  <Document aria-hidden="true" /><span>{{ att.fileName }}</span><small>{{ pdfLocation(att)?.label }}</small>
                </button>
                <div v-else class="msg-att-file" @click="openFilePreview(att)" :title="att.type === 'pdf' ? '打开文件' : '预览内容'">
                  <span class="msg-att-icon">{{ getFileIcon(att.type) }}</span>
                  <div class="msg-att-info">
                    <div class="msg-att-name">{{ att.fileName }}</div>
                    <div class="msg-att-size">{{ formatFileSize(att.size) }}</div>
                  </div>
                  <a class="msg-att-download" :href="att.url" target="_blank" title="打开文件" @click.stop>📂</a>
                </div>
              </div>
            </div>
            <template v-if="msg.role === 'assistant'">
              <template v-for="links in [pdfEnabled && !msg.streaming && !msg.contentType?.startsWith('process_') ? pdfPageLinks(msg, i) : []]" :key="i">
                <button v-if="links.length" type="button" class="pdf-source-link" :title="links[0].file.fileName"
                  @click="pdf.jump(links[0].file, links[0].quote)"><Reading aria-hidden="true" />{{ links[0].label }} ↗</button>
                <component :is="pdfEnabled ? 'details' : 'div'" v-if="links.length > 1 || msg.sources?.length"
                  :class="pdfEnabled ? 'answer-evidence' : 'source-section'">
                  <summary v-if="pdfEnabled">{{ msg.sources?.length ? '查看依据（' + msg.sources.length + '）' : '更多原页' }}</summary>
                  <div v-else class="source-section-title">本次检索依据</div>
                  <button v-for="link in links.slice(1)" :key="link.file.url" type="button" class="pdf-source-link"
                    :title="link.file.fileName" @click="pdf.jump(link.file, link.quote)"><Reading aria-hidden="true" />{{ link.label }} ↗</button>
                  <button
                    v-for="source in msg.sources"
                    :key="source.citationLabel + '-' + source.documentRef + '-' + source.chunkRef"
                    class="source-card"
                    type="button"
                    @click="openSource(source)"
                  >
                    <span class="source-label">[{{ source.citationLabel }}]</span>
                    <span class="source-card-main">
                      <span class="source-document">{{ source.documentName }}</span>
                      <span class="source-location">
                        {{ source.knowledgeBaseName }}
                        <template v-if="source.section || source.chapter"> · {{ source.section || source.chapter }}<template v-if="source.sectionCode"> ({{ source.sectionCode }})</template></template>
                        <template v-if="source.pageStart"> · {{ formatSourcePages(source) }}</template>
                      </span>
                      <span class="source-snippet">{{ source.snippet }}</span>
                    </span>
                    <span class="source-open">查看原文 →</span>
                  </button>
                </component>
              </template>
            </template>
            <p v-if="msg.role === 'assistant' && !msg.streaming && msg.contentType?.startsWith('process_')" class="process-status" role="status">{{ msg.replyError ? msg.replyError : msg.agentRetry ? '你的回答已保存，教练回复尚未完成。' : !msg.id ? (msg.contentType === 'process_stopped' ? '已停止 · 已保存现有内容，请刷新查看' : '回答未完成，请刷新查看保存结果；可重新提问重试。') : msg.contentType === 'process_stopped' ? '已停止 · 已保存现有内容' : msg.contentType === 'process_failed' ? '回答失败 · 已保存现有内容，请重新提问重试' : '回答未完成 · 已保存现有内容，可重新提问' }} <button v-if="canRetryQuestion(msg)" class="retry-question" type="button" :disabled="isLoading || isUploading || kbSwitchPending || sessionHistoryState !== 'ready'" @click="retryQuestion(msg)">重试原问题</button> <el-button v-if="msg.agentRetry && msg === messages.at(-1)" class="agent-resume" :disabled="isLoading || sessionHistoryState !== 'ready'" @click="retryAgentAnswer(msg)">继续上次回复</el-button></p>
            <div v-if="msg.role === 'assistant' && !msg.streaming && !msg.contentType?.startsWith('process_')" class="answer-actions">
            <button v-if="!hasLearningRoundContext" class="quote-reply-button" type="button" :disabled="isLoading || coachSession.olderHistoryState.value === 'loading'" title="选中回答里的文字，再点此处追问" @mousedown.prevent @click="quoteReply(i)">{{replySelection?.index === i ? '解释选中内容' : '引用追问'}}</button>
            <component :is="pdfEnabled ? 'details' : 'div'" v-if="msg.answerRef" class="answer-feedback" aria-label="回答反馈">
              <summary v-if="pdfEnabled">{{ msg.feedbackSubmitted || msg.feedback?.rating ? '已反馈' : '反馈' }}</summary>
              <span v-if="msg.feedbackSubmitted || msg.feedback?.rating" class="answer-feedback-thanks" role="status">已收到你的反馈</span>
              <span v-else-if="msg.feedbackUnavailable" class="answer-feedback-thanks">反馈暂不可用，请稍后刷新</span>
              <template v-else>
                <button type="button" :disabled="msg.feedbackSubmitting" @click="submitAnswerFeedback(msg, 'HELPFUL')">👍 有帮助</button>
                <button type="button" :disabled="msg.feedbackSubmitting" @click="submitAnswerFeedback(msg, 'NOT_HELPFUL')">👎 不满意</button>
              </template>
              <span v-if="msg.feedbackError" class="answer-feedback-error" role="alert">{{ msg.feedbackError }}</span>
            </component>
            </div>
            <section v-if="isLearningRoundReleased && msg.role === 'assistant' && msg.goalSuggestion" class="goal-suggestion-section" aria-label="推荐学习目标">
              <div class="goal-suggestion-title">可以继续学习这些目标</div>
              <button
                v-for="candidate in msg.goalSuggestion.candidates"
                :key="`${candidate.lessonRef}-${candidate.knowledgePointRef}`"
                class="goal-suggestion-card"
                type="button"
                @click="previewSuggestedGoal(msg, candidate)"
              >
                <span class="goal-suggestion-main">
                  <span class="goal-suggestion-lesson">{{ candidate.lessonTitle }}</span>
                  <span class="goal-suggestion-knowledge">{{ candidate.title }}</span>
                </span>
                <span class="goal-suggestion-reason">{{ goalSuggestionReasonText(candidate.reasonCode) }}</span>
              </button>
            </section>
            <div class="msg-row-actions" v-if="msg.role === 'user' && editingMessageId === null && !parseAiCoachAnswer(msg.content)">
              <button type="button" class="msg-action-btn" :disabled="coachSession.olderHistoryState.value === 'loading'" @click="startEdit(i, msg.content)" title="编辑问题" aria-label="编辑问题"><EditPen aria-hidden="true" /></button>
            </div>
            <details v-if="msg.debug" class="msg-debug">
              <summary>调试信息</summary>
              <div class="debug-body">
                AI调用：{{ msg.debug.llmCalled ? '是' : '否' }} | 模型：{{ msg.debug.provider || '无' }} | 耗时：{{ msg.debug.llmLatencyMs || '-' }}ms | 检索片段：{{ msg.debug.retrievedChunkCount || '-' }}
                <span v-if="msg.debug.error" class="debug-error"><br>错误：{{ msg.debug.error }}</span>
              </div>
            </details>
          </div>
        </div>
        
        <template v-if="pdfEnabled && openingTurn">
          <div class="message-row user" :data-status="startingReply ? 'sending' : 'unsent'">
            <div class="msg-avatar" aria-hidden="true">我</div>
            <div class="msg-bubble">
              <div class="msg-name">我</div>
              <div class="msg-text pending-question">{{ openingTurn.question }}</div>
              <div v-for="file in openingTurn.attachments" :key="file.url" class="pending-question">{{ file.fileName }}</div>
            </div>
          </div>
          <div class="opening-turn" role="status">
            <template v-if="startingReply">正在发送…</template>
            <template v-else>{{ openingTurn.materialChanged ? '资料已变更，重试将使用当前资料。' : '消息未发出，原问题和资料已保留。' }}
              <button type="button" class="retry-question" :disabled="isCreatingSession || isUploading || kbSwitchPending" @click="retryOpeningTurn">重试原问题</button>
            </template>
          </div>
        </template>
        <div v-else-if="waitingForHistory" class="task-learning-banner" role="status">正在恢复上次对话…</div>
        <section v-else-if="sessionHistoryState === 'ready' && pdfEnabled && !messages.length && (pdfReading || selectedKBs.length)" class="material-intro">
          <div class="material-title">
            <Reading aria-hidden="true" />
            <div><small>{{ pdfScope && !pdfScope.base.includes('/book-') ? '我的资料' : '平台教材' }}</small>
              <h3>{{ pdfReading?.file.fileName || selectedKBs.map(k => k.name).join('、') }}</h3>
            </div>
          </div>
          <h3>想从哪里开始？</h3>
          <p>可以直接问，也可以打开原页，框选看不懂的地方。</p>
          <div class="material-prompts">
            <button type="button" @click="startMaterial('我刚开始学，请从这份材料的第一个知识点带我学，每次只讲一步，等我回答。')">带我从头学</button>
            <button type="button" @click="startMaterial('请按这份材料的顺序，简要介绍主要内容，并标出可以从哪里开始。')">看看主要内容</button>
            <button type="button" @click="startMaterial('请根据这份材料出一道基础题让我独立作答，等我提交后再讲答案。')">考考我</button>
          </div>
        </section>
        <div v-else-if="!currentSessionId && !messages.length" class="welcome-message">
          <div class="mobile-coach-greeting"><Sunny aria-hidden="true" /><span>我是 Seven 老师。<br />学习上的问题，尽管问我。</span></div>
          <template v-if="!coachStart">
            <h3>今天，我们一起弄懂什么？</h3>
            <p v-if="pdfEnabled">直接提问，或从下方「添加资料」选择图片、PDF 或平台教材。</p>
            <p v-else>写下题目、卡住的步骤，或上传题目图片，我会一步步陪你分析。</p>
          </template>
          <button v-if="pdfEnabled && latestStudy" type="button" class="resume-study" :title="latestStudy.title || '继续上次学习'"
            :disabled="isCreatingSession || isUploading || kbSwitchPending" @click="switchSession(latestStudy.id)">
            <span>继续上次学习</span><strong>{{ latestStudy.title || '未命名对话' }}</strong><ArrowRight aria-hidden="true" />
          </button>
          <button v-if="$slots.vocabularyDemo" type="button" class="vocabulary-preview-entry" @click="vocabularyPreviewOpen = true"><span class="vocabulary-preview-symbol">Aa</span><span><strong>背单词 · 听读音</strong><small>中英双向卡片，滑动复习</small></span><span aria-hidden="true">→</span></button>
          <div class="welcome-actions" aria-label="选择学习任务">
            <template v-for="task in welcomeTasks" :key="task.title">
              <router-link v-if="task.to" class="welcome-action-link" :to="task.to">
                <span class="welcome-task-icon" aria-hidden="true"><component :is="task.icon" /></span><span class="welcome-task-copy"><strong>{{ task.title }}</strong><small>{{ task.description }}</small></span><ArrowRight aria-hidden="true" />
              </router-link>
              <button v-else type="button" :disabled="Boolean(userInput.trim()) || isLoading || isUploading || isCreatingSession || kbSwitchPending || sessionHistoryState !== 'ready'" @click="fillConversationPrompt(task.prompt)">
                <span class="welcome-task-icon" aria-hidden="true"><component :is="task.icon" /></span><span class="welcome-task-copy"><strong>{{ task.title }}</strong><small>{{ task.description }}</small></span><ArrowRight aria-hidden="true" />
              </button>
            </template>
          </div>
          <span v-if="activeLearningProject" class="welcome-project"><Folder aria-hidden="true" />这次对话将保存在「{{ activeLearningProject.name }}」</span>
        </div>
      </div>

      <div v-show="activeCoachSurface === 'dialogue' && !waitingForHistory" class="input-area" :inert="waitingForHistory" :class="{ 'voice-recording': voiceInputState === 'recording' }" @paste="handlePaste"
        @dragover.prevent="dragFiles = pdfEnabled && !!$event.dataTransfer?.types.includes('Files')"
        @dragleave="leaveFileArea" @drop.prevent="handleDrop">
        <div v-if="coachStart" class="start-intro">
          <h2>今天，我们一起弄懂什么？</h2>
          <p>直接提问，或者把题目图片粘贴、拖到输入框里。</p>
        </div>
        <button v-if="ordinaryCoach() && !isHistoryMobile && messages.length" class="answer-jump" type="button"
          aria-label="回到最新消息" title="回到最新消息" @click="scrollToBottom(true)">↓</button>
        <CoachConversationHelp
          :starter="false"
          :practice="pdfEnabled"
          :followup="Boolean(messages.length && messages[messages.length - 1]?.role === 'assistant' && messages[messages.length - 1]?.content && !messages[messages.length - 1]?.contentType?.startsWith('process_') && !coachQuestionForMessage(messages[messages.length - 1]) && !hasLearningRoundContext)"
          :busy="isLoading || isUploading"
          :uploading="isUploading"
          :replying="isLoading && replyContentStarted"
          :disabled="sessionHistoryState !== 'ready' || isCreatingSession || kbSwitchPending"
          :has-draft="Boolean(userInput.trim())"
          @choose="fillConversationPrompt"
        >
          <template v-if="hasReadAloudContent" #actions>
            <ReadAloudOptions :expanded="readAloudExpanded" :playback-rate="readAloudRate" @toggle="toggleReadAloudExtras" @toggle-slow="toggleReadAloudSlow" />
          </template>
        </CoachConversationHelp>
        <div v-if="previewState.kind === 'source-file' && previewState.status !== 'failed'" class="coach-pdf-handoff">
          <p role="status">
            {{ previewState.status === 'opened'
              ? 'PDF 已交给新窗口加载。如果页面空白或加载失败，可以重新打开原页。'
              : '正在获取 PDF 原页链接…' }}
          </p>
          <div class="coach-pdf-handoff-actions">
            <el-button link type="primary" :disabled="previewState.status === 'loading'" @click="preview.retry">重新打开原页</el-button>
            <el-button link aria-label="关闭提示" @click="closePreview">关闭</el-button>
          </div>
        </div>
        <div class="composer-shell" :class="{ 'drag-files': dragFiles }">
        <p v-if="dragFiles" class="photo-drop-hint" role="status">松开鼠标，添加到当前问题</p>
        <div v-if="photoTransfers.length" class="photo-transfers" aria-live="polite">
          <div v-for="item in photoTransfers" :key="item.id" class="photo-transfer" :class="{ failed: item.failed }">
            <img v-if="item.preview" :src="item.preview" alt="待上传图片" />
            <span class="transfer-name">{{ item.name }}</span>
            <span>{{ item.status }}{{ item.prepared ? ' ' + formatFileSize(item.prepared.size) : '' }}</span>
            <button v-if="item.failed && item.prepared" type="button" :disabled="isUploading" @click="photoUpload.remove(item); uploadFiles([item.prepared])">重试</button>
            <button v-if="item.failed && !item.prepared" type="button" @click="photoUpload.remove(item); photoInput?.click()">重新选图</button>
            <button type="button" @click="photoUpload.remove(item)">{{ item.failed ? '移除' : '取消' }}</button>
          </div>
        </div>
        <div v-if="pdfEnabled && (pdfReading || selectedKBs.length)" class="pdf-context" aria-label="当前引用的 PDF">
          <template v-if="pdfReading && pdfScope">
          <button type="button" class="pdf-file" :title="pdfReading.file.fileName" @click="pdf.show(true)">
            <Document aria-hidden="true" /><span>{{ pdfReading.file.fileName }}</span>
          </button>
          <small aria-live="polite">{{ pdfScope.label }}</small>
          <button v-if="!pdfScope.whole" type="button" @click="pdf.clearScope">改问整份</button>
          </template>
          <button v-else type="button" class="pdf-file" :title="selectedKBs.map(k => k.name).join('、')" @click="openKbSelector">
            <Reading aria-hidden="true" /><span>{{ selectedKBs.map(k => k.name).join('、') }}</span>
          </button>
          <button type="button" class="pdf-toggle" :aria-expanded="pdfSplit" :disabled="pdfFetching" @click="togglePdf">
            <Reading aria-hidden="true" />{{ pdfFetching ? '打开中…' : pdfSplit ? '收起原页' : '打开原页' }}
          </button>
          <button type="button" class="pdf-remove" aria-label="移除 PDF 引用" title="移除后不再引用这份教材，仅想隐藏页面请用收起" :disabled="isCreatingSession || kbSwitchPending" @click="removePdf"><Close /></button>
        </div>
        <p v-if="pdfEnabled && pdf.transfer.value !== undefined" class="pdf-status" role="status"><span>{{ pdf.uploadName.value }}</span> · {{ pdf.transfer.value < 0 ? '正在核对已有文件…' : pdf.transfer.value < 100 ? '正在上传 · ' + pdf.transfer.value + '%' : '正在检查文件和页数…' }}</p>
        <p v-else-if="pdfEnabled && pdfScope?.pending && pdfReading?.position.pageState === 'failed' && userInput.trim()" class="pdf-status" role="status">问题已保留。请先打开有效页面，或点击“改问整份”。</p>
        <p v-else-if="pdfEnabled && pdfScope?.whole && pdf.scanNotice.value" class="pdf-status" role="status">{{ pdf.scanNotice.value }}</p>
        <!-- Phase26-A: 附件预览（发送前） -->
        <div v-if="pendingAttachments.length > 0" class="pending-attachments">
          <div v-for="(att, i) in pendingAttachments" :key="i" class="pending-att-item">
            <button v-if="pdfEnabled && att.type === 'image'" type="button" class="pending-photo"
              :aria-label="'预览图片 ' + att.fileName" @click="openFilePreview(att)">
              <img v-if="photoUpload.preview(att.url)" :src="photoUpload.preview(att.url)" :alt="att.fileName" class="pending-att-img" />
              <CoachAttachmentImage v-else :url="att.url" :name="att.fileName" class="pending-att-img" />
              <span><strong>{{ att.fileName }}</strong><small>{{ formatFileSize(att.size) }} · 点击预览</small></span>
            </button>
            <div v-else-if="att.type === 'image'" class="pending-att-img-wrap">
              <CoachAttachmentImage :url="att.url" :name="att.fileName" class="pending-att-img" @click="openFilePreview(att)" />
            </div>
            <div v-else class="pending-att-file">
              <span class="pending-att-icon">{{ getFileIcon(att.type) }}</span>
              <div class="pending-att-info">
                <div class="pending-att-name">{{ att.fileName }}</div>
                <div class="pending-att-size">{{ formatFileSize(att.size) }}</div>
              </div>
            </div>
            <button class="pending-att-remove" @click="removeAttachment(i)" :aria-label="`移除附件 ${att.fileName}`" title="移除附件">✕</button>
          </div>
        </div>

        <div v-if="pdfEnabled && insertedQuote" class="quote-note">
          <span>已引用回答，可修改后发送</span>
          <button type="button" @click="removeQuote">撤销引用</button>
        </div>
        <div class="input-row">
          <input ref="fileInputRef" type="file" accept="image/png,image/jpeg,image/webp,application/pdf,.pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" multiple style="display:none" @change="handleFileSelect" />
          <div class="chat-input-field" :class="{ 'voice-recording': voiceInputState === 'recording' }">
            <textarea ref="chatInput" v-model="userInput" rows="1" class="chat-input" aria-label="输入问题" title="回车发送 · Shift+回车换行" :readonly="voiceInputState !== 'idle'" :aria-busy="voiceInputState !== 'idle'" :placeholder="voiceInputState === 'preparing' ? '正在准备麦克风…' : voiceInputState === 'recording' ? (voiceKeyboardHeld ? '正在听，松开空格结束' : '正在听，请松开结束') : voiceInputState === 'transcribing' ? '正在识别语音…' : pdfEnabled && pdfScope ? '根据' + pdfScope.label + '提问，或接着上次的内容聊…' : voiceInputAvailable && !userInput.trim() ? '输入问题，' + voiceInput.holdHint : '输入问题，或说说你卡在哪里…'" @input="resizeChatInput" @keydown="handleKeydown" @pointerdown="beginVoiceInput" @pointerup="finishVoiceInput" @pointercancel="cancelVoiceInput" @keyup="voiceInput.keyup" @blur="voiceInput.cancelKeyboard" @compositionstart="voiceInput.cancelKeyboard"></textarea>
          </div>
        </div>
        <p v-if="voiceInputState === 'preparing' || voiceInputState === 'transcribing'" class="voice-input-status" role="status">{{ voiceInputState === 'preparing' ? '正在准备麦克风…' : '正在识别语音…' }}</p>
        <div class="composer-toolbar" :class="{ 'has-image-generation': imageGenerationAvailable }">
          <template v-if="pdfEnabled">
            <input ref="photoInput" class="photo-file-input" type="file" :accept="PHOTO_IMAGE_ACCEPT" multiple hidden @change="handleFileSelect" />
            <button type="button" class="upload-btn upload-photo" aria-label="上传图片" title="上传图片，也可粘贴或拖入图片"
              :disabled="isUploading || isCreatingSession || kbSwitchPending || voiceInputState !== 'idle'"
              @click="photoInput?.click()">
              <Camera aria-hidden="true" /><span>{{ isUploading && photoTransfers.length ? '处理中…' : '上传图片' }}</span>
            </button>
          </template>
          <div v-if="pdfEnabled" class="materials" @keydown.esc.stop.prevent="closeMaterials" @focusout="onMaterialsBlur">
            <button type="button" ref="materialSelectorRef" class="upload-btn add-materials" aria-label="添加资料"
              aria-controls="add-materials-panel" :aria-expanded="materialsOpen" :disabled="isUploading || isCreatingSession || kbSwitchPending || voiceInputState !== 'idle'"
              @click="materialsOpen = !materialsOpen" @keydown.down.prevent="openMaterials">
              <Plus aria-hidden="true" /><span>{{ isUploading && !photoTransfers.length ? '上传中…' : '添加资料' }}</span>
            </button>
            <div v-show="materialsOpen" id="add-materials-panel" class="materials-menu" @mousedown.prevent role="group" aria-label="添加学习资料">
              <button type="button" class="pdf-upload" @click="triggerFileInput">
                <Document aria-hidden="true" /><span>上传文件<small>图片题目、PDF 教材或试卷</small></span>
              </button>
              <button type="button" class="material-tool" aria-haspopup="dialog" aria-controls="coach-material-picker"
                :aria-expanded="showKbSelector" :title="selectedKBs.map(k => k.name).join('、') || '未引用教材'"
                @click="materialsOpen = false; openKbSelector()">
                <Folder aria-hidden="true" /><span>平台教材<small>{{ selectedKBs.length ? '已选 ' + selectedKBs.length + ' 本，点击更换' : '从书库选择教材' }}</small></span>
              </button>
            </div>
          </div>
          <template v-else>
            <button type="button" class="upload-btn" :aria-label="isUploading ? '文件上传中' : '上传题目或图片'" :title="isUploading ? '上传中' : '上传题目或图片'" :disabled="voiceInputState !== 'idle'" @click="triggerFileInput"><Plus class="desktop-upload-icon" aria-hidden="true" /><Camera class="mobile-camera-icon" aria-hidden="true" /><span class="upload-label">上传题目</span></button>
            <button ref="materialSelectorRef" type="button" class="material-tool" aria-haspopup="dialog" aria-controls="coach-material-picker" :aria-expanded="showKbSelector" :title="selectedKBs.map(k=>k.name).join('、') || '未引用教材'" @click="openKbSelector"><Folder aria-hidden="true" />{{selectedKBs.length ? `教材 ${selectedKBs.length}` : '教材'}}</button>
          </template>
          <div class="model-selector-row">
            <button
              ref="modelSelectorRef"
              type="button"
              class="model-selector"
              :aria-label="`切换模型，当前${currentModelLabel}`"
              aria-haspopup="dialog"
              aria-controls="teacher-model-list"
              :aria-expanded="showModelPanel"
              :disabled="modelSwitchPending"
              @click="showModelPanel = !showModelPanel"
              @keydown.down.prevent="openModelPanelFromKeyboard"
            >
              <span class="model-label">当前模型：</span>
              <span class="model-name">{{ modelSwitchPending ? '切换中…' : currentModelLabel }}</span>
              <ArrowRight class="model-chevron" :class="{ expanded: showModelPanel }" aria-hidden="true" />
            </button>
          </div>
          <button type="button" class="instruction-settings-button" :class="{ active: hasConversationInstruction }" :disabled="isLoading || isCreatingSession" @click="openInstructionPanel">
            <EditPen aria-hidden="true" /><span>指令</span>
          </button>
          <button
            v-if="imageGenerationAvailable"
            type="button"
            class="generate-image-btn"
            aria-label="生成图片"
            :disabled="!userInput.trim() || isLoading || isGeneratingImage || isUploading || isCreatingSession || kbSwitchPending || sessionHistoryState !== 'ready' || photoTransfers.length > 0 || pendingAttachments.length > 0 || voiceInputState !== 'idle'"
            @click="generateImageInCoach"
          >{{ isGeneratingImage ? '正在生成图片…' : '生成图片' }}</button>
          <button v-if="isLoading" type="button" class="send-btn stop-btn" aria-label="停止回复" title="停止回复" @click="stopReply()"><VideoPause aria-hidden="true" /><span class="send-label">停止</span></button>
          <button v-else type="button" class="send-btn" aria-label="发送" @click="sendMessage()" :disabled="photoTransfers.length > 0 || (pdfEnabled && pdfScope?.pending) || voiceInputState !== 'idle' || sessionHistoryState !== 'ready' || isLoading || isGeneratingImage || isUploading || isCreatingSession || kbSwitchPending || coachSession.listMutationPending.value || (!userInput.trim() && pendingAttachments.length === 0)"><Top aria-hidden="true" /><span class="send-label">发送</span></button>
        </div>

        <div v-if="showKbSelector" id="coach-material-picker" ref="materialPanelRef" class="kb-selector-dropdown" :class="{ 'book-picker': pdfEnabled }" role="dialog" aria-label="选择教材" @keydown="onMaterialPanelKeydown">
          <div class="kb-selector-header">
            <template v-if="pdfEnabled">
              <div class="kb-header-title">平台教材<span v-if="kbLoadState === 'loaded'" role="status"> · {{ filteredCoachKBs.length }} 本</span></div>
              <button type="button" class="book-mode" :aria-pressed="multiBook" :disabled="kbSwitchPending" @click="changeBookMode">{{ multiBook ? '返回单选' : '多选' }}</button>
            </template>
            <div v-else class="kb-header-title">选择教材 · 全部学科</div>
            <button type="button" class="kb-close-btn" aria-label="关闭教材选择" @click="closeKbSelector">✕</button>
          </div>
          <div v-if="draftSelectedKBs.length > 0" class="kb-selected-summary">
            <div class="kb-selected-label">已选教材：</div>
            <div class="kb-selected-tags">
              <span class="kb-tag" v-for="kb in draftSelectedKBs" :key="kb.id">
                <span class="kb-tag-name">{{ kb.name }}</span>
                <button type="button" class="kb-remove" :aria-label="`移除${kb.name}`" @click.stop="removeDraftKb(kb.id)">✕</button>
              </span>
            </div>
          </div>
          <template v-if="pdfEnabled">
            <input v-model="kbSearchQuery" type="search" class="coach-material-search" placeholder="搜索教材、学科或年级" aria-label="搜索教材、学科或年级" maxlength="80" />
            <div class="kb-list-scroll" :aria-busy="kbLoadState === 'loading' || validatingBook">
              <div v-if="validatingBook" role="status" class="book-validation">正在核对教材版本…</div>
              <div v-if="kbLoadState === 'loading'" class="kb-empty" role="status">正在打开书库…</div>
              <div v-else-if="kbLoadState === 'failed'" class="kb-empty" role="alert">
                书库没能加载。<button type="button" class="book-mode" @click="refreshCoachKnowledgeBases">重新加载</button>
              </div>
              <div v-else-if="!usableBooks.length" class="kb-empty" role="status">
                暂无可用教材，可以直接提问。<button type="button" class="book-mode" @click="refreshCoachKnowledgeBases">刷新</button>
              </div>
              <div v-else-if="!filteredCoachKBs.length" class="kb-empty" role="status">
                没有找到匹配教材。<button type="button" class="book-mode" @click="kbSearchQuery = ''">清空搜索</button>
              </div>
              <button v-for="kb in filteredCoachKBs" v-else :key="kb.id" type="button" class="kb-option"
                :role="multiBook ? 'checkbox' : undefined" :aria-checked="multiBook ? isKbSelected(kb.id) : undefined"
                :class="{ selected: isKbSelected(kb.id) }" :disabled="kbSwitchPending" @click="chooseBook(kb)">
                <span v-if="multiBook" aria-hidden="true" class="book-check">{{ isKbSelected(kb.id) ? '✓' : '' }}</span>
                <span class="book-copy"><strong>{{ kb.name }}</strong><small v-if="bookDetails(kb) || recentBooks.has(kb.id)">{{ recentBooks.has(kb.id) ? '最近使用 · ' : '' }}{{ bookDetails(kb) }}</small></span>
                <span v-if="!multiBook" class="book-action">{{ isKbSelected(kb.id) ? '已选' : '选用' }}</span>
              </button>
            </div>
          </template>
          <div v-else class="kb-list-scroll">
            <input v-model="kbSearchQuery" class="coach-material-search" placeholder="搜索教材、学科或年级" aria-label="搜索教材、学科或年级" />
            <div v-if="Object.keys(groupedKBs).length === 0" class="kb-empty" role="status">{{ kbSearchQuery.trim() ? '没有找到匹配教材，试试学科、年级或更短的名称。' : '暂无可用教材' }}<button v-if="kbSearchQuery.trim()" type="button" class="material-clear-search" @click="kbSearchQuery = ''">清空搜索</button></div>
            <div v-for="(group, textbook) in groupedKBs" :key="textbook" class="kb-group">
              <button type="button" class="kb-group-header" :aria-expanded="kbSearchQuery.trim() ? true : expandedGroups.has(textbook)" @click="toggleGroup(textbook)">
                <span class="kb-group-arrow">{{ expandedGroups.has(textbook) ? '▼' : '▶' }}</span>
                <span class="kb-group-name">{{ textbook || '未设置教材' }}</span>
                <span class="kb-group-count">（{{ group.length }}）</span>
              </button>
              <div v-if="kbSearchQuery.trim() || expandedGroups.has(textbook)" class="kb-group-items">
                <button type="button" role="checkbox" :aria-checked="isKbSelected(kb.id)" v-for="kb in group" :key="kb.id" class="kb-option" :disabled="!kb.studentUsable && !isKbSelected(kb.id)" :class="{ selected: isKbSelected(kb.id), 'kb-disabled': !kb.studentUsable }" @click="toggleKb(kb)">
                  <div class="kb-check">{{ isKbSelected(kb.id) ? '✅' : (kb.studentUsable === false ? '🚫' : '⬜') }}</div>
                  <div class="kb-option-name">{{ getKbDisplayName(kb) }}</div>
                  <div class="kb-quality">
                    <span v-if="!kb.studentUsable">准备中</span>
                    <span v-else-if="kb.documentStats" class="kb-doc-badge" :class="kb.documentStats.fail > 0 ? 'badge-fail' : kb.documentStats.warn > 0 ? 'badge-warn' : kb.documentStats.pass > 0 ? 'badge-pass' : ''">
                      {{ kb.documentStats.pass || 0 }}✅ {{ kb.documentStats.warn || 0 }}⚠️ {{ kb.documentStats.fail || 0 }}❌
                    </span>
                  </div>
                </button>
              </div>
            </div>
          </div>
          <div v-if="!pdfEnabled || multiBook || !draftSelectedKBs.length" class="kb-selector-footer">
            <button class="kb-save-btn" :disabled="kbSwitchPending" @click="confirmKbSelection">{{ kbSwitchPending ? '切换中…' : pdfEnabled && !multiBook ? '暂不使用教材' : `确认选择（${draftSelectedKBs.length}）` }}</button>
          </div>
        </div>

        </div>
      </div>
    </div>

    <el-dialog v-model="showModelPanel" class="teacher-picker" width="min(420px, calc(100vw - 32px))" align-center append-to-body destroy-on-close :show-close="false" :close-on-click-modal="!modelSwitchPending" :close-on-press-escape="!modelSwitchPending" @opened="focusSelectedModel" @closed="modelSelectorRef?.focus()">
      <template #header="{ titleId }">
        <div class="teacher-picker-heading"><h2 :id="titleId">切换模型</h2><button type="button" class="teacher-picker-close" aria-label="关闭模型选择" :disabled="modelSwitchPending" @click="showModelPanel = false"><Close aria-hidden="true" /></button></div>
        <p class="teacher-picker-description">选择本次对话使用的模型</p>
      </template>
      <div id="teacher-model-list" ref="modelPanelRef" class="model-panel" role="listbox" aria-label="可用模型" :aria-busy="modelSwitchPending" @keydown="onModelPanelKeydown">
        <button v-for="m in availableModels" :key="m.id" type="button" role="option" class="model-item" :class="{ active: selectedModelId === m.id }" :aria-selected="selectedModelId === m.id" :disabled="modelSwitchPending" @click="selectModel(m.id)">
          <span class="model-item-copy"><span class="model-item-name">{{ coachModelLabel(m.displayName || m.label) }}</span><span v-if="m.usageTag" class="model-item-tag">{{ m.usageTag }}</span></span>
          <Check v-if="selectedModelId === m.id" class="model-selected-check" aria-hidden="true" />
        </button>
        <div v-if="availableModels.length === 0" class="model-empty">暂无可用模型，请联系老师配置AI模型</div>
      </div>
      <p v-if="modelSwitchPending" class="teacher-picker-status" role="status">正在切换模型…</p>
    </el-dialog>
    <el-dialog v-model="showInstructionPanel" class="coach-instruction-dialog" width="min(640px, calc(100vw - 32px))" align-center append-to-body destroy-on-close :show-close="false" :close-on-click-modal="!savingConversationInstruction" :close-on-press-escape="!savingConversationInstruction">
      <template #header="{ titleId }">
        <div class="teacher-picker-heading"><h2 :id="titleId">本次对话指令</h2><button type="button" class="teacher-picker-close" aria-label="关闭指令设置" :disabled="savingConversationInstruction" @click="showInstructionPanel = false"><Close aria-hidden="true" /></button></div>
        <p class="teacher-picker-description">{{ pdfEnabled ? '保存后只影响这次对话，从下一轮回答起生效。' : '告诉教练你希望怎样学习，例如“先给一个提示，再让我自己完成步骤”。保存后从下一轮回复起生效。' }}</p>
      </template>
      <label class="instruction-editor-label" for="coach-conversation-instruction">教练应该怎样陪你学？</label>
      <textarea id="coach-conversation-instruction" v-model="conversationInstructionDraft" class="instruction-editor" maxlength="2000" placeholder="例如：讲解简洁一些；每一步先问我再提示；做完后给一道检查题。" :disabled="savingConversationInstruction" />
      <div class="instruction-editor-meta"><span>{{ conversationInstructionDraft.length }}/2000</span><span>不会覆盖教材范围、答题规则或平台教练指令。</span></div>
      <div v-if="activeLearningProject" class="instruction-project-note">整个项目：默认指令用于该项目之后新建的对话。<button type="button" :disabled="savingConversationInstruction" @click="openProjectInstructionEditor">编辑整个项目的指令</button></div>
      <template #footer>
        <div class="instruction-dialog-actions">
          <button type="button" class="instruction-clear" :disabled="savingConversationInstruction" @click="restoreDefaultConversationInstruction">恢复默认提示词</button>
          <button type="button" class="instruction-save" :data-student-style="studentStyleTheme" :disabled="savingConversationInstruction" @click="saveConversationInstruction">{{ savingConversationInstruction ? '保存中…' : '保存' }}</button>
        </div>
      </template>
    </el-dialog>
    <LearningProjectEditor v-if="projectEditor" :project="projectEditor.project" :focus="projectEditor.focus" :materials="availableKBs.filter(kb => kb.studentUsable || projectEditor?.project?.kbIds.includes(kb.id))" @close="projectEditor=null" @saved="savedLearningProject" />
    <!-- Phase26-A: 图片预览灯箱 -->
    <div v-if="previewState.kind === 'image'" class="image-lightbox" @click="closePreview">
      <img v-if="previewState.status === 'ready'" :src="previewState.url" class="lightbox-img" @click.stop />
      <p v-else class="preview-text" role="status">{{ previewState.status === 'loading' ? '加载中…' : previewState.content }}</p>
      <button class="lightbox-close" @click="closePreview">✕</button>
    </div>

    <el-dialog
      v-if="previewState.kind === 'source-page'"
      :model-value="true"
      class="coach-source-page-preview"
      :title="`教材原页 · 第 ${previewState.page} 页`"
      width="min(800px, calc(100vw - 24px))"
      align-center
      append-to-body
      :show-close="false"
      @update:model-value="closePreview"
    >
      <div class="coach-source-page-body" :aria-busy="previewState.status === 'loading'">
        <p v-if="previewState.status === 'loading'" class="preview-loading" role="status">正在加载教材原页…</p>
        <p v-else-if="previewState.status === 'failed'" class="preview-text" role="status">{{ previewState.content }}</p>
        <img
          v-if="previewState.url"
          v-show="previewState.status === 'ready'"
          :key="previewState.url"
          class="coach-source-page-image"
          :src="previewState.url"
          :alt="`${previewState.title} 第 ${previewState.page} 页原页`"
          @load="settleSourcePage"
          @error="settleSourcePage"
        />
      </div>
      <template #footer>
        <el-button v-if="previewState.status === 'failed'" type="primary" @click="preview.retry">重试原页</el-button>
        <el-button v-if="pdfEnabled && previewState.status === 'ready'" type="primary" @click="askAboutSource">在原页提问</el-button>
        <el-button v-if="previewState.canOpenFullPdf" @click="preview.openFullPdf">打开完整 PDF</el-button>
        <el-button @click="closePreview">关闭原页预览</el-button>
      </template>
    </el-dialog>

    <!-- Phase26-A: 文件内容预览弹窗 -->
    <div
      v-if="previewState.kind === 'text' || ((previewState.kind === 'file' || previewState.kind === 'source-file') && previewState.status === 'failed')"
      class="preview-dialog-overlay"
      @click="closePreview"
    >
      <div class="preview-dialog" @click.stop>
        <div class="preview-dialog-header">
          <span class="preview-dialog-title">{{ previewState.title }}</span>
          <button class="preview-dialog-close" @click="closePreview">✕</button>
        </div>
        <div class="preview-dialog-body">
          <div v-if="previewState.status === 'loading'" class="preview-loading">加载中...</div>
          <pre v-else class="preview-text">{{ previewState.content }}</pre>
          <el-button v-if="previewState.kind === 'source-file'" link type="primary" @click="preview.retry">重新打开原页</el-button>
        </div>
      </div>
    </div>
  </div>
</div>
<Teleport to="body">
  <div v-if="roundState.confirmation" class="round-confirm-backdrop" @click.self="cancelLearningRoundSwitch">
    <section ref="switchDialog" class="round-confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="round-switch-title" aria-describedby="round-switch-description" tabindex="-1" @keydown="onLearningRoundDialogKeydown">
      <h2 id="round-switch-title">确认切换学习目标</h2>
      <p id="round-switch-description" aria-live="assertive">当前学习轮次会暂停，然后开始新的目标。</p>
      <div class="round-confirm-actions">
        <button type="button" class="round-button secondary" @click="cancelLearningRoundSwitch">取消</button>
        <button ref="confirmSwitchButton" type="button" class="round-button primary" @click="confirmLearningRoundSwitch">确认切换</button>
      </div>
    </section>
  </div>
</Teleport>
  <VoiceRecordingFeedback v-if="voiceInputState === 'recording'" :keyboard-held="voiceKeyboardHeld" :anchor="chatInput" />
</template>


<script setup lang="ts">
import { useEnglishReadAloud } from '@/composables/useEnglishReadAloud'
import { desktopMessageHtml, vCoachAnswers } from './coachAnswerLayout'
import ReadAloudOptions from '@/components/ReadAloudOptions.vue'
import { Fold, Expand } from '@element-plus/icons-vue'
import { ref, reactive, computed, onMounted, onUnmounted, nextTick, watch } from 'vue'
import GeneratedCoachImage from './components/GeneratedCoachImage.vue'
import LearningReportAttachment from '@/components/learning-report/LearningReportAttachment.vue'
import { decodeReportAttachment } from '@/modules/learning-report'
import { coachConversationTitle, quotedFollowup } from '@/utils/coachConversationPresentation'
import CoachConversationHelp from './components/CoachConversationHelp.vue'
const props = defineProps<{ vocabularyDemoPreview?: boolean }>()
const isVocabularyDemoPreview = import.meta.env.DEV && props.vocabularyDemoPreview === true
const vocabularyPreviewOpen = ref(false)
import { useRoute, useRouter, onBeforeRouteLeave } from 'vue-router'
import { createCoachComposer } from '@/modules/coach-composer'
import { PHOTO_IMAGE_ACCEPT } from '@/modules/photo-upload-image'
import { isCoachPhoto, useCoachPhotoUpload } from './coach-photo-upload'
import { createCoachMaterialSelection, normalizeKbIds, parseSessionKbIds } from '@/modules/coach-material-selection'
import { createCoachSession } from '@/modules/coach-session'
import { ElMessage, ElMessageBox } from 'element-plus'
import { createChatSession, updateChatSession, deleteChatSession, clearAllChatSessions, getChatMessages, uploadFile, fetchCoachImage, getStudentAccount, learningRoundApi, getCoachImageAvailability, generateCoachImage } from '@/api/student'
import { decodeStudentAccount } from '@/modules/student-account'
import type { Attachment } from '@/types/index'
import request from '@/api/request'
import { createCoachConnection } from './coach-connection'
import { createCoachPreview } from './coach-preview'
import { citationPdf, pdfLocation, readPdfFile, useCoachPdf } from './coach-pdf'
import CoachPdfReader from './components/CoachPdfReader.vue'
import CoachTriangleExplorer from './components/CoachTriangleExplorer.vue'
import CoachReplyWait from './components/CoachReplyWait.vue'
import CoachAttachmentImage from './components/CoachAttachmentImage.vue'
import { sendChatTurn, ChatTurnTimeoutError, ChatTurnConflictError, ChatTurnMaterialError, ChatTurnRoundLimitError, pendingOrdinaryReply, startOrdinaryReply } from '@/modules/chat-turn'
import { createCoachLatency, type CoachLatency } from '@/modules/ai-coach-latency'
import { beginPracticeTiming, trackRenderTiming, beginViewRender } from '@/modules/product-analytics'
import { learningProjectsApi, type LearningProject } from '@/api/learning-projects'
import { Folder, ArrowRight, Plus, Camera, Top, VideoPause, Check, Close, EditPen, Sunny, House, ChatDotRound, Reading, Document, Back } from '@element-plus/icons-vue'
import { welcomeTasks } from './coachWelcomeTasks'
import coachLogo from '@/assets/brand/logo-mark.png'
import { coachModelLabel } from '@/modules/coach-model-label'
import StudentAccountMenu from '@/layout/StudentAccountMenu.vue'
import LearningSidebarMenu from './components/LearningSidebarMenu.vue'
import LearningProjectEditor from './components/LearningProjectEditor.vue'
import { defaultCoachConversationInstruction } from '@/modules/default-coach-conversation-instruction'
import { useStudentStyleTheme } from '@/modules/student-style-theme'
import 'katex/dist/katex.min.css'
import { renderRichInline, renderRichMarkdown } from '@/utils/richMarkdown'
import { renderCoachMarkdown } from '@/utils/coachComponents'
import { useCoachComponents } from '@/composables/useCoachComponents'
import { createLearningRoundResource, decodeLearningRoundStartMicroAssessmentAction } from '@/modules/learning-round'
import { createGoalSuggestionResource, type GoalSuggestion, type GoalSuggestionCandidate } from '@/modules/goal-suggestion'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from '@/modules/auth-session'
import { learningMaterialsHttpAdapter } from '@/api/learning-materials'
import { useVoiceInput } from '@/composables/useVoiceInput'
import VoiceRecordingFeedback from '@/components/VoiceRecordingFeedback.vue'
import { decodeLearningSourceCitations, type LearningSourceCitation } from '@/modules/learning-materials'
import { learningCoachActionHttpAdapter } from '@/api/learning-coach-action'
import type { LearningCoachTodayAction } from '@/modules/learning-coach-action'
import LearningAssessmentWorkspace from '@/components/student/LearningAssessmentWorkspace.vue'
import CoachQuestionAnswer from '@/components/student/CoachQuestionAnswer.vue'
import CoachAgentContent from '@/components/student/CoachAgentContent.vue'
import { decodeCoachAgentUi, decodeCoachUiSubmission, hasCoachPractice, applyCoachAgentUpdates, coachUiAnswerText, type CoachUiSubmission } from '@/modules/coach-agent-ui'
import AssessmentAnswerCard from '@/components/student/AssessmentAnswerCard.vue'
import { learningAssessmentApi } from '@/api/learning-assessment'
import { numericReference } from '@/modules/learning-assessment'
import { learnerCourseJourneyApi } from '@/api/learner-course-journey'
import { decodeLearningCourse, decodeLearningCourseBrowsePage, decodeLearningLesson, type LearningCourseBrowseItem, type LearningCourseDetail, type LearningLesson } from '@/modules/learner-course-journey'
import { buildAiCoachAnswerMessage, findAiCoachSubmission, parseAiCoachAnswer, splitAiCoachMessage, isAiCoachAnswerComplete, isAiCoachAnswerTooLong, type AiCoachQuestion } from '@/utils/aiCoachQuestion'

// ─── Router and learning-round resources ───
const route = useRoute()
const router = useRouter()
const { studentStyleTheme } = useStudentStyleTheme()
// 教师任务保留已有的“复习 → 题卡 → 阐述”闭环；普通 AI 对话不启用旧 LearningRound UI。
const isLearningRoundReleased = computed(() => Boolean(roundTaskRef.value))
const activeCoachSurface = ref<'dialogue' | 'assessment'>('dialogue')
const routeCoachContentRef = computed(() => {
  const value = route.query.contentRef
  return typeof value === 'string' && /^knowledge-base:[1-9]\d*$/.test(value) ? value : undefined
})
const routeCoachKnowledgePointRef = computed(() => {
  const value = route.query.knowledgePointRef
  return typeof value === 'string' && /^knowledge-point:[1-9]\d*$/.test(value) ? value : undefined
})
const routeCoachLessonRef = computed(() => {
  const value = route.query.lessonRef
  return typeof value === 'string' && /^lesson:[1-9]\d*$/.test(value) ? value : undefined
})
const routeCoachSubject = computed(() => typeof route.query.subject === 'string' ? route.query.subject.trim() : '')
const hasRoutedCoachTarget = computed(() => Boolean(
  (routeCoachContentRef.value && routeCoachKnowledgePointRef.value) || routeCoachLessonRef.value,
))
const routedCoachEntryState = ref<'idle' | 'resolving' | 'unavailable' | 'failed'>('idle')
// 轮次不使用聊天消息或本地推导目标；所有状态都来自 LearningUnit HTTP 契约。
const suggestedGoalCandidate = ref<GoalSuggestionCandidate | null>(null)
const routeRoundLessonRef = computed(() => {
  const canonical = route.query.lessonRef
  if (typeof canonical === 'string' && /^lesson:[1-9]\d*$/.test(canonical)) return canonical
  return undefined
})
const roundLessonRef = computed(() => suggestedGoalCandidate.value?.lessonRef || routeRoundLessonRef.value)
const roundTaskRef = computed(() => {
  const canonical = route.query.taskRef
  return typeof canonical === 'string' && /^daily-task:[1-9]\d*$/.test(canonical) ? canonical : undefined
})
const teacherTaskQuestionCount = computed(() => roundState.value.round?.target.source === 'teacher_task'
  ? roundState.value.round.microAssessment?.questions.length ?? 0
  : 0)
const roundWrongQuestionRef = computed(() => {
  const canonical = route.query.wrongQuestionRef
  return typeof canonical === 'string' && /^wrong-question:[1-9]\d*$/.test(canonical) ? canonical : undefined
})
const activeTaskId = computed(() => roundTaskRef.value ? Number(roundTaskRef.value.slice('daily-task:'.length)) : null)
const learningRound = createLearningRoundResource(learningRoundApi)
const goalSuggestionResource = createGoalSuggestionResource()
const roundState = learningRound.state
const selectedRoundKnowledgePoint = ref<string | undefined>()
const scopePickerState = ref<'idle' | 'loading' | 'ready' | 'failed'>('idle')
const scopePickerForcedOpen = ref(false)
const scopeCourses = ref<readonly LearningCourseBrowseItem[]>([])
const selectedScopeCourseRef = ref<string>()
const selectedScopeCourse = ref<LearningCourseDetail>()
const selectedScopeLessonRef = ref<string>()
const teachbackExplanation = ref('')
const showReflectionCard = ref(false)
const reflectionLearned = ref('')
const reflectionUncertain = ref('')
const reflectionAction = ref<LearningCoachTodayAction | null>(null)
const reflectionSubmitting = ref(false)
const reflectionIdempotencyKey = ref<string | null>(null)
const roundResultNotice = ref('')
const hasLearningRoundContext = computed(() => isLearningRoundReleased.value && Boolean(roundLessonRef.value || roundTaskRef.value || roundWrongQuestionRef.value || roundState.value.round))
const preClassAssessmentContext = ref<{ assessmentRef: string; lessonTitle: string; knowledgePointTitle: string }>()
const preClassStarting = ref(false)
const completedAssessmentContext = computed(() => {
  const round = roundState.value.round
  if (!round || round.state !== 'completed' || round.target.kind !== 'knowledge_point') return undefined
  return { roundRef: round.roundRef, lessonTitle: round.target.lessonTitle, knowledgePointTitle: round.target.knowledgePointTitle }
})
const learningRoundPanel = ref<HTMLElement | null>(null)
const switchDialog = ref<HTMLElement | null>(null)
const confirmSwitchButton = ref<HTMLButtonElement | null>(null)
const switchTrigger = ref<HTMLElement | null>(null)
const pendingResume = ref<{ roundId: number; expectedRoundVersion: number } | null>(null)
let switchExitFocus: 'trigger' | 'panel' = 'trigger'
const showRoundPreview = computed(() => {
  return Boolean(roundState.value.preview)
})
const canStartLearningRound = computed(() => {
  const preview = roundState.value.preview
  if (!preview) return false
  // Task starts must always reach the Intervention-owned source resolver, even
  // when the resolved lesson/knowledge point matches the current self-lesson round.
  if ((roundTaskRef.value || roundWrongQuestionRef.value) && !suggestedGoalCandidate.value) return true
  const current = roundState.value.round
  return !current || current.target.kind !== 'knowledge_point' || preview.target.kind !== 'knowledge_point' || current.target.lessonRef !== preview.target.lessonRef
    || current.target.knowledgePointRef !== preview.target.knowledgePointRef
})
const canSubmitTeachback = computed(() => teachbackExplanation.value.trim().length > 0)
const canSubmitReflection = computed(() => reflectionLearned.value.trim().length > 0 && reflectionUncertain.value.trim().length > 0)

async function handleAssessmentCompleted(assessmentRef: string) {
  try {
    const assessment = await learningAssessmentApi.read(assessmentRef)
    const outcome = assessment.outcome
    if (!outcome) return
    const incorrect = outcome.items.filter(item => item.status === 'incorrect').length
    activeCoachSurface.value = 'dialogue'
    messages.value.push({
      role: 'assistant',
      content: incorrect
        ? `课后小测结果已保存：客观题答对 ${outcome.objectiveScore}，有 ${incorrect} 道需要复盘。你可以告诉我想先复盘哪一题，我会结合本次测试记录继续引导。`
        : `课后小测结果已保存：客观题答对 ${outcome.objectiveScore}。我们可以继续做本节归纳，或开始下一节学习。`,
    })
    scrollToBottom(true)
  } catch {
    activeCoachSurface.value = 'dialogue'
    ElMessage.warning('测试已提交；返回对话后可重新打开测试中心查看结果。')
  }
}

function readRoundRefId(value: string) {
  const match = /:[1-9]\d*$/.exec(value)
  return match ? Number(match[0].slice(1)) : 0
}

function completionPathText(path: readonly string[]) {
  const labels: Record<string, string> = {
    explanation: '讲解',
    micro_assessment: '微测',
    teachback: '费曼讲解',
    spaced_retest: '间隔复测',
  }
  return path.map(step => labels[step] || step).join(' → ')
}

function roundPhaseText(phase: string) {
  const labels: Record<string, string> = {
    explanation: '讲解中',
    micro_assessment: '微测中',
    correction: '订正中',
    variant_practice: '变式练习中',
    teachback: '阐述中',
    completed: '本轮已结束',
  }
  return labels[phase] || '当前步骤'
}

function roundTargetText(target: { kind: string; title?: string; lessonTitle?: string; knowledgePointTitle?: string }) {
  return target.kind === 'wrong_question_correction' ? target.title || '错题订正' : `${target.lessonTitle} · ${target.knowledgePointTitle}`
}

async function initializeLearningRound() {
  const taskRef = suggestedGoalCandidate.value ? undefined : roundTaskRef.value
  const wrongQuestionRef = suggestedGoalCandidate.value ? undefined : roundWrongQuestionRef.value
  if (taskRef) {
    const epoch = captureSessionEpoch()
    const result = await learningRound.loadCompletedTask(taskRef)
    if (result !== undefined && isSessionEpochCurrent(epoch) && !routedCoachDisposed
      && roundTaskRef.value === taskRef && !suggestedGoalCandidate.value
      && roundState.value.status === 'ready' && !roundState.value.round) {
      await refreshLearningRoundPreview()
    }
    return
  }
  if (wrongQuestionRef) {
    await learningRound.loadCurrent()
    if (roundState.value.status === 'ready') await refreshLearningRoundPreview()
    return
  }
  const lessonRef = roundLessonRef.value
  if (!lessonRef) {
    await learningRound.loadCurrent()
    return
  }
  await learningRound.loadCurrent(lessonRef)
  if (roundState.value.status === 'ready') {
    await refreshLearningRoundPreview()
    if (!roundState.value.round && roundState.value.preview) {
      scopePickerForcedOpen.value = true
      selectedScopeLessonRef.value = lessonRef
    }
  }
}

async function refreshLearningRoundPreview() {
  preClassAssessmentContext.value = undefined
  const taskRef = suggestedGoalCandidate.value ? undefined : roundTaskRef.value
  const wrongQuestionRef = suggestedGoalCandidate.value ? undefined : roundWrongQuestionRef.value
  if (taskRef) {
    await learningRound.loadTaskPreview(taskRef)
    if (roundState.value.preview) selectedRoundKnowledgePoint.value = roundState.value.preview.recommendedKnowledgePointRef
    return
  }
  if (wrongQuestionRef) {
    await learningRound.loadWrongQuestionPreview(wrongQuestionRef, selectedRoundKnowledgePoint.value)
    if (roundState.value.preview?.recommendedKnowledgePointRef && selectedRoundKnowledgePoint.value === undefined) {
      selectedRoundKnowledgePoint.value = roundState.value.preview.recommendedKnowledgePointRef
    }
    return
  }
  const lessonRef = roundLessonRef.value
  if (!lessonRef) return
  const selected = selectedRoundKnowledgePoint.value
  await learningRound.loadPreview(lessonRef, selected)
  if (roundState.value.preview && selectedRoundKnowledgePoint.value === undefined) {
    selectedRoundKnowledgePoint.value = roundState.value.preview.recommendedKnowledgePointRef
  }
}

async function loadScopeCourses() {
  scopePickerState.value = 'loading'
  try {
    scopeCourses.value = decodeLearningCourseBrowsePage(await learnerCourseJourneyApi.courses()).items
    scopePickerState.value = 'ready'
  } catch {
    scopeCourses.value = []
    scopePickerState.value = 'failed'
  }
}

async function openScopePicker() {
  scopePickerForcedOpen.value = true
  selectedScopeLessonRef.value = undefined
  if (scopePickerState.value === 'idle' || scopeCourses.value.length === 0) await loadScopeCourses()
}

function closeScopePicker() {
  scopePickerForcedOpen.value = false
  selectedScopeLessonRef.value = undefined
}

async function selectScopeCourse(courseRef: string) {
  if (selectedScopeCourseRef.value === courseRef && selectedScopeCourse.value) return
  selectedScopeCourseRef.value = courseRef
  selectedScopeCourse.value = undefined
  scopePickerState.value = 'loading'
  try {
    selectedScopeCourse.value = decodeLearningCourse(await learnerCourseJourneyApi.course(courseRef))
    scopePickerState.value = 'ready'
  } catch {
    scopePickerState.value = 'failed'
  }
}

function selectScopeLesson(lessonRef: string) {
  scopePickerForcedOpen.value = true
  selectedScopeLessonRef.value = lessonRef
  void router.push({ name: 'StudentAiTeacher', query: { lessonRef } })
}

function roundKnowledgeBaseIds(target: { contentRefs: readonly string[] }) {
  return normalizeKbIds(target.contentRefs.flatMap(refValue => {
    const match = /^knowledge-base:([1-9]\d*)$/.exec(refValue)
    return match ? [Number(match[1])] : []
  }))
}

async function bindLearningRoundKnowledgeBases(target: { contentRefs: readonly string[] }): Promise<boolean> {
  const targetIds = roundKnowledgeBaseIds(target)
  if (targetIds.length === 0) {
    ElMessage.error('当前知识点没有绑定教材知识库，无法开始学习。')
    return false
  }
  await loadKBs(currentSubject.value)
  const targetKnowledgeBases = availableKBs.value.filter(kb => targetIds.includes(kb.id))
  if (targetKnowledgeBases.length !== targetIds.length) {
    ElMessage.error('当前知识点绑定的教材暂不可用，请联系管理员检查课程资料。')
    return false
  }
  return requestKnowledgeBaseSelection(targetKnowledgeBases, 'learning-round')
}

async function completeStartedLearningRound() {
  const current = roundState.value.round
  if (!current || current.target.kind !== 'knowledge_point') return
  if (!(await bindLearningRoundKnowledgeBases(current.target))) return
  closeScopePicker()
}

async function selectRoundKnowledgePoint(knowledgePointRef: string) {
  if (selectedRoundKnowledgePoint.value === knowledgePointRef) return
  selectedRoundKnowledgePoint.value = knowledgePointRef
  await refreshLearningRoundPreview()
}

function clearGoalSuggestions() {
  const hadSuggestedPreview = suggestedGoalCandidate.value !== null
  for (const message of messages.value) delete message.goalSuggestion
  suggestedGoalCandidate.value = null
  if (hadSuggestedPreview) learningRound.reset()
}

function stopReply() {
  goalSuggestionResource.abort()
  const last = messages.value[messages.value.length - 1]
  if (last?.role === 'assistant' && last.streaming) {
    delete last.streaming
    if (hasLearningRoundContext.value) {
      last.content = last.content && !String(last.content).startsWith('正在')
        ? `${last.content}\n\n（已停止，回答未完成。）` : '已停止回复。'
    } else {
      last.content = last.content && !String(last.content).startsWith('正在') ? last.content : ''
      last.contentType = 'process_stopped'
    }
  }
  isLoading.value = false
}

function invalidateGoalSuggestion() {
  goalSuggestionResource.invalidate()
  clearGoalSuggestions()
  isLoading.value = false
}

function goalSuggestionReasonText(reason: GoalSuggestionCandidate['reasonCode']) {
  const labels: Record<GoalSuggestionCandidate['reasonCode'], string> = {
    exact_name: '名称完全匹配',
    contained_name: '名称相关',
    bigram_overlap: '学习主题相关',
    section_heading: '教材章节相关',
  }
  return labels[reason]
}

async function previewSuggestedGoal(message: { goalSuggestion?: GoalSuggestion }, candidate: GoalSuggestionCandidate) {
  if (!isLearningRoundReleased.value || !messages.value.includes(message)) return
  const suggestion = message.goalSuggestion
  if (!suggestion?.candidates.includes(candidate)) return
  const operation = goalSuggestionResource.begin()
  suggestedGoalCandidate.value = candidate
  selectedRoundKnowledgePoint.value = candidate.knowledgePointRef
  const preview = await learningRound.loadPreview(candidate.lessonRef, candidate.knowledgePointRef)
  if (!goalSuggestionResource.isCurrent(operation)) return
  if (preview === undefined || !roundState.value.preview) clearGoalSuggestions()
}

function captureSwitchTrigger(event?: Event) {
  const target = event?.currentTarget
  if (target instanceof HTMLElement) switchTrigger.value = target
}

async function startLearningRound(event?: Event) {
  captureSwitchTrigger(event)
  const preview = roundState.value.preview
  const taskRef = suggestedGoalCandidate.value ? undefined : roundTaskRef.value
  const wrongQuestionRef = suggestedGoalCandidate.value ? undefined : roundWrongQuestionRef.value
  const lessonRef = roundLessonRef.value
  if (!preview || (!lessonRef && !taskRef && !wrongQuestionRef)) return
  pendingResume.value = null
  if (taskRef) {
    await learningRound.startTask({ taskRef, expectedGoalVersion: preview.goalVersion })
    if (!roundState.value.confirmation) await completeStartedLearningRound()
    return
  }
  if (wrongQuestionRef) {
    await learningRound.startWrongQuestion({ wrongQuestionRef, ...(selectedRoundKnowledgePoint.value ? { knowledgePointRef: selectedRoundKnowledgePoint.value } : {}), expectedGoalVersion: preview.goalVersion })
    if (!roundState.value.confirmation) await completeStartedLearningRound()
    return
  }
  if (!lessonRef) return
  await learningRound.start({
    lessonRef,
    ...(selectedRoundKnowledgePoint.value ? { knowledgePointRef: selectedRoundKnowledgePoint.value } : {}),
    expectedGoalVersion: preview.goalVersion,
  })
  if (!roundState.value.confirmation) await completeStartedLearningRound()
}

async function startPreviousLessonAssessment(event?: Event) {
  captureSwitchTrigger(event)
  if (preClassAssessmentContext.value) {
    activeCoachSurface.value = 'assessment'
    return
  }
  if (preClassStarting.value) return
  const preview = roundState.value.preview
  if (!preview
    || preview.target.kind !== 'knowledge_point'
    || preview.target.source !== 'self_lesson'
    || preview.entryAssessment.kind !== 'previous_learning_review_available') return
  const lessonId = numericReference(preview.entryAssessment.previousLessonRef, 'lesson')
  const knowledgePointId = numericReference(preview.entryAssessment.previousKnowledgePointRef, 'knowledge-point')
  if (!lessonId || !knowledgePointId) return
  preClassStarting.value = true
  try {
    const assessment = await learningAssessmentApi.createPreClass({ lessonId, knowledgePointId })
    preClassAssessmentContext.value = {
      assessmentRef: assessment.assessmentRef,
      lessonTitle: '昨日内容',
      knowledgePointTitle: '上一课知识点',
    }
    messages.value.push({
      role: 'assistant',
      content: '好的，昨日内容小测已经准备好。请直接在下面的答题卡作答，提交后我会带你进入本节学习。',
      assessmentCard: {
        assessmentRef: assessment.assessmentRef,
        title: '昨日内容 · 课前小测',
        description: '题目来自上一课对应知识点的课程题库；作答与批改结果会保存。',
      },
    })
    activeCoachSurface.value = 'dialogue'
    scrollToBottom(false)
  } catch (error: any) {
    ElMessage.error(error?.response?.data?.message || '昨日内容小测暂时无法生成，请稍后重试。')
  } finally {
    preClassStarting.value = false
  }
}

function closeInlineAssessmentCard(message: Record<string, any>) {
  if (message.assessmentCard?.assessmentRef === preClassAssessmentContext.value?.assessmentRef) preClassAssessmentContext.value = undefined
  delete message.assessmentCard
}

async function continueAfterInlineAssessment(message: Record<string, any>) {
  if (message.assessmentCard) message.assessmentCard.continued = true
  preClassAssessmentContext.value = undefined
  activeCoachSurface.value = 'dialogue'
  await startLearningRound()
}

async function pauseLearningRound() {
  const current = roundState.value.round
  if (!current) return
  await learningRound.pause(readRoundRefId(current.roundRef), current.roundVersion)
}

async function resumeLearningRound(event?: Event) {
  captureSwitchTrigger(event)
  const current = roundState.value.round
  if (!current) return
  pendingResume.value = { roundId: readRoundRefId(current.roundRef), expectedRoundVersion: current.roundVersion }
  await learningRound.resume(readRoundRefId(current.roundRef), current.roundVersion)
}

type LearningRoundWorkspaceKind = 'micro_assessment' | 'correction' | 'variant_practice'

function openLearningRoundWorkspace(workspaceKind: LearningRoundWorkspaceKind) {
  const current = roundState.value.round
  if (!current) return
  const actionMatches = (workspaceKind === 'micro_assessment'
    && current.microAssessment
    && (current.primaryAction.code === 'continue_explanation' || current.primaryAction.code === 'submit_micro_assessment'))
    || (workspaceKind === 'correction' && current.primaryAction.code === 'submit_correction' && current.correction)
    || (workspaceKind === 'variant_practice' && current.primaryAction.code === 'submit_variant_practice' && current.variantPractice)
  if (!actionMatches) return
  const query: Record<string, string> = { returnTo: 'ai-coach' }
  if (roundLessonRef.value) query.lessonRef = roundLessonRef.value
  if (roundTaskRef.value) query.taskRef = roundTaskRef.value
  void router.push({
    name: 'StudentLearningAnswerWorkspace',
    params: { workspaceKind, ownerRef: current.roundRef },
    query,
  })
}

async function requestLearningRoundMicroAssessment(): Promise<boolean> {
  const current = roundState.value.round
  if (!current || current.phase !== 'explanation' || current.primaryAction.code !== 'continue_explanation' || !current.microAssessment) return false
  if (!currentSessionId.value) {
    await createNewSession()
    if (!currentSessionId.value) return false
  }
  const sessionId = currentSessionId.value
  try {
    const response = await request.post(`/student/chat-sessions/${sessionId}/messages`, {
      content: '开始三题微测',
      roundId: readRoundRefId(current.roundRef),
      expectedRoundVersion: current.roundVersion,
      coachIntent: 'start_micro_assessment',
    })
    if (currentSessionId.value !== sessionId || !isSameLearningRound(roundState.value.round, current)) return false
    const action = decodeLearningRoundStartMicroAssessmentAction(response.data)
    if (!action || action.roundRef !== current.roundRef || action.expectedRoundVersion !== current.roundVersion) {
      await learningRound.loadCurrent(roundLessonRef.value)
      return false
    }
    openLearningRoundWorkspace('micro_assessment')
    return true
  } catch {
    if (currentSessionId.value === sessionId && isSameLearningRound(roundState.value.round, current)) {
      await learningRound.loadCurrent(roundLessonRef.value)
    }
    return false
  }
}

function isSameLearningRound(current: typeof roundState.value.round, expected: NonNullable<typeof roundState.value.round>) {
  return current?.roundRef === expected.roundRef && current.roundVersion === expected.roundVersion
}

async function submitLearningRoundTeachback() {
  const current = roundState.value.round
  const explanation = teachbackExplanation.value.trim()
  if (!current || current.primaryAction.code !== 'explain_reasoning' || !explanation) return
  const result = await learningRound.submitTeachback(
    readRoundRefId(current.roundRef), current.roundVersion, explanation,
  )
  if (result !== undefined) roundResultNotice.value = '阐述已提交，已返回当前步骤。'
}

async function submitLearningRoundReflection() {
  const current = roundState.value.round
  if (!current || current.primaryAction.code !== 'view_spaced_retest' || !canSubmitReflection.value || reflectionSubmitting.value) return
  reflectionSubmitting.value = true
  try {
    reflectionIdempotencyKey.value ||= `learning-round-reflection-${globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`}`
    const result = await learningCoachActionHttpAdapter.submitReflection(
      current.roundRef,
      { learned: reflectionLearned.value, uncertain: reflectionUncertain.value },
      reflectionIdempotencyKey.value,
    )
    reflectionAction.value = result.action
    showReflectionCard.value = false
  } catch (cause: any) {
    ElMessage.error(cause?.response?.data?.message || '反思卡暂时没有保存，请重试')
  } finally {
    reflectionSubmitting.value = false
  }
}

async function confirmLearningRoundSwitch() {
  const confirmation = roundState.value.confirmation
  if (!confirmation) return
  switchExitFocus = 'panel'
  if (pendingResume.value) {
    const pending = pendingResume.value
    await learningRound.resume(pending.roundId, pending.expectedRoundVersion, confirmation.action)
    return
  }
  const preview = roundState.value.preview
  const taskRef = suggestedGoalCandidate.value ? undefined : roundTaskRef.value
  const wrongQuestionRef = suggestedGoalCandidate.value ? undefined : roundWrongQuestionRef.value
  const lessonRef = roundLessonRef.value
  if (!preview || (!lessonRef && !taskRef && !wrongQuestionRef)) return
  if (taskRef) {
    await learningRound.startTask({ taskRef, expectedGoalVersion: preview.goalVersion, confirmSwitch: confirmation.action })
    await completeStartedLearningRound()
    return
  }
  if (wrongQuestionRef) {
    await learningRound.startWrongQuestion({ wrongQuestionRef, ...(selectedRoundKnowledgePoint.value ? { knowledgePointRef: selectedRoundKnowledgePoint.value } : {}), expectedGoalVersion: preview.goalVersion, confirmSwitch: confirmation.action })
    await completeStartedLearningRound()
    return
  }
  if (!lessonRef) return
  await learningRound.start({
    lessonRef,
    ...(selectedRoundKnowledgePoint.value ? { knowledgePointRef: selectedRoundKnowledgePoint.value } : {}),
    expectedGoalVersion: preview.goalVersion,
    confirmSwitch: confirmation.action,
  })
  await completeStartedLearningRound()
}

function cancelLearningRoundSwitch() {
  switchExitFocus = 'trigger'
  pendingResume.value = null
  learningRound.dismissConfirmation()
}

function returnFromLearningRound() {
  const action = roundState.value.recoveryAction
  if (!action) return
  if (action.code === 'return_to_wrong_book') {
    void router.push({ name: 'StudentWrongBook' })
    return
  }
  void router.push({ name: 'StudentLearningLesson', params: { lessonRef: action.lessonRef } })
}

function onLearningRoundDialogKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault()
    cancelLearningRoundSwitch()
    return
  }
  if (event.key !== 'Tab') return
  const focusable = Array.from(switchDialog.value?.querySelectorAll<HTMLElement>(
    'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
  ) || []).filter(element => !element.hasAttribute('aria-hidden'))
  if (focusable.length === 0) return
  const first = focusable[0]
  const last = focusable[focusable.length - 1]
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault()
    first.focus()
  }
}

watch(() => roundState.value.confirmation, async (confirmation, previous) => {
  if (confirmation) {
    await nextTick()
    confirmSwitchButton.value?.focus()
    return
  }
  if (previous) {
    pendingResume.value = null
    await nextTick()
    const trigger = switchTrigger.value
    if (switchExitFocus === 'trigger' && trigger?.isConnected) trigger.focus()
    else learningRoundPanel.value?.focus()
    switchTrigger.value = null
    switchExitFocus = 'trigger'
  }
})

watch(
  () => [roundState.value.round?.roundRef, roundState.value.round?.roundVersion, roundState.value.round?.phase],
  () => {
    teachbackExplanation.value = ''
    showReflectionCard.value = false
    reflectionLearned.value = ''
    reflectionUncertain.value = ''
    reflectionAction.value = null
    reflectionSubmitting.value = false
    reflectionIdempotencyKey.value = null
    roundResultNotice.value = ''
  },
)

watch(() => [routeRoundLessonRef.value, roundTaskRef.value, roundWrongQuestionRef.value], (next, previous) => {
  if (next[0] === previous[0] && next[1] === previous[1] && next[2] === previous[2]) return
  selectedRoundKnowledgePoint.value = undefined
  preClassAssessmentContext.value = undefined
  preClassStarting.value = false
  learningRound.reset()
  if (isLearningRoundReleased.value && next) void initializeLearningRound()
})

// ─── Session state ───
const currentSubject = ref('')
const learningProjects = ref<LearningProject[]>([])
const showAllOrdinarySessions = ref(false)
const conversationMenuItems = [{ label: '重命名', command: 'rename' }, { label: '删除对话', command: 'delete', danger: true }]
const projectsError = ref(false)
const activeLearningProjectId = ref<number | null>(null)
const activeLearningProject = computed(() => learningProjects.value.find(p => p.id === activeLearningProjectId.value))
const projectEditor = ref<{ project: LearningProject | null; focus?: 'instruction' } | null>(null)
const showInstructionPanel = ref(false)
const savingConversationInstruction = ref(false)
const conversationInstructionDraft = ref('')
// A new project draft needs the project and book catalogs. A history link can load its messages first.
let startupCatalog: Promise<unknown> | undefined
const coachSession = createCoachSession({
  create: async (payload, requestId) => (await createChatSession(payload, requestId)).data,
  list: async signal => {
    const [response] = await Promise.all([request.get('/student/chat-sessions', { signal }), startupCatalog])
    return response.data || []
  },
  rename: (id, title) => updateChatSession(id, { title }),
  remove: id => deleteChatSession(id),
  clear: async () => { const res: any = await clearAllChatSessions(); return res.data || res },
  messages: async (id, page) => {
    const response = await getChatMessages(id, { ...page, agentUiVersion: 2 })
    const data = response.data
    const decode = (items: any[]) => items.map(message => ({ ...message, sources: decodeLearningSourceCitations(message?.sources) }))
    return Array.isArray(data) ? decode(data) : { ...data, items: decode(data.items) }
  },
  selectModel: (id, modelId) => request.put('/student/chat-sessions/' + id + '/model', { modelId }),
})
const { sessions, currentSessionId, messages, selectedModelId, sessionHistoryState, modelSwitchPending } = coachSession
const viewRender = beginViewRender('chat_v1')
const viewStartedAt = performance.now()
function reportHistoryAfterPaint(id: number, navigation: number, startedAt: number) {
  const epoch = captureSessionEpoch()
  if (!messages.value.length) return
  void nextTick(() => requestAnimationFrame(() => requestAnimationFrame(() => {
    if (routedCoachDisposed || !isSessionEpochCurrent(epoch) || conversationNavigationVersion !== navigation
      || currentSessionId.value !== id || sessionHistoryState.value !== 'ready' || !messages.value.length) return
    trackRenderTiming('chat_v1', 'history_rendered', performance.now() - startedAt)
  })))
}
function draftKey() { return currentSessionId.value ? `session:${currentSessionId.value}` : `project:${activeLearningProjectId.value}` }
const photoUpload = useCoachPhotoUpload(draftKey)
const { transfers: photoTransfers } = photoUpload
const composer = createCoachComposer({
  scope: draftKey,
  upload: async file => pdfEnabled.value && (file.type === 'application/pdf' || /\.pdf$/i.test(file.name))
    ? pdf.upload(file) : pdfEnabled.value && isCoachPhoto(file) ? photoUpload.send(file) : (await uploadFile(file)).data,
})
const { text: userInput, attachments: pendingAttachments, books: selectedKBs, version: draftProjectVersion, instruction: pendingConversationInstruction, isUploading } = composer
watch(() => pendingAttachments.value.map(file => file.url), photoUpload.retain)

function contextMutationPending() {
  if (photoTransfers.value.some(item => item.failed)) {
    ElMessage.info('请先重试或移除未上传的图片。')
    return true
  }
  if (isUploading.value || kbSwitchPending.value || modelSwitchPending.value) {
    ElMessage.info('请等待上传或教材、模型切换完成')
    return true
  }
  return false
}
function saveComposerDraft() { composer.save() }
function restoreComposerDraft() {
  const project = activeLearningProject.value
  if (composer.restore(project ? { books: selectedKBs.value, version: project.version } : undefined)) {
    ElMessage.info('项目已更新，已保留草稿文字并同步最新教材与学习要求')
  }
}
async function loadProjects() {
  projectsError.value = false
  try { const res = await learningProjectsApi.list(); learningProjects.value = res.data }
  catch { projectsError.value = true }
}
function savedLearningProject(project: LearningProject) {
  learningProjects.value = [project, ...learningProjects.value.filter(p => p.id !== project.id)]
  composer.updateProject(project.id, {
    books: project.kbIds.map(id => availableKBs.value.find(k => k.id === id) || { id, name: '教材暂不可用', studentUsable: false }),
    version: project.version,
  })
  const editingInstruction = projectEditor.value?.focus === 'instruction'
  projectEditor.value = null
  if (editingInstruction && !isHistoryMobile.value) {
    // Project defaults apply to future conversations, not the open session.
    if (!currentSessionId.value && activeLearningProjectId.value === project.id) draftProjectVersion.value = project.version
    return
  }
  void startNewSessionDraft(project)
}
const currentGrade = ref('')
const hasConversationInstruction = computed(() => {
  if (currentSessionId.value) return Boolean(sessions.value.find(session => session.id === currentSessionId.value)?.learningRequirements?.trim())
  return Boolean((pendingConversationInstruction.value === undefined
    ? activeLearningProject.value?.requirements
    : pendingConversationInstruction.value)?.trim())
})

function defaultInstruction() {
  if (!pdfEnabled.value) return defaultCoachConversationInstruction({ subject: currentSubject.value, grade: currentGrade.value })
  const books = selectedKBs.value.filter(book => book.studentUsable)
  const subjects = [...new Set<string>(books.map(book => book.subjectName).filter(Boolean))]
  const grades = [...new Set<string>(books.map(getKbGradeName).filter(Boolean))]
  return defaultCoachConversationInstruction({
    subject: subjects.length === 1 ? subjects[0] : subjects.length ? '' : currentSubject.value,
    grade: grades.length === 1 ? grades[0] : currentGrade.value,
    conversation: true,
  })
}

function openInstructionPanel() {
  if (currentSessionId.value) {
    const saved = sessions.value.find(session => session.id === currentSessionId.value)?.learningRequirements
    conversationInstructionDraft.value = saved == null ? defaultInstruction() : saved
  } else {
    conversationInstructionDraft.value = pendingConversationInstruction.value === undefined
      ? activeLearningProject.value?.requirements || defaultInstruction()
      : pendingConversationInstruction.value || ''
  }
  showInstructionPanel.value = true
}

function restoreDefaultConversationInstruction() {
  conversationInstructionDraft.value = defaultInstruction()
}

function openProjectInstructionEditor() {
  if (!activeLearningProject.value) return
  showInstructionPanel.value = false
  projectEditor.value = { project: activeLearningProject.value, focus: 'instruction' }
}

async function saveConversationInstruction() {
  const learningRequirements = conversationInstructionDraft.value.trim() || null
  if (currentSessionId.value === null) {
    pendingConversationInstruction.value = learningRequirements
    showInstructionPanel.value = false
    ElMessage.success('已保存，开始对话后会用于本次回复')
    return
  }
  savingConversationInstruction.value = true
  try {
    await updateChatSession(currentSessionId.value, { learningRequirements })
    const current = sessions.value.find(session => session.id === currentSessionId.value)
    if (current) current.learningRequirements = learningRequirements
    showInstructionPanel.value = false
    ElMessage.success('本次对话指令已保存，下一轮回复生效')
  } catch (error: any) {
    ElMessage.error(error?.response?.data?.message || '指令保存失败，请重试')
  } finally {
    savingConversationInstruction.value = false
  }
}
// URL contains only a navigation hint; ownership and conversation data remain server-side.
const restoreSessionId = !hasRoutedCoachTarget.value && !roundTaskRef.value && !roundWrongQuestionRef.value && typeof route.query.chatSession === 'string' && /^[1-9]\d*$/.test(route.query.chatSession)
  ? Number(route.query.chatSession) : null
const restoreSubject = typeof route.query.chatSubject === 'string' ? route.query.chatSubject : ''
let restoringConversation = restoreSessionId !== null
// Explicit project/session navigation writes the URL once; legacy chatSession links remain readable.

const isNewSessionDraft = ref(false)
const isCreatingSession = coachSession.creationPending
let createSessionRequest: Promise<boolean> | null = null
const desktopHistoryOpen = ref(true)
const mobileHistoryOpen = ref(false)
const historyPanel = ref<HTMLElement | null>(null)
const historyToggle = ref<HTMLButtonElement | null>(null)
const historyClose = ref<HTMLButtonElement | null>(null)
const projectSessionCounts = computed(() => {
  const counts = new Map<number, number>()
  for (const session of sessions.value) {
    const id = session.learningProjectId
    if (id) counts.set(id, (counts.get(id) ?? 0) + 1)
  }
  return counts
})
const recentOrdinarySessions = computed(() => sessions.value.filter(session => !session.learningProjectId).slice().sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)))
const visibleOrdinarySessions = computed(() => showAllOrdinarySessions.value ? recentOrdinarySessions.value : recentOrdinarySessions.value.slice(0, 5))
const historyViewport = window.matchMedia('(max-width: 768px), (max-width: 900px) and (max-height: 500px)')
const isHistoryMobile = ref(historyViewport.matches)
const pdf = useCoachPdf(() => currentSessionId.value)
const { reading: pdfReading, scope: pdfScope, fetching: pdfFetching } = pdf
const pdfEnabled = computed(() => route.name === 'StudentAiTeacher' && !isVocabularyDemoPreview && !isHistoryMobile.value
  && !hasLearningRoundContext.value && !hasRoutedCoachTarget.value && activeCoachSurface.value === 'dialogue')
const pdfSplit = computed(() => pdfEnabled.value && !!pdfReading.value?.opened)
const resumingLink = ref(pdfEnabled.value && (!!restoreSessionId || (typeof route.query.session === 'string' && /^[1-9]\d*$/.test(route.query.session))))
const waitingForHistory = computed(() => resumingLink.value && !currentSessionId.value && !isNewSessionDraft.value)
const newChatInSidebar = computed(() => isHistoryMobile.value ? mobileHistoryOpen.value : desktopHistoryOpen.value)
function resetHistoryOnResize() { isHistoryMobile.value = historyViewport.matches; mobileHistoryOpen.value = false }
onMounted(() => historyViewport.addEventListener('change', resetHistoryOnResize))
onUnmounted(() => historyViewport.removeEventListener('change', resetHistoryOnResize))
watch(mobileHistoryOpen, async open => { await nextTick(); const target = open ? historyClose.value : historyToggle.value; if (target?.getClientRects().length) target.focus() })
function handleHistoryKeydown(event: KeyboardEvent) {
  if (!mobileHistoryOpen.value) return
  if (event.key === 'Escape') { event.preventDefault(); mobileHistoryOpen.value = false; return }
  if (event.key !== 'Tab') return
  const items = Array.from(historyPanel.value?.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), input:not(:disabled)') ?? []).filter(item => item.getClientRects().length > 0)
  const first = items[0]; const last = items[items.length - 1]
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
}
const isLoading = ref(false)
const imageGenerationAvailable = ref(false)
const isGeneratingImage = ref(false)
let imageRetry: { sessionId: number, prompt: string, requestId: string } | undefined

onMounted(async () => {
  try {
    const response = await getCoachImageAvailability()
    imageGenerationAvailable.value = response.data?.enabled === true
  } catch { /* Unavailable deployments retain the ordinary coach. */ }
})

const replyContentStarted = ref(false)
const latestStudy = computed(() => sessions.value.find(session =>
  (session.totalMessages ?? session._count?.messages ?? 0) > 0
  && (!activeLearningProjectId.value || session.learningProjectId === activeLearningProjectId.value)))
const openingTurn = ref<{ question: string; attachments: Attachment[]; failed: boolean; materialChanged?: boolean }>()
const startingReply = computed(() => !!openingTurn.value && !openingTurn.value.failed)
const coachStart = computed(() => pdfEnabled.value && !waitingForHistory.value && !openingTurn.value
  && !currentSessionId.value && !activeLearningProjectId.value && !route.query.project
  && !messages.value.length && !selectedKBs.value.length && !pdfReading.value)
const messagesRef = ref<HTMLElement | null>(null)
const chatInput = ref<HTMLTextAreaElement | null>(null)
const voiceDraftRevision = ref(0)
watch(userInput, () => { voiceDraftRevision.value++ }, { flush: 'sync' })
const voiceInput = useVoiceInput({
  surface: 'ai_coach',
  contextId: () => currentSessionId.value,
  ensureContext: async () => {
    if (!await createNewSession()) return null
    return currentSessionId.value
  },
  draft: () => userInput.value,
  draftRevision: () => voiceDraftRevision.value,
  onTranscript: (text, caret) => {
    userInput.value = text
    void nextTick(() => { resizeChatInput(); chatInput.value?.focus(); chatInput.value?.setSelectionRange(caret, caret) })
  },
  onError: message => ElMessage.warning(message),
})
const voiceInputState = voiceInput.state
const voiceKeyboardHeld = voiceInput.keyboardHeld
const voiceInputAvailable = voiceInput.available
function beginVoiceInput(event: PointerEvent) {
  if (userInput.value.trim() || isLoading.value || isUploading.value || isCreatingSession.value) return
  voiceInput.begin(event)
}
function finishVoiceInput(event: PointerEvent) { voiceInput.finish(event) }
function cancelVoiceInput(event: PointerEvent) { voiceInput.cancel(event) }

const { vReadAloud, readAloudBlocksFor, readAloudBlocksFailedFor, readAloudExpanded, hasReadAloudContent, toggleReadAloudExtras, readAloudRate, toggleReadAloudSlow } = useEnglishReadAloud({
  scope: () => currentSessionId.value ? '/student/chat-sessions/' + currentSessionId.value : null,
  sourceType: 'assistant_message',
  stableDesktop: () => ordinaryCoach() && !isHistoryMobile.value,
  sourceRef: id => 'chat-message:' + id,
  blockPath: id => '/read-aloud-blocks/' + id,
  messages: () => messages.value as Record<string, unknown>[],
  reload: async () => { if (currentSessionId.value) await coachSession.open(currentSessionId.value) },
  context: () => currentSubject.value,
})
const replySelection = ref<{ index: number; text: string; at?: { left: string; top: string } } | null>(null)
const insertedQuote = ref<{ start: number; text: string }>()
function captureReplySelection(event: Event, index: number) {
  const selection = window.getSelection()
  const root = event.currentTarget as HTMLElement
  const text = selection?.toString().trim() || ''
  const message = messages.value[index]
  replySelection.value = null
  if (!selection?.rangeCount || !text || !root.contains(selection.anchorNode) || !root.contains(selection.focusNode)
    || message?.role !== 'assistant' || message.streaming || message.contentType?.startsWith('process_')) return
  replySelection.value = { index, text: text.slice(0, 600) }
  if (!pdfEnabled.value || isLoading.value || coachSession.olderHistoryState.value === 'loading') return
  const range = selection.getRangeAt(0)
  const rect = range.getClientRects()[0]
  if (!rect || !rect.width) return
  // Prefer the unused end of a line to covering the preceding explanation.
  const next = range.cloneRange()
  next.collapse(false)
  next.setEndAfter(root.lastChild || root)
  const following = next.getClientRects()[0]
  const side = rect.right + 114 < innerWidth && range.getClientRects().length === 1
    && (!following || following.top >= rect.bottom - 2 || !next.toString().trim())
  replySelection.value.at = {
    left: Math.round(side ? rect.right + 10 : Math.min(innerWidth - 116, Math.max(8, rect.left + rect.width / 2 - 46))) + 'px',
    top: Math.round(side ? rect.top + rect.height / 2 - 19 : rect.top > 54 ? rect.top - 46 : rect.bottom + 8) + 'px',
  }
}
function hideExplanation() {
  if (replySelection.value?.at) replySelection.value.at = undefined
}
function clearCollapsedSelection() {
  if (pdfEnabled.value && window.getSelection()?.isCollapsed) replySelection.value = null
}
function dismissExplanation(event: KeyboardEvent) {
  if (event.key === 'Escape' && replySelection.value?.at) replySelection.value = null
}
watch(() => Boolean(replySelection.value?.at), (open, _, onCleanup) => {
  if (!open) return
  window.addEventListener('scroll', hideExplanation, true)
  window.addEventListener('resize', hideExplanation)
  document.addEventListener('keydown', dismissExplanation)
  document.addEventListener('selectionchange', clearCollapsedSelection)
  onCleanup(() => {
    window.removeEventListener('scroll', hideExplanation, true)
    window.removeEventListener('resize', hideExplanation)
    document.removeEventListener('keydown', dismissExplanation)
    document.removeEventListener('selectionchange', clearCollapsedSelection)
  })
})
watch(draftKey, () => { insertedQuote.value = undefined; replySelection.value = null }, { flush: 'sync' })
watch(userInput, value => {
  const quote = insertedQuote.value
  if (quote && !value.startsWith(quote.text, quote.start)) insertedQuote.value = undefined
})
function removeQuote() {
  const quote = insertedQuote.value
  if (!quote) return
  const { start, text } = quote
  if (userInput.value.startsWith(text, start)) userInput.value = userInput.value.slice(0, start) + userInput.value.slice(start + text.length)
  insertedQuote.value = undefined
  void nextTick(() => { resizeChatInput(); chatInput.value?.focus() })
}
function quoteReply(index: number) {
  if (voiceInputState.value !== 'idle') return
  if (isLoading.value) return
  if (replySelection.value?.index !== index) {
    ElMessage.info('先选中回答里没看懂的文字，再点“解释选中内容”。')
    return
  }
  const quote = quotedFollowup(replySelection.value.text)
  const text = (userInput.value.trim() ? '\n\n' : '') + quote
  if (pdfEnabled.value) insertedQuote.value = { start: userInput.value.length, text }
  userInput.value += text
  replySelection.value = null
  window.getSelection()?.removeAllRanges()
  void nextTick(() => { resizeChatInput(); chatInput.value?.focus() })
}

function fillConversationPrompt(text: string) {
  if (voiceInputState.value !== 'idle') return
  if (sessionHistoryState.value !== 'ready' || isLoading.value || isUploading.value || isCreatingSession.value || kbSwitchPending.value || userInput.value.trim()) return
  userInput.value = text
  void nextTick(() => { resizeChatInput(); chatInput.value?.focus() })
}

type CoachTopicOption = {
  courseRef: string
  courseTitle: string
  lessonRef: string
  lessonTitle: string
  knowledgePointRef: string
  displayName: string
}
const coachAnswerDrafts = reactive(new Map<object, string>())

function isLearningSelfAssessment(message: any) {
  const cards = decodeCoachAgentUi(message.agentUi)?.presentations.filter(card => card.status === 'active')
  const inputs = cards?.flatMap(card => card.blocks).filter(block => block.type === 'choice' || block.type === 'fill_blank')
  return !!inputs?.length && inputs.every(block => block.purpose === 'diagnostic')
}

function coachQuestionForMessage(message: any): AiCoachQuestion | undefined {
  // Wait for the server's final card type, including non-graded self-reports.
  if (pdfEnabled.value && (message?.streaming || message?.contentType?.startsWith('process_'))) return
  return splitAiCoachMessage(typeof message?.content === 'string' ? message.content : '').question
}

function coachAnswerDraft(index: number, message: any) {
  return findAiCoachSubmission(messages.value, message)?.answer || coachAnswerDrafts.get(message) || ''
}

function setCoachAnswerDraft(_index: number, message: any, answer: string) {
  coachAnswerDrafts.set(message, answer)
}

function isAiCoachQuestionAnswered(message: any) {
  return !!findAiCoachSubmission(messages.value, message)
}

async function submitAiCoachAnswer(index: number, question?: AiCoachQuestion) {
  if (!question || isLoading.value || isAiCoachQuestionAnswered(messages.value[index])) return
  const answer = coachAnswerDraft(index, messages.value[index]).trim()
  if (!answer) return
  if (isAiCoachAnswerTooLong(question, answer)) { ElMessage.warning('题卡答案过长，请缩短答案，详细过程可以在对话框补充。'); return }
  if (!isAiCoachAnswerComplete(question, answer)) return
  const content = buildAiCoachAnswerMessage(question, answer, messages.value[index]?.id === undefined ? undefined : String(messages.value[index].id))
  await sendMessage({ content, attachments: question.type === 'single_choice' ? [] : cardPdf(messages.value, index) })
}

function focusCoachComposer() {
  void nextTick(() => chatInput.value?.focus())
}

async function submitAnswerFeedback(message: any, rating: 'HELPFUL' | 'NOT_HELPFUL') {
  if (!message?.answerRef || message.feedbackSubmitting || message.feedbackSubmitted || message.feedback?.rating || message.feedbackUnavailable) return
  const body = {
    answerRef: message.answerRef,
    rating,
    ...(rating === 'NOT_HELPFUL' ? { category: 'OTHER' } : {}),
  }
  const signature = JSON.stringify(body)
  const idempotencyKey = message.feedbackRequest?.signature === signature
    ? message.feedbackRequest.idempotencyKey
    : crypto.randomUUID()
  message.feedbackRequest = { signature, idempotencyKey }
  message.feedbackSubmitting = true
  message.feedbackError = ''
  try {
    await request.post('/student/tutor-answers/feedback', body, { headers: { 'Idempotency-Key': idempotencyKey } })
    message.feedbackSubmitted = rating
    ElMessage.success('感谢你的反馈')
  } catch (error: any) {
    message.feedbackError = error?.response?.status >= 500 ? '反馈暂未保存，请稍后再次点击重试。' : error?.response?.data?.message || '反馈提交失败，请再次点击重试。'
  } finally {
    message.feedbackSubmitting = false
  }
}
const editingId = ref<number | null>(null)
const renameTitle = ref('')
const stopGoalSuggestionSession = subscribeSessionEpoch(() => invalidateGoalSuggestion())

// ─── Connection state & health check ───
const dataLoadError = ref(false)
let conversationNavigationVersion = 0
const connection = createCoachConnection({
  probe: async signal => (await fetch('/api/health', { signal })).ok,
  recover: async signal => {
    const navigation = conversationNavigationVersion, path = route.fullPath
    const stillSelected = () => !signal.aborted && navigation === conversationNavigationVersion && path === route.fullPath
    if (!await loadAvailableModels(signal) || signal.aborted) return false
    await loadSubjects()
    if (signal.aborted || !await loadKBs(currentSubject.value, signal) || signal.aborted) return false
    if (!await coachSession.refresh(signal) || signal.aborted) return false
    if (!stillSelected()) return false
    const target = currentSessionId.value || (!isNewSessionDraft.value && !hasRoutedCoachTarget.value
      ? Number(route.query.session) || (route.query.chatSession === String(restoreSessionId) ? restoreSessionId : null) : null)
    if (target && (!currentSessionId.value || sessionHistoryState.value === 'failed')) {
      if (!sessions.value.some(session => session.id === target)) return false
      await switchSession(target, true)
      if (signal.aborted || currentSessionId.value !== target || sessionHistoryState.value !== 'ready') return false
    } else {
      if (sessionHistoryState.value !== 'ready') return false
      await refreshPendingReply()
      if (!stillSelected()) return false
    }
    dataLoadError.value = false
    return true
  },
})
const connectionState = connection.state
const connectionError = computed(() => dataLoadError.value || connectionState.value.failure !== null)
watch(dataLoadError, failed => { if (failed && connectionState.value.status !== 'idle') void connection.start(true) })
watch(() => connectionState.value.recoveries, () => ElMessage.success('连接与页面数据已恢复'))
function startHealthCheck() { return connection.start(dataLoadError.value) }
function stopHealthCheck() { connection.dispose() }
function retryConnection() { return connection.retry() }

// ─── Model selector ───
const availableModels = ref<any[]>([])
const showModelPanel = ref(false)
const modelSelectorRef = ref<HTMLButtonElement | null>(null)
const modelPanelRef = ref<HTMLElement | null>(null)

const currentModelLabel = computed(() => {
  const m = availableModels.value.find(m => m.id === selectedModelId.value)
  const current = m || availableModels.value[0]
  return coachModelLabel(current?.displayName || current?.label)
})

// ─── Phase26-A: Attachment state ───
const fileInputRef = ref<HTMLInputElement | null>(null)
const photoInput = ref<HTMLInputElement | null>(null)
const dragFiles = ref(false)
function leaveFileArea(event: DragEvent) {
  if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null)) dragFiles.value = false
}
const preview = createCoachPreview({
  privateImage: fetchCoachImage,
  privatePdf: readPdfFile,
  attachment: async (url, signal) => (await request.get('/student/document-preview', { params: { url }, signal })).data,
  materials: learningMaterialsHttpAdapter,
  browser: {
    isDesktop: () => !isHistoryMobile.value,
    open: () => {
      const viewer = window.open('about:blank', '_blank')
      if (!viewer) return null
      viewer.opener = null
      return { navigate: url => { viewer.location.replace(url) }, close: () => viewer.close() }
    },
    createURL: blob => URL.createObjectURL(blob), revokeURL: url => URL.revokeObjectURL(url),
  },
})
const previewState = preview.state
watch(isHistoryMobile, mobile => {
  if (mobile && (previewState.value.kind === 'source-page' || previewState.value.kind === 'source-file')) preview.close()
}, { flush: 'sync' })
watch(currentSessionId, (id, previous) => {
  if (!(id && !previous && isCreatingSession.value && !kbSwitchPending.value)) pdf.reset()
  if (previewState.value.kind === 'source-file' || previewState.value.kind === 'source-page') preview.close()
}, { flush: 'sync' })
function settleSourcePage(event: Event) {
  const image = event.currentTarget as HTMLImageElement
  preview.settlePage(image.src, event.type === 'load' && image.naturalWidth > 0)
}
function openFilePreview(attachment: Attachment) {
  if (pdfEnabled.value && pdfLocation(attachment)) {
    if (pdfReading.value?.file.url === attachment.url) return pdf.show(true)
    return pdf.pin(attachment, true)
  }
  return preview.open({ kind: 'attachment', attachment })
}
function askAboutSource() {
  const source = preview.currentSource()
  if (!source) return
  const file = citationPdf(source)
  if (!pdfLocation(file)) return ElMessage.info('请从教材中打开这一页。')
  closePreview()
  pdf.pin(file, true)
}
async function togglePdf() {
  if (pdfReading.value) return pdf.show(!pdfSplit.value)
  try { await pdf.openBooks(selectedKBs.value.map(kb => kb.id)) }
  catch (error: any) { ElMessage.warning(error.response?.data?.message || error.message || '暂时无法打开教材原页。') }
}
async function removePdf() {
  if ((!pdfScope.value || pdfScope.value.base.includes('/book-')) && selectedKBs.value.length && !await requestKnowledgeBaseSelection([])) return
  updateUnsentMaterial()
  pdf.remove()
  focusCoachComposer()
}
function startMaterial(prompt: string) {
  if (!userInput.value.trim()) userInput.value = prompt
  if (userInput.value === prompt && !isLoading.value) void sendMessage()
  else focusCoachComposer()
}
function explainPdfSelection() {
  if (!userInput.value.trim()) userInput.value = '请一步一步讲讲我框选的部分。'
  focusCoachComposer()
  if (!isLoading.value && userInput.value === '请一步一步讲讲我框选的部分。') void sendMessage()
}
function closePreview() { preview.close() }

function formatSourcePages(source: any) {
  if (!source.pageStart) return ''
  return source.pageEnd && source.pageEnd !== source.pageStart
    ? `第 ${source.pageStart}-${source.pageEnd} 页`
    : `第 ${source.pageStart} 页`
}

function openSource(source: LearningSourceCitation) { return preview.open({ kind: 'source', source }) }

// ─── KB state ───
const showKbSelector = ref(false)
const availableKBs = ref<any[]>([])
const draftSelectedKBs = ref<any[]>([])
const expandedGroups = ref<Set<string>>(new Set())

// ─── 消息编辑 ───
const editingMessageId = ref<number | null>(null)
const editContent = ref('')

async function startEdit(idx: number, content: string) {
  editingMessageId.value = idx
  editContent.value = content
  await nextTick()
  messagesRef.value?.querySelector<HTMLTextAreaElement>('.editing-area textarea')?.focus()
}

function handleEditKeydown(event: KeyboardEvent, idx: number) {
  if (event.isComposing) return
  if (event.key === 'Escape') { event.preventDefault(); cancelEdit(); return }
  if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); void confirmEdit(idx) }
}

function cancelEdit() {
  editingMessageId.value = null
  editContent.value = ''
}

async function confirmEdit(idx: number) {
  const newText = editContent.value.trim()
  if (!newText) { ElMessage.warning('内容不能为空'); return }
  if (isLoading.value) { ElMessage.warning('请等待当前回答完成'); return }

  if (sessionHistoryState.value !== 'ready' || isCreatingSession.value || contextMutationPending()) return
  const attachments = [...(messages.value[idx].attachments || [])]
  editingMessageId.value = null
  editContent.value = ''

  // The server appends a new turn; keep the visible history and composer draft consistent.
  await sendMessage({ content: newText, attachments })
}

// ─── Helper functions ───
function getKbTextbookName(kb: any): string {
  return kb.textbookName ?? kb.textbook?.name ?? ''
}
function getKbGradeName(kb: any): string {
  return kb.gradeName ?? kb.grade?.name ?? ''
}
function getKbPromptName(kb: any): string {
  return kb.promptName ?? kb.prompt?.name ?? ''
}
function getKbDisplayName(kb: any): string {
  const subj = kb.subjectName ?? kb.subject?.name ?? '未设置学科'
  const grade = getKbGradeName(kb) || '未设置年级'
  const prompt = getKbPromptName(kb)
  let display = `${subj} - ${grade} - ${kb.name}`
  if (prompt) display += ` - ${prompt}`
  return display
}
const groupedKBs = computed(() => {
  const groups: Record<string, any[]> = {}
  for (const kb of availableKBs.value) {
    if (kbSearchQuery.value.trim() && !`${getKbDisplayName(kb)} ${kb.subjectName} ${kb.gradeName}`.includes(kbSearchQuery.value.trim())) continue
    const key = getKbTextbookName(kb) || '未设置教材'
    if (!groups[key]) groups[key] = []
    groups[key].push(kb)
  }
  return groups
})

function isKbSelected(id: number) { return draftSelectedKBs.value.some(k => k.id === id) }
function toggleKb(kb: any) {
  const idx = draftSelectedKBs.value.findIndex(k => k.id === kb.id)
  if (idx >= 0) { draftSelectedKBs.value.splice(idx, 1); return }
  if (!kb.studentUsable) {
    ElMessage.warning('这本教材还在准备中')
    return
  }
  draftSelectedKBs.value.push(kb)
}
function toggleGroup(key: string) {
  if (expandedGroups.value.has(key)) expandedGroups.value.delete(key)
  else expandedGroups.value.add(key)
}
async function openKbSelector() {
  if (isLoading.value) {
    ElMessage.warning('请等待当前回答完成后再切换知识库')
    return
  }
  if (kbSwitchPending.value) return
  if (showKbSelector.value) {
    closeKbSelector()
    return
  }
  await showKbSelectorWithDraft([...selectedKBs.value])
}
const multiBook = ref(false)
function changeBookMode() {
  multiBook.value = !multiBook.value
  draftSelectedKBs.value = [...selectedKBs.value]
}
async function chooseBook(kb: any) {
  if (multiBook.value) return toggleKb(kb)
  await requestKnowledgeBaseSelection([kb])
}
async function showKbSelectorWithDraft(nextDraft: any[]) {
  draftSelectedKBs.value = nextDraft
  kbSearchQuery.value = ''
  if (pdfEnabled.value) {
    multiBook.value = nextDraft.length > 1
    showKbSelector.value = true
    void loadKBs(currentSubject.value, undefined, true)
    await nextTick()
    materialPanelRef.value?.querySelector<HTMLInputElement>('input')?.focus()
    return
  }
  await loadKBs(currentSubject.value)
  const keys = Object.keys(groupedKBs.value)
  expandedGroups.value = new Set<string>()
  if (keys.length > 0) expandedGroups.value.add(keys[0])
  showKbSelector.value = true
  await nextTick()
  materialPanelRef.value?.querySelector<HTMLInputElement>('input')?.focus()
}
const materialSelectorRef = ref<HTMLButtonElement | null>(null)
const materialPanelRef = ref<HTMLElement | null>(null)
function onMaterialPanelKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && !kbSwitchPending.value) {
    event.preventDefault(); event.stopPropagation(); closeKbSelector()
  }
  if (event.key !== 'Tab') return
  const items = [...(materialPanelRef.value?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled)') || [])]
  const first = items[0], last = items[items.length - 1]
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
}
function closeKbSelector() {
  showKbSelector.value = false
  draftSelectedKBs.value = []
  void nextTick(() => materialSelectorRef.value?.focus())
}
function removeDraftKb(id: number) {
  if (pdfEnabled.value) multiBook.value = true
  draftSelectedKBs.value = draftSelectedKBs.value.filter(kb => kb.id !== id)
}
const materialSelection = createCoachMaterialSelection({
  context: () => ({
    sessionId: currentSessionId.value,
    session: sessions.value.find(session => session.id === currentSessionId.value),
    messageCount: messages.value.length,
    busy: isLoading.value || isCreatingSession.value || coachSession.listMutationPending.value,
    payload: {
      subject: currentSubject.value, grade: currentGrade.value,
      ...(selectedModelId.value ? { modelId: selectedModelId.value } : {}),
      ...(activeLearningProject.value ? { learningProjectId: activeLearningProject.value.id, learningProjectVersion: activeLearningProject.value.version } : {}),
      ...(pendingConversationInstruction.value !== undefined ? { learningRequirements: pendingConversationInstruction.value } : {}),
    },
  }),
  update: async (id, kbIds) => { const response = await updateChatSession(id, { kbIds }); return response.data || response },
  create: (scope, payload) => coachSession.create(scope, payload as any),
  confirmNewConversation: async () => {
    try {
      await ElMessageBox.confirm('切换后将创建新对话，当前对话和历史记录会保留。', '确认切换知识库',
        { confirmButtonText: '创建新对话', cancelButtonText: '取消', type: 'warning' })
      return true
    } catch { return false }
  },
})
const validatingBook = ref(false)
const kbSwitchPending = computed(() => validatingBook.value || materialSelection.pending.value)
async function requestKnowledgeBaseSelection(nextKBs: any[], purpose: 'selection' | 'learning-round' = 'selection'): Promise<boolean> {
  if (isLoading.value) { ElMessage.warning('请等待当前回答完成后再切换知识库'); return false }
  try {
    if (pdfEnabled.value && nextKBs.length && purpose === 'selection') {
      const epoch = captureSessionEpoch(), session = currentSessionId.value
      if (kbSwitchPending.value) return false
      // Reuse the directory for display only. Validate the chosen edition against
      // a live response, sharing an in-flight request with the picker if possible.
      validatingBook.value = true
      try {
        const loaded = await loadKBs(undefined, undefined, 'validate', nextKBs.length === 1 ? nextKBs[0].id : undefined)
        if (!isSessionEpochCurrent(epoch) || currentSessionId.value !== session || !showKbSelector.value || !loaded) return false
        const available = (k: any) => usableBooks.value.some(book => book.id === k.id && book.version === k.version)
        if (!nextKBs.every(available)) {
          pdf.discardInventory()
          draftSelectedKBs.value = draftSelectedKBs.value.filter(available)
          if (!session) selectedKBs.value = selectedKBs.value.filter(available)
          ElMessage.warning('教材权限或版本有变化，请重新选择')
          return false
        }
      } finally { validatingBook.value = false }
    }
    const result = await materialSelection.select(nextKBs.map(kb => kb.id), purpose)
    if (!result) return false
    if (pdfEnabled.value && result.kind !== 'unchanged') {
      updateUnsentMaterial()
      pdf.remove()
    }
    composer.booksChosen.value = true
    closeKbSelector()
    selectedKBs.value = result.kbIds.map(id => availableKBs.value.find(kb => kb.id === id) || { id, name: '教材暂不可用', studentUsable: false })
    if (pdfEnabled.value && purpose === 'selection' && result.kbIds.length === 1 && !pdfReading.value) {
      pdf.prepareInventory(result.kbIds[0])
    }
    const persisted = result.session
    if (persisted) {
      currentSubject.value = persisted.subject || ''
      if (result.kind === 'created') {
        isNewSessionDraft.value = false
        await router.replace({ query: { ...route.query, session: String(persisted.id) } })
        ElMessage.success('已为新知识库新建对话，旧记录已保留')
      } else {
        const current = sessions.value.find(session => session.id === persisted.id)
        if (current) { current.selectedKbIds = JSON.stringify(result.kbIds); current.subject = currentSubject.value }
      }
    }
    if (pdfEnabled.value && purpose === 'selection') void nextTick(() => chatInput.value?.focus())
    return true
  } catch (error: any) {
    if (pdfEnabled.value) void loadKBs()
    ElMessage.error(error?.response?.data?.message || '知识库切换失败')
    return false
  }
}

async function confirmKbSelection() {
  await requestKnowledgeBaseSelection([...draftSelectedKBs.value])
}

// ─── Phase26-A: 文件上传 ───
const materialsOpen = ref(false)
function closeMaterials() {
  materialsOpen.value = false
  materialSelectorRef.value?.focus()
}
async function openMaterials() {
  materialsOpen.value = true
  await nextTick()
  materialSelectorRef.value?.parentElement?.querySelector<HTMLButtonElement>('.pdf-upload')?.focus()
}
function onMaterialsBlur(event: FocusEvent) {
  if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null)) materialsOpen.value = false
}
watch([currentSessionId, pdfEnabled], () => { materialsOpen.value = false })
function triggerFileInput() {
  if (isUploading.value) return
  if (materialsOpen.value) closeMaterials()
  fileInputRef.value?.click()
}

async function handleFileSelect(e: Event) {
  const input = e.target as HTMLInputElement
  if (!input.files || input.files.length === 0) return
  await uploadFiles(Array.from(input.files))
  input.value = '' // reset so same file can be re-selected
}

async function handlePaste(e: ClipboardEvent) {
  const items = e.clipboardData?.items
  if (!items) return
  const imageFiles: File[] = []
  for (let i = 0; i < items.length; i++) {
    const item = items[i]
    if (item.type.startsWith('image/')) {
      const file = item.getAsFile()
      if (file) imageFiles.push(file)
    }
  }
  if (imageFiles.length > 0) {
    e.preventDefault()
    await uploadFiles(imageFiles)
  }
}

async function handleDrop(e: DragEvent) {
  dragFiles.value = false
  const files = e.dataTransfer?.files
  if (!files || files.length === 0) return
  await uploadFiles(Array.from(files))
}

async function uploadFiles(files: File[]) {
  if (pdfEnabled.value && (isUploading.value || pdf.transfer.value !== undefined)) {
    ElMessage.info('请等当前资料上传完成后再添加。')
    return
  }
  if (pdfEnabled.value && files.filter(file => file.type === 'application/pdf' || /\.pdf$/i.test(file.name)).length > 1) {
    ElMessage.info('请一次选择一份 PDF，上传后可以连续提问。')
    return
  }
  for (const failure of await composer.upload(files)) ElMessage.error(`上传失败: ${failure.fileName} — ${failure.message}`)
  if (!pdfEnabled.value) return
  const index = pendingAttachments.value.findIndex(item => pdfLocation(item))
  if (index < 0) return
  const [file] = pendingAttachments.value.splice(index, 1)
  updateUnsentMaterial()
  pdf.pin(file)
  focusCoachComposer()
}

function removeAttachment(index: number) {
  pendingAttachments.value.splice(index, 1)
  updateUnsentMaterial()
}

function getFileIcon(type: string): string {
  const icons: Record<string, string> = {
    image: '🖼️',
    pdf: '📄',
    word: '📝',
    excel: '📊',
    csv: '📊',
    txt: '📃',
  }
  return icons[type] || '📁'
}

function formatFileSize(bytes: number): string {
  if (!bytes || bytes === 0) return ''
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB'
}

function formatTime(d: string) {
  if (!d) return ''
  const date = new Date(d); const now = new Date()
  if (date.toDateString() === now.toDateString()) return `${String(date.getHours()).padStart(2,'0')}:${String(date.getMinutes()).padStart(2,'0')}`
  const yesterday = new Date(now); yesterday.setDate(now.getDate() - 1)
  if (date.toDateString() === yesterday.toDateString()) return '昨天'
  return `${date.getMonth()+1}/${date.getDate()}`
}

// Opening the PDF and dragging the divider rewrap the existing messages. Stay with
// the reply at the bottom or keep the first visible message where the student left it.
function keepPdfChatPosition() {
  const el = messagesRef.value, id = currentSessionId.value
  if (!el?.clientHeight || !pdfEnabled.value) return
  const top = el.getBoundingClientRect().top
  const anchor = isNearBottom() ? null : Array.from(el.querySelectorAll<HTMLElement>('.message-row'))
    .find(row => row.getBoundingClientRect().bottom > top)
  const before = anchor?.getBoundingClientRect().top
  void nextTick(() => {
    if (el !== messagesRef.value || id !== currentSessionId.value) return
    if (!anchor) el.scrollTo({ top: el.scrollHeight, behavior: 'instant' })
    else if (anchor.isConnected && before !== undefined) {
      el.scrollBy({ top: anchor.getBoundingClientRect().top - before, behavior: 'instant' })
    }
  })
}
watch(pdfSplit, keepPdfChatPosition)

// ─── 智能滚动 ───
const SCROLL_THRESHOLD = 80;
function isNearBottom() {
  var el = messagesRef.value;
  if (!el) return true;
  return el.scrollHeight - el.scrollTop - el.clientHeight < SCROLL_THRESHOLD;
}

function scrollToBottom(force: boolean) {
  const el = messagesRef.value
  if (!el || (!force && !isNearBottom())) return
  const before = el.scrollTop
  nextTick(() => {
    if (messagesRef.value === el && (force || el.scrollTop >= before - 1)) el.scrollTop = el.scrollHeight
  })
}

// ─── Platform-owned rich teaching content renderer ───
const ordinaryCoach = () => route.name === 'StudentAiTeacher' && !isVocabularyDemoPreview
const components = useCoachComponents('learning', ordinaryCoach)
type MessageText = { role: string; content: string; agentUi?: unknown; contentType?: string; streaming?: boolean }
const messageHtml = desktopMessageHtml<MessageText>(() => ordinaryCoach() && !isHistoryMobile.value,
  (message, previous) => message.role === 'assistant'
    ? renderMarkdown(message, previous)
    : renderRichMarkdown(splitAiCoachMessage(message.content).markdown, false, { repairCoachBold: true }))
function renderMarkdown(message: MessageText, previous?: MessageText, agentText?: string): string {
  const { markdown } = splitAiCoachMessage(agentText ?? message.content)
  const autoLayout = !isHistoryMobile.value && !message.contentType?.startsWith('process_')
    && !message.content.includes('[AI_COACH_QUESTION]')
  return renderCoachMarkdown(markdown, { enabled: components.enabled.value, streaming: message.streaming, autoLayout, repairCoachBold: true,
    fullReply: agentText === undefined ? undefined : message.content, agentUi: message.agentUi,
    input: previous?.role === 'user' ? previous.content : undefined })
}

function renderQuestionMath(text: string): string {
  return renderRichInline(text)
}
// ─── API calls ───
async function loadStudentGrade() {
  try {
    const account = decodeStudentAccount((await getStudentAccount()).data)
    currentGrade.value = account.enrollment.status === 'available' ? account.enrollment.gradeName || '' : ''
  } catch {
    currentGrade.value = ''
  }
}
async function loadAvailableModels(signal?: AbortSignal) {
  try {
    const res = await request.get('/student/available-ai-models', { signal })
    if (signal?.aborted) return false
    availableModels.value = res.data || []; return true
  } catch { if (!signal?.aborted) { availableModels.value = []; dataLoadError.value = true }; return false }
}
async function selectModel(modelId: number) {
  const model = availableModels.value.find(item => item.id === modelId)
  if (!model) return
  const changed = selectedModelId.value !== modelId
  try {
    if (!await coachSession.selectModel(model)) return
    showModelPanel.value = false
    if (changed) ElMessage.success(`已切换为${coachModelLabel(model.displayName || model.label)}`)
    await nextTick()
    modelSelectorRef.value?.focus()
  } catch (err: any) {
    ElMessage.error(err?.response?.data?.message || '切换模型失败，请重试')
  }
}
async function openModelPanelFromKeyboard() {
  showModelPanel.value = true
  await nextTick()
  focusSelectedModel()
}
function focusSelectedModel() {
  const panel = modelPanelRef.value
  const option = panel?.querySelector<HTMLButtonElement>('.model-item.active:not(:disabled)') || panel?.querySelector<HTMLButtonElement>('.model-item:not(:disabled)')
  option?.focus()
}
function onModelPanelKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    if (modelSwitchPending.value) return
    showModelPanel.value = false
    nextTick(() => modelSelectorRef.value?.focus())
    return
  }
  if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return
  const options = Array.from(modelPanelRef.value?.querySelectorAll<HTMLButtonElement>('.model-item:not(:disabled)') || [])
  if (options.length === 0) return
  event.preventDefault()
  const currentIndex = options.indexOf(document.activeElement as HTMLButtonElement)
  const direction = event.key === 'ArrowDown' ? 1 : -1
  const nextIndex = currentIndex < 0 ? 0 : (currentIndex + direction + options.length) % options.length
  options[nextIndex].focus()
}
async function loadSubjects() {
  if (routeCoachSubject.value && hasRoutedCoachTarget.value) currentSubject.value = routeCoachSubject.value
}
const kbLoadState = ref<'loading' | 'loaded' | 'failed'>('loading')
const kbSearchQuery = ref('')
const usableBooks = computed(() => availableKBs.value.filter(kb => kb.studentUsable === true))
function bookDetails(kb: any) {
  return [...new Set([kb.subjectName, getKbGradeName(kb), getKbTextbookName(kb),
    kb.version ? '版本 ' + kb.version : ''].filter(Boolean))].join(' · ')
}
function bookSearchKey(text: string) {
  return text.normalize('NFKC').toLowerCase().replace(/年级|册|[\s·-]/g, '')
}
const recentBooks = computed(() => {
  const recent = new Map<number, number>()
  sessions.value.forEach((session, index) => {
    for (const id of parseSessionKbIds(session.selectedKbIds)) if (!recent.has(id)) recent.set(id, index)
  })
  return recent
})
const filteredCoachKBs = computed(() => {
  if (isHistoryMobile.value) return availableKBs.value.filter(kb => getKbDisplayName(kb).toLocaleLowerCase().includes(kbSearchQuery.value.trim().toLocaleLowerCase()))
  const terms = bookSearchKey(kbSearchQuery.value).split(/(?=[上下])|(?<=[上下])/).filter(Boolean)
  const recent = recentBooks.value
  const rank = (kb: any) => recent.get(kb.id) ?? (sessions.value.length + (getKbGradeName(kb) === currentGrade.value ? 0 : 1))
  return usableBooks.value.filter(kb => {
    const key = bookSearchKey(kb.name + ' ' + bookDetails(kb))
    return terms.every(term => key.includes(term))
  }).sort((a, b) => rank(a) - rank(b))
})
// The catalogue is private to this mounted coach and the active auth epoch.
// Concurrent consumers share only the transport, never the caller's cancellation.
let kbInFlight: { controller: AbortController; result: Promise<boolean>; only?: number } | undefined
let kbLoadedAt = 0
function clearBookDirectory() {
  openingTurn.value = undefined
  kbInFlight?.controller.abort()
  kbInFlight = undefined
  kbLoadedAt = 0
  kbLoadState.value = 'loading'
  availableKBs.value = []
  draftSelectedKBs.value = []
  kbSearchQuery.value = ''
  showKbSelector.value = false
}
const stopBookDirectory = subscribeSessionEpoch(clearBookDirectory)
async function loadKBs(_subject?: string, signal?: AbortSignal, reuse: boolean | 'validate' = false, only?: number): Promise<boolean> {
  if (signal?.aborted) return false
  if (kbInFlight?.only && kbInFlight.only !== only) {
    const pending = kbInFlight
    await pending.result
    if (pending.controller.signal.aborted || signal?.aborted) return false
    return loadKBs(_subject, signal, reuse, only)
  }
  if (!kbInFlight && reuse === true && kbLoadState.value === 'loaded' && Date.now() - kbLoadedAt < 30000) return true
  if (!kbInFlight) {
    const controller = new AbortController(), epoch = captureSessionEpoch()
    const current = () => !controller.signal.aborted && isSessionEpochCurrent(epoch)
    if (!reuse || !availableKBs.value.length) kbLoadState.value = 'loading'
    const result = request.get('/student/learning-materials', {
      signal: controller.signal, ...(only ? { params: { contentRef: 'knowledge-base:' + only } } : {}),
    }).catch(error => {
      // A previous server may reject the optional filter during rollback.
      if (only && current() && error.response?.status === 400) return request.get('/student/learning-materials', { signal: controller.signal })
      throw error
    }).then(res => {
      if (!current()) return false
      const fresh = (res.data.materials || []).map((m: any) => ({
        id: Number(m.contentRef.split(':')[1]), name: m.title, subjectName: m.subject, gradeName: m.grade,
        textbookName: m.textbook, version: m.version, isTextbook: m.isTextbook === true, isPublished: m.isPublished === true, studentUsable: m.studentUsable === true,
        documentStats: m.documentStats, chunkStats: m.chunkStats,
      }))
      if (only) {
        const updated = fresh.find((kb: any) => kb.id === only)
        availableKBs.value = availableKBs.value.flatMap(kb => kb.id !== only ? [kb] : updated ? [updated] : [])
      } else {
        availableKBs.value = fresh
        kbLoadedAt = Date.now()
      }
      kbLoadState.value = 'loaded'
      return true
    }).catch(() => {
      if (!current()) return false
      availableKBs.value = []
      kbLoadState.value = 'failed'
      if (!reuse) dataLoadError.value = true
      return false
    }).finally(() => { if (kbInFlight?.controller === controller) kbInFlight = undefined })
    kbInFlight = { controller, result, only }
  }
  const loaded = await kbInFlight.result
  return loaded && !signal?.aborted
}
async function refreshCoachKnowledgeBases() {
  await loadKBs(currentSubject.value)
}

async function createScopedCoachConversation(title: string, knowledgeBase: any, isCurrent = () => true): Promise<boolean> {
  // A routed knowledge-point entry may arrive while unrelated UI loading state
  // is settling; it still owns no conversation and must be allowed to create one.
  if (!isCurrent() || !knowledgeBase.studentUsable || isCreatingSession.value || currentSessionId.value) return false
  try {
    const session = await coachSession.create(`scoped:${draftKey()}`, {
      title,
      subject: currentSubject.value,
      grade: currentGrade.value,
      kbIds: [knowledgeBase.id],
      ...(selectedModelId.value ? { modelId: selectedModelId.value } : {}),
      ...(pendingConversationInstruction.value !== undefined ? { learningRequirements: pendingConversationInstruction.value } : {}),
    })
    if (!session) return false
    isNewSessionDraft.value = false
    selectedKBs.value = [knowledgeBase]
    showKbSelector.value = false
    return true
  } catch {
    dataLoadError.value = true
    ElMessage.error('进入 AI 教练对话失败，请重试')
    return false
  }
}

async function enterTextbookConversation(knowledgeBase: any) {
  invalidateRoutedCoachEntry()
  const created = await createScopedCoachConversation(getKbDisplayName(knowledgeBase), knowledgeBase)
  if (!created) return
  focusCoachComposer()
}

async function enterKnowledgePointConversation(topic: CoachTopicOption, knowledgeBase: any, isCurrent = () => true) {
  const created = await createScopedCoachConversation(topic.displayName, knowledgeBase, isCurrent)
  if (!created || !isCurrent()) return false
  userInput.value = `我想学习知识点「${topic.displayName}」（所属课时：${topic.lessonTitle}）。请基于当前教材，从这个知识点开始引导我。`
  await sendMessage()
  return true
}

function lessonCoachInstruction(lesson: LearningLesson) {
  const content = lesson.content.trim()
  const excerpt = content.length > 1600 ? `${content.slice(0, 1600)}\n\n（课文较长，以上为前半部分。）` : content
  return `本次对话围绕课时「${lesson.title}」。请作为学习教练，先用一个简短问题带学生进入学习；后续根据学生回答循序讲解，不要把普通对话当作测评完成。\n\n课文内容：\n${excerpt || '本课正文暂未提供，请先询问学生想从哪里开始学习。'}`
}

function lessonCoachOpening(lesson: LearningLesson) {
  return `我想学习课时「${lesson.title}」，请从一个简短问题开始带我学习。`
}

async function enterLessonContextConversation(lessonRef: string, isCurrent: () => boolean): Promise<boolean> {
  const lesson = decodeLearningLesson(await learnerCourseJourneyApi.lesson(lessonRef))
  if (!isCurrent()) return false
  const session = await coachSession.create(`lesson:${lessonRef}`, {
    title: `学习：${lesson.title}`,
    subject: routeCoachSubject.value || lesson.courseName || currentSubject.value || '课程学习',
    grade: currentGrade.value || '未设置年级',
    learningRequirements: lessonCoachInstruction(lesson),
    ...(selectedModelId.value ? { modelId: selectedModelId.value } : {}),
  })
  if (!session || !isCurrent()) return false
  isNewSessionDraft.value = false
  selectedKBs.value = []
  showKbSelector.value = false
  userInput.value = lessonCoachOpening(lesson)
  await nextTick()
  if (!isCurrent()) return false
  await sendMessage()
  return true
}

// The route entry owns work from its first read, before session creation begins.
let routedCoachEntryRun = 0, routedCoachDisposed = false
function invalidateRoutedCoachEntry() { ++routedCoachEntryRun; routedCoachEntryState.value = 'idle' }
watch(() => route.fullPath, () => {
  if (routedCoachEntryState.value === 'resolving' && isCreatingSession.value) coachSession.reset()
  invalidateRoutedCoachEntry()
}, { flush: 'sync' })
const stopRoutedCoachSession = subscribeSessionEpoch(invalidateRoutedCoachEntry)

async function enterRoutedKnowledgePointConversation(): Promise<boolean> {
  const contentRef = routeCoachContentRef.value
  const knowledgePointRef = routeCoachKnowledgePointRef.value
  const lessonRef = routeCoachLessonRef.value
  if ((!contentRef || !knowledgePointRef) && !lessonRef) return false
  if (isCreatingSession.value || currentSessionId.value) return false
  const run = ++routedCoachEntryRun, epoch = captureSessionEpoch()
  const isCurrent = () => !routedCoachDisposed && run === routedCoachEntryRun && isSessionEpochCurrent(epoch)
  routedCoachEntryState.value = 'resolving'
  try {
    let resolved: { knowledgeBase: any; topic: CoachTopicOption } | undefined
    if (contentRef && knowledgePointRef) {
      const knowledgeBaseId = Number(contentRef.slice('knowledge-base:'.length))
      const knowledgeBase = availableKBs.value.find(kb => kb.id === knowledgeBaseId)
      if (knowledgeBase?.studentUsable) {
        const res = await request.get(`/student/knowledge-bases/${knowledgeBaseId}/learning-scope`)
        const topic = ((res.data || []) as CoachTopicOption[]).find(item => item.knowledgePointRef === knowledgePointRef)
        if (topic) resolved = { knowledgeBase, topic }
      }
    } else if (lessonRef) {
      const scopes = await Promise.all(availableKBs.value.filter(book => book.studentUsable).map(async knowledgeBase => {
        try {
          const res = await request.get(`/student/knowledge-bases/${knowledgeBase.id}/learning-scope`)
          return { knowledgeBase, topics: (res.data || []) as CoachTopicOption[] }
        } catch {
          return undefined
        }
      }))
      for (const scope of scopes) {
        const topic = scope?.topics.find(item => item.lessonRef === lessonRef)
        if (scope && topic) {
          resolved = { knowledgeBase: scope.knowledgeBase, topic }
          break
        }
      }
    }
    if (!isCurrent()) return false
    if (!resolved && lessonRef && route.query.lessonCoach === 'five-step') {
      const entered = await enterLessonContextConversation(lessonRef, isCurrent)
      if (!isCurrent()) return false
      if (entered) {
        const query = { ...route.query }
        delete query.contentRef
        delete query.knowledgePointRef
        delete query.lessonRef
        delete query.lessonCoach
        delete query.subject
        await router.replace({ query })
        routedCoachEntryState.value = 'idle'
      } else {
        routedCoachEntryState.value = 'failed'
      }
      return entered
    }
    if (!resolved) {
      routedCoachEntryState.value = 'unavailable'
      return false
    }
    const entered = await enterKnowledgePointConversation(resolved.topic, resolved.knowledgeBase, isCurrent)
    if (!isCurrent()) return false
    if (entered) {
      const query = { ...route.query }
      delete query.contentRef
      delete query.knowledgePointRef
      delete query.lessonRef
      delete query.subject
      await router.replace({ query })
      routedCoachEntryState.value = 'idle'
    } else {
      routedCoachEntryState.value = 'failed'
    }
    return entered
  } catch {
    if (isCurrent()) routedCoachEntryState.value = 'failed'
    return false
  }
}

async function retryRoutedKnowledgePointConversation() {
  if (!hasRoutedCoachTarget.value || isCreatingSession.value || isLoading.value) return
  await loadKBs(currentSubject.value)
  const entered = await enterRoutedKnowledgePointConversation()
  if (!entered) await loadSessions()
}
async function loadSessions() {
  const previousId = currentSessionId.value, navigation = conversationNavigationVersion
  try {
    if (!await coachSession.refresh() || navigation !== conversationNavigationVersion || routedCoachDisposed) return
    if (previousId && !currentSessionId.value) { invalidateGoalSuggestion(); selectedKBs.value = [] }
    if (hasRoutedCoachTarget.value && !currentSessionId.value) return
    if (roundTaskRef.value && !currentSessionId.value && !route.query.session) return
    const requestedProject = learningProjects.value.find(p => p.id === Number(route.query.project))
    if (!currentSessionId.value && requestedProject && !route.query.session) { await startNewSessionDraft(requestedProject); return }
    // 进入 AI 教练先展示功能首页；只有显式带 session 参数或恢复中的会话才打开历史对话。
    if (!currentSessionId.value && !isNewSessionDraft.value && !route.query.session && !restoringConversation) {
      // The composer is usable while the initial history request is in flight.
      // Preserve a material the student has already opened or started uploading.
      if (pdfEnabled.value && (showKbSelector.value || pdfReading.value || pdf.transfer.value !== undefined || composer.booksChosen.value || userInput.value.trim() || openingTurn.value
        || isUploading.value || photoTransfers.value.length || pendingAttachments.value.length || voiceInputState.value !== 'idle')) {
        isNewSessionDraft.value = true
        return
      }
      await startNewSessionDraft()
      return
    }
    // 只有显式会话链接才恢复历史对话。
    if (!currentSessionId.value && !isNewSessionDraft.value && sessions.value.length > 0) {
      const requestedSession = Number(route.query.session) || (restoringConversation ? restoreSessionId : null)
      const restored = requestedSession ? sessions.value.find(session => session.id === requestedSession) : undefined
      if (requestedSession && !restored) {
        ElMessage.warning('原对话暂不可用，请从历史记录重新选择。')
        return
      }
      await switchSession(restored?.id || sessions.value[0].id, true)
      return
    }
  } catch {
    if (sessions.value.length === 0) dataLoadError.value = true
  }
}

let navigationConfirmationPending = false
async function allowConversationNavigation(): Promise<boolean> {
  if (!isLoading.value) return true
  if (navigationConfirmationPending) return false
  navigationConfirmationPending = true
  try {
    await ElMessageBox.confirm('当前回答尚未完成。切换会停止生成，已保存的内容会保留并标记为未完成。', '停止回复并切换？', {
      confirmButtonText: '停止并切换', cancelButtonText: '继续等待', type: 'warning', showClose: false,
    })
    stopReply()
    return true
  } catch { return false }
  finally { navigationConfirmationPending = false }
}
async function loadEarlierMessages() {
  const element = messagesRef.value, sessionId = currentSessionId.value
  const previousHeight = element?.scrollHeight || 0, previousTop = element?.scrollTop || 0
  const editing = editingMessageId.value === null ? null : messages.value[editingMessageId.value]
  replySelection.value = null
  try {
    if (!await coachSession.loadOlder() || currentSessionId.value !== sessionId) return
    if (editing && editingMessageId.value !== null) editingMessageId.value = messages.value.indexOf(editing)
    replySelection.value = null
    await nextTick()
    if (element && currentSessionId.value === sessionId) element.scrollTo({ top: previousTop + element.scrollHeight - previousHeight, behavior: 'instant' })
  } catch { /* The history module keeps loaded messages and exposes a retry state. */ }
}

function sessionBook(id: number) {
  return availableKBs.value.find(book => book.id === id) ||
    (kbLoadState.value === 'loading' ? { id, name: '正在加载教材…', directoryPending: true, studentUsable: false }
      : { id, name: '教材暂不可用', studentUsable: false })
}

async function switchSession(id: number, preserveRouteContext = false) {
  if (isCreatingSession.value || contextMutationPending()) return
  if (id === currentSessionId.value && sessionHistoryState.value === 'ready') { mobileHistoryOpen.value = false; return }
  if (!await allowConversationNavigation()) return
  invalidateRoutedCoachEntry()
  const navigation = ++conversationNavigationVersion
  const startedAt = waitingForHistory.value ? viewStartedAt : performance.now()
  openingTurn.value = undefined
  replySelection.value = null
  saveComposerDraft()
  // Capture before the read: the stream may finish while its pending page is in flight.
  const pendingReply = pendingOrdinaryReply(id)
  const history = coachSession.open(id).then(loaded => ({ loaded, error: false }), () => ({ loaded: false, error: true }))
  mobileHistoryOpen.value = false
  invalidateGoalSuggestion()
  isNewSessionDraft.value = false
  selectedKBs.value = []; showKbSelector.value = false; showModelPanel.value = false
  const session = sessions.value.find(s => s.id === id)
  activeLearningProjectId.value = session?.learningProjectId ?? null
  currentSubject.value = session?.subject || ''
  restoreComposerDraft()
  selectedKBs.value = parseSessionKbIds(session?.selectedKbIds).map(sessionBook)
  await router.replace({ query: { ...(preserveRouteContext ? route.query : {}), session: String(id), project: undefined } })
  try {
    const result = await history
    if (currentSessionId.value !== id || navigation !== conversationNavigationVersion || routedCoachDisposed) return
    if (result.error) dataLoadError.value = true
    if (result.loaded) {
      if (pdfEnabled.value) pdf.restore(id, messages.value, selectedKBs.value.map(kb => kb.id))
      if (pendingReply && !isLoading.value) void followOrdinaryReply(id, pendingReply)
      else schedulePendingReply()
      scrollToBottom(true)
      reportHistoryAfterPaint(id, navigation, startedAt)
    }
  } catch {
    if (currentSessionId.value === id) dataLoadError.value = true
  }
}
async function startNewSessionDraft(project?: LearningProject) {
  vocabularyPreviewOpen.value = false
  if (contextMutationPending()) return
  if (isCreatingSession.value || !await allowConversationNavigation()) return
  invalidateRoutedCoachEntry()
  ++conversationNavigationVersion
  openingTurn.value = undefined
  replySelection.value = null
  saveComposerDraft(); coachSession.reset()
  pdf.reset()
  activeLearningProjectId.value = project?.id ?? null
  draftProjectVersion.value = project?.version
  currentSubject.value = ''
  selectedKBs.value = (project?.kbIds || []).map(id=>availableKBs.value.find(k=>k.id===id) || {id,name:'教材暂不可用',studentUsable:false})
  mobileHistoryOpen.value = false
  invalidateGoalSuggestion()
  isNewSessionDraft.value = true
  restoreComposerDraft()
  showKbSelector.value = false
  showModelPanel.value = false
  await router.replace({ query: project ? { project: String(project.id) } : {} })
  await nextTick()
  chatInput.value?.focus()
}
async function createNewSession(initialQuestion?: string): Promise<boolean> {
  if (currentSessionId.value) return true
  if (createSessionRequest) return createSessionRequest
  invalidateRoutedCoachEntry()
  createSessionRequest = (async () => {
    mobileHistoryOpen.value = false
    invalidateGoalSuggestion()
    const payload: any = { subject: currentSubject.value, grade: currentGrade.value }
    if (initialQuestion && !(pdfEnabled.value && pdfReading.value) && !composer.booksChosen.value && !selectedKBs.value.length && !activeLearningProjectId.value
        && !hasRoutedCoachTarget.value && !hasLearningRoundContext.value) {
      payload.initialTextbookQuestion = initialQuestion.slice(0, 500)
    } else {
      payload.kbIds = selectedKBs.value.map(k => k.id)
    }
    if (activeLearningProjectId.value) { payload.learningProjectId = activeLearningProjectId.value; payload.learningProjectVersion = draftProjectVersion.value }
    payload.learningRequirements = pendingConversationInstruction.value === undefined
      ? activeLearningProject.value?.requirements || defaultInstruction()
      : pendingConversationInstruction.value
    payload.title = coachConversationTitle(initialQuestion || userInput.value)
    if (selectedModelId.value) payload.modelId = selectedModelId.value
    try {
      const scope = draftKey()
      const session = await coachSession.create(scope, payload)
      if (!session) return false
      composer.forget(scope)
      pdf.remember()
      currentSubject.value = session.subject || ''
      if (payload.initialTextbookQuestion !== undefined || (payload.learningProjectId && session.selectedKbIds != null)) {
        selectedKBs.value = parseSessionKbIds(session.selectedKbIds).map(id => availableKBs.value.find(k => k.id === id) || { id, name: '教材', studentUsable: false })
      }
      isNewSessionDraft.value = false
      showKbSelector.value = false
      await router.replace({ query: { ...route.query, project: undefined, session: String(session.id) } })
      return true
    } catch (error: any) {
      if (error.response?.data?.errorCode === 'textbook_selection_required') {
        ElMessage.info(error.response.data.message)
        await showKbSelectorWithDraft([...selectedKBs.value])
        return false
      }
      dataLoadError.value = true
      if (activeLearningProjectId.value) await loadProjects()
      ElMessage.error(error.response?.data?.message || '创建对话失败，请检查网络连接')
      return false
    }
  })()
  try {
    return await createSessionRequest
  } finally {
    createSessionRequest = null
  }
}
async function startRename(session: any) {
  editingId.value = session.id
  renameTitle.value = session.title || ''
  await nextTick()
  historyPanel.value?.querySelector<HTMLInputElement>('.rename-input')?.select()
}
function cancelRename() { editingId.value = null; renameTitle.value = '' }
async function confirmRename(id: number) {
  if (editingId.value !== id) return
  const session = sessions.value.find(s => s.id === id)
  if (!session) { cancelRename(); return }
  const newTitle = renameTitle.value.trim()
  if (newTitle === session.title) { cancelRename(); return }
  if (!newTitle) { ElMessage.warning('对话名称不能为空'); cancelRename(); return }
  try { if (await coachSession.rename(id, newTitle)) cancelRename() }
  catch { ElMessage.error('保存失败'); cancelRename() }
}
async function deleteSession(id: number) {
  if (!confirm('确定要删除此对话吗？')) return
  if (currentSessionId.value === id) invalidateGoalSuggestion()
  try {
    const result = await coachSession.remove(id)
    if (result) {
      pendingOrdinaryReply(id)?.stop()
      pdf.forget(id)
      composer.forget(`session:${id}`)
    }
    if (result && result.removedCurrent && currentSessionId.value === null) selectedKBs.value = []
  } catch {
    ElMessage.error('删除对话失败，请重试')
  }
}

async function clearAllSessions() {
  if (!confirm('⚠️ 确定要清空所有AI历史对话和记忆吗？此操作不可恢复！')) return
  invalidateGoalSuggestion()
  try {
    const ids = sessions.value.map(session => session.id)
    const d = await coachSession.clear()
    if (!d) return
    ids.forEach(id => pendingOrdinaryReply(id)?.stop())
    ids.forEach(pdf.forget)
    composer.forgetSessions()
    selectedKBs.value = []
    ElMessage.success(d.message || '已清空所有对话')
  } catch (e: any) {
    ElMessage.error(e?.response?.data?.message || '清空失败，请重试')
  }
}
// ─── Send message ───
function resizeChatInput() {
  const element = chatInput.value
  if (!element) return
  element.style.height = 'auto'
  element.style.height = `${Math.min(element.scrollHeight, 132)}px`
}

watch(userInput, () => nextTick(resizeChatInput))

function handleKeydown(e: KeyboardEvent) {
  if (voiceInput.keydown(e, !isLoading.value && !isUploading.value && !isCreatingSession.value)) return
  if (e.isComposing) return
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    sendMessage()
  }
}

let agentHistoryRevision = 0
let refreshingReply: { message: object; read: Promise<void> } | undefined
let replyTimer: number | undefined

// A read right after waking up can race the final server write. Limit follow-ups
// so an abandoned process_pending row cannot keep polling indefinitely.
function schedulePendingReply(attempt = 0) {
  clearTimeout(replyTimer)
  const last = messages.value.at(-1)
  if (attempt >= 3 || last?.contentType !== 'process_pending' || isLoading.value) return
  replyTimer = window.setTimeout(() => {
    if (messages.value.at(-1) === last && document.visibilityState === 'visible' && navigator.onLine) {
      void refreshPendingReply(undefined, attempt + 1).catch(() => { /* Connection recovery owns failed reads. */ })
    }
  }, 2000 * 2 ** attempt)
}

// A same-key reconnect can race the original write before SSE returns a message ID.
// History does not expose request keys. Only accept one new pair after the known
// tail, with matching input, attachments and sequence. Never guess by text alone.
function findPendingReply(id: number, local: any[], rows: any[]) {
  const last = local.at(-1)
  if (last.id) return rows.find(row => row.id === last.id && row.role === 'assistant'
    && (row.sessionId == null || row.sessionId === id) && (last.sequence == null || row.sequence === last.sequence))
  const previous = local.at(-3), question = local.at(-2)
  const anchor = rows.at(-3), savedQuestion = rows.at(-2), savedReply = rows.at(-1)
  if (!last.traceId || question?.role !== 'user' || savedQuestion?.role !== 'user' || savedReply?.role !== 'assistant'
    || savedQuestion.sessionId !== id || savedReply.sessionId !== id || savedQuestion.content !== question.content
    || !Number.isSafeInteger(savedReply.id) || savedReply.id <= 0 || !Number.isSafeInteger(savedQuestion.sequence)
    || savedReply.sequence !== savedQuestion.sequence + 1) return
  if (previous ? !previous.id || anchor?.id !== previous.id || anchor.sessionId !== id
    || (previous.sequence != null && previous.sequence !== anchor.sequence)
    || savedQuestion.sequence !== anchor.sequence + 1 : anchor || savedQuestion.sequence !== 1) return
  const attachments = (files: any[] | null | undefined) => JSON.stringify((files ?? []).map(file =>
    [file.type, file.url, file.fileName, file.mimeType, file.size]))
  if (attachments(question.attachments) === attachments(savedQuestion.attachments)) return savedReply
}

async function refreshPendingReply(following?: () => boolean, attempt = 0) {
  const id = currentSessionId.value, target = messages.value, last = target.at(-1)
  if (!id || routedCoachDisposed || (!following && isLoading.value) || last?.role !== 'assistant'
    || last.contentType !== 'process_pending') return
  if (refreshingReply && refreshingReply.message === last) return refreshingReply.read
  const epoch = captureSessionEpoch(), revision = agentHistoryRevision
  const current = () => !routedCoachDisposed && isSessionEpochCurrent(epoch) && currentSessionId.value === id
    && target === messages.value && target.at(-1) === last && revision === agentHistoryRevision
    && (following ? following() : !isLoading.value)
  const read = (async () => {
    const response = await getChatMessages(id, { limit: 30, direction: 'older', agentUiVersion: 2 })
    if (!current()) return
    const rows = Array.isArray(response.data) ? response.data : response.data?.items
    if (!Array.isArray(rows)) throw new Error('学习记录尚未确认')
    const saved = findPendingReply(id, target, rows)
    if (!saved || typeof saved.content !== 'string' || !saved.content.startsWith(last.content || '')) {
      if (!following) schedulePendingReply(attempt)
      return
    }
    target.splice(target.length - 1, 1, { ...saved, sources: decodeLearningSourceCitations(saved.sources) })
    if (!following) schedulePendingReply(attempt)
    scrollToBottom(false)
  })()
  refreshingReply = { message: last, read }
  try { await read } catch (error) {
    if (current()) { dataLoadError.value = true; throw error }
  } finally { if (refreshingReply?.read === read) refreshingReply = undefined }
}

function wakeCoachReply() {
  if (document.visibilityState !== 'visible' || !navigator.onLine) return
  if (connectionState.value.failure || dataLoadError.value) void retryConnection()
  else void refreshPendingReply().catch(() => { /* Keep the last confirmed text until the next read. */ })
}

async function followOrdinaryReply(id: number, reply: NonNullable<ReturnType<typeof pendingOrdinaryReply>>) {
  const target = messages.value, last = target.at(-1)
  const operation = goalSuggestionResource.begin()
  const current = () => goalSuggestionResource.isCurrent(operation) && currentSessionId.value === id && messages.value === target
  operation.signal.addEventListener('abort', () => { if (!routedCoachDisposed) reply.stop() }, { once: true })
  isLoading.value = true
  const known = last?.role === 'assistant' && last.id && last.contentType === 'process_pending'
  replyContentStarted.value = !!(known && last.content)
  if (known) last.streaming = true
  try {
    await reply.finished
    if (!current()) return
    if (known) await refreshPendingReply(current)
    else await syncAgentHistory(current)
    if (current()) scrollToBottom(false)
  } catch {
    if (current()) dataLoadError.value = true
  } finally {
    if (current()) {
      if (last) delete last.streaming
      isLoading.value = false
      schedulePendingReply()
    }
  }
}

async function syncAgentHistory(current: () => boolean = () => true) {
  const revision = ++agentHistoryRevision
  const id = currentSessionId.value, target = messages.value, epoch = captureSessionEpoch()
  if (!id) return null
  const response = await getChatMessages(id, { agentUiVersion: 2 })
  if (!current() || revision !== agentHistoryRevision || !isSessionEpochCurrent(epoch) || currentSessionId.value !== id || messages.value !== target) return null
  const items = Array.isArray(response.data) ? response.data : response.data?.items
  if (!Array.isArray(items)) throw new Error('学习记录尚未确认，请重试以同步记录。')
  target.splice(0, target.length, ...items.map(message => ({ ...message, sources: decodeLearningSourceCitations(message?.sources) })))
  return target
}
async function generateImageInCoach() {
  if (!imageGenerationAvailable.value || isGeneratingImage.value || isLoading.value || photoTransfers.value.length || pendingAttachments.value.length
    || isUploading.value || isCreatingSession.value || kbSwitchPending.value || sessionHistoryState.value !== 'ready'
    || voiceInputState.value !== 'idle' || isVocabularyDemoPreview) return
  const prompt = userInput.value.trim()
  if (!prompt || prompt.length > 1000) {
    ElMessage.warning('请输入 1–1000 字的图片描述')
    return
  }
  const epoch = captureSessionEpoch()
  isGeneratingImage.value = true
  try {
    if (!currentSessionId.value && !await createNewSession(prompt)) return
    const sessionId = currentSessionId.value
    if (!sessionId || !isSessionEpochCurrent(epoch)) return
    const attempt = imageRetry?.sessionId === sessionId && imageRetry.prompt === prompt
      ? imageRetry : { sessionId, prompt, requestId: crypto.randomUUID() }
    imageRetry = attempt
    await generateCoachImage(sessionId, prompt, attempt.requestId)
    if (!isSessionEpochCurrent(epoch) || currentSessionId.value !== sessionId) return
    if (!await syncAgentHistory()) return
    imageRetry = undefined
    if (userInput.value.trim() === prompt) composer.clearCurrent()
    scrollToBottom(true)
  } catch (error: any) {
    if (isSessionEpochCurrent(epoch)) ElMessage.error(error?.response?.data?.message || '图片生成或同步失败，请重试')
  } finally {
    isGeneratingImage.value = false
  }
}

// Use the material that generated the card, never a new selection or an unsent file.
function cardPdf(rows: any[], index: number, retry = false) {
  if (index < 1 || !pdfEnabled.value) return []
  const prior = rows[index - 1]
  const file = prior.role === 'user' && Array.isArray(prior.attachments) && prior.attachments.find(pdfLocation)
  return file && (retry || pdfLocation(file)?.base === pdfScope.value?.base) ? [file] : []
}

// Only the preceding turn determines the personal file. Model page mentions are
// navigation aids for checking the original, never promoted to verified citations.
function pdfPageLinks(message: any, index: number) {
  const links = new Map<string, { file: Attachment; label: string; quote?: string }>()
  const [file] = cardPdf(messages.value, index, true)
  const loc = file && pdfLocation(file)
  // Both historical and new guide replies contain a separate printed quote.
  // It is only a search candidate. The original page must confirm it uniquely.
  const quotes = message.pdfReadPage ? Array.from(String(message.content || '').matchAll(/^“([^“”\n]{1,1200})”\s*$/gmu)) : []
  function add(file: Attachment, check = false, snippet?: string) {
    const target = pdfLocation(file)
    if (!target || target.whole || links.size >= 4 || links.has(file.url)) return
    const quote = !target.box && target.base === loc?.base && target.page === message.pdfReadPage && quotes.length === 1
      ? quotes[0][1].replace(/\\([\\\x60*_[\]<>$~|])/gu, '$1') : snippet
    links.set(file.url, { file, label: (check ? '去原页核对 · ' : '查看原页 · ') + target.label, quote })
  }
  if (loc && !loc.whole && !loc.following) add(file)
  for (const source of message.sources || []) {
    if (source.fileType?.toLowerCase().includes('pdf') && source.documentVersionId && source.pageStart
      && source.documentRef && source.revisionRef) add(citationPdf(source), false, source.pageStart === source.pageEnd ? source.snippet : undefined)
  }
  if ((loc?.whole || loc?.following) && Number.isSafeInteger(message.pdfReadPage) && message.pdfReadPage > 0) {
    add({ ...file, url: loc.base + '#page=' + message.pdfReadPage }, true)
  } else if (loc?.whole && !links.size) {
    const plain = String(message.content || '').replace(/[*_]/g, '')
    for (const match of plain.matchAll(/PDF\s*(?:的\s*)?(?:物理\s*)?(?:页(?:码)?\s*(?:是|为|[:：])?\s*)?第?\s*([1-9]\d{0,5})\s*页/gi)) {
      add({ ...file, url: loc.base + '#page=' + match[1] }, true)
    }
  }
  return Array.from(links.values())
}

function hasPdfMaterial(message: any, index: number) {
  return pdfEnabled.value && (cardPdf(messages.value, index, true).length > 0
    || message.sources?.some((source: LearningSourceCitation) => source.fileType.toLowerCase().includes('pdf')))
}

// Some otherwise valid cards encode LaTeX \text as JSON's tab escape.
// Correct only the math shown on screen. Submission and history use the original card.
function displayCoachQuestion(message: any): AiCoachQuestion {
  const question = coachQuestionForMessage(message)!
  // A platform book can be active without an attachment or a citation on this particular exercise.
  if (!pdfEnabled.value) return question
  if (!question.stem.includes('\t') && !('options' in question && question.options.some(item => item.text.includes('\t')))) return question
  const display = (value: string) => value.replace(/\$[^$\r\n]+\$/g, math =>
    math.replace(/\u0009ext(?=\{[^{}]*\})/g, '\\text'))
  const stem = display(question.stem)
  if ('options' in question) {
    return { ...question, stem, options: question.options.map(option => ({ ...option, text: display(option.text) })) }
  }
  return { ...question, stem }
}

// Evaluated only when the normal practice card did not render. A stopped stream,
// an open response or an interactive tool already has its own UI.
function incompletePdfCard(message: any, index: number) {
  if (!pdfEnabled.value || message.role !== 'assistant' || message.streaming || message.contentType?.startsWith('process_')
    || !message.content?.includes('[AI_COACH_QUESTION]') || decodeCoachAgentUi(message.agentUi)?.presentations.length) return false
  return hasPdfMaterial(message, index) && !splitAiCoachMessage(message.content).openQuestion
}

function retryPdfFile(index: number) {
  if (index !== messages.value.length - 1) return
  const [file] = cardPdf(messages.value, index)
  return file && file.url === pdfReading.value?.file.url ? file : undefined
}

async function retryPdfCard(index: number) {
  const file = retryPdfFile(index)
  if (file) await sendMessage({ content: '请按刚才的要求再出一次练习卡。', attachments: [file] })
}

async function submitAgentAnswer(submission: CoachUiSubmission) {
  if (isLoading.value || sessionHistoryState.value !== 'ready') return
  const timing = beginPracticeTiming('chat_v1')
  const current = await syncAgentHistory()
  if (!current || isLoading.value) return
  const presentation = current.flatMap(message => decodeCoachAgentUi(message.agentUi)?.presentations || []).find(item => item.id === submission.presentationId && item.version === submission.version)
  if (!presentation) return
  if (presentation.submissions.some(receipt => receipt.requestId === submission.requestId)) {
    const reply = current.find(message => decodeCoachUiSubmission(message.agentRetry)?.requestId === submission.requestId)
    if (reply) await sendMessage({ content: '我的回答已通过卡片提交。', attachments: cardPdf(current, current.indexOf(reply), true), agentSubmission: submission, retryMessage: reply })
    return
  }
  const index = current.findIndex(row => decodeCoachAgentUi(row.agentUi)?.presentations.some(card => card.id === presentation.id))
  await sendMessage({ content: coachUiAnswerText(presentation, submission), attachments: cardPdf(current, index), agentSubmission: submission, practiceTiming: timing })
}

async function retryAgentAnswer(message: Record<string, any>) {
  const submission = decodeCoachUiSubmission(message.agentRetry)
  if (!submission || isLoading.value) return
  try {
    const current = await syncAgentHistory()
    const reply = current?.find(item => decodeCoachUiSubmission(item.agentRetry)?.requestId === submission.requestId)
    if (current && reply) await sendMessage({ content: '我的回答已通过卡片提交。', attachments: cardPdf(current, current.indexOf(reply), true), agentSubmission: submission, retryMessage: reply })
  } catch { ElMessage.warning('暂时无法同步已保存的回答，请重试。') }
}

function canRetryQuestion(msg: any) {
  const saved = msg.questionRetry
  if (!pdfEnabled.value || !saved || !msg.traceId || msg !== messages.value.at(-1) || msg.contentType === 'process_pending') return false
  if (saved.books !== normalizeKbIds(selectedKBs.value.map(k => k.id)).join(',')) return false
  const file = saved.attachments.find(pdfLocation)
  return !file || pdfLocation(file)?.base === pdfScope.value?.base
}
function retryQuestion(msg: any) {
  if (!canRetryQuestion(msg) || isLoading.value) return
  const { content, attachments } = msg.questionRetry
  void sendMessage({ content, attachments, retryMessage: msg })
}

function updateUnsentMaterial() {
  const pending = openingTurn.value
  if (!pending?.failed) return
  pending.attachments = pending.attachments.filter(file => !pdfLocation(file) && pendingAttachments.value.includes(file))
  pending.materialChanged = true
  if (!pending.question && !pending.attachments.length) openingTurn.value = undefined
}
function retryOpeningTurn() {
  const pending = openingTurn.value
  if (!pending?.failed || currentSessionId.value) return
  void sendMessage({ content: pending.question, attachments: pending.attachments, openingRetry: true })
}

async function sendMessage(edited?: { content: string; attachments: any[]; openingRetry?: boolean; agentSubmission?: CoachUiSubmission; retryMessage?: Record<string, any>; practiceTiming?: ReturnType<typeof beginPracticeTiming> }) {
  if (voiceInputState.value !== 'idle' || isGeneratingImage.value) return
  if (isVocabularyDemoPreview) { ElMessage.info('这是现有教练页面的前端预览，请点击背单词体验卡片。'); return }
  if (sessionHistoryState.value !== 'ready' || isUploading.value || isLoading.value || (!edited && photoTransfers.value.length)) return
  if (startingReply.value || isCreatingSession.value || coachSession.listMutationPending.value) return
  if (kbSwitchPending.value) {
    ElMessage.warning('知识库正在切换，请稍后再发送')
    return
  }
  const sendContent = (edited?.content ?? userInput.value).trim()
  // A whole, single platform book keeps its normal chapter retrieval and source citations.
  // An explicit document, page or box is a snapshot for this turn. Card submissions keep their original identity.
  const reading = pdfEnabled.value && pdfReading.value
  const materialChanged = edited?.openingRetry && openingTurn.value?.materialChanged
  if ((!edited || materialChanged) && reading && pdfScope.value?.pending) {
    ElMessage.info('请等待本页显示，或改问整份 PDF。')
    return
  }
  const file = pdf.questionFile.value
  const useBook = reading && pdfScope.value?.whole && pdfScope.value.base.includes('/book-')
    && selectedKBs.value.length === 1 && reading.files.length === 1
  const currentFiles = edited?.attachments ?? pendingAttachments.value
  const sendAttachments = (!edited || materialChanged) && reading && file && !useBook
    ? [...currentFiles, { ...file }] : [...currentFiles]
  const hasAttachments = sendAttachments.length > 0
  if (!sendContent && !hasAttachments) return
  ++agentHistoryRevision
  const traceId = edited?.agentSubmission?.requestId || edited?.retryMessage?.traceId || crypto.randomUUID()
  const latency = createCoachLatency(traceId, 'ordinary')
  const practiceTiming = edited?.retryMessage ? undefined : edited?.practiceTiming ?? beginPracticeTiming('chat_v1')
  const latencyEpoch = captureSessionEpoch()
  const opening = !currentSessionId.value && pdfEnabled.value
  const questionDraft = userInput.value
  const consumesDraft = !edited || (edited.openingRetry && questionDraft.trim() === sendContent)
  if (!currentSessionId.value) {
    if (opening) {
      openingTurn.value = { question: sendContent, attachments: sendAttachments, failed: false }
      if (consumesDraft) userInput.value = ''
      scrollToBottom(true)
    }
    const navigation = conversationNavigationVersion
    const created = await createNewSession(sendContent)
    if (navigation !== conversationNavigationVersion || !isSessionEpochCurrent(latencyEpoch) || routedCoachDisposed) return
    if (!created || !currentSessionId.value) {
      if (opening && openingTurn.value) {
        if (consumesDraft && !userInput.value) userInput.value = questionDraft
        if (showKbSelector.value && userInput.value === questionDraft && consumesDraft) openingTurn.value = undefined
        else openingTurn.value.failed = true
      }
      return
    }
    openingTurn.value = undefined
  }
  latency.mark('sessionReadyMs')

  invalidateGoalSuggestion()
  // Phase26-A: 提取附件并清空输入区
  const attachments = hasAttachments ? sendAttachments.map(a => ({ type: a.type, url: a.url, fileName: a.fileName, mimeType: a.mimeType, size: a.size })) : undefined
  if (!edited || edited.openingRetry) {
    const nextDraft = opening ? userInput.value : ''
    const newFiles = opening ? pendingAttachments.value.filter(file => !sendAttachments.includes(file)) : []
    composer.clearCurrent()
    if (nextDraft) userInput.value = nextDraft
    if (newFiles.length) pendingAttachments.value = newFiles
  }
  const content = sendContent
  const sendingSessionId = currentSessionId.value
  const sendingKbIds = normalizeKbIds(selectedKBs.value.map(kb => kb.id))
  const learningMode = roundState.value.round?.phase === 'explanation'
    && roundState.value.round.target.kind === 'knowledge_point'
    ? 'socratic_guidance'
    : undefined
  latency.setMode(learningMode ? 'learning' : 'ordinary')
  const learningTarget = learningMode && roundState.value.round?.target.kind === 'knowledge_point'
    ? roundState.value.round.target.knowledgePointTitle
    : undefined
  const sendingMessages = messages.value

  const retainedAgentReply = edited?.agentSubmission ? sendingMessages.find(message => message.role === 'assistant' && message.agentRequestId === traceId) : undefined
  const retryMessage = edited?.retryMessage || retainedAgentReply
  if (!retryMessage) sendingMessages.push({ role: 'user', content, attachments })
  scrollToBottom(true)
  replyContentStarted.value = false
  isLoading.value = true

  const assistantMessage = retryMessage || reactive<Record<string, unknown>>({
    role: 'assistant',
    traceId,
    content: pdfEnabled.value ? '' : sendingKbIds.length > 0 ? '正在检索教材并生成回答…' : '正在生成回答…',
    streaming: true,
  })
  if (edited?.agentSubmission) assistantMessage.agentRequestId = traceId
  assistantMessage.streaming = true
  delete assistantMessage.contentType
  delete assistantMessage.replyError
  delete assistantMessage.progressStage
  if (!retryMessage) sendingMessages.push(assistantMessage)
  scrollToBottom(true)
  const operation = goalSuggestionResource.begin()
  const isCurrentOperation = () => goalSuggestionResource.isCurrent(operation)
    && currentSessionId.value === sendingSessionId && messages.value === sendingMessages
  const isActiveOperation = () => goalSuggestionResource.isActive(operation)
    && currentSessionId.value === sendingSessionId && messages.value === sendingMessages
  let framePromise: Promise<void> | null = null
  const markFirstContent = (text: string) => {
    if (!text.trim() || latency.snapshot().firstContentMs !== null) return
    latency.mark('firstContentMs')
    if (document.visibilityState !== 'visible') return
    framePromise = nextTick().then(() => new Promise<void>(resolve => {
      const timeout = setTimeout(resolve, 250)
      requestAnimationFrame(() => requestAnimationFrame(() => {
        clearTimeout(timeout)
        const element = document.querySelector(`[data-coach-trace-id="${traceId}"]`)
        if (document.visibilityState === 'visible' && element?.textContent?.trim() && element.getClientRects().length) {
          latency.mark('firstFrameMs')
        }
        resolve()
      }))
    }))
  }

  const body = {
    content: edited?.agentSubmission ? '我的回答已通过卡片提交。' : content, attachments, kbIds: sendingKbIds,
    ...(!learningMode ? { agentUiVersion: 2 } : {}),
    ...(edited?.agentSubmission ? { agentUiVersion: 2, agentSubmission: edited.agentSubmission } : {}),
    ...(learningMode ? { learningMode } : {}),
    ...(learningTarget ? { learningTarget } : {}),
  }
  const savedContent = retryMessage ? String(assistantMessage.content || '') : ''
  let fullContent = '', receivedText = false, reconnecting = false
  let latencyOutcome: CoachLatency['outcome'] = 'failed'
  const ordinary = !learningMode && !edited?.agentSubmission ? startOrdinaryReply(sendingSessionId) : null
  const sender = localStorage.getItem('xy-token')
  if (ordinary) operation.signal.addEventListener('abort', () => { if (!routedCoachDisposed) ordinary.stop() }, { once: true })
  try {
    // Capability negotiation belongs to the original request. A resumed stream
    // cannot query its disposed page; the server still checks the grant on use.
    const originalHeaders = components.headers(!isHistoryMobile.value)
    const msg = await sendChatTurn({
      requestId: traceId,
      signal: ordinary?.signal ?? operation.signal,
      reconnect: !!ordinary,
      onProgress: stage => {
        if (isCurrentOperation() && !receivedText) assistantMessage.progressStage = stage
      },
      readingMaterial: attachments?.some(a => !!pdfLocation(a)) ? 'pdf'
        : pdfEnabled.value && (!edited || edited.openingRetry) && selectedKBs.value.some(book => book.isTextbook) ? 'textbook' : undefined,
      stream: async ({ headers, signal }) => {
        const capabilities = await originalHeaders
        signal.throwIfAborted()
        if (!isSessionEpochCurrent(latencyEpoch) || localStorage.getItem('xy-token') !== sender) {
          throw new DOMException('登录状态已变化，请重新进入。', 'AbortError')
        }
        const response = await fetch(`${import.meta.env.VITE_API_BASE_URL || '/api'}/student/chat-sessions/${sendingSessionId}/messages/stream`, {
          method: 'POST', signal,
          headers: { ...headers, ...capabilities, ...(pdfEnabled.value ? { 'X-Coach-Progress': '1' } : {}), 'Content-Type': 'application/json', Authorization: `Bearer ${sender}` },
          body: JSON.stringify(body),
        })
        latency.mark('headersMs')
        return response
      },
      fallback: learningMode ? async ({ headers, signal }) => {
        const response = await request.post(`/student/chat-sessions/${sendingSessionId}/messages`, body, { headers: { ...headers, ...await components.headers() }, signal, timeout: 60000 })
        return (response as any).data
      } : undefined,
      onText: text => {
        if (!isCurrentOperation()) return
        receivedText = true
        fullContent = text
        assistantMessage.content = text
        // A leading question protocol is hidden until the server chooses the
        // final card type. Keep the waiting state while it has no readable text.
        const visible = pdfEnabled.value ? splitAiCoachMessage(text).markdown : text
        if (visible.trim()) {
          delete assistantMessage.progressStage
          replyContentStarted.value = true
          markFirstContent(visible)
        }
        scrollToBottom(false)
      },
      onAgentUi: (agentUi, updates) => {
        if (!isCurrentOperation()) return
        applyCoachAgentUpdates(sendingMessages, updates)
        if (!edited?.retryMessage || agentUi.presentations.length) assistantMessage.agentUi = agentUi
        if (!edited?.retryMessage || receivedText) assistantMessage.content = fullContent
        if (agentUi.presentations.length) {
          replyContentStarted.value = true
          markFirstContent('互动内容')
        }
        scrollToBottom(false)
      },
      onFallback: () => {
        reconnecting = !!ordinary
        latency.useFallback()
        if (isCurrentOperation() && pdfEnabled.value) assistantMessage.progressStage = 'recovering'
        else if (isCurrentOperation() && (learningMode || !receivedText)) assistantMessage.content = '回答连接中断，正在恢复完整回复…'
      },
    })
    if (!isCurrentOperation()) { latencyOutcome = routedCoachDisposed && ordinary ? 'success' : 'cancelled'; return }
    const finalRenderFrom = performance.now()
    assistantMessage.content = msg.content
    delete assistantMessage.agentRetry
    delete assistantMessage.questionRetry
    if (msg.agentUi) assistantMessage.agentUi = msg.agentUi
    applyCoachAgentUpdates(sendingMessages, msg.agentUiUpdates)
    markFirstContent(msg.agentUi?.presentations?.length ? '互动内容' : msg.content)
    if (Array.isArray(msg.attachments)) assistantMessage.attachments = msg.attachments.map(decodeReportAttachment).filter(Boolean)
    assistantMessage.sources = decodeLearningSourceCitations(msg.sources)
    assistantMessage.pdfReadPage = msg.pdfReadPage
    if (typeof msg.answerRef === 'string') assistantMessage.answerRef = msg.answerRef
    assistantMessage.debug = msg.debug || null
    const suggestion = isLearningRoundReleased.value
      ? goalSuggestionResource.decodeCurrent(operation, msg.goalSuggestion)
      : null
    if (suggestion) assistantMessage.goalSuggestion = suggestion
    if (typeof msg.id === 'number' && Number.isSafeInteger(msg.id) && msg.id > 0
      && typeof msg.createdAt === 'string' && Number.isFinite(Date.parse(msg.createdAt))) {
      assistantMessage.id = msg.id
      assistantMessage.createdAt = msg.createdAt
    }
    delete assistantMessage.streaming
    scrollToBottom(false)
    latencyOutcome = 'success'
    await nextTick()
    trackRenderTiming('chat_v1', 'answer_rendered', Math.max(0, Math.round(performance.now() - finalRenderFrom)))
    if (practiceTiming && isCurrentOperation()) {
      const submission = edited?.agentSubmission
      const feedbackReady = msg.content.trim() && (parseAiCoachAnswer(content)
        || (submission && sendingMessages.some(message => hasCoachPractice(message.agentUi, submission))))
      if (feedbackReady) practiceTiming('practice_feedback_ready')
      else if (splitAiCoachMessage(msg.content).question || hasCoachPractice(assistantMessage.agentUi)) {
        practiceTiming('practice_question_ready')
      }
    }
  } catch (error) {
    latencyOutcome = error instanceof ChatTurnTimeoutError ? 'timeout' : operation.signal.aborted ? 'cancelled' : 'failed'
    if (!isActiveOperation()) return
    const stopped = operation.signal.aborted || error instanceof ChatTurnTimeoutError
    if (learningMode && !stopped) {
      const errorData = (error as any)?.response?.data
      assistantMessage.content = errorData?.errorCode === 'KB_CONTEXT_MISMATCH'
        ? errorData.message : '抱歉，暂时无法回复，请稍后再试。'
    } else {
      assistantMessage.content = receivedText ? fullContent : savedContent
      if (pdfEnabled.value && !edited?.agentSubmission && !parseAiCoachAnswer(content)) {
        assistantMessage.questionRetry = { content, attachments: attachments || [], books: sendingKbIds.join(',') }
      }
      if ((error instanceof ChatTurnMaterialError && attachments?.some(a => pdfLocation(a)))
        || (error instanceof ChatTurnRoundLimitError && ordinaryCoach() && !isHistoryMobile.value && !stopped)) {
        assistantMessage.replyError = error.message
      }
      assistantMessage.contentType = stopped ? 'process_stopped' : 'process_failed'
      if (reconnecting && error instanceof ChatTurnConflictError && isCurrentOperation()) {
        assistantMessage.contentType = 'process_pending'
        try { await refreshPendingReply(isCurrentOperation) } catch { /* Keep the visible prefix and retry only the read. */ }
        if (!isCurrentOperation()) return
      }
      if (edited?.agentSubmission) {
        if (sendingMessages.some(message => decodeCoachAgentUi(message.agentUi)?.presentations.some(card => card.submissions.some(receipt => receipt.requestId === edited.agentSubmission!.requestId)))) assistantMessage.agentRetry = edited.agentSubmission
        try { await syncAgentHistory() } catch { /* Keep the original request and draft until an authoritative read succeeds. */ }
      }
    }
    scrollToBottom(false)
  } finally {
    ordinary?.release()
    latency.finish(latencyOutcome)
    const report = async () => {
      if (framePromise) await framePromise
      if (!isSessionEpochCurrent(latencyEpoch)) return
      const token = localStorage.getItem('xy-token')
      if (!token) return
      try {
        await fetch(`${import.meta.env.VITE_API_BASE_URL || '/api'}/student/chat-sessions/${sendingSessionId}/latency`, {
          method: 'POST', keepalive: true,
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify(latency.snapshot()),
        })
      } catch { /* Metrics must not change the answer. */ }
    }
    void report()
    delete assistantMessage.streaming
    if (isActiveOperation()) {
      isLoading.value = false
      if (assistantMessage.contentType === 'process_pending') schedulePendingReply()
      void loadSessions()
    }
  }
}

function hasUnsentDraft(): boolean {
  if (userInput.value.trim() || pendingAttachments.value.length || isUploading.value || photoTransfers.value.length) return true
  if (editingMessageId.value !== null && editContent.value !== messages.value[editingMessageId.value]?.content) return true
  return composer.hasUnsent()
}

function protectDraftBeforeUnload(event: BeforeUnloadEvent) {
  if (!hasUnsentDraft()) return
  event.preventDefault()
  event.returnValue = ''
}

let draftLeaveConfirmationPending = false
async function confirmDraftLeave(): Promise<boolean> {
  if (!hasUnsentDraft()) return true
  if (draftLeaveConfirmationPending) return false
  draftLeaveConfirmationPending = true
  try {
    await ElMessageBox.confirm('当前页面还有未发送内容（包括其他对话中暂存的草稿）。离开后这些内容不会保留，已发送的对话不受影响。', '离开前要放弃草稿吗？', {
      confirmButtonText: '放弃草稿并离开', cancelButtonText: '继续编辑',
      type: 'warning', showClose: false, autofocus: false,
    })
    return true
  } catch { return false }
  finally { draftLeaveConfirmationPending = false }
}

onBeforeRouteLeave(confirmDraftLeave)
onMounted(() => window.addEventListener('beforeunload', protectDraftBeforeUnload))
onUnmounted(() => window.removeEventListener('beforeunload', protectDraftBeforeUnload))

onMounted(async () => {
  viewRender.viewReady()
  if (isVocabularyDemoPreview) { kbLoadState.value = 'loaded'; return }
  if (coachStart.value && document.activeElement === document.body) chatInput.value?.focus({ preventScroll: true })
  window.addEventListener('online', wakeCoachReply)
  window.addEventListener('pageshow', wakeCoachReply)
  document.addEventListener('visibilitychange', wakeCoachReply)
  if (isLearningRoundReleased.value) {
    void initializeLearningRound()
  }
  const epoch = captureSessionEpoch()
  if (resumingLink.value) {
    // A history link owns its conversation. The general catalogue is not a
    // prerequisite for reading messages or authorizing a particular book.
    if (restoreSubject) currentSubject.value = restoreSubject
    const history = loadSessions().finally(() => { resumingLink.value = false })
    const catalogue = loadKBs().then(() => {
      // Resolve names for the current selection only. An older list must not
      // put a removed book back or overwrite a subsequent conversation.
      if (routedCoachDisposed || !selectedKBs.value.some(book => book.directoryPending)) return
      selectedKBs.value = selectedKBs.value.map(book => book.directoryPending ? sessionBook(book.id) : book)
    })
    await Promise.all([history, loadStudentGrade(), loadAvailableModels(), loadProjects(), catalogue])
  } else if (pdfEnabled.value && !roundTaskRef.value && !roundWrongQuestionRef.value) {
    if (restoreSubject) currentSubject.value = restoreSubject
    startupCatalog = Promise.all([loadStudentGrade(), loadAvailableModels(), loadProjects(), loadKBs()])
    try {
      await Promise.all([startupCatalog, loadSessions()])
    } finally {
      startupCatalog = undefined
    }
  } else {
    await loadStudentGrade()
    await loadAvailableModels()
    await loadSubjects()
    if (!hasRoutedCoachTarget.value && !roundTaskRef.value && !roundWrongQuestionRef.value && restoreSubject) currentSubject.value = restoreSubject
    if (routeCoachSubject.value && hasRoutedCoachTarget.value) currentSubject.value = routeCoachSubject.value
    await loadProjects()
    await loadKBs(currentSubject.value)
    const enteredKnowledgePoint = await enterRoutedKnowledgePointConversation()
    if (routedCoachDisposed) return
    if (!enteredKnowledgePoint) await loadSessions()
  }
  if (routedCoachDisposed || !isSessionEpochCurrent(epoch)) return
  if (!selectedModelId.value && availableModels.value.length > 0) {
    selectedModelId.value = availableModels.value[0].id
  }
  restoringConversation = false
  if (route.query.homeEntry === '1') {
    const draft = sessionStorage.getItem('home-coach-draft')
    if (draft && !userInput.value.trim()) {
      userInput.value = draft
      sessionStorage.removeItem('home-coach-draft')
      await nextTick(() => { resizeChatInput(); chatInput.value?.focus() })
    }
  }
  // Phase26-B: 启动健康检查，后端断连时用户可见
  startHealthCheck()
})

onUnmounted(() => {
  routedCoachDisposed = true
  clearTimeout(replyTimer)
  window.removeEventListener('online', wakeCoachReply)
  window.removeEventListener('pageshow', wakeCoachReply)
  document.removeEventListener('visibilitychange', wakeCoachReply)
  invalidateRoutedCoachEntry()
  stopRoutedCoachSession()
  preview.dispose()
  composer.dispose()
  materialSelection.dispose()
  coachSession.dispose()
  stopBookDirectory()
  clearBookDirectory()
  stopHealthCheck()
  stopGoalSuggestionSession()
  invalidateGoalSuggestion()
  goalSuggestionResource.dispose()
  learningRound.dispose()
})
</script>

<style scoped>
.voice-input-status { margin: 0; color: var(--color-text-secondary); font-size: var(--font-size-sm); }

.vocabulary-preview-surface { overflow: hidden; }
.vocabulary-preview-entry { display:flex; align-items:center; gap:16px; margin:24px auto 0; padding:16px 20px; width:min(360px,100%); border:1px solid var(--coach-border,var(--color-border)); border-radius:12px; background:var(--coach-accent-soft,var(--color-primary-bg)); color:var(--coach-accent-strong,var(--color-primary-dark)); text-align:left; cursor:pointer; }
.vocabulary-preview-entry strong { display:block; font-size:15px; }
.vocabulary-preview-entry small { display:block; margin-top:6px; color:var(--coach-text,#63717b); font-size:12px; }
.vocabulary-preview-entry>span:last-child { margin-left:auto; }
.vocabulary-preview-symbol { font:26px Georgia,serif; }
.project-list-heading { display:flex; align-items:center; justify-content:space-between; padding:16px 10px 6px; color:#68765f; font-size:12px; }
.project-list-heading button { border:0; background:transparent; font-size:22px; cursor:pointer; }
.learning-project-item button { display:block; width:100%; border:0; border-radius:8px; background:transparent; text-align:left; padding:10px; color:#34492d; cursor:pointer; }
.learning-project-item button.active { background:#e1eccf; }
.learning-project-item button:hover { background:#edf3e5; }
.learning-project-item .project-conversation { padding-left:24px; font-size:13px; }
/* Meadow 对话画布：保留既有数据/命令，仅调整密度、色彩与阅读宽度。 */
.ai-teacher-page { display: flex; flex-direction: column; height: 100%; min-height: 0; overflow: hidden; color: #294326; }
.ai-teacher-layout { display: flex; flex: 1; min-height: 0; gap: 0; overflow: hidden; background: #fff; }
.coach-context-entry { display: grid; gap: 14px; margin: 12px 20px 0; border: 1px solid #d8e9ca; border-radius: 13px; padding: 16px; background: #f8fcf4; color: #617b5b; }
.coach-context-entry strong { color: #355d29; }
.coach-context-entry p { margin: 5px 0 0; font-size: 13px; line-height: 1.5; }
.scope-picker-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; }
.scope-picker-status { display: flex; align-items: center; gap: 10px; color: #617b5b; font-size: 13px; }
.scope-picker { display: grid; gap: 14px; }
.scope-picker-step { display: grid; gap: 8px; }
.scope-picker-label { color: #426536; font-size: 12px; font-weight: 800; }
.scope-picker-course-title { margin: 0 !important; color: #426536 !important; font-weight: 800; }
.scope-lesson-unit { display: grid; gap: 7px; padding: 10px; border: 1px solid #e2eed6; border-radius: 10px; background: #fff; color: #426536; font-size: 12px; }
.scope-card-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 8px; }
.scope-card { display: grid; min-height: 78px; gap: 4px; align-content: start; border: 1px solid #d4e7c4; border-radius: 10px; padding: 11px; background: #fff; color: #5f7a59; text-align: left; cursor: pointer; font: inherit; }
.scope-card:hover:not(:disabled), .scope-card.active { border-color: #74af39; background: #f0f9e7; color: #355d29; box-shadow: 0 3px 10px rgb(73 125 28 / 10%); }
.scope-card:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
.scope-card:disabled { cursor: not-allowed; opacity: .55; }
.scope-card strong { color: inherit; font-size: 13px; }
.scope-knowledge-step { border-top: 1px solid #dcebcf; padding-top: 14px; }
.scope-start-button { justify-self: start; }
.scope-card span, .scope-card small { color: #78916e; font-size: 11px; line-height: 1.4; }
.scope-card.lesson-card { min-height: 58px; }
.knowledge-point-cards { width: min(100%, 680px); }
.coach-surface-tabs { display: flex; gap: 8px; padding: 10px 20px; border-bottom: 1px solid #e6f0dd; background: #fff; }
.coach-surface-tabs button { border: 1px solid #d7e7c8; border-radius: 9px; padding: 7px 13px; background: #fff; color: #66805f; font: inherit; font-size: 13px; font-weight: 800; cursor: pointer; }
.coach-surface-tabs button.active { border-color: #7eb842; background: #eff8e4; color: #477a20; }
.coach-assessment-surface { display: flex; min-height: 0; flex: 1; overflow: hidden; }
.coach-assessment-surface :deep(.assessment-workspace) { width: 100%; }
.assessment-unavailable { align-self: center; width: min(620px, calc(100% - 32px)); margin: 0 auto; border: 1px solid #d8e9ca; border-radius: 16px; padding: 24px; background: #f8fcf4; }
.assessment-unavailable h2,.assessment-unavailable p { margin: 0; }
.assessment-unavailable h2 { color: #294326; font-size: 20px; }
.assessment-unavailable p { margin: 8px 0 18px; color: #6d8367; line-height: 1.6; }

.conversation-sidebar { width: 246px; border-right: 1px solid #dcebc9; display: flex; flex-direction: column; background: #fff; flex-shrink: 0; }
.sidebar-header { padding: 16px 12px 10px; border-bottom: 1px solid #edf4e4; display: grid; gap: 10px; }
.new-chat-btn { width: 100%; padding: 10px 12px; border: 1px solid #d7e9bc; border-radius: 11px; background: #f4faeb; color: #53851d; font-size: 13px; font-weight: 800; cursor: pointer; white-space: nowrap; transition: background-color .15s, border-color .15s; }
.new-chat-btn:hover { border-color: #aeca85; background: #eaf6dc; }
.new-chat-btn:disabled { cursor: wait; opacity: .62; }
.conversation-list { flex: 1; overflow-y: auto; padding: 8px; }
.conversation-item { display: flex; align-items: center; padding: 3px 4px; border: 1px solid transparent; border-radius: 10px; margin-bottom: 4px; transition: background-color .15s, border-color .15s; }
.conversation-item:hover { background: #f8fcf3; }
.conversation-item.active { border-color: #dbecc4; background: #f3fae9; }
.conv-main { display: flex; gap: 9px; align-items: center; flex: 1; min-width: 0; cursor: pointer; padding: 7px 5px; }
.conv-icon { font-size: 15px; flex-shrink: 0; }
.conv-info { min-width: 0; flex: 1; }
.conv-title { font-size: 13px; font-weight: 700; color: #426536; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.conv-time { margin-top: 2px; color: #91a88a; font-size: 11px; }
.conv-actions { display: flex; gap: 2px; opacity: 0; transition: opacity var(--transition-fast); flex-shrink: 0; }
.conversation-item:hover .conv-actions { opacity: 1; }
.conv-btn { border: 0; border-radius: 5px; padding: 3px 4px; background: none; color: #78916e; font-size: 12px; cursor: pointer; }
.conv-btn:hover { background: #eaf6dc; }
.rename-input { width: 100%; height: 26px; border: 1px solid #aeca85; border-radius: 6px; padding: 0 6px; font-size: 12px; outline: none; }
.no-conv { padding: 28px 16px; color: #8da287; font-size: 12px; line-height: 1.7; text-align: center; }
.chat-main { flex: 1; display: flex; flex-direction: column; min-width: 0; min-height: 0; overflow: hidden; }
.chat-header { display: flex; justify-content: space-between; align-items: center; min-height: 82px; padding: 16px clamp(24px, 5vw, 76px); border-bottom: 1px solid #dcebc9; background: #fff; }
.chat-header-left { display: flex; align-items: center; gap: 11px; }
.chat-header-icon { display: grid; width: 38px; height: 38px; place-items: center; border-radius: 12px; background: #f3fae9; font-size: 22px; }
.chat-header-title { color: #294326; font-size: 16px; font-weight: 800; }
.chat-header-sub { margin-top: 2px; color: #649f18; font-size: 12px; font-weight: 700; }
.coach-scope-panel { display: grid; gap: 12px; padding: 14px clamp(24px, 5vw, 76px); border-bottom: 1px solid #dcebc9; background: #f8fcf3; }
.coach-scope-copy { display: grid; gap: 3px; align-self: center; }
.coach-scope-copy strong { color: #426536; font-size: 13px; }
.coach-scope-copy span { color: #7d9674; font-size: 11px; line-height: 1.45; }
.coach-scope-step { display: grid; gap: 6px; }
.coach-scope-step-label { color: #6b8460; font-size: 11px; font-weight: 800; }
.coach-scope-cards { display: flex; flex-wrap: wrap; gap: 7px; }
.coach-scope-card { max-width: 280px; border: 1px solid #cfe6b6; border-radius: 9px; padding: 8px 11px; background: #fff; color: #426536; font-size: 12px; line-height: 1.35; text-align: left; cursor: pointer; }
.coach-scope-card:hover:not(:disabled) { border-color: #7bb33a; background: #f4faec; }
.coach-scope-card:disabled { cursor: not-allowed; }
.coach-scope-empty { display: flex; grid-column: 1 / -1; align-items: center; gap: 10px; color: #7d9674; font-size: 12px; }
.coach-scope-empty button { border: 1px solid #aeca85; border-radius: 7px; padding: 4px 9px; background: #fff; color: #53851d; font-size: 12px; cursor: pointer; }
.task-learning-banner { padding: 9px clamp(24px, 5vw, 76px); border-bottom: 1px solid #ffe1a8; background: #fff8ed; color: #9a6200; font-size: 13px; }
.learning-round-panel { padding: 12px clamp(24px, 5vw, 76px); border-bottom: 1px solid #cfe6b6; background: #f5fbed; color: #294326; }
.learning-round-copy { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 12px; }
.learning-round-copy strong { font-size: var(--font-size-sm); }
.learning-round-copy p { margin: 0; color: var(--color-text-secondary); font-size: 12px; }
.round-actions { display: inline-flex; gap: 8px; }
.round-result-notice { color: var(--color-primary) !important; }
.round-action-hint { width: 100%; }
.round-button, .round-link-button { border: 1px solid #8ab653; border-radius: 8px; cursor: pointer; font-size: 12px; font-weight: 700; }
.round-button { padding: 7px 11px; }
.round-button:disabled { cursor: not-allowed; opacity: .55; }
.round-button.primary { border-color: #649f18; background: #649f18; color: #fff; }
.round-button.secondary, .round-link-button { background: #fff; color: #53851d; }
.round-entry-assessment { margin: 8px 0; color: var(--color-text-secondary); }
.round-socratic-starter { display: grid; width: min(100%, 680px); gap: 7px; margin-top: 8px; padding: 12px; border: 1px solid #cfe6b6; border-radius: var(--radius-md); background: #fbfdf8; }
.round-socratic-starter strong { color: #426536; font-size: 13px; }
.round-socratic-starter p { margin: 0; color: var(--color-text-secondary); font-size: 13px; line-height: 1.65; }
.round-socratic-starter .round-button { justify-self: start; }
.round-link-button { padding: 1px 5px; }
.round-micro-assessment, .round-teachback { display: grid; width: min(100%, 680px); gap: 10px; margin-top: 6px; }
.round-reflection-result { display: grid; gap: 6px; padding: 12px; border: 1px solid rgba(124,181,24,.35); border-radius: var(--radius-md); background: #f6fbe9; }.round-reflection-result p { margin: 0; color: var(--color-text-secondary); font-size: 13px; }
.round-teachback-input { width: 100%; resize: vertical; border: 1px solid var(--color-border); border-radius: 6px; padding: 8px; color: var(--color-text-primary); font: inherit; line-height: 1.5; }
.round-teachback-input:focus, .round-target-select:focus { outline: 2px solid var(--color-primary); outline-offset: 2px; }
.round-confirm-backdrop { position: fixed; inset: 0; z-index: 1000; display: grid; place-items: center; padding: 16px; background: rgb(0 0 0 / 45%); }
.round-confirm-dialog { width: min(100%, 420px); border-radius: 10px; padding: 20px; background: #fff; box-shadow: 0 16px 40px rgb(0 0 0 / 22%); outline: none; }
.round-confirm-dialog h2 { margin: 0 0 8px; font-size: 18px; }
.round-confirm-dialog p { margin: 0; line-height: 1.6; }
.round-confirm-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 18px; }
.round-target-label { font-size: 12px; color: var(--color-text-secondary); }
.round-target-select { max-width: 240px; min-height: 30px; border: 1px solid var(--color-border); border-radius: 6px; background: #fff; padding: 0 8px; }
.connection-error-banner { display: flex; align-items: center; justify-content: center; gap: 12px; padding: 8px 16px; background: #FFF6E0; color: #FF7A00; font-size: 13px; border-bottom: 1px solid #FFE1A8; }
.retry-btn { padding: 4px 12px; border: 1px solid #FF7A00; background: #fff; color: #FF7A00; border-radius: 4px; cursor: pointer; font-size: 12px; }
.retry-btn:hover { background: #FF7A00; color: #fff; }
.messages-area { flex: 1; min-height: 0; overflow-y: auto; padding: 28px clamp(24px, 7vw, 108px) 40px; display: flex; flex-direction: column; gap: 18px; background: #fff; scroll-behavior: smooth; }
/* Repeated smooth-scroll animations fall behind fast chunks and look like a manual scroll up. */
.coach-reading .messages-area { scroll-behavior: auto; }
.message-row { display: flex; gap: 11px; width: min(780px, 100%); max-width: 100%; }
.message-row.user { align-self: flex-end; flex-direction: row-reverse; }
.message-row.assistant { align-self: flex-start; }
.message-assessment-card { display: block; width: 100%; margin-top: 14px; }
.msg-avatar { display: grid; width: 34px; height: 34px; place-items: center; border-radius: 11px; background: #f3fae9; font-size: 17px; flex-shrink: 0; }
.msg-bubble { padding: 13px 16px; border-radius: 13px; }
.message-row.assistant .msg-bubble { max-width: 100%; border: 1px solid #dcebc9; background: #fbfdf8; box-shadow: 0 3px 10px rgb(64 100 31 / 4%); }
.message-row.user .msg-bubble { background: #649f18; color: #fff; box-shadow: 0 4px 12px rgb(73 125 28 / 16%); }
.msg-name { margin-bottom: 4px; color: #819d76; font-size: 11px; font-weight: 700; }
.message-row.user .msg-name { color: rgb(255 255 255 / 78%); }
.ai-coach-question-card { display: grid; gap: 12px; margin-top: 14px; border: 1px solid #cfe3b3; border-radius: 12px; padding: 14px; background: #f8fcf3; }
.ai-coach-question-card > strong { color: #294326; line-height: 1.6; }
.ai-coach-question-card > small { color: #718a69; }
.ai-coach-options { display: grid; gap: 8px; }
.ai-coach-options button { border: 1px solid #cfe3b3; border-radius: 9px; padding: 9px 11px; background: #fff; color: #426536; font: inherit; text-align: left; cursor: pointer; }
.ai-coach-options button:hover:not(:disabled), .ai-coach-options button.selected { border-color: #e9a13a; background: #fff7e9; color: #8a550f; }
.ai-coach-fill { display: flex; gap: 8px; }
.ai-coach-fill input { flex: 1; min-width: 0; border: 1px solid #cfe3b3; border-radius: 9px; padding: 9px 11px; color: #294326; font: inherit; }
.ai-coach-submit { width: fit-content; border: 1px solid #649f18; border-radius: 9px; padding: 8px 12px; background: #649f18; color: #fff; font: inherit; font-weight: 700; cursor: pointer; }
.ai-coach-submit:disabled, .ai-coach-options button:disabled { cursor: not-allowed; opacity: .55; }
.loading-text .dot { display: inline-block; font-size: 24px; animation: blink 1.4s infinite; }
.loading-text .dot:nth-child(2) { animation-delay: 0.2s; }
.loading-text .dot:nth-child(3) { animation-delay: 0.4s; }
@keyframes blink { 0%,80%,100% { opacity:0 } 40% { opacity:1 } }
.welcome-message { max-width: 480px; margin: auto; padding: 40px 28px; border: 1px solid #dcebc9; border-radius: 18px; background: #fbfdf8; text-align: center; }
.welcome-icon { margin-bottom: 10px; font-size: 54px; }
.welcome-message h3 { margin-bottom: 7px; color: #426536; font-size: 20px; }
.welcome-message p { color: #7d9674; font-size: 13px; }
.input-area { border-top: 1px solid #dcebc9; flex-shrink: 0; position: sticky; bottom: 0; z-index: 10; background: #fff; box-shadow: 0 -10px 24px rgb(64 100 31 / 4%); }
.selected-kb-bar { display: flex; align-items: center; gap: var(--space-sm); padding: var(--space-xs) var(--space-lg); background: var(--color-primary-bg); flex-wrap: wrap; }
.kb-bar-empty { background: var(--color-bg); }
.kb-bar-label { font-size: 11px; color: var(--color-text-secondary); }
.kb-tag { max-width: min(62vw, 520px); font-size: 11px; background: #fff; border: 1px solid var(--color-primary); border-radius: 12px; padding: 2px 6px 2px 10px; color: var(--color-primary); display: inline-flex; align-items: center; gap: 4px; }
.kb-tag-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.kb-remove { width: 24px; height: 24px; flex: 0 0 24px; display: grid; place-items: center; padding: 0; border: 0; border-radius: 50%; background: transparent; color: currentColor; cursor: pointer; font: inherit; font-size: 10px; opacity: .68; }
.kb-remove:hover, .kb-remove:focus-visible { background: var(--color-primary-bg); opacity: 1; outline: none; }
.kb-count { font-size: 10px; color: var(--color-text-placeholder); }
.kb-add-btn, .kb-add-btn-first { font-size: 11px; color: var(--color-primary); background: none; border: 1px dashed var(--color-primary); border-radius: 12px; padding: 2px 10px; cursor: pointer; flex-shrink: 0; }
.kb-add-btn-first { border-style: solid; background: var(--color-primary); color: #fff; margin-right: 4px; }
.kb-selector-dropdown { position: absolute; bottom: 100%; left: 0; right: 0; background: #fff; border: 1px solid var(--color-border); border-radius: var(--radius-lg) var(--radius-lg) 0 0; box-shadow: 0 -4px 16px rgba(0,0,0,0.1); z-index: 10; display: flex; flex-direction: column; max-height: 50vh; }
.kb-selector-header { display: flex; justify-content: space-between; align-items: center; padding: var(--space-md) var(--space-lg); border-bottom: 1px solid var(--color-border-light); flex-shrink: 0; }
.kb-header-title { font-size: var(--font-size-sm); font-weight: var(--font-weight-semibold); }
.kb-quality { display: flex; align-items: center; margin-left: 4px; flex-shrink: 0; }
.kb-doc-badge { font-size: 10px; padding: 1px 4px; border-radius: 6px; white-space: nowrap; line-height: 1.4; }
.kb-doc-badge.badge-pass { background: #F0F7E4; color: #5E9A0E; }
.kb-doc-badge.badge-warn { background: #FFF6E0; color: #f57f17; }
.kb-doc-badge.badge-fail { background: #ffebee; color: #c62828; }
.kb-close-btn { background: none; border: none; font-size: 16px; cursor: pointer; color: var(--color-text-secondary); }
.kb-selected-summary { padding: var(--space-sm) var(--space-lg); border-bottom: 1px solid var(--color-border-light); background: var(--color-primary-bg); flex-shrink: 0; }
.kb-selected-label { font-size: 11px; color: var(--color-text-secondary); margin-bottom: 4px; }
.kb-selected-tags { display: flex; flex-wrap: wrap; gap: 4px; }
.kb-list-scroll { overflow-y: auto; flex: 1; }
.kb-group-header { display: flex; align-items: center; gap: 6px; padding: 8px 16px; cursor: pointer; border-bottom: 1px solid var(--color-border-light); user-select: none; }
.book-picker .kb-header-title { flex: 1; font-size: 15px; }
.book-picker .book-mode, .book-picker .book-action { color: var(--color-primary); font-size: 13px; font-weight: 600; }
.book-picker .book-mode { border: 0; background: none; padding: 6px 12px; cursor: pointer; }
.book-picker .kb-selected-summary { max-height: 84px; overflow: auto; }
.book-picker .coach-material-search { margin: 10px 14px; width: calc(100% - 28px); box-sizing: border-box; flex: none; }
.book-picker .kb-list-scroll { flex: 1 1 auto; min-height: 0; overscroll-behavior: contain; padding: 0 8px 8px; }
.book-picker .kb-option { text-align: left; width: 100%; border: 0; border-radius: 10px; background: transparent; gap: 12px; padding: 10px 12px; color: var(--color-text-primary); }
.book-picker .kb-option:hover, .book-picker .kb-option.selected { background: var(--color-primary-bg); }
.book-picker .book-copy { flex: 1; min-width: 0; overflow-wrap: anywhere; display: grid; gap: 4px; }
.book-picker .book-copy strong { font-size: 14px; line-height: 1.5; font-weight: 600; }
.book-picker .book-copy small { color: var(--color-text-secondary); line-height: 1.45; font-size: 13px; }
.book-picker .book-check { border: 1px solid var(--color-border); width: 16px; height: 16px; border-radius: 5px; text-align: center; }
.book-picker .selected .book-check { background: var(--color-primary); color: white; }
.book-picker button:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -2px; }
.kb-group-header:hover { background: var(--color-primary-bg); }
.kb-group-arrow { font-size: 10px; color: var(--color-text-placeholder); width: 12px; flex-shrink: 0; }
.kb-group-name { font-size: var(--font-size-sm); font-weight: var(--font-weight-semibold); flex: 1; }
.kb-group-count { font-size: var(--font-size-xs); color: var(--color-text-secondary); }
.kb-group-items { padding-left: 32px; }
.kb-option { display: flex; align-items: center; gap: 6px; padding: 6px 12px; cursor: pointer; border-bottom: 1px solid var(--color-border-light); }
.kb-option:hover { background: var(--color-primary-bg); }
.kb-option.selected { background: var(--color-primary-bg); }
.kb-option.kb-disabled { opacity: 0.5; cursor: not-allowed; }
.kb-check { font-size: 14px; flex-shrink: 0; }
.kb-option-name { font-size: var(--font-size-sm); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; flex: 1; }
.kb-empty { padding: var(--space-lg); text-align: center; color: var(--color-text-secondary); font-size: var(--font-size-sm); }
.kb-selector-footer { padding: var(--space-sm) var(--space-lg); border-top: 1px solid var(--color-border-light); display: flex; justify-content: flex-end; flex-shrink: 0; }
.kb-save-btn { padding: 8px 24px; background: var(--color-primary); color: #fff; border: none; border-radius: var(--radius-md); font-size: var(--font-size-sm); cursor: pointer; }
.model-selector-row { position: relative; padding: var(--space-xs) var(--space-lg); }
.model-selector { display: inline-flex; align-items: center; gap: 6px; cursor: pointer; padding: 4px 12px; border: 1px solid var(--color-border); border-radius: var(--radius-md); background: var(--color-bg); font: inherit; user-select: none; }
.model-selector:hover:not(:disabled) { border-color: var(--color-primary); }
.model-selector:focus-visible, .model-item:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
.model-selector:disabled { cursor: wait; opacity: .65; }
.model-label { font-size: 12px; color: var(--color-text-secondary); }
.model-name { font-size: 13px; color: var(--color-primary); font-weight: 600; }
.model-arrow { font-size: 10px; color: var(--color-text-placeholder); }
.model-panel { position: absolute; bottom: 100%; left: 16px; width: 280px; background: #fff; border: 1px solid var(--color-border); border-radius: var(--radius-lg); box-shadow: 0 -4px 20px rgba(0,0,0,0.12); z-index: 20; margin-bottom: 8px; }
.model-panel-title { padding: 12px 16px; font-size: 14px; font-weight: 600; border-bottom: 1px solid var(--color-border-light); }
.model-list { max-height: 260px; overflow-y: auto; padding: 4px; }
.model-item { width: 100%; display: flex; align-items: center; justify-content: space-between; padding: 10px 12px; border: 0; border-radius: var(--radius-md); background: #fff; font: inherit; text-align: left; cursor: pointer; }
.model-item:hover:not(:disabled) { background: var(--color-primary-bg); }
.model-item.active { background: var(--color-primary-bg); border: 1px solid var(--color-primary); }
.model-item:disabled { cursor: wait; opacity: .65; }
.model-item-name { font-size: 13px; font-weight: 500; color: var(--color-text-primary); }
.model-item-tag { font-size: 11px; color: var(--color-text-secondary); }
.model-empty { padding: 20px; text-align: center; color: var(--color-text-secondary); font-size: 13px; }
.input-row { display: flex; align-items: flex-start; gap: 10px; padding: 0 clamp(24px, 7vw, 108px) 18px; background: #fff; }
.chat-input-field { min-width: 0; flex: 1; display: grid; }
.chat-input { box-sizing: border-box; width: 100%; min-height: 46px; max-height: 132px; resize: none; overflow-y: auto; padding: 11px 15px 4px; border: 1px solid #d5e8ba; border-radius: 11px; outline: none; color: #294326; font: inherit; font-size: 14px; line-height: 1.45; }
.chat-input:focus { border-color: #8ab653; box-shadow: 0 0 0 3px rgb(138 182 83 / 18%); }
.chat-input-hint { padding: 2px 12px 5px; color: var(--color-text-placeholder); font-size: 10px; text-align: right; pointer-events: none; }
.send-btn { width: 46px; height: 46px; border: none; border-radius: 11px; background: #f78d00; color: #fff; cursor: pointer; display: flex; align-items: center; justify-content: center; flex-shrink: 0; transition: background-color .15s, transform .15s; }
.send-btn:hover { background: #de7c00; transform: translateY(-1px); }
.send-btn:disabled { opacity: 0.4; cursor: not-allowed; }
.msg-debug { font-size: 11px; margin-top: 6px; padding-top: 4px; border-top: 1px dashed #eee; }
.source-section { display: grid; gap: 5px; margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--color-border-light); }
.source-section-title { font-size: 12px; font-weight: 700; color: var(--color-text-secondary); }
.answer-feedback { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
.answer-feedback button { border: 0; border-radius: 999px; background: #f3f7ef; color: var(--color-text-secondary); cursor: pointer; font-size: 12px; padding: 4px 9px; }
.answer-feedback button:hover { background: #e3f0d9; color: var(--color-primary-dark); }
.answer-feedback button:disabled { cursor: default; opacity: .6; }
.answer-feedback-thanks { color: var(--color-text-secondary); font-size: 12px; }
.answer-feedback-error { color: #d14343; font-size: 12px; }
.source-card { width: 100%; display: flex; align-items: center; gap: 8px; padding: 7px 10px; border: 1px solid #FFE1A8; border-radius: 9px; background: #FFF6E0; color: inherit; text-align: left; cursor: pointer; transition: border-color .15s, box-shadow .15s, transform .15s; }
.source-card:hover { border-color: var(--color-primary); box-shadow: 0 4px 12px rgba(253, 180, 65, .12); transform: translateY(-1px); }
.goal-suggestion-section { display: grid; gap: 8px; margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--color-border-light); }
.goal-suggestion-title { font-size: 12px; font-weight: 700; color: var(--color-text-secondary); }
.goal-suggestion-card { width: 100%; display: flex; justify-content: space-between; gap: 10px; padding: 10px 11px; border: 1px solid #B7D9A1; border-radius: 9px; background: #F2F9EA; color: inherit; text-align: left; cursor: pointer; }
.goal-suggestion-card:hover, .goal-suggestion-card:focus-visible { border-color: var(--color-primary); outline: none; box-shadow: 0 0 0 3px rgb(108 177 77 / 20%); }
.goal-suggestion-main { min-width: 0; display: grid; gap: 3px; }
.goal-suggestion-lesson { font-size: 13px; font-weight: 700; }
.goal-suggestion-knowledge { overflow: hidden; color: var(--color-text-secondary); font-size: 12px; text-overflow: ellipsis; white-space: nowrap; }
.goal-suggestion-reason { flex: 0 0 auto; align-self: center; color: var(--color-text-secondary); font-size: 11px; }
.source-label { flex-shrink: 0; color: #9A6200; font-size: 11px; font-weight: 700; line-height: 1.35; }
.source-card-main { min-width: 0; flex: 1; display: flex; align-items: baseline; gap: 7px; }
.source-document { min-width: 0; max-width: 43%; color: var(--color-text-primary); font-size: 12px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.source-location { min-width: 0; flex: 1; overflow: hidden; color: var(--color-text-secondary); font-size: 11px; line-height: 1.35; text-overflow: ellipsis; white-space: nowrap; }
.source-snippet { display: none; }
.source-open { flex-shrink: 0; color: var(--color-primary-dark); font-size: 11px; line-height: 1.35; }
.msg-debug summary { color: #bbb; cursor: pointer; font-size: 11px; user-select: none; }
.msg-debug .debug-body { color: #aaa; font-size: 10px; line-height: 1.6; margin-top: 4px; }
.msg-row-actions { display: flex; gap: 4px; margin-top: 4px; }
.msg-action-btn { background: none; border: none; font-size: 12px; cursor: pointer; padding: 2px 6px; border-radius: 4px; color: var(--color-text-secondary); transition: all 0.15s; }
.msg-action-btn:hover { background: var(--color-secondary-bg); color: var(--color-brand-blue-dark); }
.editing-area { margin: 4px 0; }
.edit-actions { display: flex; gap: 8px; justify-content: flex-end; margin-top: 6px; }
.debug-error { color: #f56c6c; }
.msg-text h1, .msg-text h2, .msg-text h3 { margin: 8px 0 4px; font-weight: 600; color: var(--color-text-primary); }
.msg-text p { margin: 6px 0; line-height: 1.7; }
.msg-text ul, .msg-text ol { padding-left: 20px; margin: 4px 0; }
.msg-text li { margin: 2px 0; line-height: 1.6; }
.msg-text strong { font-weight: 700; color: var(--color-text-primary); }
.msg-text blockquote { border-left: 3px solid var(--color-primary); padding: 4px 12px; margin: 8px 0; background: var(--color-primary-bg); border-radius: 0 4px 4px 0; color: var(--color-text-secondary); }

/* ═══ 向阳学力教辅风格表格（仅 AI 消息区域内） ═══ */
/* 使用 :deep() 穿透 scoped，让 v-html 注入的表格元素也能匹配 */
.msg-text :deep(table) { width: 100%; min-width: 520px; margin: 12px 0; border-collapse: separate; border-spacing: 0; background: #FFF6E0; border: 1px solid #f1dfbd; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 12px rgba(253, 180, 65, 0.08); font-size: 14px; }
.msg-text :deep(thead) { background: #FFE1A8; }
.msg-text :deep(th) { padding: 10px 12px; color: #333; font-weight: 700; text-align: left; border-bottom: 1px solid #FFE1A8; white-space: nowrap; }
.msg-text :deep(td) { padding: 10px 12px; color: #333; line-height: 1.7; vertical-align: top; border-bottom: 1px solid #FFF6E0; word-break: break-word; white-space: normal; }
.msg-text :deep(tbody tr:nth-child(even)) { background: #FFF6E0; }
.msg-text :deep(tbody tr:hover) { background: #fff7e8; }
.msg-text :deep(tbody tr:last-child td) { border-bottom: none; }
.msg-text :deep(td:first-child) { font-weight: 600; }
.msg-text :deep(.math-diagram) { width: min(560px, 100%); margin: 14px 0; padding: 12px; border: 1px solid var(--color-border-light); border-radius: var(--radius-md); background: #fff; }
.msg-text :deep(.math-diagram figcaption) { margin: 0 0 8px; color: var(--color-text-primary); font-size: 13px; font-weight: 700; text-align: center; }
.msg-text :deep(.math-diagram svg) { display: block; width: 100%; height: auto; min-height: 220px; }
.msg-text :deep(.math-grid) { stroke: #EAF4DA; stroke-width: 1; }
.msg-text :deep(.math-axis) { stroke: #6B8460; stroke-width: 1.4; }
.msg-text :deep(.math-shape) { fill: none; stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; }
.msg-text :deep(.math-dashed) { stroke-dasharray: 7 6; }
.msg-text :deep(.math-label) { fill: #2C4420; font-size: 13px; font-weight: 600; paint-order: stroke; stroke: #fff; stroke-width: 4px; stroke-linejoin: round; }
.msg-text :deep(.math-point) { stroke: #fff; stroke-width: 1.5; }
/* 过宽表格在当前消息气泡内横向滚动 */
.msg-text { overflow-x: auto; }

@media (max-width: 768px), (max-width: 900px) and (max-height: 500px) {
  .ai-teacher-page { height: 100%; min-height: 0; overflow: hidden; }
  .ai-teacher-layout { height: 100%; min-height: 0; flex-direction: column; overflow: hidden; }
  .conversation-sidebar { width: 100%; max-height: 160px; flex: 0 0 auto; }
  .conversation-sidebar { border-right: 0; border-bottom: 1px solid #dcebc9; }
  .sidebar-header { grid-template-columns: 1fr auto; align-items: center; padding: 9px 12px; }
  .new-chat-btn { width: auto; padding: 7px 10px; }
  .conversation-list { display: flex; flex: 1 1 auto; gap: 6px; overflow-x: auto; overflow-y: hidden; padding: 7px 8px; }
  .conversation-item { flex: 0 0 min(210px, 72vw); margin: 0; }
  .conv-actions { opacity: 1; }
  .chat-header { align-items: flex-start; min-height: auto; padding: 14px 16px; }
  .task-learning-banner, .learning-round-panel { padding-right: 16px; padding-left: 16px; }
  .chat-main { min-height: 0; overflow: hidden; }
  .messages-area { min-height: 0; padding: 22px 16px 28px; overflow-y: auto; }
  .coach-scope-panel { grid-template-columns: 1fr; align-items: stretch; padding: 12px 16px; }
  .coach-context-entry { margin: 10px 14px 0; }
  .scope-picker-heading { align-items: stretch; flex-direction: column; }
  .scope-card-grid { grid-template-columns: 1fr; }
  .message-row { width: 100%; }
  .input-row { padding: 0 16px 14px; }
  .learning-round-copy { align-items: flex-start; }
  .round-target-select { width: 100%; max-width: none; }
  .round-micro-assessment, .round-teachback { width: 100%; }
  .ai-coach-fill { align-items: stretch; flex-direction: column; }
  .msg-text :deep(table) { min-width: 480px; font-size: 13px; }
  .msg-text :deep(th),
  .msg-text :deep(td) { padding: 8px 10px; }
}

.msg-text code { background: #F3FAE9; padding: 1px 5px; border-radius: 3px; font-size: 12px; font-family: 'Menlo', 'Monaco', monospace; color: #d63384; }
.msg-text pre { background: #F3FAE9; padding: 12px 16px; border-radius: 6px; overflow-x: auto; margin: 8px 0; }
.msg-text pre code { background: none; padding: 0; color: #333; font-size: 13px; }
.msg-text hr { border: none; border-top: 1px solid #DFEECB; margin: 16px 0; }
.msg-text h1 { font-size: 18px; }
.msg-text h2 { font-size: 16px; }
.msg-text h3 { font-size: 15px; }
.msg-text p { margin: 6px 0; line-height: 1.7; }
.msg-text ul, .msg-text ol { padding-left: 20px; margin: 6px 0; }
.msg-text li { margin: 2px 0; }

/* ═══ Phase26-A: 附件样式 ═══ */
/* 发送前附件预览 */
.pending-attachments { display: flex; gap: 8px; padding: 8px 16px; border-bottom: 1px solid var(--color-border-light); overflow-x: auto; background: #F3FAE9; flex-shrink: 0; }
.pending-att-item { position: relative; flex-shrink: 0; border-radius: 8px; overflow: hidden; border: 1px solid var(--color-border); background: #fff; }
.pending-att-img-wrap { width: 72px; height: 72px; display: flex; align-items: center; justify-content: center; overflow: hidden; }
.pending-att-img { width: 100%; height: 100%; object-fit: cover; cursor: pointer; }
.pending-att-file { display: flex; align-items: center; gap: 6px; padding: 8px 12px; min-width: 140px; }
.pending-att-icon { font-size: 20px; }
.pending-att-info { min-width: 0; flex: 1; }
.pending-att-name { font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: var(--color-text-primary); }
.pending-att-size { font-size: 10px; color: var(--color-text-placeholder); }
.pending-att-remove { position: absolute; top: 2px; right: 2px; width: 18px; height: 18px; border: none; background: rgba(0,0,0,0.5); color: #fff; border-radius: 50%; font-size: 10px; cursor: pointer; display: flex; align-items: center; justify-content: center; }
.pending-att-remove:hover { background: rgba(0,0,0,0.7); }

/* 上传按钮 */
.upload-btn { width: 44px; height: 44px; border: 1px solid var(--color-border); border-radius: 50%; background: var(--color-bg); cursor: pointer; display: flex; align-items: center; justify-content: center; flex-shrink: 0; color: var(--color-text-secondary); transition: all 0.2s; }
.upload-btn:hover { border-color: var(--color-primary); color: var(--color-primary); background: var(--color-primary-bg); }
.upload-spinner { display: inline-block; width: 16px; height: 16px; border: 2px solid var(--color-border); border-top-color: var(--color-primary); border-radius: 50%; animation: uploadSpin 0.6s linear infinite; }
@keyframes uploadSpin { to { transform: rotate(360deg); } }

/* 消息附件 */
.msg-attachments { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; padding-top: 8px; border-top: 1px solid rgba(255,255,255,0.15); }
.message-row.user .msg-attachments { border-top-color: rgba(255,255,255,0.2); }
.message-row.assistant .msg-attachments { border-top-color: var(--color-border-light); }
.msg-att-item { flex-shrink: 0; border-radius: 6px; overflow: hidden; }
.msg-att-img-wrap { width: 120px; height: 120px; display: flex; align-items: center; justify-content: center; overflow: hidden; cursor: pointer; border-radius: 6px; border: 1px solid var(--color-border-light); }
.msg-att-img { width: 100%; height: 100%; object-fit: cover; transition: transform 0.2s; }
.msg-att-img:hover { transform: scale(1.05); }
.msg-att-file { display: flex; align-items: center; gap: 8px; padding: 8px 12px; border: 1px solid var(--color-border-light); border-radius: 6px; min-width: 160px; background: var(--color-bg); }
.message-row.user .msg-att-file { background: rgba(255,255,255,0.1); border-color: rgba(255,255,255,0.2); }
.msg-att-icon { font-size: 22px; }
.msg-att-info { min-width: 0; flex: 1; }
.msg-att-name { font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: var(--color-text-primary); }
.message-row.user .msg-att-name { color: #fff; }
.msg-att-size { font-size: 10px; color: var(--color-text-placeholder); }
.message-row.user .msg-att-size { color: rgba(255,255,255,0.6); }
.msg-att-download { text-decoration: none; font-size: 16px; flex-shrink: 0; opacity: 0.7; }
.msg-att-download:hover { opacity: 1; }

/* 图片预览灯箱 */
.image-lightbox { position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.85); z-index: 9999; display: flex; align-items: center; justify-content: center; cursor: pointer; }
.lightbox-img { max-width: 90vw; max-height: 90vh; object-fit: contain; border-radius: 8px; cursor: default; }
.lightbox-close { position: absolute; top: 20px; right: 20px; width: 40px; height: 40px; border: none; background: rgba(255,255,255,0.2); color: #fff; border-radius: 50%; font-size: 20px; cursor: pointer; display: flex; align-items: center; justify-content: center; }
.lightbox-close:hover { background: rgba(255,255,255,0.4); }

/* Phase26-A: 文件内容预览弹窗 */
.preview-dialog-overlay { position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.5); z-index: 9998; display: flex; align-items: center; justify-content: center; }
.preview-dialog { background: #fff; border-radius: 12px; width: 700px; max-width: 90vw; max-height: 80vh; display: flex; flex-direction: column; box-shadow: 0 8px 32px rgba(0,0,0,0.2); }
.preview-dialog-header { display: flex; align-items: center; justify-content: space-between; padding: 16px 20px; border-bottom: 1px solid var(--color-border-light); flex-shrink: 0; }
.preview-dialog-title { font-size: 14px; font-weight: 600; color: var(--color-text-primary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 600px; }
.preview-dialog-close { width: 28px; height: 28px; border: none; background: var(--color-bg); border-radius: 50%; font-size: 14px; cursor: pointer; display: flex; align-items: center; justify-content: center; flex-shrink: 0; color: var(--color-text-secondary); }
.preview-dialog-close:hover { background: var(--color-border-light); }
.preview-dialog-body { flex: 1; overflow-y: auto; padding: 20px; }
.preview-loading { text-align: center; color: var(--color-text-secondary); padding: 40px; font-size: 14px; }
.preview-text { font-size: 13px; line-height: 1.8; color: var(--color-text-primary); white-space: pre-wrap; word-break: break-word; margin: 0; font-family: 'PingFang SC', 'Microsoft YaHei', monospace; }

.coach-source-page-body { max-height: 65vh; overflow: auto; }
.coach-source-page-image { display: block; width: 100%; height: auto; }

/* ─── 侧边栏底部：清空所有对话 ─── */
.sidebar-footer { padding: 8px 12px; border-top: 1px solid var(--color-border-light); flex-shrink: 0; }
.clear-all-btn { width: 100%; padding: 8px; border: 1px solid #f56c6c; background: #fff; color: #f56c6c; border-radius: var(--radius-md); font-size: 12px; cursor: pointer; transition: all 0.2s; }
.clear-all-btn:hover:not(:disabled) { background: #fef0f0; }
.clear-all-btn:disabled { border-color: var(--color-border); color: var(--color-text-placeholder); cursor: not-allowed; }

/* 青苗绿野学习工作台：深绿为操作与资料，浅绿为学习状态，暖黄为提醒。 */
.ai-teacher-page {
  --meadow-green: #7CB518;
  --meadow-green-deep: #5E9A0E;
  --meadow-green-ink: #3F6212;
  --meadow-blue: #5d8063;
  --meadow-blue-deep: #2f653b;
  --meadow-sun: #FF9500;
  --meadow-sun-deep: #FF7A00;
  --meadow-sun-hover: #E86E00;
  --meadow-bg: #F3FAE9;
  --meadow-panel: #FFFFFF;
  --meadow-line: #DFEECB;
  --meadow-green-soft: #F0F7E4;
  --meadow-green-wash: #F7FBEF;
  --meadow-green-line: #C6E39A;
  --meadow-green-muted-line: #BBD89A;
  --meadow-top: #F8FCF3;
  --meadow-avatar: #EAF4DA;
  --coach-accent: var(--meadow-green-deep);
  --coach-accent-strong: var(--meadow-green-ink);
  --coach-accent-soft: var(--meadow-green-soft);
  --coach-border: var(--meadow-line);
  --coach-text: #2C4420;
  --coach-muted: #6B8460;
  color: var(--coach-text);
  background: var(--meadow-bg);
}

.ai-teacher-layout { background: var(--meadow-bg); }

.conversation-sidebar {
  width: 272px;
  border-color: var(--coach-border);
  background: var(--meadow-panel);
}

.sidebar-header {
  display: block;
  padding: 12px;
  border-color: var(--coach-border);
}

.new-chat-btn {
  padding: 9px 12px;
  border-color: var(--meadow-line);
  border-radius: 9px;
  background: var(--meadow-panel);
  color: var(--coach-text);
  font-weight: 650;
}

.new-chat-btn:hover {
  border-color: var(--meadow-green);
  background: var(--coach-accent-soft);
}

.conversation-list { padding: 8px; }
.conversation-list.is-empty { display: flex; }
.conversation-list.is-empty .no-conv { display: flex; flex: 1; align-items: center; justify-content: center; padding: 24px 16px; text-align: center; }
.conversation-item { border-radius: 8px; }
.conversation-item:hover { background: var(--meadow-green-wash); }
.conversation-item.active { border-color: var(--color-control-border); background: var(--meadow-green-soft); box-shadow: none; }
.conv-title { color: var(--coach-text); font-weight: 650; }
.conv-time, .no-conv { color: var(--coach-muted); }

.mobile-new-chat-btn { display: none; }
.sidebar-footer-new-chat {
  flex-shrink: 0;
  width: calc(100% - 24px);
  min-height: 44px;
  margin: 0 12px 12px;
  background: var(--coach-accent-soft);
  border-color: var(--meadow-green-line);
}

.chat-header {
  min-height: 58px;
  padding: 9px clamp(24px, 4vw, 64px);
  border-color: var(--coach-border);
}

.chat-header-icon {
  width: 34px;
  height: 34px;
  border-radius: 9px;
  background: var(--meadow-avatar);
  font-size: 18px;
}

.chat-header-title { color: var(--coach-text); font-size: 15px; }
.chat-header-sub { display: none; }
.chat-header-sub.current-textbook {
  display: block;
  max-width: min(48vw, 30rem);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  border: 0;
  background: transparent;
  padding: 0;
  text-align: left;
  cursor: pointer;
}
.messages-area {
  padding: 32px clamp(24px, 4vw, 72px) 36px;
  gap: 20px;
  background: var(--meadow-bg);
}

.message-row { width: min(920px, 100%); }
.msg-avatar { background: var(--meadow-avatar); border-radius: 9px; }
.message-row.assistant .msg-bubble {
  border: 1px solid var(--meadow-line);
  background: var(--meadow-panel);
  box-shadow: none;
  padding: 12px 14px;
}

.message-row.user .msg-bubble {
  background: var(--coach-accent-strong);
  box-shadow: 0 8px 18px rgb(63 98 18 / 16%);
}

.msg-name { color: var(--coach-muted); }
.welcome-message { border-color: var(--meadow-line); background: var(--meadow-panel); box-shadow: none; }

.coach-context-entry {
  margin: 12px clamp(24px, 4vw, 64px) 0;
  border-color: var(--meadow-line);
  background: var(--meadow-top);
  color: var(--coach-muted);
}
.coach-context-entry strong { color: var(--meadow-green-ink); }
.coach-surface-tabs {
  border-color: var(--meadow-line);
  background: var(--meadow-panel);
}
.coach-surface-tabs button { border-color: var(--meadow-line); color: var(--coach-muted); }
.coach-surface-tabs button.active { border-color: var(--meadow-green); background: var(--meadow-green-soft); color: var(--meadow-green-ink); }
.assessment-unavailable { border-color: var(--meadow-line); background: var(--meadow-top); }
.assessment-unavailable h2 { color: var(--meadow-green-ink); }
.send-btn { background: var(--meadow-sun-deep); }
.send-btn:hover { background: var(--meadow-sun-hover); }

.learning-round-panel { border-color: var(--meadow-green-line); background: var(--meadow-green-soft); }
.round-button.primary { border-color: var(--meadow-sun-deep); background: var(--meadow-sun-deep); }
.round-button.secondary, .round-link-button { border-color: var(--meadow-green-muted-line); color: var(--meadow-green-ink); }

.input-area {
  padding: 10px 0 12px;
  border-color: var(--coach-border);
  box-shadow: 0 -8px 20px rgb(32 41 32 / 3%);
  background: var(--meadow-top);
}

.composer-shell {
  position: relative;
  width: min(920px, calc(100% - 48px));
  box-sizing: border-box;
  margin-inline: auto;
  overflow: visible;
  border: 1px solid var(--meadow-line);
  border-radius: 16px;
  background: #fff;
  box-shadow: 0 8px 24px rgb(63 98 18 / 9%);
  transition: border-color .15s, box-shadow .15s;
}

.composer-shell:focus-within {
  border-color: var(--meadow-green);
  box-shadow: 0 8px 28px rgb(94 154 14 / 14%), 0 0 0 3px rgb(124 181 24 / 14%);
}

.composer-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 42px;
  padding: 6px 9px;
  border-bottom: 1px solid var(--coach-border);
  border-radius: 15px 15px 0 0;
  background: var(--meadow-green-wash);
}

.selected-kb-bar,
.kb-bar-empty {
  min-width: 0;
  flex: 1 1 auto;
  padding: 0;
  border: 0;
  background: transparent;
}

.pending-attachments {
  width: auto;
  margin: 0;
  padding: 10px;
  border: 0;
  border-bottom: 1px solid var(--coach-border);
  border-radius: 15px 15px 0 0;
  background: var(--meadow-green-wash);
}

.kb-tag,
.model-selector {
  border-color: var(--meadow-line);
  background: var(--meadow-panel);
}

.kb-add-btn,
.kb-add-btn-first {
  border-color: var(--coach-accent);
  color: var(--coach-accent);
}

.kb-add-btn-first,
.kb-save-btn {
  background: var(--meadow-green-deep);
  color: #fff;
}

.model-name { color: var(--meadow-green-deep); }
.model-selector-row { position: relative; flex: 0 0 auto; padding: 0; }
.model-selector { min-height: 32px; padding: 4px 9px; border-radius: 8px; }
.model-panel { right: 0; left: auto; }
.kb-selector-dropdown { bottom: calc(100% + 8px); border-radius: 12px; box-shadow: 0 14px 36px rgb(32 41 32 / 16%); }
.input-row { width: auto; margin: 0; padding: 10px; gap: 8px; background: transparent; }
.chat-input-field { overflow: hidden; border: 1px solid var(--meadow-green-line); border-radius: 11px; background: var(--meadow-panel); transition: border-color .15s, box-shadow .15s; }
.chat-input-field:focus-within { border-color: var(--meadow-green); box-shadow: 0 0 0 3px rgb(124 181 24 / 14%); }
.chat-input { border: 0; border-radius: 0; color: var(--coach-text); box-shadow: none; }
.chat-input:focus { border-color: transparent; box-shadow: none; }
.upload-btn { width: 44px; height: 44px; border-color: var(--meadow-green-line); border-radius: 10px; background: var(--meadow-green-soft); color: var(--meadow-green-deep); }
.send-btn { width: 44px; height: 44px; border-radius: 10px; }

.source-card,
.msg-text :deep(table),
.msg-text :deep(tbody tr:nth-child(even)) {
  border-color: var(--coach-border);
  background: var(--meadow-green-wash);
  box-shadow: none;
}

.source-card:hover { border-color: #8BC7EC; box-shadow: none; }
.source-label,
.source-open { color: var(--meadow-blue-deep); }
.msg-text :deep(thead) { background: #EAF6FC; }
.msg-text :deep(th), .msg-text :deep(td) { border-color: var(--coach-border); }

.source-section { margin-top: 16px; padding-top: 12px; }
.source-card { padding: 8px 10px; }
.source-document { max-width: 46%; }

.mobile-history-toggle,
.mobile-history-backdrop { display: none; }

@media (max-width: 768px), (max-width: 900px) and (max-height: 500px) {
  .ai-teacher-layout { position: relative; }
  .conversation-sidebar {
    width: 100%;
    height: 54px;
    max-height: 54px;
    background: var(--meadow-panel);
  }
  .sidebar-header {
    display: grid;
    grid-template-columns: 1fr auto;
    align-items: center;
    padding: 8px 12px;
  }
  .mobile-history-toggle {
    display: inline-flex;
    align-items: center;
    width: fit-content;
    min-height: 34px;
    padding: 0 10px;
    border: 1px solid var(--meadow-line);
    border-radius: 8px;
    background: #fff;
    color: var(--coach-text);
    font: inherit;
    font-size: 13px;
    font-weight: 650;
    cursor: pointer;
  }
  .conversation-sidebar .mobile-new-chat-btn { display: inline-flex; width: auto; }
  .sidebar-footer-new-chat { display: none; }
  .conversation-sidebar .conversation-list,
  .conversation-sidebar .sidebar-footer { display: none; }
  .conversation-sidebar.mobile-open {
    position: absolute;
    z-index: 20;
    inset: 0 0 auto;
    height: min(62dvh, 520px);
    max-height: none;
    box-shadow: 0 12px 28px rgb(32 41 32 / 18%);
  }
  .conversation-sidebar.mobile-open .conversation-list {
    display: block;
    flex: 1 1 auto;
    overflow-y: auto;
    padding: 8px;
  }
  .conversation-sidebar.mobile-open .conversation-item { margin-bottom: 4px; }
  .conversation-sidebar.mobile-open .sidebar-footer { display: block; }
  .mobile-history-backdrop {
    display: block;
    position: absolute;
    z-index: 10;
    inset: 54px 0 0;
    border: 0;
    background: rgb(32 41 32 / 20%);
  }
  .chat-header { align-items: center; padding: 10px 14px; }
  .messages-area { padding: 20px 14px 28px; }
  .input-area { padding: 8px 0 10px; }
  .composer-shell { width: calc(100% - 28px); border-radius: 14px; }
  .composer-toolbar { align-items: flex-start; flex-wrap: wrap; padding: 7px 8px; border-radius: 13px 13px 0 0; }
  .selected-kb-bar, .kb-bar-empty { flex-basis: calc(100% - 150px); }
  .model-selector { max-width: 100%; }
  .model-label { display: none; }
  .model-panel { right: 0; width: min(280px, calc(100vw - 44px)); }
  .input-row { padding: 8px; gap: 6px; }
  .upload-btn, .send-btn { width: 44px; height: 44px; }
  .chat-input { min-height: 44px; padding: 10px 11px 3px; }
  .chat-input-hint { padding-right: 10px; }
}

.conv-select { display: flex; align-items: center; gap: 9px; width: 100%; min-width: 0; min-height: 44px; padding: 0; border: 0; background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.conv-select .conv-info { display: block; }
.conv-select .conv-title, .conv-select .conv-time { display: block; }
.conversation-item:focus-within .conv-actions { opacity: 1; }
.conv-btn { min-width: 32px; min-height: 32px; }
.conv-time, .no-conv, .coach-scope-copy span, .coach-scope-step-label, .coach-scope-empty { color: var(--color-text-secondary); font-size: 13px; line-height: 1.6; }
.conv-title { font-size: 14px; line-height: 1.5; }
.coach-scope-copy strong { font-size: 16px; }
.coach-scope-card { min-height: 44px; font-size: 14px; line-height: 1.6; overflow-wrap: anywhere; }
.coach-scope-empty button { min-height: 44px; font-size: 14px; }
.welcome-message p { color: var(--color-text-secondary); font-size: 14px; line-height: 1.7; }
.coach-scope-panel { max-height: min(38dvh, 360px); overflow-y: auto; flex-shrink: 1; }
.coach-material-search { width: min(100%, 360px); min-height: 44px; padding: 9px 12px; border: 1px solid var(--color-control-border); border-radius: 9px; background: #fff; color: var(--color-text-primary); font: inherit; font-size: 14px; }
.coach-material-search::placeholder { color: var(--color-text-placeholder); }
.coach-scope-card { min-height: 44px; }
.coach-return { display: none; }
.coach-material-search:focus-visible, .coach-scope-card:focus-visible, .conv-select:focus-visible, .conv-btn:focus-visible, .mobile-history-toggle:focus-visible, .coach-return:focus-visible { outline: 3px solid var(--color-focus-ring); outline-offset: 2px; }
.send-btn { color: var(--color-text-on-bright); }
.model-name { color: var(--color-brand-ink); }
.chat-input::placeholder { color: var(--color-text-placeholder); }

/* 对话是孩子持续阅读的主界面：正文、重点和题目按明确层级展开。 */
.messages-area { gap: 1.75rem; }
.message-row { gap: .875rem; }
.msg-bubble,
.message-row.assistant .msg-bubble { padding: 1.125rem 1.25rem; }
.msg-name { margin-bottom: .5rem; font-size: .75rem; }
.msg-text { max-width: 68ch; overflow-x: auto; font-size: 1.0625rem; line-height: 1.8; font-kerning: normal; }
.message-row.user .msg-text { font-size: 1rem; line-height: 1.7; }
.msg-text :deep(h1),
.msg-text :deep(h2),
.msg-text :deep(h3) { color: var(--coach-text); font-weight: 750; text-wrap: balance; }
.msg-text :deep(h1) { margin: 1.5rem 0 .75rem; font-size: 1.5rem; line-height: 1.28; }
.msg-text :deep(h2) { margin: 1.25rem 0 .625rem; font-size: 1.25rem; line-height: 1.35; }
.msg-text :deep(h3) { margin: 1rem 0 .5rem; font-size: 1.125rem; line-height: 1.45; }
.msg-text :deep(p) { margin: 0 0 .875rem; line-height: 1.8; }
.msg-text :deep(p:last-child) { margin-bottom: 0; }
.msg-text :deep(ul),
.msg-text :deep(ol) { margin: .875rem 0; padding-left: 1.5rem; }
.msg-text :deep(li) { margin: .45rem 0; line-height: 1.72; }
.msg-text :deep(strong) { color: var(--coach-text); font-weight: 750; letter-spacing: .01em; }
.ai-coach-question-card { gap: .875rem; margin-top: 1.125rem; padding: 1.125rem; font-size: 1rem; line-height: 1.65; }
.ai-coach-question-card > strong { font-size: 1.125rem; font-weight: 750; line-height: 1.6; }
.ai-coach-options { gap: .625rem; }
.ai-coach-options button,
.ai-coach-fill input { min-height: 2.875rem; padding: .75rem .875rem; font-size: 1rem; line-height: 1.55; }
.ai-coach-submit { min-height: 2.75rem; padding: .625rem 1rem; font-size: 1rem; }
.chat-input { font-size: 1rem; line-height: 1.55; }
.selected-kb-bar { gap: .5rem; }
.kb-bar-label { color: var(--coach-muted); font-size: .8125rem; font-weight: 700; white-space: nowrap; }
.kb-add-btn-first { min-height: 2rem; padding: .25rem .625rem; font-size: .8125rem; }
.kb-tag { max-width: min(44vw, 28rem); min-height: 2rem; padding-left: .625rem; font-size: .8125rem; }
.upload-btn { display: inline-flex; align-items: center; justify-content: center; gap: .375rem; width: auto; min-width: 6rem; padding: 0 .75rem; font-size: .875rem; font-weight: 700; white-space: nowrap; }
.upload-btn-label { line-height: 1; }
.chat-input-hint { color: var(--color-text-secondary); font-size: .8125rem; }
.send-btn:disabled { opacity: 1; background: #f4d3a3; color: #8a560f; cursor: not-allowed; }
@media (max-width: 768px) {
  .messages-area { gap: 1.25rem; padding-top: 1.375rem; }
  .message-row { gap: .625rem; }
  .msg-bubble,
  .message-row.assistant .msg-bubble { padding: 1rem; }
  .msg-text { font-size: 1rem; line-height: 1.78; }
  .msg-text :deep(h1) { font-size: 1.375rem; }
  .msg-text :deep(h2) { font-size: 1.1875rem; }
  .msg-text :deep(h3) { font-size: 1.0625rem; }
  .ai-coach-question-card { padding: 1rem; }
  .kb-tag { max-width: min(50vw, 13rem); }
  .upload-btn { min-width: 5.25rem; padding: 0 .625rem; }
  .coach-return { display: inline-flex; align-items: center; min-height: 44px; color: var(--color-text-primary); text-decoration: none; font-size: 13px; white-space: nowrap; }
  .sidebar-header { grid-template-columns: minmax(0, 1fr) auto auto; padding: 5px 12px; gap: 8px; }
  .mobile-history-toggle, .conversation-sidebar .new-chat-btn { min-height: 44px; }
  .conv-actions { opacity: 1; }
  .conv-btn { min-width: 44px; min-height: 44px; }
  .coach-scope-panel { max-height: 30dvh; min-height: 80px; }
  .coach-scope-card { width: 100%; max-width: none; }
  .welcome-message { padding: 16px; }
  .welcome-icon { display: none; }
  .input-area { padding-bottom: max(10px, env(safe-area-inset-bottom)); }
}
.generate-image-btn {
  border: 1px solid var(--color-border-light);
  border-radius: 7px;
  min-height: 36px;
  padding: 6px 10px;
  color: var(--color-text-regular);
  background: transparent;
  cursor: pointer;
}
.generate-image-btn:disabled { opacity: .5; cursor: not-allowed; }
</style>
<style scoped>
.conversation-list { display:flex; flex-direction:column; overflow:hidden; padding:8px; gap:8px; }
.conversation-list.is-empty { display:block !important; }
.project-section { flex:0 1 auto; max-height:50%; overflow-y:auto; }
.ordinary-history { flex:1; min-height:80px; overflow-y:auto; padding-top:12px; }
.project-list-heading { display:flex; align-items:center; justify-content:space-between; height:36px; padding:0 var(--space-sm); margin:var(--space-xs) 0; font-size:var(--font-size-xs); font-weight:500; color:var(--color-text-secondary); }
.project-empty { padding:0 8px; color:var(--color-text-secondary); font-size:12px; line-height:1.6; }
.project-row { display:flex; align-items:center; min-height:40px; padding:0 6px; border-radius:8px; }
.learning-project-item .project-row button { width:auto; margin:0; padding:8px 4px; background:transparent; border:0; color:inherit; }
.learning-project-item .project-row .project-title { display:flex; align-items:center; gap:var(--space-sm); flex:1; min-width:0; text-align:left; font-size:var(--font-size-md); font-weight:500; color:var(--color-text-primary); }
.project-title span { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.folder-icon { width:16px; height:16px; flex:none; color:var(--color-text-secondary); }
.learning-project-item .project-row .project-expand { display:grid; place-items:center; width:32px; height:36px; flex:none; border-radius:var(--radius-sm); }
.project-expand svg { width:12px; height:12px; transition:transform var(--transition-fast); }
.project-expand[aria-expanded=true] svg { transform:rotate(90deg); }
.project-children { margin:0 0 8px 24px; padding-left:0; border:0; }
.project-session-row { display:flex; align-items:center; min-width:0; }
.project-session-row .project-conversation { flex:1; min-width:0; }
.learning-project-item .project-conversation { display:flex; align-items:center; gap:8px; justify-content:space-between; width:100%; min-height:36px; margin:0; padding:6px 10px; border:0; border-radius:6px; background:transparent; font-size:13px; font-weight:400; color:#45513f; }
.project-conversation span { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.ordinary-history .conversation-item { height:40px; min-height:40px; padding:0 6px; margin:0; border:0; border-radius:7px; }
.ordinary-history .conv-main { padding:0 4px; }
.ordinary-history .conv-select { height:40px; min-height:40px; }
.ordinary-history .conv-info { display:flex; flex-direction:row; align-items:center; gap:8px; }
.ordinary-history .conv-title { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.ordinary-history .conv-title { font-size:var(--font-size-md); font-weight:400; color:var(--color-text-primary); }
.ordinary-history .conv-time { display:none; font-size:10px; white-space:nowrap; color:#63705d; }
.ordinary-history .conversation-item:hover .conv-time, .ordinary-history .conversation-item:focus-within .conv-time { display:block; }
.row-menu { opacity:0; transition:opacity var(--transition-fast); }
.row-menu.menu-open { opacity:1; }
.project-row:hover .row-menu, .project-row:focus-within .row-menu, .project-session-row:hover .row-menu, .project-session-row:focus-within .row-menu, .conversation-item:hover .row-menu, .conversation-item:focus-within .row-menu { opacity:1; }
.project-row:hover, .project-session-row:hover, .ordinary-history .conversation-item:hover { background:var(--color-secondary-bg); }
.project-row.active, .ordinary-history .conversation-item.active, .learning-project-item .project-conversation.active { background:var(--color-bg-secondary); color:var(--color-text-primary); }
.project-session-row { border-radius:var(--radius-sm); }
.project-title:focus-visible, .project-expand:focus-visible, .project-conversation:focus-visible, .project-list-heading > button:focus-visible { outline:2px solid var(--color-focus-ring); outline-offset:-2px; }
.project-row button:disabled, .project-conversation:disabled { opacity:.5; cursor:default; }
.conversation-sidebar { background:#fafbf8; }
.conversation-sidebar .sidebar-header { border:0; padding:12px 12px 8px; }
.conversation-sidebar .new-chat-btn { text-align:left; padding:10px 12px; border:0; border-radius:8px; background:#e8efdf; font-size:14px; font-weight:500; }
.project-list-heading > button { display:grid; place-items:center; width:32px; height:32px; padding:var(--space-sm); border-radius:var(--radius-sm); }
.project-list-heading > button svg { width:16px; height:16px; }
.project-list-heading > button:hover, .learning-project-item .project-row .project-expand:hover { background:var(--color-bg-secondary); }
.ordinary-history .conv-icon { display:none; }
.input-area { border-top:0; background:transparent; box-shadow:none; }
.composer-shell { border:1px solid var(--color-border); box-shadow:none; border-radius:16px; }
.composer-shell:focus-within { border-color:var(--color-control-border); box-shadow:none; }
.input-area > :deep(.conversation-help) { width:min(920px, calc(100% - 48px)); margin:0 auto 6px; }
.input-area > :deep(.conversation-help .prompts) { padding:0 4px; gap:4px; }
.input-area > :deep(.conversation-help .prompt-label) { display:none; }
.input-area > :deep(.conversation-help .draft-hint) { flex-basis:100%; color:var(--workspace-muted); }
.input-area > :deep(.conversation-help .prompts button) { min-height:32px; padding:4px 10px; border:0; border-radius:var(--radius-sm); background:transparent; font-size:13px; font-weight:400; color:var(--color-text-secondary); }
.input-area > :deep(.conversation-help .prompts button:hover:not(:disabled)) { background:var(--color-bg-secondary); }
.composer-shell .composer-toolbar { display:flex; align-items:center; flex-wrap:nowrap; gap:4px; padding:0 10px 8px; background:transparent; border:0; }
.composer-toolbar .upload-btn, .material-tool, .pdf-tool, .composer-toolbar .model-selector { display:inline-flex; align-items:center; justify-content:center; gap:6px; min-height:36px; height:36px; min-width:0; padding:0 8px; border:0; border-radius:var(--radius-sm); background:transparent; color:var(--color-text-secondary); font-size:13px; font-weight:400; }
.composer-toolbar .upload-btn { width:36px; flex:none; }
.composer-toolbar .upload-btn svg { width:20px; height:20px; }
.material-tool svg, .pdf-tool svg { width:16px; height:16px; }
.material-tool, .pdf-tool { flex:none; white-space:nowrap; }
.composer-toolbar .upload-btn:hover, .material-tool:hover, .pdf-tool:hover, .composer-toolbar .model-selector:hover { background:var(--color-secondary-bg); }
.composer-toolbar .send-btn { margin-left:auto; width:32px; height:32px; border-radius:50%; background:var(--color-text-primary); color:var(--color-text-inverse); }
.composer-toolbar .send-btn:disabled { background:var(--color-secondary-bg); color:var(--color-text-secondary); }
.composer-toolbar .send-btn svg { width:18px; height:18px; }
.composer-toolbar .model-selector-row { margin:0; padding:0; min-width:0; }
.composer-toolbar .model-label { display:none; }
.composer-toolbar .model-name { max-width:160px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.composer-shell .input-row { padding:8px 6px 0; align-items:flex-end; gap:8px; }
.composer-shell .chat-input-field, .composer-shell .chat-input-field:focus-within { border:0; background:transparent; box-shadow:none; }
.composer-shell .chat-input { min-height:48px; padding:8px 10px; font-size:15px; background:transparent; }
.welcome-message { max-width:480px; padding:24px; }
.welcome-icon { font-size:36px; }
.conversation-list.is-empty .no-conv { display:block; }
@media(max-width:768px) {
  .learning-project-item .project-row .project-expand, .project-list-heading > button { width:44px; height:44px; }
  .project-list-heading { height:44px; font-size:var(--font-size-md); }
  .learning-project-item .project-conversation { font-size:var(--font-size-md); }
  .row-menu { opacity:1; }
  .ordinary-history .conversation-item, .ordinary-history .conv-select { height:44px; min-height:44px; }
  .project-row, .learning-project-item .project-conversation { min-height:44px; }
  .sidebar-header { grid-template-columns:1fr auto; }
  .sidebar-header .new-chat-btn { grid-column:1 / -1; }
  .conversation-sidebar:not(.mobile-open) .conversation-list { display:none; }
  .conversation-sidebar.mobile-open .conversation-list { display:flex; overflow:hidden; }
  .conversation-sidebar:not(.mobile-open) .conversation-list.is-empty { display:none !important; }
  .input-area > :deep(.conversation-help) { width:calc(100% - 28px); }
  .input-area > :deep(.conversation-help .prompts button) { min-height:44px; }
  .composer-shell .composer-toolbar { gap:2px; padding:0 6px 6px; }
  .composer-shell .composer-toolbar.has-image-generation { flex-wrap:wrap; }
  .composer-toolbar .generate-image-btn { min-height:44px; }
  .composer-toolbar .upload-btn, .material-tool, .composer-toolbar .model-selector { padding:0 6px; font-size:13px; min-height:44px; height:44px; }
  .composer-toolbar .upload-btn { width:44px; }
  .composer-toolbar .send-btn { width:44px; height:44px; }
  .composer-toolbar .model-name { max-width:90px; }
  .composer-shell .input-row { padding:6px 4px 0; }
}
@media(prefers-reduced-motion:reduce) {
  .project-expand svg, .row-menu { transition:none; }
}
.teacher-picker { border-radius:var(--radius-lg); padding:20px; }
.teacher-picker-heading { display:flex; align-items:center; justify-content:space-between; gap:var(--space-md); }
.teacher-picker-heading h2 { margin:0; font-size:var(--font-size-xl); font-weight:600; color:#28353d; }
.teacher-picker-close { display:grid; place-items:center; width:36px; height:36px; padding:0; border:0; border-radius:var(--radius-sm); color:#63717b; background:transparent; cursor:pointer; }
.teacher-picker-close svg { width:18px; height:18px; }
.teacher-picker-close:hover:not(:disabled) { background:var(--color-primary-bg); }
.teacher-picker-close:focus-visible { outline:2px solid var(--color-primary); }
.teacher-picker-description { margin:4px 0 0; font-size:var(--font-size-sm); line-height:1.6; color:#63717b; }
.teacher-picker .model-panel { position:static; width:100%; margin:0; border:0; border-radius:0; box-shadow:none; background:transparent; display:flex; flex-direction:column; gap:4px; max-height:55dvh; overflow-y:auto; }
.teacher-picker .model-item { min-height:68px; padding:12px 14px; border:0; border-radius:var(--radius-md); gap:var(--space-md); background:transparent; }
.teacher-picker .model-item:hover:not(:disabled) { background:var(--color-primary-bg); }
.teacher-picker .model-item.active { background:#f3f6f8; border:0; }
.teacher-picker .model-item-copy { display:flex; flex-direction:column; gap:4px; min-width:0; }
.teacher-picker .model-item-name { font-size:var(--font-size-lg); font-weight:500; overflow-wrap:anywhere; }
.teacher-picker .model-item-tag { font-size:var(--font-size-sm); line-height:1.5; color:#63717b; overflow-wrap:anywhere; }
.teacher-picker .model-selected-check { width:20px; height:20px; flex:none; color:var(--color-primary-dark); }
.teacher-picker .model-item:focus-visible { outline:2px solid var(--color-primary); outline-offset:-2px; }
.teacher-picker-status { margin:8px 0 0; font-size:var(--font-size-sm); color:#63717b; }
.instruction-settings-button { display:inline-flex; align-items:center; gap:5px; min-height:32px; padding:4px 9px; border:1px solid transparent; border-radius:8px; background:transparent; color:#63717b; font:inherit; font-size:13px; cursor:pointer; white-space:nowrap; }
.instruction-settings-button svg { width:16px; height:16px; }
.instruction-settings-button:hover:not(:disabled), .instruction-settings-button.active { background:var(--color-primary-bg); color:var(--color-primary-dark); }
.instruction-settings-button.active { border-color:#e1e7eb; }
.instruction-settings-button:focus-visible { outline:2px solid var(--color-primary); outline-offset:2px; }
.instruction-settings-button:disabled { cursor:not-allowed; opacity:.55; }
.instruction-editor-label { display:block; margin:4px 0 8px; color:#28353d; font-size:var(--font-size-sm); font-weight:600; }
.instruction-editor { display:block; box-sizing:border-box; width:100%; min-height:180px; resize:vertical; padding:12px; border:1px solid #e1e7eb; border-radius:var(--radius-md); background:var(--color-bg); color:#28353d; font:inherit; font-size:15px; line-height:1.65; }
.instruction-editor:focus { border-color:var(--color-primary); outline:2px solid color-mix(in srgb, var(--color-primary) 18%, transparent); outline-offset:1px; }
.instruction-editor-meta { display:flex; justify-content:space-between; gap:var(--space-md); margin-top:8px; color:#63717b; font-size:12px; line-height:1.5; }
.instruction-project-note { margin-top:14px; padding:10px 12px; border-radius:var(--radius-md); background:#f3f6f8; color:#63717b; font-size:13px; line-height:1.6; }
.instruction-project-note button { margin-left:6px; padding:0; border:0; background:transparent; color:var(--color-primary-dark); font:inherit; font-weight:600; cursor:pointer; }
.instruction-dialog-actions { display:flex; justify-content:space-between; gap:10px; width:100%; }
.instruction-clear, .instruction-save { min-height:36px; padding:7px 14px; border-radius:var(--radius-md); font:inherit; cursor:pointer; }
.instruction-clear { border:1px solid #e1e7eb; background:var(--color-bg); color:#63717b; }
.instruction-save { border:1px solid var(--color-primary); background:var(--color-primary); color:#fff; }
.instruction-clear:disabled, .instruction-save:disabled { cursor:not-allowed; opacity:.6; }
@media(max-width:768px) {
  .teacher-picker { padding:16px; }
  .teacher-picker-close { width:44px; height:44px; }
  .teacher-picker .model-item-tag, .teacher-picker-description { font-size:var(--font-size-md); }
  .instruction-settings-button { min-height:44px; padding:0 6px; }
  .instruction-editor { min-height:150px; font-size:16px; }
  .instruction-editor-meta { flex-direction:column; gap:2px; }
}

/* 对话左栏采用单一项目树节奏：根项目、子对话、项目内动作和普通对话不再各自成卡。 */
.conversation-sidebar { width: 292px; border-color: #dfe6db; background: #fff; }
.conversation-sidebar .sidebar-header { padding: 14px 14px 8px; border: 0; }
.conversation-sidebar .new-chat-btn { min-height: 42px; padding: 0 13px; border: 1px solid #cddfc8; border-radius: 8px; background: #f5f9f2; color: #285d35; font-size: 14px; font-weight: 700; text-align: left; }
.conversation-sidebar .new-chat-btn:hover:not(:disabled) { border-color: #93b18b; background: #edf5e8; }
.conversation-sidebar .conversation-list { display: block; min-height: 0; overflow-x: hidden; overflow-y: auto; padding: 2px 12px 14px; scrollbar-width: thin; }
.project-section { max-height: none; overflow: visible; }
.ordinary-history { min-height: 0; margin-top: 18px; padding-top: 0; border: 0; overflow: visible; }
.project-list-heading { min-height: 34px; height: auto; margin: 0 0 4px; padding: 0 6px; color: #748072; font-size: 12px; font-weight: 700; letter-spacing: .04em; }
.project-list-heading > button { color: #356d41; }
.project-list-heading > .create-project-button { display: inline-flex; gap: 4px; width: auto; padding: 0 6px; font: inherit; font-size: 12px; letter-spacing: 0; }
.project-list-heading > .history-section-toggle { display: inline-flex; flex: none; justify-content: center; width: 28px; padding: 0; color: inherit; }
.project-list-heading > .ordinary-scope-button { flex: 1; width: auto; justify-content: flex-start; padding: 0 4px; color: inherit; font: inherit; text-align: left; }
.history-section-toggle svg { width: 12px; height: 12px; }
.history-section-toggle[aria-expanded=true] svg { transform: rotate(90deg); }
.project-row { min-height: 40px; padding: 0 5px 0 7px; border: 0; border-radius: 5px; }
.project-row.active { background: transparent; }
.learning-project-item .project-row .project-title { gap: 8px; color: #2d4031; font-size: 14px; font-weight: 700; }
.folder-icon { width: 17px; height: 17px; color: #6b816c; }
.learning-project-item .project-row .row-menu { margin-left: 5px; }
.project-title span { white-space: normal; overflow-wrap: anywhere; line-height: 1.5; }
.project-children { margin: 0 0 10px 24px; padding: 0; border: 0; }
.project-session-row { min-height: 32px; padding-left: 0; border-radius: 6px; }
.learning-project-item .project-conversation { min-height: 32px; padding: 5px 8px; border-radius: 6px; color: #566557; font-size: 13px; }
.learning-project-item .project-conversation.active { background: #eaf4e5; color: #285d35; font-weight: 650; }
.project-row:hover, .project-session-row:hover { background: #f5f8f3; }
.ordinary-history .conversation-item { height: 38px; min-height: 38px; padding: 0 5px; border-radius: 6px; }
.ordinary-history .conv-select { height: 38px; min-height: 38px; }
.ordinary-history .conversation-item.active { border-color: transparent; background: #edf5e9; }
.conv-title { color: #344936; font-size: 13px; font-weight: 550; }
.conv-time { color: #8b968a; }
.conv-icon { display: none; }
.project-row:hover, .project-session-row:hover, .ordinary-history .conversation-item:hover { background: #f3f7f1; }

/* 主对话区沿用已上线的阅读密度，避免左栏重排牵连右侧会话。 */
.ai-teacher-page {
  --meadow-bg: #f7f8f4;
  --meadow-panel: #ffffff;
  --meadow-top: #fbfcf9;
  --meadow-line: #e3e7df;
  --meadow-green-soft: #edf5e8;
  --meadow-green-wash: #f4f8f1;
  --meadow-green-line: #cfe0c7;
  --meadow-green-muted-line: #b9cfb0;
  --meadow-avatar: #e8f2e3;
  --coach-accent: #447f4f;
  --coach-accent-strong: #285d35;
  --coach-text: #233329;
  --coach-muted: #6d7b70;
}
.ai-teacher-layout { background: var(--meadow-bg); }
.chat-header { min-height: 64px; padding: 12px clamp(28px, 4vw, 72px); border-color: var(--meadow-line); background: var(--meadow-panel); }
.chat-header-left { gap: 10px; min-width: 0; }
.chat-header-left > div { min-width: 0; }
.chat-header-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.chat-header-icon { flex-shrink: 0; }
.chat-header .new-chat-btn { flex: none; width: auto; min-height: 40px; margin-left: 16px; padding: 8px 12px; }
.chat-header-icon { width: 36px; height: 36px; border: 1px solid #dce9d6; border-radius: 10px; background: #f0f6ed; font-size: 18px; }
.chat-header-title { color: #24352a; font-size: 16px; font-weight: 720; }
.messages-area { padding: 36px clamp(28px, 5vw, 88px) 40px; gap: 24px; background: var(--meadow-bg); }
.message-row { width: min(780px, 100%); }
.msg-avatar { width: 32px; height: 32px; border: 1px solid #dbe8d7; border-radius: 9px; background: #eef5ea; font-size: 16px; }
.message-row.assistant .msg-bubble { padding: 4px 2px; border: 0; border-radius: 0; background: transparent; box-shadow: none; }
.message-row.user .msg-bubble { padding: 11px 14px; border-radius: 12px 12px 3px 12px; background: var(--coach-accent-strong); box-shadow: 0 5px 14px rgb(40 93 53 / 14%); }
.msg-name { margin-bottom: 6px; color: #7a897d; }
.msg-text { color: #26372a; font-size: 15px; line-height: 1.85; }
.message-row.user .msg-text { color: #fff; }
.message-row.assistant .source-section { border-color: #dfe7dd; }
.message-row.assistant .source-card { background: #fff; }
.input-area { padding: 12px 0 14px; border-color: var(--meadow-line); background: var(--meadow-panel); box-shadow: 0 -8px 22px rgb(39 59 44 / 4%); }
.coach-pdf-handoff {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0 12px;
  width: min(780px, calc(100% - 28px));
  margin: 0 auto 6px;
  color: var(--coach-muted);
  font-size: 13px;
}
.coach-pdf-handoff p { margin: 0; }
.coach-pdf-handoff-actions { display: flex; }
.coach-pdf-handoff-actions .el-button { min-height: 36px; }
.composer-shell { width: min(780px, calc(100% - 56px)); border-color: #d9e4d5; border-radius: 14px; box-shadow: 0 7px 18px rgb(39 59 44 / 6%); }
.composer-shell:focus-within { border-color: #8db488; box-shadow: 0 7px 20px rgb(40 93 53 / 9%), 0 0 0 3px rgb(68 127 79 / 10%); }
.composer-shell .composer-toolbar { background: #fbfcfa; border-bottom: 1px solid #e4ece1; }
.composer-shell .chat-input { color: #26372a; }
.composer-toolbar .send-btn { background: #356d41; }
.composer-toolbar .send-btn:hover:not(:disabled) { background: #285d35; }
@media (min-width: 769px) {
  .conversation-sidebar .sidebar-header { display: flex; }
  .conversation-sidebar .conversation-list { padding-top: 16px; }
}

@media (max-width: 768px), (max-width: 900px) and (max-height: 500px) {
  .conversation-sidebar { width: 100%; }
  .conversation-sidebar .sidebar-header { padding: 8px 12px; }
  .conversation-sidebar.mobile-open .conversation-list { display: block; overflow-y: auto; }
  .project-row, .learning-project-item .project-conversation { min-height: 44px; }
  .ordinary-history .conversation-item, .ordinary-history .conv-select { height: 44px; min-height: 44px; }
  .chat-header { min-height: 58px; padding: 10px 14px; }
  .chat-header .new-chat-btn { min-height: 44px; margin-left: 8px; padding: 7px 9px; font-size: 12px; }
  .chat-header-icon { display: none; }
  .chat-header-title { font-size: 14px; }
  .project-list-heading > .history-section-toggle { width: 44px; }
  .messages-area { padding: 24px 16px 30px; gap: 20px; }
  .message-row { width: 100%; }
  .msg-text { font-size: 15px; line-height: 1.78; }
  .composer-shell { width: calc(100% - 28px); }
}

@media (prefers-color-scheme: dark) {
  .ai-teacher-page { --meadow-bg: #182019; --meadow-panel: #202a22; --meadow-top: #202a22; --meadow-line: #344237; --meadow-green-soft: #263b2a; --meadow-green-wash: #223126; --meadow-green-line: #456247; --meadow-avatar: #2a3d2d; --coach-text: #e5eee4; --coach-muted: #aebcad; }
  .chat-header-title, .conv-title, .msg-text { color: #e5eee4; }
  .conversation-sidebar .new-chat-btn, .composer-shell, .model-selector, .kb-tag { background: #202a22; }
  .composer-shell .composer-toolbar { background: #1c261e; }
  .message-row.assistant .source-card { background: #202a22; }
}
</style>
<style scoped src="./aiTeacherWorkspace.css"></style>
<style scoped src="./mobileCoach.css"></style>

<style scoped>
/* Keep the held pointer target and keyboard focus alive while replacing its visual surface. */
.input-area { padding-top: 8px; }
.composer-shell .chat-input { padding-block: 8px; }
.composer-shell .composer-toolbar { padding: 4px 8px; }
.input-area.voice-recording { opacity: 0; }
</style>
<style scoped src="./coachProse.css" />
<style scoped src="./coachAnswerLayout.css" />

<style scoped>
.pdf-enabled .input-area :deep(.conversation-help .waiting) { display: none; }
.self-assessment-label { display: inline-block; margin: 3px 0 8px; padding: 4px 9px; border-radius: 7px; background: var(--workspace-tint); color: var(--workspace-green); font-size: 13px; }
.resume-study { border: 1px solid var(--color-border); border-radius: 12px; color: var(--color-text-primary); background: var(--color-bg-container, #fff); padding: 10px 14px; max-width: min(100%, 440px); display: inline-flex; align-items: center; gap: 12px; margin: 6px 0 12px; font-size: 14px; cursor: pointer; }
.resume-study span { flex: none; font-weight: 600; color: var(--coach-accent-strong); }
.resume-study strong { text-overflow: ellipsis; white-space: nowrap; overflow: hidden; font-weight: 400; }
.resume-study svg { width: 16px; flex: none; }
.resume-study:hover, .resume-study:focus-visible { border-color: var(--coach-accent-strong); }
.opening-turn { display: flex; align-items: center; gap: 12px; width: min(780px, 100%); }
.opening-turn { color: var(--color-text-secondary); justify-content: flex-end; font-size: 13px; }
.pdf-status span { overflow-wrap: anywhere; }
.pending-question { white-space: pre-wrap; overflow-wrap: anywhere; }
.pdf-card-retry { margin: 8px 0 0; font-size: 14px; line-height: 1.8; }
.pdf-card-retry .round-link-button { margin: 0 8px 0 4px; padding: 4px 10px; font-size: 14px; }
.pdf-enabled .pdf-card-retry .round-link-button { color: var(--workspace-green); border-color: var(--workspace-line); }
.pdf-status { margin: 4px 16px 0; font-size: 12px; color: var(--workspace-muted); line-height: 1.5; }
.pdf-enabled .composer-toolbar { flex-wrap: wrap; }
.pdf-enabled .composer-toolbar :is(.material-tool, .pdf-tool) { white-space: nowrap; flex: none; cursor: pointer; }
.pdf-enabled .composer-shell { overflow: visible; }
.materials { position: relative; flex: none; }
.pdf-enabled .composer-toolbar .add-materials { width: auto; min-width: 98px; gap: 4px; color: var(--workspace-green); background: var(--workspace-tint); cursor: pointer; }
.add-materials svg { width: 17px; height: 17px; }
.materials-menu { position: absolute; bottom: calc(100% + 10px); left: 0; z-index: 12; width: 250px; padding: 6px; border: 1px solid var(--workspace-line); border-radius: 16px; background: var(--color-bg-card, #fff); box-shadow: 0 8px 32px #132c4d21; }
.pdf-enabled .composer-toolbar .materials-menu button { display: flex; align-items: center; justify-content: flex-start; width: 100%; height: auto; gap: 12px; padding: 10px 12px; background: transparent; text-align: left; color: var(--workspace-ink); border-radius: 10px; border: 0; font-size: 15px; font-weight: 600; cursor: pointer; }
.pdf-enabled .composer-toolbar .materials-menu button:is(:hover, :focus-visible) { background: var(--workspace-tint); }
.materials-menu button svg { color: var(--workspace-green); width: 21px; height: 21px; }
.materials-menu small { display: block; margin-top: 4px; font-size: 12px; font-weight: 400; color: var(--workspace-muted); }
.material-intro { display: grid; justify-items: center; flex: none; text-align: center; margin: auto; width: min(520px, 100%); color: var(--workspace-ink); }
.material-title { display: flex; align-items: center; gap: 18px; box-sizing: border-box; width: 100%; padding: 22px; margin-bottom: 28px; text-align: left; background: linear-gradient(115deg, var(--workspace-tint), var(--workspace-sidebar)); border: 1px solid var(--workspace-line); border-radius: 18px; }
.material-title svg { flex: none; width: 40px; height: 40px; color: var(--workspace-green); }
.material-intro h3 { margin: 4px 0; font-size: 20px; line-height: 1.5; overflow-wrap: anywhere; }
.material-intro small, .material-intro p { color: var(--workspace-muted); }
.material-intro p { margin: 5px 0 20px; font-size: 14px; line-height: 1.65; }
.material-prompts { display: flex; justify-content: center; flex-wrap: wrap; gap: 10px; }
.material-prompts button, .pdf-source-link, .retry-question { cursor: pointer; font: inherit; font-size: 14px; border-radius: 10px; padding: 9px 14px; border: 1px solid var(--workspace-line); color: var(--workspace-green); background: var(--color-bg-card, white); }
.material-prompts button:first-child { background: var(--workspace-green); border-color: transparent; color: #fff; }
.material-prompts button:hover, .pdf-source-link:hover, .retry-question:hover { border-color: var(--workspace-green); }
.pdf-source-link { display: inline-flex; align-items: center; gap: 6px; padding: 5px 10px; margin: 10px 6px 0 0; background: var(--workspace-tint); border-color: transparent; font-size: 13px; }
.pdf-source-link svg { width: 15px; height: 15px; }
.answer-evidence, details.answer-feedback { display: block; max-width: 100%; margin-top: 8px; color: var(--color-text-secondary); font-size: 13px; }
.answer-evidence summary, details.answer-feedback summary { cursor: pointer; width: fit-content; padding: 4px 2px; }
.answer-evidence .source-card { margin-top: 6px; width: 100%; overflow-wrap: anywhere; text-align: left; }
.answer-evidence .source-card-main { min-width: 0; }
.answer-evidence .source-open { flex: none; }
details.answer-feedback button { min-height: 32px; color: var(--workspace-green); background: var(--workspace-tint); }
.answer-actions:has(details) { display: flex; flex-wrap: wrap; align-items: baseline; gap: 12px; }
.answer-evidence summary:focus-visible, details.answer-feedback summary:focus-visible, .pdf-source-link:focus-visible { outline: 2px solid var(--coach-accent-strong); outline-offset: 2px; }

.pdf-enabled .composer-toolbar button:disabled { cursor: not-allowed; }
.pdf-context, .pdf-message, .pdf-context button { display: inline-flex; align-items: center; gap: 6px; min-width: 0; border: 0; font: inherit; font-size: 13px; }
.pdf-context, .pdf-message { max-width: 100%; box-sizing: border-box; background: var(--workspace-tint); color: var(--workspace-green); border-radius: 10px; padding: 4px 8px; }
.pdf-message { padding: 9px 12px; text-align: left; cursor: pointer; }
.pdf-context { display: flex; margin: 10px 12px 0; max-width: calc(100% - 24px); }
.pdf-context .pdf-file { flex: 0 1 auto; }
.pdf-context .pdf-toggle { margin-left: auto; color: var(--workspace-green); font-weight: 600; }
.pdf-context .pdf-remove { padding: 4px; }
.pdf-context .pdf-file svg { flex: none; }
@container (max-width: 550px) {
  .pdf-split .pdf-context { flex-wrap: wrap; gap: 2px 6px; }
  .pdf-split .pdf-context .pdf-file { flex: 1 1 100%; justify-content: flex-start; }
  .pdf-split .pdf-context .pdf-toggle svg { display: none; }
}
.pdf-context button { padding: 3px 4px; border-radius: 6px; background: none; color: inherit; white-space: nowrap; cursor: pointer; min-height: 28px; }
.pdf-context button:not(.pdf-file), .pdf-context small, .pdf-message small { flex: none; }
.pdf-context small, .pdf-message small { font-size: 12px; color: var(--workspace-muted); white-space: nowrap; }
.pdf-context button:hover, .pdf-message:hover { background: var(--workspace-sidebar); }
.pdf-context .pdf-file span, .pdf-message span { white-space: nowrap; text-overflow: ellipsis; overflow: hidden; }
.pdf-message svg, .pdf-context svg { width: 16px; height: 16px; flex: none; }
.pdf-bound .messages-area { scroll-behavior: auto; }
.pdf-split .conversation-sidebar, .pdf-split .history-expand { display: none !important; }
.pdf-split .chat-main { container-type: inline-size; }
.pdf-split .chat-header-left, .pdf-split .chat-header-left > div { min-width: 0; }
.pdf-split .chat-header-left .current-textbook { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pdf-split .composer-shell .composer-toolbar { gap: 5px; }
.pdf-split .composer-toolbar .model-name { max-width: 112px; }
@container (max-width: 730px) {
  .pdf-split .composer-toolbar .send-btn { min-width: 40px; padding-inline: 9px; }
  .pdf-split .composer-toolbar .upload-label, .pdf-split .composer-toolbar .send-label { display: none; }
  .pdf-split .composer-toolbar :is(.material-tool, .pdf-tool), .pdf-split .composer-toolbar .upload-btn, .pdf-split .composer-toolbar .model-selector { padding-inline: 7px; }
  .pdf-split .composer-shell, .pdf-split .input-area > :deep(.conversation-help) { width: calc(100% - 24px); }
  .pdf-split .composer-toolbar .model-name { max-width: 88px; }
}
</style>
