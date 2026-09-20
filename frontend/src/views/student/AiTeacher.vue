<template>
<div class="ai-teacher-page" :class="{ 'history-collapsed': !desktopHistoryOpen }" :inert="Boolean(roundState.confirmation)" :aria-hidden="roundState.confirmation ? 'true' : undefined">
  <div class="ai-teacher-layout">
    <div v-if="mobileHistoryOpen" class="mobile-history-backdrop" aria-hidden="true" @click="mobileHistoryOpen = false"></div>
    <div ref="historyPanel" class="conversation-sidebar" :class="{ 'mobile-open': mobileHistoryOpen }" :role="mobileHistoryOpen ? 'dialog' : undefined" :aria-modal="mobileHistoryOpen || undefined" aria-label="学习会话" @keydown="handleHistoryKeydown">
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
              <span class="project-session-count" :aria-label="`${sessions.filter(s => s.learningProjectId === project.id).length} 个对话`" :title="`${sessions.filter(s => s.learningProjectId === project.id).length} 个对话`">{{ sessions.filter(s => s.learningProjectId === project.id).length }} 个对话</span>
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
        <div v-if="!sessions.some(s => !s.learningProjectId)" class="no-conv">还没有普通对话<br>点击“新建对话”，直接开始提问</div>
        </div>
        </section>
      </div>
      <router-link class="garden-coach-home" to="/student/dashboard"><House aria-hidden="true" />返回学习首页<ArrowRight aria-hidden="true" /></router-link>
    </div>

    <div v-if="$slots.vocabularyDemo" v-show="vocabularyPreviewOpen" class="chat-main vocabulary-preview-surface" :inert="mobileHistoryOpen">
      <div class="chat-header"><div class="chat-header-left"><button type="button" class="round-button secondary" @click="vocabularyPreviewOpen = false">← 返回对话</button><div><div class="chat-header-title">背单词 · Seven老师</div><div class="chat-header-sub">卡片练习 · 前端体验</div></div></div></div>
      <slot name="vocabularyDemo" />
    </div>
    <div v-show="!vocabularyPreviewOpen" class="chat-main" :inert="mobileHistoryOpen">
      <div class="chat-header">
        <div class="chat-header-left">
          <button ref="historyToggle" type="button" class="mobile-history-toggle" aria-label="查看最近对话" :aria-expanded="mobileHistoryOpen" aria-controls="mobile-conversation-drawer" @click="mobileHistoryOpen = true"><Expand aria-hidden="true" /></button>
          <button type="button" class="history-expand" aria-label="展开历史对话" @click="desktopHistoryOpen = true"><Expand /></button>
          <span class="chat-header-icon" aria-hidden="true">AI</span>
          <div>
            <div class="chat-header-title">{{ activeLearningProject?.name || '普通对话' }} · Seven老师</div>
            <div class="chat-header-sub">{{ activeLearningProject?.name || '你的学习伙伴，随时提问，一起进步' }}</div>
          </div>
        </div>
        <router-link to="/student/dashboard" class="coach-desktop-return"><Back aria-hidden="true" /><span>返回今日学习</span></router-link>
        <router-link to="/student/profile" class="coach-account-link" aria-label="打开个人中心"><span><Sunny aria-hidden="true" /></span>个人中心</router-link>
        <button v-if="!newChatInSidebar" type="button" class="new-chat-btn" :disabled="isCreatingSession" @click="startNewSessionDraft(activeLearningProject)">
          {{ isCreatingSession ? '正在创建…' : '+ 新建对话' }}
        </button>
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
      <div v-if="isLearningRoundReleased && activeTaskId" class="task-learning-banner">正在完成老师任务：已自动锁定任务教材范围与学习周期。</div>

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
        <template v-else-if="availableKBs.length">
          <input v-model="kbSearchQuery" type="search" class="coach-material-search" aria-label="搜索教材名称或年级" placeholder="搜索教材名称或年级" maxlength="50" />
          <div class="coach-scope-step">
            <span class="coach-scope-step-label">教材</span>
            <div class="coach-scope-cards">
              <button v-for="kb in filteredCoachKBs" :key="kb.id" type="button" class="coach-scope-card" :disabled="isCreatingSession || isLoading || kb.studentUsable === false" @click="enterTextbookConversation(kb)">{{ getKbDisplayName(kb) }}</button>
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
        ⚠️ 网络连接异常，正在尝试重新连接...
        <button class="retry-btn" @click="retryConnection">立即重试</button>
      </div>

      <div v-show="activeCoachSurface === 'dialogue'" class="messages-area" ref="messagesRef">
        <div v-for="(msg, i) in messages" :key="i" class="message-row" :class="msg.role">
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
              <div class="msg-text loading-text" v-if="msg.streaming && !msg.content"><span class="dot">.</span><span class="dot">.</span><span class="dot">.</span></div>
              <div
                v-else
                v-read-aloud="{ message: msg, blocks: readAloudBlocksFor(msg), failed: readAloudBlocksFailedFor(msg), enabled: msg.role === 'assistant' && !msg.streaming }"
                class="msg-text"
                @mouseup="captureReplySelection($event, i)"
                @keyup="captureReplySelection($event, i)"
                v-html="renderMarkdown(splitAiCoachMessage(msg.content).markdown, msg.streaming)"
              ></div>
            </template>
            <section v-if="msg.role === 'assistant' && coachQuestionForMessage(msg)" class="ai-coach-question-card" aria-label="AI 教练题目">
              <strong v-html="renderQuestionMath(coachQuestionForMessage(msg)?.stem || '')"></strong>
              <template v-if="coachQuestionForMessage(msg)?.type === 'single_choice'">
                <CoachAnswerOptions :model-value="coachAnswerDraft(i, msg)" :options="coachChoiceOptions(msg).map(option => ({ label: option.label, content: option.text }))" :disabled="isAiCoachQuestionAnswered(i, coachQuestionForMessage(msg)?.id) || isLoading" @update:model-value="setCoachAnswerDraft(i, msg, $event)" />
                <button type="button" class="ai-coach-submit" :disabled="!coachAnswerDraft(i, msg) || isAiCoachQuestionAnswered(i, coachQuestionForMessage(msg)?.id) || isLoading" @click="submitAiCoachAnswer(i, coachQuestionForMessage(msg))">提交答案</button>
              </template>
              <form v-else class="ai-coach-fill" @submit.prevent="submitAiCoachAnswer(i, coachQuestionForMessage(msg))">
                <input aria-label="题卡答案" maxlength="2000" :value="coachAnswerDraft(i, msg)" :placeholder="coachFillPlaceholder(msg)" :disabled="isAiCoachQuestionAnswered(i, coachQuestionForMessage(msg)?.id) || isLoading" @input="setCoachAnswerDraft(i, msg, ($event.target as HTMLInputElement).value)" />
                <button type="submit" class="ai-coach-submit" :disabled="!coachAnswerDraft(i, msg) || isAiCoachQuestionAnswered(i, coachQuestionForMessage(msg)?.id) || isLoading">提交答案</button>
              </form>
              <small v-if="isAiCoachQuestionAnswered(i, coachQuestionForMessage(msg)?.id)">已作答，Seven 老师的批改见下方对话。</small>
            </section>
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
            <!-- Phase26-A: 消息附件渲染 -->
            <div v-if="msg.attachments && msg.attachments.length > 0" class="msg-attachments">
              <div v-for="(att, j) in msg.attachments" :key="j" class="msg-att-item" :class="'att-' + att.type">
                <div v-if="att.type === 'image'" class="msg-att-img-wrap">
                  <img :src="att.url" class="msg-att-img" @click="previewImageUrl = att.url" />
                </div>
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
            <div v-if="msg.role === 'assistant' && msg.sources && msg.sources.length > 0" class="source-section">
              <div class="source-section-title">本次检索依据</div>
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
            </div>
            <div v-if="msg.role === 'assistant' && !msg.streaming" class="answer-actions">
            <button v-if="!hasLearningRoundContext" class="quote-reply-button" type="button" :disabled="isLoading" title="选中回答里的文字，再点此处追问" @mousedown.prevent @click="quoteReply(i)">{{replySelection?.index === i ? '解释选中内容' : '引用追问'}}</button>
            <div v-if="msg.answerRef" class="answer-feedback" aria-label="回答反馈">
              <span v-if="msg.feedbackSubmitted || msg.feedback?.rating" class="answer-feedback-thanks" role="status">已收到你的反馈</span>
              <span v-else-if="msg.feedbackUnavailable" class="answer-feedback-thanks">反馈暂不可用，请稍后刷新</span>
              <template v-else>
                <button type="button" :disabled="msg.feedbackSubmitting" @click="submitAnswerFeedback(msg, 'HELPFUL')">👍 有帮助</button>
                <button type="button" :disabled="msg.feedbackSubmitting" @click="submitAnswerFeedback(msg, 'NOT_HELPFUL')">👎 不满意</button>
              </template>
              <span v-if="msg.feedbackError" class="answer-feedback-error" role="alert">{{ msg.feedbackError }}</span>
            </div>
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
              <button type="button" class="msg-action-btn" @click="startEdit(i, msg.content)" title="编辑问题" aria-label="编辑问题"><EditPen aria-hidden="true" /></button>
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
        
        <div v-if="!currentSessionId && !messages.length" class="welcome-message">
          <h3>今天，我们一起弄懂什么？</h3>
          <p>写下题目、卡住的步骤，或上传题目图片，我会一步步陪你分析。</p>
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

      <div v-show="activeCoachSurface === 'dialogue'" class="input-area" @paste="handlePaste" @dragover.prevent @drop.prevent="handleDrop">
        <CoachConversationHelp
          :starter="false"
          :followup="Boolean(messages.length && messages[messages.length - 1]?.role === 'assistant' && messages[messages.length - 1]?.content && !coachQuestionForMessage(messages[messages.length - 1]) && !hasLearningRoundContext)"
          :busy="isLoading || isUploading"
          :uploading="isUploading"
          :replying="Boolean(isLoading && messages[messages.length - 1]?.role === 'assistant' && messages[messages.length - 1]?.content)"
          :disabled="sessionHistoryState !== 'ready' || isCreatingSession || kbSwitchPending"
          :has-draft="Boolean(userInput.trim())"
          @choose="fillConversationPrompt"
        />
        <div class="composer-shell">
        <!-- Phase26-A: 附件预览（发送前） -->
        <div v-if="pendingAttachments.length > 0" class="pending-attachments">
          <div v-for="(att, i) in pendingAttachments" :key="i" class="pending-att-item">
            <div v-if="att.type === 'image'" class="pending-att-img-wrap">
              <img :src="att.url" class="pending-att-img" @click="previewImageUrl = att.url" />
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

        <div class="input-row">
          <input ref="fileInputRef" type="file" accept="image/png,image/jpeg,image/webp,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" multiple style="display:none" @change="handleFileSelect" />
          <div class="chat-input-field">
            <textarea ref="chatInput" v-model="userInput" rows="1" class="chat-input" aria-label="输入问题" title="回车发送 · Shift+回车换行" placeholder="输入问题，或说说你卡在哪里…" @input="resizeChatInput" @keydown="handleKeydown"></textarea>
          </div>
        </div>
        <div class="composer-toolbar">
          <button type="button" class="upload-btn" :aria-label="isUploading ? '文件上传中' : '上传题目或图片'" :title="isUploading ? '上传中' : '上传题目或图片'" @click="triggerFileInput"><Plus aria-hidden="true" /><span class="upload-label">上传题目</span></button>
          <button ref="materialSelectorRef" type="button" class="material-tool" aria-haspopup="dialog" aria-controls="coach-material-picker" :aria-expanded="showKbSelector" :title="selectedKBs.map(k=>k.name).join('、') || '未引用教材'" @click="openKbSelector"><Folder aria-hidden="true" />{{selectedKBs.length ? `教材 ${selectedKBs.length}` : '教材'}}</button>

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
          <button v-if="isLoading" type="button" class="send-btn stop-btn" aria-label="停止回复" title="停止回复" @click="stopReply()"><VideoPause aria-hidden="true" /><span class="send-label">停止</span></button>
          <button v-else type="button" class="send-btn" aria-label="发送" @click="sendMessage()" :disabled="sessionHistoryState !== 'ready' || isLoading || isUploading || isCreatingSession || kbSwitchPending || coachSession.listMutationPending.value || (!userInput.trim() && pendingAttachments.length === 0)"><Top aria-hidden="true" /><span class="send-label">发送</span></button>
        </div>

        <div v-if="showKbSelector" id="coach-material-picker" ref="materialPanelRef" class="kb-selector-dropdown" role="dialog" aria-label="选择教材" @keydown="onMaterialPanelKeydown">
          <div class="kb-selector-header">
            <div class="kb-header-title">选择教材 · 全部学科</div>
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
          <div class="kb-list-scroll">
            <input v-model="kbSearchQuery" class="coach-material-search" placeholder="搜索教材、学科或年级" aria-label="搜索教材、学科或年级" />
            <div v-if="Object.keys(groupedKBs).length === 0" class="kb-empty" role="status">{{ kbSearchQuery.trim() ? '没有找到匹配教材，试试学科、年级或更短的名称。' : '暂无可用教材' }}<button v-if="kbSearchQuery.trim()" type="button" class="material-clear-search" @click="kbSearchQuery = ''">清空搜索</button></div>
            <div v-for="(group, textbook) in groupedKBs" :key="textbook" class="kb-group">
              <button type="button" class="kb-group-header" :aria-expanded="kbSearchQuery.trim() ? true : expandedGroups.has(textbook)" @click="toggleGroup(textbook)">
                <span class="kb-group-arrow">{{ expandedGroups.has(textbook) ? '▼' : '▶' }}</span>
                <span class="kb-group-name">{{ textbook || '未设置教材' }}</span>
                <span class="kb-group-count">（{{ group.length }}）</span>
              </button>
              <div v-if="kbSearchQuery.trim() || expandedGroups.has(textbook)" class="kb-group-items">
                <button type="button" role="checkbox" :aria-checked="isKbSelected(kb.id)" v-for="kb in group" :key="kb.id" class="kb-option" :class="{ selected: isKbSelected(kb.id), 'kb-disabled': kb.studentUsable === false }" @click="toggleKb(kb)">
                  <div class="kb-check">{{ isKbSelected(kb.id) ? '✅' : (kb.studentUsable === false ? '🚫' : '⬜') }}</div>
                  <div class="kb-option-name">{{ getKbDisplayName(kb) }}</div>
                  <div class="kb-quality">
                    <span v-if="kb.documentStats" class="kb-doc-badge" :class="kb.documentStats.fail > 0 ? 'badge-fail' : kb.documentStats.warn > 0 ? 'badge-warn' : kb.documentStats.pass > 0 ? 'badge-pass' : ''">
                      {{ kb.documentStats.pass || 0 }}✅ {{ kb.documentStats.warn || 0 }}⚠️ {{ kb.documentStats.fail || 0 }}❌
                    </span>
                  </div>
                </button>
              </div>
            </div>
          </div>
          <div class="kb-selector-footer">
            <button class="kb-save-btn" :disabled="kbSwitchPending" @click="confirmKbSelection">{{ kbSwitchPending ? '切换中…' : `确认选择（${draftSelectedKBs.length}）` }}</button>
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
        <p class="teacher-picker-description">告诉教练你希望怎样学习，例如“先给一个提示，再让我自己完成步骤”。保存后从下一轮回复起生效。</p>
      </template>
      <label class="instruction-editor-label" for="coach-conversation-instruction">教练应该怎样陪你学？</label>
      <textarea id="coach-conversation-instruction" v-model="conversationInstructionDraft" class="instruction-editor" maxlength="2000" placeholder="例如：讲解简洁一些；每一步先问我再提示；做完后给一道检查题。" :disabled="savingConversationInstruction" />
      <div class="instruction-editor-meta"><span>{{ conversationInstructionDraft.length }}/2000</span><span>不会覆盖教材范围、答题规则或平台教练指令。</span></div>
      <div v-if="activeLearningProject" class="instruction-project-note">整个项目：默认指令用于该项目之后新建的对话。<button type="button" :disabled="savingConversationInstruction" @click="openProjectInstructionEditor">编辑整个项目的指令</button></div>
      <template #footer>
        <div class="instruction-dialog-actions">
          <button type="button" class="instruction-clear" :disabled="savingConversationInstruction" @click="restoreDefaultConversationInstruction">恢复默认提示词</button>
          <button type="button" class="instruction-save" :disabled="savingConversationInstruction" @click="saveConversationInstruction">{{ savingConversationInstruction ? '保存中…' : '保存' }}</button>
        </div>
      </template>
    </el-dialog>
    <LearningProjectEditor v-if="projectEditor" :project="projectEditor.project" :focus="projectEditor.focus" :materials="availableKBs" @close="projectEditor=null" @saved="savedLearningProject" />
    <!-- Phase26-A: 图片预览灯箱 -->
    <div v-if="previewImageUrl" class="image-lightbox" @click="previewImageUrl = ''">
      <img :src="previewImageUrl" class="lightbox-img" @click.stop />
      <button class="lightbox-close" @click="previewImageUrl = ''">✕</button>
    </div>

    <!-- Phase26-A: 文件内容预览弹窗 -->
    <div v-if="previewDialogVisible" class="preview-dialog-overlay" @click="closePreview">
      <div class="preview-dialog" @click.stop>
        <div class="preview-dialog-header">
          <span class="preview-dialog-title">{{ previewTitle }}</span>
          <button class="preview-dialog-close" @click="closePreview">✕</button>
        </div>
        <div class="preview-dialog-body">
          <div v-if="previewLoading" class="preview-loading">加载中...</div>
          <pre v-else class="preview-text">{{ previewContent }}</pre>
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
</template>


<script setup lang="ts">
import { Fold, Expand } from '@element-plus/icons-vue'
import { ref, reactive, computed, onMounted, onUnmounted, nextTick, watch } from 'vue'
import { coachConversationTitle, quotedFollowup } from '@/utils/coachConversationPresentation'
import CoachConversationHelp from './components/CoachConversationHelp.vue'
const props = defineProps<{ vocabularyDemoPreview?: boolean }>()
const isVocabularyDemoPreview = import.meta.env.DEV && props.vocabularyDemoPreview === true
const vocabularyPreviewOpen = ref(false)
import { useRoute, useRouter, onBeforeRouteLeave } from 'vue-router'
import { createCoachSession } from '@/modules/coach-session'
import { ElMessage, ElMessageBox } from 'element-plus'
import { getChatSessions, createChatSession, updateChatSession, deleteChatSession, clearAllChatSessions, getChatMessages, uploadFile, getStudentAccount, learningRoundApi } from '@/api/student'
import { decodeStudentAccount } from '@/modules/student-account'
import type { Attachment } from '@/types/index'
import request from '@/api/request'
import { learningProjectsApi, type LearningProject } from '@/api/learning-projects'
import { Folder, ArrowRight, Plus, Top, VideoPause, Check, Close, EditPen, Sunny, House, ChatDotRound, Reading, Document, Back } from '@element-plus/icons-vue'
import coachLogo from '@/assets/brand/logo-mark.png'
import { coachModelLabel } from '@/modules/coach-model-label'
import LearningSidebarMenu from './components/LearningSidebarMenu.vue'
import LearningProjectEditor from './components/LearningProjectEditor.vue'
import { defaultCoachConversationInstruction } from '@/modules/default-coach-conversation-instruction'
import 'katex/dist/katex.min.css'
import { renderRichInline, renderRichMarkdown, renderStreamingMarkdown } from '@/utils/richMarkdown'
import { createLearningRoundResource, decodeLearningRoundStartMicroAssessmentAction } from '@/modules/learning-round'
import { createGoalSuggestionResource, type GoalSuggestion, type GoalSuggestionCandidate } from '@/modules/goal-suggestion'
import { subscribeSessionEpoch } from '@/modules/auth-session'
import { learningMaterialsHttpAdapter } from '@/api/learning-materials'
import { decodeLearningSourceCitations, type LearningSourceCitation } from '@/modules/learning-materials'
import { learningCoachActionHttpAdapter } from '@/api/learning-coach-action'
import type { LearningCoachTodayAction } from '@/modules/learning-coach-action'
import LearningAssessmentWorkspace from '@/components/student/LearningAssessmentWorkspace.vue'
import CoachAnswerOptions from '@/components/student/CoachAnswerOptions.vue'
import AssessmentAnswerCard from '@/components/student/AssessmentAnswerCard.vue'
import { learningAssessmentApi } from '@/api/learning-assessment'
import { numericReference } from '@/modules/learning-assessment'
import { learnerCourseJourneyApi } from '@/api/learner-course-journey'
import { decodeLearningCourse, decodeLearningCourseBrowsePage, type LearningCourseBrowseItem, type LearningCourseDetail } from '@/modules/learner-course-journey'
import { buildAiCoachAnswerMessage, parseAiCoachAnswer, splitAiCoachMessage, type AiCoachQuestion } from '@/utils/aiCoachQuestion'

// ─── Router and learning-round resources ───
const route = useRoute()
const router = useRouter()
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
    // A newly published teacher task has no active learning round yet. Loading
    // the generic current round first returns 404 and prevents its task-owned
    // preview from being requested.
    await refreshLearningRoundPreview()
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
  try {
    const currentSession = sessions.value.find(session => session.id === currentSessionId.value)
    const messageCount = Math.max(
      messages.value.length,
      Number(currentSession?.totalMessages || 0),
      Number(currentSession?._count?.messages || 0),
    )
    if (!currentSessionId.value || messageCount > 0) {
      await createSessionForKnowledgeBases(targetKnowledgeBases)
      return true
    }
    return await applyKnowledgeBaseSelection(targetKnowledgeBases)
  } catch (error: any) {
    ElMessage.error(error?.response?.data?.message || '教材知识库绑定失败，请重试。')
    return false
  }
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
    last.content = last.content && !String(last.content).startsWith('正在')
      ? `${last.content}\n\n（已停止，回答未完成。）` : '已停止回复。'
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
// undefined means inherit the active project's default; null explicitly clears it for a new conversation.
const pendingConversationInstruction = ref<string | null | undefined>(undefined)
const draftProjectVersion = ref<number>()
const coachSession = createCoachSession({
  create: async (payload, requestId) => (await createChatSession(payload, requestId)).data,
  list: async () => (await getChatSessions()).data || [],
  rename: (id, title) => updateChatSession(id, { title }),
  remove: id => deleteChatSession(id),
  clear: async () => { const res: any = await clearAllChatSessions(); return res.data || res },
  messages: async id => {
    const response = await getChatMessages(id)
    return Array.isArray(response.data)
      ? response.data.map((message: any) => ({ ...message, sources: decodeLearningSourceCitations(message?.sources) }))
      : []
  },
  selectModel: (id, modelId) => request.put('/student/chat-sessions/' + id + '/model', { modelId }),
})
const { sessions, currentSessionId, messages, selectedModelId, sessionHistoryState, modelSwitchPending } = coachSession
function contextMutationPending() {
  if (isUploading.value || kbSwitchPending.value || modelSwitchPending.value) {
    ElMessage.info('请等待上传或教材、模型切换完成')
    return true
  }
  return false
}
const composerDrafts = new Map<string, { text: string; attachments: any[]; books: any[]; version?: number }>()
function draftKey() { return currentSessionId.value ? `session:${currentSessionId.value}` : `project:${activeLearningProjectId.value}` }
function saveComposerDraft() {
  composerDrafts.set(draftKey(), { text: userInput.value, attachments: [...pendingAttachments.value], books: [...selectedKBs.value], version: draftProjectVersion.value })
}
function restoreComposerDraft() {
  const draft = composerDrafts.get(draftKey())
  userInput.value = draft?.text || ''; pendingAttachments.value = [...(draft?.attachments || [])]
  if (!currentSessionId.value && draft) {
    if (activeLearningProject.value && draft.version !== activeLearningProject.value.version) {
      ElMessage.info('项目已更新，已保留草稿文字并同步最新教材与学习要求')
    } else { selectedKBs.value = [...draft.books]; draftProjectVersion.value = draft.version }
  }
}
async function loadProjects() {
  projectsError.value = false
  try { const res = await learningProjectsApi.list(); learningProjects.value = res.data }
  catch { projectsError.value = true }
}
function savedLearningProject(project: LearningProject) {
  learningProjects.value = [project, ...learningProjects.value.filter(p => p.id !== project.id)]
  const draft = composerDrafts.get(`project:${project.id}`)
  if (draft) {
    draft.books = project.kbIds.map(id => availableKBs.value.find(k => k.id === id) || { id, name: '教材暂不可用', studentUsable: false })
    draft.version = project.version
  }
  projectEditor.value = null
  void startNewSessionDraft(project, true)
}
const currentGrade = ref('')
const hasConversationInstruction = computed(() => {
  if (currentSessionId.value) return Boolean(sessions.value.find(session => session.id === currentSessionId.value)?.learningRequirements?.trim())
  return Boolean((pendingConversationInstruction.value === undefined
    ? activeLearningProject.value?.requirements
    : pendingConversationInstruction.value)?.trim())
})

function openInstructionPanel() {
  if (currentSessionId.value) {
    const saved = sessions.value.find(session => session.id === currentSessionId.value)?.learningRequirements
    conversationInstructionDraft.value = saved == null ? defaultCoachConversationInstruction({ subject: currentSubject.value, grade: currentGrade.value }) : saved
  } else {
    conversationInstructionDraft.value = pendingConversationInstruction.value === undefined
      ? activeLearningProject.value?.requirements || defaultCoachConversationInstruction({ subject: currentSubject.value, grade: currentGrade.value })
      : pendingConversationInstruction.value || ''
  }
  showInstructionPanel.value = true
}

function restoreDefaultConversationInstruction() {
  conversationInstructionDraft.value = defaultCoachConversationInstruction({ subject: currentSubject.value, grade: currentGrade.value })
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
const recentOrdinarySessions = computed(() => sessions.value.filter(session => !session.learningProjectId).slice().sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)))
const visibleOrdinarySessions = computed(() => showAllOrdinarySessions.value ? recentOrdinarySessions.value : recentOrdinarySessions.value.slice(0, 5))
const historyViewport = window.matchMedia('(max-width: 768px)')
const isHistoryMobile = ref(historyViewport.matches)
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
const userInput = ref('')
const isLoading = ref(false)
const messagesRef = ref<HTMLElement | null>(null)
const chatInput = ref<HTMLTextAreaElement | null>(null)

type ReadAloudDirectiveValue = {
  message: { id?: unknown; createdAt?: unknown }
  blocks: ReadAloudBlock[]
  failed: boolean
  enabled: boolean
}

type ReadAloudBlock = {
  id: string
  displayText: string
  text: string
}

let activeReadAudio: HTMLAudioElement | undefined
let activeReadUrl: string | undefined
let activeReadAudioCleanup: (() => void) | undefined
let readAloudController: AbortController | undefined
const readAloudRetryUntil = new Map<string, number>()
const readAloudRetryTimers = new Map<string, number>()
let readAloudRequestId = 0
let readAloudMounted = true
type ReadAloudStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'error' | 'cooldown' | 'blocked'
type ReadAloudFailureCode = 'read_aloud_content_stale' | 'read_aloud_rate_limited' | 'read_aloud_timeout' | 'read_aloud_unavailable' | 'read_aloud_not_configured' | 'read_aloud_unsupported_format'
const readAloudState = reactive<{ key: string; status: ReadAloudStatus }>({ key: '', status: 'idle' })
const readAloudBlocks = reactive(new Map<string, ReadAloudBlock[]>())
const readAloudBlockFailures = reactive(new Set<string>())
const readAloudBlockLoads = new Map<string, Promise<void>>()
const READ_ALOUD_REQUEST_TIMEOUT_MS = 30_000

const vReadAloud = {
  mounted(element: HTMLElement, binding: { value: ReadAloudDirectiveValue }) { decorateReadAloudParagraphs(element, binding.value) },
  updated(element: HTMLElement, binding: { value: ReadAloudDirectiveValue }) { decorateReadAloudParagraphs(element, binding.value) },
}

function decorateReadAloudParagraphs(element: HTMLElement, value: ReadAloudDirectiveValue) {
  element.querySelectorAll('.inline-read-aloud, .inline-read-aloud-retry').forEach(button => button.remove())
  const messageId = Number(value.message?.id)
  const contentVersion = readAloudContentVersion(value.message?.createdAt)
  if (!value.enabled || !Number.isSafeInteger(messageId) || messageId <= 0 || !contentVersion) return

  const rendered = [...element.querySelectorAll<HTMLElement>('p, li')]
  const claimed = new Set<number>()
  for (const block of value.blocks) {
    const paragraphIndex = rendered.findIndex((item, index) => !claimed.has(index) && normalizeReadAloudText(item.textContent || '') === normalizeReadAloudText(block.displayText))
    if (paragraphIndex < 0) continue
    claimed.add(paragraphIndex)
    const paragraph = rendered[paragraphIndex]
    if (!paragraph) continue
    const key = readAloudKey(messageId, block.id, contentVersion)
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'inline-read-aloud'
    button.dataset.readAloudKey = key
    button.title = '朗读这一句'
    button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/></svg><span class="inline-read-aloud-label"></span>'
    syncReadAloudButton(button, key)
    button.addEventListener('click', () => void playReadAloud({ key, sessionId: currentSessionId.value, messageId, blockRef: block.id, contentVersion }))
    paragraph.append(button)
  }
  if (value.failed) {
    const retry = document.createElement('button')
    retry.type = 'button'
    retry.className = 'inline-read-aloud-retry'
    retry.textContent = '重新加载朗读'
    retry.addEventListener('click', () => void loadReadAloudBlocks(value.message as Record<string, unknown>, currentSessionId.value, true))
    element.append(retry)
  }
}

function readAloudBlocksFor(message: Record<string, unknown>) {
  const messageId = Number(message.id)
  const contentVersion = readAloudContentVersion(message.createdAt)
  if (!Number.isSafeInteger(messageId) || !contentVersion) return []
  return readAloudBlocks.get(readAloudBlockCacheKey(messageId, contentVersion)) || []
}

function readAloudBlocksFailedFor(message: Record<string, unknown>) {
  const messageId = Number(message.id)
  const contentVersion = readAloudContentVersion(message.createdAt)
  return Number.isSafeInteger(messageId) && Boolean(contentVersion) && readAloudBlockFailures.has(readAloudBlockCacheKey(messageId, contentVersion!))
}

function normalizeReadAloudText(value: string) {
  return value.replace(/\s+/g, '').trim()
}

function readAloudContentVersion(value: unknown) {
  if (typeof value !== 'string' && !(value instanceof Date)) return undefined
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString()
}

function readAloudBlockCacheKey(messageId: number, contentVersion: string) {
  return String(messageId) + ':' + contentVersion
}

function readAloudKey(messageId: number, blockRef: string, contentVersion: string) {
  return readAloudBlockCacheKey(messageId, contentVersion) + ':' + blockRef
}

function syncReadAloudButton(button: HTMLButtonElement, key: string) {
  const activeStatus = readAloudState.key === key ? readAloudState.status : 'idle'
  const status = activeStatus === 'idle' && isReadAloudCoolingDown(key) ? 'cooldown' : activeStatus
  button.classList.toggle('is-loading', status === 'loading' || (status === 'idle' && preparingReadAloud.has(key)))
  button.classList.toggle('is-playing', status === 'playing')
  button.classList.toggle('is-paused', status === 'paused')
  button.classList.toggle('is-error', status === 'error' || status === 'cooldown' || status === 'blocked')
  button.disabled = status === 'loading' || status === 'cooldown' || status === 'blocked'
  const label = button.querySelector<HTMLElement>('.inline-read-aloud-label')
  if (label) label.textContent = status === 'loading' ? '生成中' : status === 'error' ? '重试' : status === 'cooldown' ? '稍后重试' : status === 'blocked' ? '暂不可用' : status === 'idle' && preparingReadAloud.has(key) ? '准备中' : status === 'idle' && preparedReadAloud.has(key) ? '可播放' : ''
  button.setAttribute('aria-label', status === 'loading' ? '正在准备朗读' : status === 'playing' ? '暂停朗读这一句' : status === 'paused' ? '继续朗读这一句' : status === 'error' ? '重试朗读这一句' : status === 'cooldown' ? '朗读请求较多，请稍后重试' : status === 'blocked' ? '英文朗读暂不可用' : status === 'idle' && preparingReadAloud.has(key) ? '正在准备朗读，点击后就绪即播放' : '朗读这一句')
}

function syncReadAloudButtons() {
  document.querySelectorAll<HTMLButtonElement>('.inline-read-aloud').forEach(button => syncReadAloudButton(button, button.dataset.readAloudKey || ''))
}

function setReadAloudState(key = '', status: ReadAloudStatus = 'idle') {
  readAloudState.key = key
  readAloudState.status = status
  syncReadAloudButtons()
}

function setReadAloudCooldown(key: string, retryAfterSeconds = 3) {
  const delay = Math.min(Math.max(retryAfterSeconds, 1), 3600) * 1000
  const existingTimer = readAloudRetryTimers.get(key)
  if (existingTimer !== undefined) window.clearTimeout(existingTimer)
  readAloudRetryUntil.set(key, Date.now() + delay)
  setReadAloudState(key, 'cooldown')
  const timer = window.setTimeout(() => {
    readAloudRetryTimers.delete(key)
    readAloudRetryUntil.delete(key)
    if (readAloudState.key === key && readAloudState.status === 'cooldown') setReadAloudState(key, 'error')
    else syncReadAloudButtons()
  }, delay)
  readAloudRetryTimers.set(key, timer)
}

function isReadAloudCoolingDown(key: string) {
  const retryUntil = readAloudRetryUntil.get(key)
  if (!retryUntil) return false
  if (retryUntil > Date.now()) return true
  readAloudRetryUntil.delete(key)
  return false
}

function disposeReadAloudCooldowns() {
  readAloudRetryTimers.forEach(timer => window.clearTimeout(timer))
  readAloudRetryTimers.clear()
  readAloudRetryUntil.clear()
}

function releaseReadAloudAudio() {
  activeReadAudioCleanup?.()
  activeReadAudioCleanup = undefined
  activeReadAudio = undefined
  if (activeReadUrl) URL.revokeObjectURL(activeReadUrl)
  activeReadUrl = undefined
}

function stopReadAloud() {
  readAloudRequestId += 1
  readAloudController?.abort()
  readAloudController = undefined
  const audio = activeReadAudio
  releaseReadAloudAudio()
  audio?.pause()
  setReadAloudState()
}

type ReadAloudInput = { key: string; sessionId: number | null; messageId: number; blockRef: string; contentVersion: string }
const preparedReadAloud = new Map<string, Blob>()
const preparingReadAloud = new Map<string, Promise<Blob>>()
let preparationEpoch = 0
let preparationNavigation = 0
let preparedMessage = ''
const preparationControllers = new Set<AbortController>()

async function fetchReadAloudBlob(input: ReadAloudInput, signal: AbortSignal): Promise<Blob> {
    const token = localStorage.getItem('xy-token')
    const baseUrl = import.meta.env.VITE_API_BASE_URL || '/api'
    const response = await fetch(baseUrl + '/student/chat-sessions/' + String(input.sessionId) + '/read-aloud', {
      method: 'POST',
      signal: signal,
      headers: {
        'Content-Type': 'application/json',
        'X-Request-ID': crypto.randomUUID(),
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
      },
      body: JSON.stringify({
        sourceType: 'assistant_message',
        sourceRef: 'chat-message:' + String(input.messageId),
        readableBlockRef: input.blockRef,
        contentVersion: input.contentVersion,
      }),
    })
    if (!response.ok) throw await readAloudFailure(response)
    const blob = await response.blob()
    return blob
}

function waitPreparedReadAloud(pending: Promise<Blob>, signal: AbortSignal): Promise<Blob> {
  if (signal.aborted) return Promise.reject(new DOMException('Cancelled', 'AbortError'))
  return new Promise((resolve, reject) => {
    const cancel = () => { signal.removeEventListener('abort', cancel); reject(new DOMException('Cancelled', 'AbortError')) }
    signal.addEventListener('abort', cancel, { once: true })
    pending.then(value => { signal.removeEventListener('abort', cancel); resolve(value) }, error => { signal.removeEventListener('abort', cancel); reject(error) })
  })
}

async function prepareReadAloud(message: Record<string, unknown>, sessionId: number) {
  const latest = [...messages.value].reverse().find(item => item.role === 'assistant')
  if (!readAloudMounted || currentSessionId.value !== sessionId || latest?.streaming || Number(latest?.id) !== Number(message.id)) return
  const version = readAloudContentVersion(message.createdAt)
  if (!version) return
  const identity = String(sessionId) + ':' + readAloudBlockCacheKey(Number(message.id), version)
  if (preparedMessage === identity) return
  preparedMessage = identity
  const epoch = ++preparationEpoch
  for (const block of readAloudBlocksFor(message)) {
    if (!readAloudMounted || epoch !== preparationEpoch || currentSessionId.value !== sessionId) break
    const key = readAloudKey(Number(message.id), block.id, version)
    if (preparedReadAloud.has(key)) continue
    const controller = new AbortController()
    preparationControllers.add(controller)
    const timer = window.setTimeout(() => controller.abort(), READ_ALOUD_REQUEST_TIMEOUT_MS)
    const pending = fetchReadAloudBlob({ key, sessionId, messageId: Number(message.id), blockRef: block.id, contentVersion: version }, controller.signal)
    preparingReadAloud.set(key, pending)
    syncReadAloudButtons()
    try {
      const blob = await pending
      if (readAloudMounted && currentSessionId.value === sessionId && !controller.signal.aborted) {
        preparedReadAloud.set(key, blob)
        while (preparedReadAloud.size > 32 || [...preparedReadAloud.values()].reduce((sum, item) => sum + item.size, 0) > 32 * 1024 * 1024) {
          preparedReadAloud.delete(preparedReadAloud.keys().next().value!)
        }
      }
    } catch {
      // Background failure stays quiet; the same control can retry on demand.
      break
    } finally {
      window.clearTimeout(timer)
      if (preparingReadAloud.get(key) === pending) preparingReadAloud.delete(key)
      preparationControllers.delete(controller)
      syncReadAloudButtons()
    }
  }
}

function resetReadAloudPreparation() {
  preparationEpoch += 1
  preparationNavigation += 1
  preparedMessage = ''
  preparationControllers.forEach(controller => controller.abort())
  preparationControllers.clear()
  preparingReadAloud.clear()
  preparedReadAloud.clear()
  readAloudBlocks.clear()
  readAloudBlockLoads.clear()
}

async function playReadAloud(input: { key: string; sessionId: number | null; messageId: number; blockRef: string; contentVersion: string }) {
  if (!input.sessionId) return
  if (readAloudState.key === input.key && activeReadAudio) {
    const audio = activeReadAudio
    if (audio.paused) await startReadAloudPlayback(audio, input.key, readAloudRequestId)
    else audio.pause()
    return
  }
  if (isReadAloudCoolingDown(input.key)) return
  if (readAloudState.key === input.key && ['loading', 'cooldown', 'blocked'].includes(readAloudState.status)) return
  stopReadAloud()
  const requestId = ++readAloudRequestId
  const controller = new AbortController()
  readAloudController = controller
  let timedOut = false
  const timeout = window.setTimeout(() => {
    timedOut = true
    controller.abort()
  }, READ_ALOUD_REQUEST_TIMEOUT_MS)
  setReadAloudState(input.key, 'loading')
  try {
    const prepared = preparedReadAloud.get(input.key)
    const pending = preparingReadAloud.get(input.key)
    const blob = prepared || (pending
      ? await waitPreparedReadAloud(pending, controller.signal)
      : await fetchReadAloudBlob(input, controller.signal))
    window.clearTimeout(timeout)
    if (readAloudController === controller) readAloudController = undefined
    if (!readAloudMounted || requestId !== readAloudRequestId || currentSessionId.value !== input.sessionId) return
    activeReadUrl = URL.createObjectURL(blob)
    const audio = new Audio(activeReadUrl)
    activeReadAudio = audio
    const onPlay = () => {
      if (requestId === readAloudRequestId && activeReadAudio === audio) setReadAloudState(input.key, 'playing')
    }
    const onPause = () => {
      if (requestId === readAloudRequestId && activeReadAudio === audio && !audio.ended) setReadAloudState(input.key, 'paused')
    }
    const onEnded = () => {
      if (requestId !== readAloudRequestId || activeReadAudio !== audio) return
      releaseReadAloudAudio()
      setReadAloudState()
    }
    const onError = () => {
      if (requestId !== readAloudRequestId || activeReadAudio !== audio) return
      preparedReadAloud.delete(input.key)
      releaseReadAloudAudio()
      setReadAloudState(input.key, 'error')
      ElMessage.warning('音频无法播放，请重试生成')
    }
    audio.addEventListener('play', onPlay)
    audio.addEventListener('pause', onPause)
    audio.addEventListener('ended', onEnded, { once: true })
    audio.addEventListener('error', onError, { once: true })
    activeReadAudioCleanup = () => {
      audio.removeEventListener('play', onPlay)
      audio.removeEventListener('pause', onPause)
      audio.removeEventListener('ended', onEnded)
      audio.removeEventListener('error', onError)
    }
    await startReadAloudPlayback(audio, input.key, requestId)
  } catch (error) {
    if (requestId !== readAloudRequestId || (controller.signal.aborted && !timedOut)) return
    releaseReadAloudAudio()
    const failure = error instanceof ReadAloudFailure ? error : undefined
    console.warn(JSON.stringify({ event: 'read_aloud_client_failed', code: timedOut ? 'client_timeout' : failure?.code || 'client_failure' }))
    if (timedOut || failure?.code === 'read_aloud_timeout') {
      setReadAloudState(input.key, 'error')
      ElMessage.warning('朗读生成时间较长，请重试')
    }
    else if (failure?.code === 'read_aloud_content_stale') {
      setReadAloudState()
      ElMessage.warning('内容已更新，正在重新加载对话')
      await coachSession.open(input.sessionId)
    } else if (failure?.code === 'read_aloud_rate_limited') {
      setReadAloudCooldown(input.key, failure.retryAfterSeconds)
      ElMessage.warning(failure.message || '朗读请求较多，请稍后重试')
    } else if (failure?.code === 'read_aloud_not_configured' || failure?.retryable === false) {
      setReadAloudState(input.key, 'blocked')
      ElMessage.warning(failure?.code === 'read_aloud_unsupported_format' ? '当前音频格式暂不支持播放' : '英文朗读服务正在维护')
    } else {
      setReadAloudState(input.key, 'error')
      ElMessage.warning('英文朗读暂时不可用，请稍后重试')
    }
  } finally {
    window.clearTimeout(timeout)
    if (readAloudController === controller) readAloudController = undefined
  }
}

async function startReadAloudPlayback(audio: HTMLAudioElement, key: string, operationId: number) {
  try { await audio.play() }
  catch (error) {
    if (!readAloudMounted || operationId !== readAloudRequestId || activeReadAudio !== audio) return
    handleReadAloudPlaybackFailure(error, key, audio)
  }
}

function handleReadAloudPlaybackFailure(error: unknown, key: string, audio: HTMLAudioElement) {
  if (activeReadAudio !== audio) return
  const errorName = error instanceof Error ? error.name : 'unknown'
  console.warn(JSON.stringify({ event: 'read_aloud_playback_failed', errorName }))
  if (errorName === 'NotAllowedError') {
    setReadAloudState(key, 'error')
    ElMessage.warning('浏览器暂未播放，请再次点击重试')
    return
  }
  preparedReadAloud.delete(key)
  releaseReadAloudAudio()
  setReadAloudState(key, 'error')
  ElMessage.warning('音频无法播放，请重试生成')
}

class ReadAloudFailure extends Error {
  constructor(readonly code: ReadAloudFailureCode, message: string, readonly retryable: boolean, readonly retryAfterSeconds?: number) { super(message) }
}

async function readAloudFailure(response: Response) {
  let payload: any
  try { payload = await response.json() } catch {}
  const supportedCodes = new Set<ReadAloudFailureCode>(['read_aloud_content_stale', 'read_aloud_rate_limited', 'read_aloud_timeout', 'read_aloud_unavailable', 'read_aloud_not_configured', 'read_aloud_unsupported_format'])
  const rawCode = typeof payload?.errorCode === 'string' ? payload.errorCode : ''
  const code: ReadAloudFailureCode = supportedCodes.has(rawCode as ReadAloudFailureCode) ? rawCode as ReadAloudFailureCode : 'read_aloud_unavailable'
  const message = typeof payload?.message === 'string' ? payload.message : '英文朗读暂时不可用，请稍后重试'
  const retryAfterValue = Number(payload?.retryAfterSeconds ?? response.headers.get('Retry-After'))
  const retryAfterSeconds = Number.isInteger(retryAfterValue) && retryAfterValue > 0 ? retryAfterValue : undefined
  return new ReadAloudFailure(code, message, payload?.retryable !== false, retryAfterSeconds)
}

async function loadReadAloudBlocks(message: Record<string, unknown>, sessionId = currentSessionId.value, force = false, staleRecovery = false) {
  const messageId = Number(message.id)
  const contentVersion = readAloudContentVersion(message.createdAt)
  if (!sessionId || !Number.isSafeInteger(messageId) || !contentVersion) return
  const key = readAloudBlockCacheKey(messageId, contentVersion)
  if (force) {
    readAloudBlocks.delete(key)
    readAloudBlockFailures.delete(key)
  }
  if (readAloudBlocks.has(key) || readAloudBlockLoads.has(key)) return readAloudBlockLoads.get(key)
  const navigation = preparationNavigation
  const load = request.get('/student/chat-sessions/' + String(sessionId) + '/read-aloud-blocks/' + String(messageId), {
    params: { contentVersion },
  }).then((response: any) => {
    if (!readAloudMounted || currentSessionId.value !== sessionId || navigation !== preparationNavigation) return
    const blocks = Array.isArray(response.data?.blocks) ? response.data.blocks : []
    readAloudBlockFailures.delete(key)
    readAloudBlocks.set(key, blocks.filter((block: unknown): block is ReadAloudBlock => {
      const value = block as ReadAloudBlock
      return typeof value?.id === 'string' && typeof value?.displayText === 'string' && typeof value?.text === 'string'
    }))
    if (response.data?.prepareAudio === true) void prepareReadAloud(message, sessionId)
  }).catch(async (error: any) => {
    if (!readAloudMounted || currentSessionId.value !== sessionId || navigation !== preparationNavigation) return
    if (error?.response?.status === 409 && !staleRecovery) {
      readAloudBlocks.delete(key)
      readAloudBlockFailures.delete(key)
      readAloudBlockLoads.delete(key)
      ElMessage.warning('内容已更新，正在重新加载对话')
      await coachSession.open(sessionId)
      const refreshed = messages.value.find(item => Number(item.id) === messageId)
      if (refreshed) await loadReadAloudBlocks(refreshed as Record<string, unknown>, sessionId, true, true)
      return
    }
    readAloudBlockFailures.add(key)
  }).finally(() => { if (readAloudBlockLoads.get(key) === load) readAloudBlockLoads.delete(key) })
  readAloudBlockLoads.set(key, load)
  return load
}

watch(() => [currentSessionId.value, currentSubject.value], () => { stopReadAloud(); resetReadAloudPreparation() })
watch(() => messages.value.map(message => [message.id, message.createdAt, message.role, message.streaming]), () => {
  for (const message of messages.value) {
    if (message.role === 'assistant' && !message.streaming) void loadReadAloudBlocks(message as Record<string, unknown>)
  }
}, { deep: true, flush: 'post' })
onUnmounted(() => { readAloudMounted = false; stopReadAloud(); resetReadAloudPreparation(); disposeReadAloudCooldowns() })
const replySelection = ref<{ index: number; text: string } | null>(null)
function captureReplySelection(event: Event, index: number) {
  const selection = window.getSelection()
  const root = event.currentTarget as HTMLElement
  const text = selection?.toString().trim() || ''
  replySelection.value = text && root.contains(selection?.anchorNode || null) && root.contains(selection?.focusNode || null)
    ? { index, text: text.slice(0, 600) } : null
}
function quoteReply(index: number) {
  if (isLoading.value) return
  if (replySelection.value?.index !== index) {
    ElMessage.info('先选中回答里没看懂的文字，再点“解释选中内容”。')
    return
  }
  const quote = quotedFollowup(replySelection.value.text)
  userInput.value = userInput.value.trim() ? `${userInput.value}\n\n${quote}` : quote
  replySelection.value = null
  window.getSelection()?.removeAllRanges()
  void nextTick(() => { resizeChatInput(); chatInput.value?.focus() })
}
const welcomeTasks = [
  { title: '讲懂一道题', icon: Document, description: '上传题目，说说卡在哪一步', prompt: '请帮我讲懂这道题，先给提示。\n题目（也可以上传图片）：\n我卡在：' },
  { title: '词汇学习', icon: Reading, description: '背教材单词，听英音复习', prompt: '', to: '/student/ai-teacher/vocabulary' },
  { title: '修改作文', icon: EditPen, description: '贴上作文，一起改进表达', prompt: '请帮我修改作文，指出可以改进的地方并解释原因。\n作文题目：\n我的作文：' },
  { title: '练习英语', icon: ChatDotRound, description: '带着文章或问题开始练习', prompt: '我想练习英语。\n想练的内容（阅读、词汇或写作）：\n文章或问题：' },
]
function fillConversationPrompt(text: string) {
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
const coachAnswerDrafts = reactive<Record<string, string>>({})

function coachQuestionForMessage(message: any): AiCoachQuestion | undefined {
  return splitAiCoachMessage(typeof message?.content === 'string' ? message.content : '').question
}

function coachChoiceOptions(message: any) {
  const question = coachQuestionForMessage(message)
  return question?.type === 'single_choice' ? question.options : []
}

function coachFillPlaceholder(message: any) {
  const question = coachQuestionForMessage(message)
  return question?.type === 'fill_blank' ? question.placeholder || '请输入答案' : '请输入答案'
}

function coachAnswerKey(index: number, message: any) {
  return `${index}:${coachQuestionForMessage(message)?.id || 'unknown'}`
}

function coachAnswerDraft(index: number, message: any) {
  const id=coachQuestionForMessage(message)?.id
  const saved=messages.value.slice(index+1).filter(m=>m.role==='user').map(m=>parseAiCoachAnswer(m.content||'')).find(a=>a?.questionId===id)
  return saved?.answer || coachAnswerDrafts[coachAnswerKey(index, message)] || ''
}

function setCoachAnswerDraft(index: number, message: any, answer: string) {
  coachAnswerDrafts[coachAnswerKey(index, message)] = answer
}

function isAiCoachQuestionAnswered(index: number, questionId?: string) {
  if (!questionId) return false
  return messages.value.slice(index + 1).some(message => {
    if (message.role !== 'user') return false
    return parseAiCoachAnswer(message.content || '')?.questionId === questionId
  })
}

async function submitAiCoachAnswer(index: number, question?: AiCoachQuestion) {
  if (!question || isAiCoachQuestionAnswered(index, question.id)) return
  const answer = coachAnswerDrafts[`${index}:${question.id}`]?.trim()
  if (!answer) return
  userInput.value = buildAiCoachAnswerMessage(question, answer)
  await sendMessage()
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
const connectionError = ref(false)
let healthCheckTimer: ReturnType<typeof setInterval> | null = null

async function startHealthCheck() {
  const check = async () => {
    try {
      const res = await fetch('/api/health')
      if (res.ok) {
        if (connectionError.value) {
          connectionError.value = false
          ElMessage.success('网络连接已恢复')
          await loadAvailableModels()
          await loadSubjects()
          {
            await loadKBs(currentSubject.value)
            await loadSessions()
          }
        }
      } else if (!connectionError.value) {
        connectionError.value = true
      }
    } catch {
      if (!connectionError.value) {
        connectionError.value = true
      }
    }
  }
  await check()
  healthCheckTimer = setInterval(check, 15000)
}

function stopHealthCheck() {
  if (healthCheckTimer) {
    clearInterval(healthCheckTimer)
    healthCheckTimer = null
  }
}

async function retryConnection() {
  connectionError.value = false
  ElMessage.info('正在重新连接...')
  await loadAvailableModels()
  await loadSubjects()
  {
    await loadKBs(currentSubject.value)
    await loadSessions()
  }
  if (!connectionError.value) {
    ElMessage.success('连接已恢复')
  }
}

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
const pendingAttachments = ref<Attachment[]>([])
const fileInputRef = ref<HTMLInputElement | null>(null)
const isUploading = ref(false)
const previewImageUrl = ref('')

// ─── Phase26-A: 文件预览 ───
const previewDialogVisible = ref(false)
const previewTitle = ref('')
const previewContent = ref('')
const previewLoading = ref(false)

async function openFilePreview(att: Attachment) {
  if (att.type === 'image') {
    previewImageUrl.value = att.url
    return
  }
  if (att.type === 'pdf') {
    window.open(att.url, '_blank')
    return
  }
  // TXT / DOCX / 其他：加载内容并弹窗
  previewTitle.value = att.fileName
  previewDialogVisible.value = true
  previewLoading.value = true
  previewContent.value = ''
  try {
    // TXT / DOCX / 其他统一走后端 document-preview 端点
    // 后端会自动处理 UTF-8 / GBK 编码检测和 docx 解析
    const token = localStorage.getItem('xy-token')
    const baseUrl = import.meta.env.VITE_API_BASE_URL || '/api'
    const resp = await fetch(baseUrl + '/student/document-preview?url=' + encodeURIComponent(att.url), {
      headers: { 'Authorization': 'Bearer ' + token }
    })
    const data = await resp.json()
    const content = data?.data?.content || data?.content || ''
    previewContent.value = content || '（暂无法预览此文件内容）'
  } catch (err: any) {
    previewContent.value = '文件加载失败：' + (err.message || '未知错误')
  }
  previewLoading.value = false
}

function closePreview() {
  previewDialogVisible.value = false
  previewContent.value = ''
  previewTitle.value = ''
}

function formatSourcePages(source: any) {
  if (!source.pageStart) return ''
  return source.pageEnd && source.pageEnd !== source.pageStart
    ? `第 ${source.pageStart}-${source.pageEnd} 页`
    : `第 ${source.pageStart} 页`
}

async function openSource(source: LearningSourceCitation) {
  const fileType = String(source.fileType || '').toLowerCase()

  if (fileType.includes('pdf')) {
    try {
      const blobUrl = URL.createObjectURL(await learningMaterialsHttpAdapter.file(source.documentRef, source.revisionRef))
      const pageAnchor = source.pageStart ? `#page=${source.pageStart}` : ''
      window.open(blobUrl + pageAnchor, '_blank', 'noopener,noreferrer')
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 10 * 60 * 1000)
    } catch (error: any) {
      ElMessage.error(`教材原文件打开失败：${error.message || '未知错误'}`)
    }
    return
  }

  previewTitle.value = `${source.documentName}${source.chapter ? ` · ${source.chapter}` : ''}`
  previewDialogVisible.value = true
  previewLoading.value = true
  previewContent.value = ''
  try {
    const preview = await learningMaterialsHttpAdapter.preview(
      source.documentRef,
      source.chunkRef,
      source.revisionRef,
    )
    previewContent.value = preview.content || '该来源暂无可预览的原文块。'
  } catch (error: any) {
    previewContent.value = `来源加载失败：${error.message || '未知错误'}`
  } finally {
    previewLoading.value = false
  }
}

// ─── KB state ───
const showKbSelector = ref(false)
const availableKBs = ref<any[]>([])
const selectedKBs = ref<any[]>([])
const draftSelectedKBs = ref<any[]>([])
const kbSwitchPending = ref(false)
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
function normalizeKbIds(ids: number[]) {
  return [...new Set(ids.filter(id => Number.isInteger(id) && id > 0))].sort((a, b) => a - b)
}
function parseSessionKbIds(value: string | null | undefined) {
  try {
    const parsed = value ? JSON.parse(value) : []
    return Array.isArray(parsed) ? normalizeKbIds(parsed) : []
  } catch {
    return []
  }
}
function sameKbIds(left: number[], right: number[]) {
  return left.length === right.length && left.every((id, index) => id === right[index])
}
function toggleKb(kb: any) {
  const idx = draftSelectedKBs.value.findIndex(k => k.id === kb.id)
  if (idx >= 0) { draftSelectedKBs.value.splice(idx, 1); return }
  // 检查 KB 是否全 FAIL
  if (kb.studentUsable === false && kb.documentStats?.fail > 0) {
    ElMessage.warning('该知识库所有文档均不可用（解析失败），请先联系管理员修复')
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
async function showKbSelectorWithDraft(nextDraft: any[]) {
  draftSelectedKBs.value = nextDraft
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
  draftSelectedKBs.value = draftSelectedKBs.value.filter(kb => kb.id !== id)
}
async function createSessionForKnowledgeBases(nextKBs: any[]) {
  const payload: any = {
    subject: currentSubject.value,
    grade: currentGrade.value,
    kbIds: normalizeKbIds(nextKBs.map(kb => kb.id)),
  }
  if (selectedModelId.value) payload.modelId = selectedModelId.value
  if (activeLearningProject.value) { payload.learningProjectId = activeLearningProject.value.id; payload.learningProjectVersion = activeLearningProject.value.version }
  if (pendingConversationInstruction.value !== undefined) payload.learningRequirements = pendingConversationInstruction.value
  const session = await coachSession.create(`materials:${currentSessionId.value}`, payload)
  if (!session) return false
  currentSubject.value = session.subject || ''
  isNewSessionDraft.value = false
  const persistedIds = parseSessionKbIds(session.selectedKbIds)
  selectedKBs.value = availableKBs.value.filter(kb => persistedIds.includes(kb.id))
  await router.replace({ query: { ...route.query, session: String(session.id) } })
  ElMessage.success('已为新知识库新建对话，旧记录已保留')
  return true
}

async function applyKnowledgeBaseSelection(nextKBs: any[]): Promise<boolean> {
  if (isLoading.value) {
    ElMessage.warning('请等待当前回答完成后再切换知识库')
    return false
  }
  if (kbSwitchPending.value) return false
  kbSwitchPending.value = true
  closeKbSelector()
  if (!currentSessionId.value) {
    selectedKBs.value = nextKBs
    kbSwitchPending.value = false
    return true
  }

  const currentSession = sessions.value.find(session => session.id === currentSessionId.value)
  const currentIds = parseSessionKbIds(currentSession?.selectedKbIds)
  const nextIds = normalizeKbIds(nextKBs.map(kb => kb.id))
  if (sameKbIds(currentIds, nextIds)) {
    kbSwitchPending.value = false
    return true
  }

  const messageCount = Math.max(
    messages.value.length,
    Number(currentSession?.totalMessages || 0),
    Number(currentSession?._count?.messages || 0),
  )
  try {
    if (messageCount > 0) {
      return await createSessionForKnowledgeBases(nextKBs)
    }
    const res = await updateChatSession(currentSessionId.value, { kbIds: nextIds })
    const persistedSession = res.data || res
    const persistedIds = parseSessionKbIds(persistedSession.selectedKbIds)
    selectedKBs.value = availableKBs.value.filter(kb => persistedIds.includes(kb.id))
    currentSubject.value = persistedSession.subject || ''
    if (currentSession) { currentSession.selectedKbIds = JSON.stringify(persistedIds); currentSession.subject = currentSubject.value }
    return true
  } catch (error: any) {
    if (error?.response?.data?.errorCode === 'KB_CONTEXT_SWITCH_REQUIRES_NEW_SESSION') {
      try {
        await createSessionForKnowledgeBases(nextKBs)
        return true
      } catch (createError: any) {
        ElMessage.error(createError?.response?.data?.message || '新建对话失败，知识库未切换')
      }
      return false
    }
    ElMessage.error(error?.response?.data?.message || '知识库切换失败')
    return false
  } finally {
    kbSwitchPending.value = false
  }
}

async function requestKnowledgeBaseSelection(nextKBs: any[]): Promise<boolean> {
  const currentSession = sessions.value.find(session => session.id === currentSessionId.value)
  const currentIds = parseSessionKbIds(currentSession?.selectedKbIds)
  const nextIds = normalizeKbIds(nextKBs.map(kb => kb.id))
  const messageCount = Math.max(
    messages.value.length,
    Number(currentSession?.totalMessages || 0),
    Number(currentSession?._count?.messages || 0),
  )
  if (currentSessionId.value && !sameKbIds(currentIds, nextIds) && messageCount > 0) {
    try {
      await ElMessageBox.confirm(
        '切换后将创建新对话，当前对话和历史记录会保留。',
        '确认切换知识库',
        { confirmButtonText: '创建新对话', cancelButtonText: '取消', type: 'warning' },
      )
    } catch {
      return false
    }
  }
  return applyKnowledgeBaseSelection(nextKBs)
}

async function confirmKbSelection() {
  await requestKnowledgeBaseSelection([...draftSelectedKBs.value])
}

// ─── Phase26-A: 文件上传 ───
function triggerFileInput() {
  if (isUploading.value) return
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
  const files = e.dataTransfer?.files
  if (!files || files.length === 0) return
  await uploadFiles(Array.from(files))
}

async function uploadFiles(files: File[]) {
  isUploading.value = true
  for (const file of files) {
    try {
      const res = await uploadFile(file)
      const data = res.data
      pendingAttachments.value.push({
        type: data.type,
        url: data.url,
        fileName: data.fileName,
        mimeType: data.mimeType,
        size: data.size,
      })
    } catch (err: any) {
      ElMessage.error(`上传失败: ${file.name} — ${err?.response?.data?.message || err.message || '未知错误'}`)
    }
  }
  isUploading.value = false
}

function removeAttachment(index: number) {
  pendingAttachments.value.splice(index, 1)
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

// ─── 智能滚动 ───
const SCROLL_THRESHOLD = 80;
function isNearBottom() {
  var el = messagesRef.value;
  if (!el) return true;
  return el.scrollHeight - el.scrollTop - el.clientHeight < SCROLL_THRESHOLD;
}

function scrollToBottom(force: boolean) {
  if (!force && !isNearBottom()) return;
  nextTick(function() {
    if (messagesRef.value) messagesRef.value.scrollTop = messagesRef.value.scrollHeight;
  });
}

// ─── Platform-owned rich teaching content renderer ───
function renderMarkdown(text: string, streaming = false): string {
  return streaming ? renderStreamingMarkdown(text) : renderRichMarkdown(text)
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
async function loadAvailableModels() {
  try { const res = await request.get('/student/available-ai-models'); availableModels.value = res.data || [] }
  catch { availableModels.value = []; connectionError.value = true }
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
const filteredCoachKBs = computed(() => {
  const query = kbSearchQuery.value.trim().toLocaleLowerCase()
  return availableKBs.value.filter(kb => getKbDisplayName(kb).toLocaleLowerCase().includes(query))
})
let kbLoadRun = 0
async function loadKBs(_subject?: string) {
  const current = ++kbLoadRun
  kbLoadState.value = 'loading'; availableKBs.value = []; kbSearchQuery.value = ''
  try {
    const res = await request.get('/student/learning-materials')
    if (current !== kbLoadRun) return
    availableKBs.value = (res.data.materials || []).map((m:any) => ({ id: Number(m.contentRef.split(':')[1]), name: m.title, subjectName: m.subject, gradeName: m.grade, textbookName: m.textbook, studentUsable: true }))
    kbLoadState.value = 'loaded'
  } catch {
    if (current !== kbLoadRun) return
    availableKBs.value = []; kbLoadState.value = 'failed'; connectionError.value = true
  }
}
async function refreshCoachKnowledgeBases() {
  await loadKBs(currentSubject.value)
}

async function createScopedCoachConversation(title: string, knowledgeBase: any): Promise<boolean> {
  // A routed knowledge-point entry may arrive while unrelated UI loading state
  // is settling; it still owns no conversation and must be allowed to create one.
  if (isCreatingSession.value || currentSessionId.value) return false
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
    connectionError.value = true
    ElMessage.error('进入 AI 教练对话失败，请重试')
    return false
  }
}

async function enterTextbookConversation(knowledgeBase: any) {
  const created = await createScopedCoachConversation(getKbDisplayName(knowledgeBase), knowledgeBase)
  if (!created) return
  focusCoachComposer()
}

async function enterKnowledgePointConversation(topic: CoachTopicOption, knowledgeBase: any) {
  const created = await createScopedCoachConversation(topic.displayName, knowledgeBase)
  if (!created) return false
  userInput.value = `我想学习知识点「${topic.displayName}」（所属课时：${topic.lessonTitle}）。请基于当前教材，从这个知识点开始引导我。`
  await sendMessage()
  return true
}

async function enterRoutedKnowledgePointConversation(): Promise<boolean> {
  const contentRef = routeCoachContentRef.value
  const knowledgePointRef = routeCoachKnowledgePointRef.value
  const lessonRef = routeCoachLessonRef.value
  if ((!contentRef || !knowledgePointRef) && !lessonRef) return false
  if (isCreatingSession.value || currentSessionId.value) return false
  routedCoachEntryState.value = 'resolving'
  try {
    let resolved: { knowledgeBase: any; topic: CoachTopicOption } | undefined
    if (contentRef && knowledgePointRef) {
      const knowledgeBaseId = Number(contentRef.slice('knowledge-base:'.length))
      const knowledgeBase = availableKBs.value.find(kb => kb.id === knowledgeBaseId)
      if (knowledgeBase) {
        const res = await request.get(`/student/knowledge-bases/${knowledgeBaseId}/learning-scope`)
        const topic = ((res.data || []) as CoachTopicOption[]).find(item => item.knowledgePointRef === knowledgePointRef)
        if (topic) resolved = { knowledgeBase, topic }
      }
    } else if (lessonRef) {
      const scopes = await Promise.all(availableKBs.value.map(async knowledgeBase => {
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
    if (!resolved) {
      routedCoachEntryState.value = 'unavailable'
      return false
    }
    const entered = await enterKnowledgePointConversation(resolved.topic, resolved.knowledgeBase)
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
    routedCoachEntryState.value = 'failed'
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
  const previousId = currentSessionId.value
  try {
    if (!await coachSession.refresh()) return
    if (previousId && !currentSessionId.value) { invalidateGoalSuggestion(); selectedKBs.value = [] }
    if (hasRoutedCoachTarget.value && !currentSessionId.value) return
    const requestedProject = learningProjects.value.find(p => p.id === Number(route.query.project))
    if (!currentSessionId.value && requestedProject && !route.query.session) { await startNewSessionDraft(requestedProject); return }
    // 进入 AI 教练先展示功能首页；只有显式带 session 参数或恢复中的会话才打开历史对话。
    if (!currentSessionId.value && !isNewSessionDraft.value && !route.query.session && !restoringConversation) { await startNewSessionDraft(); return }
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
    if (sessions.value.length === 0) connectionError.value = true
  }
}

let navigationConfirmationPending = false
async function allowConversationNavigation(): Promise<boolean> {
  if (!isLoading.value) return true
  if (navigationConfirmationPending) return false
  navigationConfirmationPending = true
  try {
    await ElMessageBox.confirm('当前回答尚未完成。切换会停止生成，未完成的回答不会保存；之前已完成的对话不受影响。', '停止回复并切换？', {
      confirmButtonText: '停止并切换', cancelButtonText: '继续等待', type: 'warning', showClose: false,
    })
    stopReply()
    return true
  } catch { return false }
  finally { navigationConfirmationPending = false }
}
async function switchSession(id: number, preserveRouteContext = false) {
  if (isCreatingSession.value || contextMutationPending()) return
  if (id === currentSessionId.value && sessionHistoryState.value === 'ready') { mobileHistoryOpen.value = false; return }
  if (!await allowConversationNavigation()) return
  replySelection.value = null
  saveComposerDraft()
  const history = coachSession.open(id).then(loaded => ({ loaded, error: false }), () => ({ loaded: false, error: true }))
  mobileHistoryOpen.value = false
  invalidateGoalSuggestion()
  isNewSessionDraft.value = false
  selectedKBs.value = []; showKbSelector.value = false; showModelPanel.value = false; pendingConversationInstruction.value = undefined
  const session = sessions.value.find(s => s.id === id)
  activeLearningProjectId.value = session?.learningProjectId ?? null
  currentSubject.value = session?.subject || ''
  restoreComposerDraft()
  selectedKBs.value = parseSessionKbIds(session?.selectedKbIds).map(kbId => availableKBs.value.find(k=>k.id===kbId) || {id:kbId,name:'教材暂不可用',studentUsable:false})
  await router.replace({ query: { ...(preserveRouteContext ? route.query : {}), session: String(id), project: undefined } })
  try {
    const result = await history
    if (currentSessionId.value !== id) return
    if (result.error) connectionError.value = true
    if (result.loaded) scrollToBottom(true)
  } catch {
    if (currentSessionId.value === id) connectionError.value = true
  }
}
async function startNewSessionDraft(project?: LearningProject, preserveConversationInstruction = false) {
  vocabularyPreviewOpen.value = false
  if (contextMutationPending()) return
  if (isCreatingSession.value || !await allowConversationNavigation()) return
  replySelection.value = null
  saveComposerDraft(); coachSession.reset()
  activeLearningProjectId.value = project?.id ?? null
  if (!preserveConversationInstruction) pendingConversationInstruction.value = undefined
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
async function createNewSession(): Promise<boolean> {
  if (currentSessionId.value) return true
  if (createSessionRequest) return createSessionRequest
  createSessionRequest = (async () => {
    mobileHistoryOpen.value = false
    invalidateGoalSuggestion()
    const payload: any = { subject: currentSubject.value, grade: currentGrade.value }
    payload.kbIds = selectedKBs.value.map(k => k.id)
    if (activeLearningProjectId.value) { payload.learningProjectId = activeLearningProjectId.value; payload.learningProjectVersion = draftProjectVersion.value }
    payload.learningRequirements = pendingConversationInstruction.value === undefined
      ? activeLearningProject.value?.requirements || defaultCoachConversationInstruction({ subject: currentSubject.value, grade: currentGrade.value })
      : pendingConversationInstruction.value
    payload.title = coachConversationTitle(userInput.value)
    if (selectedModelId.value) payload.modelId = selectedModelId.value
    try {
      const scope = draftKey()
      const session = await coachSession.create(scope, payload)
      if (!session) return false
      composerDrafts.delete(scope)
      currentSubject.value = session.subject || ''
      isNewSessionDraft.value = false
      showKbSelector.value = false
      await router.replace({ query: { ...route.query, project: undefined, session: String(session.id) } })
      return true
    } catch (error: any) {
      connectionError.value = true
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
    if (result && result.removedCurrent && currentSessionId.value === null) selectedKBs.value = []
  } catch {
    ElMessage.error('删除对话失败，请重试')
  }
}

async function clearAllSessions() {
  if (!confirm('⚠️ 确定要清空所有AI历史对话和记忆吗？此操作不可恢复！')) return
  invalidateGoalSuggestion()
  try {
    const d = await coachSession.clear()
    if (!d) return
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
  if (e.isComposing) return
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    sendMessage()
  }
}

async function sendMessage(edited?: { content: string; attachments: any[] }) {
  if (isVocabularyDemoPreview) { ElMessage.info('这是现有教练页面的前端预览，请点击背单词体验卡片。'); return }
  if (sessionHistoryState.value !== 'ready' || isUploading.value || isLoading.value) return
  if (isCreatingSession.value || coachSession.listMutationPending.value) return
  if (kbSwitchPending.value) {
    ElMessage.warning('知识库正在切换，请稍后再发送')
    return
  }
  const sendContent = (edited?.content ?? userInput.value).trim()
  const sendAttachments = edited?.attachments ?? pendingAttachments.value
  const hasAttachments = sendAttachments.length > 0
  if (!sendContent && !hasAttachments) return
  if (!currentSessionId.value) {
    const created = await createNewSession()
    if (!created || !currentSessionId.value) {
      ElMessage.error('当前没有可用对话，请新建对话后再发送')
      return
    }
  }

  invalidateGoalSuggestion()
  // Phase26-A: 提取附件并清空输入区
  const attachments = hasAttachments ? sendAttachments.map(a => ({ type: a.type, url: a.url, fileName: a.fileName, mimeType: a.mimeType, size: a.size })) : undefined
  if (!edited) { pendingAttachments.value = []; userInput.value = '' }
  const content = sendContent
  const sendingSessionId = currentSessionId.value
  const sendingKbIds = normalizeKbIds(selectedKBs.value.map(kb => kb.id))
  const learningMode = roundState.value.round?.phase === 'explanation'
    && roundState.value.round.target.kind === 'knowledge_point'
    ? 'socratic_guidance'
    : undefined
  const learningTarget = learningMode && roundState.value.round?.target.kind === 'knowledge_point'
    ? roundState.value.round.target.knowledgePointTitle
    : undefined
  const sendingMessages = messages.value

  sendingMessages.push({ role: 'user', content, attachments })
  scrollToBottom(true)
  isLoading.value = true

  const assistantMessage = reactive<Record<string, unknown>>({
    role: 'assistant',
    content: sendingKbIds.length > 0 ? '正在检索教材并生成回答…' : '正在生成回答…',
    streaming: true,
  })
  sendingMessages.push(assistantMessage)
  scrollToBottom(true)
  const operation = goalSuggestionResource.begin()
  const isCurrentOperation = () => goalSuggestionResource.isCurrent(operation)
    && currentSessionId.value === sendingSessionId && messages.value === sendingMessages
  const isActiveOperation = () => goalSuggestionResource.isActive(operation)
    && currentSessionId.value === sendingSessionId && messages.value === sendingMessages

  // SSE 流式输出 — Safari/Firefox 在响应头已返回后不一定会因 AbortSignal
  // 终止 reader.read()，因此同时主动取消 reader，避免界面永久转圈。
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined
  let fullContent = ''
  let streamCompleted = false
  const cancelReader = () => { void reader?.cancel().catch(() => undefined) }
  operation.signal.addEventListener('abort', cancelReader, { once: true })
  let streamTimedOut = false
  let responseDeadline: ReturnType<typeof setTimeout> | undefined
  const clearResponseDeadline = () => {
    if (responseDeadline) clearTimeout(responseDeadline)
    responseDeadline = undefined
  }
  responseDeadline = setTimeout(() => {
    streamTimedOut = true
    delete assistantMessage.streaming
    assistantMessage.content = '回答请求已超时，请重新提问。'
    if (fullContent) assistantMessage.content = `${fullContent}\n\n（回答未完成：请求超时，请重试。）`
    if (currentSessionId.value === sendingSessionId && messages.value === sendingMessages) {
      isLoading.value = false
      scrollToBottom(false)
    }
    goalSuggestionResource.abort()
    void reader?.cancel().catch(() => undefined)
  }, 75000)

  try {
    const token = localStorage.getItem('xy-token');
    const baseUrl = import.meta.env.VITE_API_BASE_URL || '/api';
    const url = baseUrl + '/student/chat-sessions/' + sendingSessionId + '/messages/stream';

    const response = await fetch(url, {
      method: 'POST',
      signal: operation.signal,
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
      body: JSON.stringify({
        content,
        attachments,
        kbIds: sendingKbIds,
        ...(learningMode ? { learningMode } : {}),
        ...(learningTarget ? { learningTarget } : {}),
      }),
    });

    if (!response.ok || !response.body) {
      throw new Error('SSE not available (status=' + response.status + ')');
    }

    reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!isCurrentOperation()) return
      buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split('\n\n');
      buffer = parts.pop() || '';
      for (const part of parts) {
        if (part.startsWith('event: error')) {
          // A failed turn is not completion; ordinary chat does not silently send it again.
          const dataMatch = part.match(/data:\s*(.*)/);
          const errorMsg = dataMatch ? dataMatch[1] : '未知错误';
          throw new Error('SSE error: ' + errorMsg);
        } else if (part.startsWith('event: done')) {
          streamCompleted = true
          const dataMatch = part.match(/data:\s*(.*)/);
          if (dataMatch) {
            try {
              const donePayload = JSON.parse(dataMatch[1]);
              if (!isCurrentOperation()) return
              assistantMessage.sources = decodeLearningSourceCitations(donePayload.sources)
              if (typeof donePayload.answerRef === 'string') assistantMessage.answerRef = donePayload.answerRef
              const suggestion = isLearningRoundReleased.value
                ? goalSuggestionResource.decodeCurrent(operation, donePayload.goalSuggestion)
                : null
              if (suggestion) assistantMessage.goalSuggestion = suggestion
            } catch {}
          }
        } else if (part.startsWith('data: ')) {
          const dataStr = part.slice(6).trim();
          if (dataStr === '{}') continue;
          try {
            const parsed = JSON.parse(dataStr);
            if (parsed.t) {
              fullContent += parsed.t;
              if (!isCurrentOperation()) return
              assistantMessage.content = fullContent;
              scrollToBottom(false);
            }
          } catch (e) {
            fullContent += dataStr;
            if (!isCurrentOperation()) return
            assistantMessage.content = fullContent;
            scrollToBottom(false);
          }
        }
      }
    }

    if (streamTimedOut) throw new Error('SSE stream timed out')
    if (!isCurrentOperation()) return
    if (!streamCompleted) throw new Error('SSE ended without completion')
    assistantMessage.content = fullContent
    delete assistantMessage.streaming
    await attachPersistedReadAloudIdentity(sendingSessionId, assistantMessage, fullContent)
  } catch (err) {
    if (streamTimedOut) return
    if (!isActiveOperation()) return
    if (operation.signal.aborted) {
      delete assistantMessage.streaming
      assistantMessage.content = fullContent ? `${fullContent}\n\n（已停止，回答未完成。）` : '已停止回复。'
      return
    }
    clearResponseDeadline()
    delete assistantMessage.streaming
    if (!learningMode) {
      assistantMessage.content = fullContent
        ? `${fullContent}\n\n（回答未完成，请重试。）`
        : '当前老师暂时无法回答，请重试。'
      scrollToBottom(false)
      return
    }
    console.warn('[sendMessage] SSE failed, falling back:', (err as any)?.message || err);
    delete assistantMessage.streaming
    assistantMessage.content = '流式响应较慢，正在切换备用方式…'

    try {
      const res = await request.post('/student/chat-sessions/' + sendingSessionId + '/messages', {
        content,
        attachments,
        kbIds: sendingKbIds,
        ...(learningMode ? { learningMode } : {}),
        ...(learningTarget ? { learningTarget } : {}),
      }, { signal: operation.signal, timeout: 60000 })
      if (!isCurrentOperation()) return
      const msg = (res as any).data || {};
      assistantMessage.content = msg.content || ''
      assistantMessage.sources = decodeLearningSourceCitations(msg.sources)
      if (typeof msg.answerRef === 'string') assistantMessage.answerRef = msg.answerRef
      assistantMessage.debug = msg.debug || null
      const suggestion = isLearningRoundReleased.value
        ? goalSuggestionResource.decodeCurrent(operation, msg.goalSuggestion)
        : null
      if (suggestion) assistantMessage.goalSuggestion = suggestion
      await attachPersistedReadAloudIdentity(sendingSessionId, assistantMessage, String(assistantMessage.content || ''))
      scrollToBottom(false);
    } catch (e2) {
      if (!isActiveOperation()) return
      if (operation.signal.aborted) {
        assistantMessage.content = '回答请求已取消。'
        return
      }
      console.error('[sendMessage] Fallback also failed:', (e2 as any)?.message || e2);
      const errorData = (e2 as any)?.response?.data
      assistantMessage.content = errorData?.errorCode === 'KB_CONTEXT_MISMATCH'
        ? errorData.message
        : '抱歉，暂时无法回复，请稍后再试。';
      scrollToBottom(false);
    }
  } finally {
    operation.signal.removeEventListener('abort', cancelReader)
    await reader?.cancel().catch(() => undefined)
    reader?.releaseLock()
    clearResponseDeadline()
    if (isActiveOperation()) { isLoading.value = false; void loadSessions() }
  }
}

function hasUnsentDraft(): boolean {
  if (userInput.value.trim() || pendingAttachments.value.length || isUploading.value) return true
  if (editingMessageId.value !== null && editContent.value !== messages.value[editingMessageId.value]?.content) return true
  for (const [key, draft] of composerDrafts) {
    // The live composer is authoritative; its cached snapshot may predate a send or clear.
    if (key !== draftKey() && (draft.text.trim() || draft.attachments.length)) return true
  }
  return false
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

async function attachPersistedReadAloudIdentity(sessionId: number, message: Record<string, unknown>, content: string) {
  try {
    const response = await getChatMessages(sessionId)
    const latest = Array.isArray(response.data) ? response.data.at(-1) : undefined
    if (latest?.role === 'assistant' && latest.content === content && Number.isSafeInteger(latest.id) && latest.createdAt) {
      message.id = latest.id
      message.createdAt = latest.createdAt
    }
  } catch {
    // The already-visible reply remains usable; a later session reload supplies its immutable identity.
  }
}

onMounted(async () => {
  if (isVocabularyDemoPreview) { kbLoadState.value = 'loaded'; return }
  if (isLearningRoundReleased.value) {
    void initializeLearningRound()
  }
  await loadStudentGrade()
  await loadAvailableModels()
  await loadSubjects()
  if (!hasRoutedCoachTarget.value && !roundTaskRef.value && !roundWrongQuestionRef.value && restoreSubject) currentSubject.value = restoreSubject
  if (routeCoachSubject.value && hasRoutedCoachTarget.value) currentSubject.value = routeCoachSubject.value
  {
    await loadProjects()
    await loadKBs(currentSubject.value)
    const enteredKnowledgePoint = await enterRoutedKnowledgePointConversation()
    if (!enteredKnowledgePoint) await loadSessions()
  }
  if (!selectedModelId.value && availableModels.value.length > 0) {
    selectedModelId.value = availableModels.value[0].id
  }
  restoringConversation = false
  // Phase26-B: 启动健康检查，后端断连时用户可见
  startHealthCheck()
})

onUnmounted(() => {
  coachSession.dispose()
  ++kbLoadRun
  stopHealthCheck()
  stopGoalSuggestionSession()
  invalidateGoalSuggestion()
  goalSuggestionResource.dispose()
  learningRound.dispose()
})
</script>

<style scoped>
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

@media (max-width: 768px) {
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

@media (max-width: 768px) {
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
.msg-text :deep(.inline-read-aloud) { float: right; display: inline-flex; min-width: 40px; height: 40px; margin: -2px 0 0 10px; padding: 0 10px; align-items: center; justify-content: center; gap: 5px; border: 1px solid #b7d2aa; border-radius: 10px; color: #355c2a; background: #f7fbf4; cursor: pointer; }
.msg-text :deep(.inline-read-aloud:hover) { background: #eef7e9; }
.msg-text :deep(.inline-read-aloud:focus-visible) { outline: 3px solid var(--color-focus-ring); outline-offset: 2px; }
.msg-text :deep(.inline-read-aloud.is-loading), .msg-text :deep(.inline-read-aloud.is-playing) { border-color: var(--coach-accent); color: #fff; background: var(--coach-accent); }
.msg-text :deep(.inline-read-aloud.is-error) { border-color: #d7a74b; color: #7a4d00; background: #fff8e7; }
.msg-text :deep(.inline-read-aloud:disabled) { cursor: not-allowed; opacity: .78; }
.msg-text :deep(.inline-read-aloud svg) { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.msg-text :deep(.inline-read-aloud-label:empty) { display: none; }
.msg-text :deep(.inline-read-aloud-label) { font-size: 13px; font-weight: 700; white-space: nowrap; }
.msg-text :deep(.inline-read-aloud-retry) { display: block; margin: 8px 0 0 auto; padding: 6px 10px; border: 1px solid #c8d7c0; border-radius: 9px; color: #4f6749; background: #f8fbf6; cursor: pointer; }
.msg-text :deep(.inline-read-aloud-retry:hover) { background: #eef7e9; }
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
  .msg-text :deep(.inline-read-aloud) { min-width: 44px; height: 44px; }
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
.composer-toolbar .upload-btn, .material-tool, .composer-toolbar .model-selector { display:inline-flex; align-items:center; justify-content:center; gap:6px; min-height:36px; height:36px; min-width:0; padding:0 8px; border:0; border-radius:var(--radius-sm); background:transparent; color:var(--color-text-secondary); font-size:13px; font-weight:400; }
.composer-toolbar .upload-btn { width:36px; flex:none; }
.composer-toolbar .upload-btn svg { width:20px; height:20px; }
.material-tool svg { width:16px; height:16px; }
.material-tool { flex:none; white-space:nowrap; }
.composer-toolbar .upload-btn:hover, .material-tool:hover, .composer-toolbar .model-selector:hover { background:var(--color-secondary-bg); }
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

@media (max-width: 768px) {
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
