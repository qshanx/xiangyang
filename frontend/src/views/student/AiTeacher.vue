<template>
<div class="ai-teacher-page" :class="{ 'history-collapsed': !desktopHistoryOpen }" :inert="Boolean(roundState.confirmation)" :aria-hidden="roundState.confirmation ? 'true' : undefined">
  <div class="ai-teacher-layout">
    <div v-if="mobileHistoryOpen" class="mobile-history-backdrop" aria-hidden="true" @click="mobileHistoryOpen = false"></div>
    <div ref="historyPanel" class="conversation-sidebar" :class="{ 'mobile-open': mobileHistoryOpen }" :role="mobileHistoryOpen ? 'dialog' : undefined" :aria-modal="mobileHistoryOpen || undefined" aria-label="学习会话" @keydown="handleHistoryKeydown">
      <div class="sidebar-header">
        <div class="history-heading"><strong>学习对话</strong><button type="button" class="history-collapse" aria-label="收起历史对话" @click="desktopHistoryOpen = false"><Fold class="coach-icon" /></button></div>
        <router-link to="/student/learn" class="coach-return">← 自主学习</router-link>
        <button
          ref="historyToggle"
          class="mobile-history-toggle"
          type="button"
          :aria-expanded="mobileHistoryOpen"
          aria-controls="mobile-conversation-drawer"
          @click="mobileHistoryOpen = !mobileHistoryOpen"
        >
          {{ mobileHistoryOpen ? '收起会话' : '会话' }}
        </button>
        <button type="button" class="new-chat-btn" :disabled="isCreatingSession || isLoading" @click="startNewSessionDraft()">
          {{ isCreatingSession ? '正在创建…' : '+ 新建对话' }}
        </button>
      </div>
      <div id="mobile-conversation-drawer" class="conversation-list" :class="{ 'is-empty': sessions.length === 0 }">
        <div class="project-list-heading">最近对话 · 全部学科</div>
        <div v-for="session in sessions" :key="session.id" class="conversation-item" :class="{ active: currentSessionId === session.id }">
          <div class="conv-main">
            <input v-if="editingId === session.id" v-model="renameTitle" class="rename-input" aria-label="会话名称" @blur="confirmRename(session.id)" @keyup.enter="confirmRename(session.id)" @keydown.esc.stop.prevent="cancelRename" @click.stop autofocus />
            <button v-else type="button" class="conv-select" :aria-pressed="currentSessionId === session.id" :aria-label="session.title || '新对话'" :disabled="isLoading" @click="switchSession(session.id)">
            <span class="conv-icon" aria-hidden="true">💬</span>
            <span class="conv-info">
              <span class="conv-title">{{ session.title || '新对话' }}</span>
              <span class="conv-time">{{ formatTime(session.updatedAt) }}</span>
            </span>
            </button>
          </div>
          <div class="conv-actions">
            <button class="conv-btn" @click.stop="startRename(session)" title="重命名" aria-label="重命名"><EditPen class="coach-icon" /></button>
            <button class="conv-btn del" @click.stop="deleteSession(session.id)" title="删除" aria-label="删除"><Delete class="coach-icon" /></button>
          </div>
        </div>
        <div v-if="sessions.length === 0" class="no-conv">还没有对话记录<br>选教材或直接提问，开始第一次学习</div>
        <div class="project-list-heading">学习项目<button type="button" aria-label="创建学习项目" :disabled="isLoading || isCreatingSession" @click="projectEditor = { project: null }">＋</button></div>
        <div v-if="projectsError" role="status">项目暂不可用 <button @click="loadProjects">重试</button></div>
        <div v-for="project in learningProjects" :key="project.id" class="learning-project-item">
          <button type="button" :class="{active:activeLearningProjectId===project.id}" :disabled="isLoading || isCreatingSession" @click="openLearningProject(project)"><FolderOpened class="coach-icon" aria-hidden="true" /> {{project.name}}</button>
          <template v-if="activeLearningProjectId===project.id">
            <button v-for="s in sessions.filter(s=>s.learningProjectId===project.id)" :key="s.id" type="button" class="project-conversation" :disabled="isLoading || isCreatingSession" @click="switchSession(s.id)">{{s.title||'新对话'}}</button>
            <button type="button" class="project-conversation" :disabled="isLoading || isCreatingSession" @click="startNewSessionDraft(project)">＋ 项目内对话</button>
          </template>
        </div>
      </div>
      <div v-if="sessions.length > 0" class="sidebar-footer">
        <button class="clear-all-btn" @click="clearAllSessions" :disabled="sessions.length === 0">清空所有对话</button>
      </div>
    </div>

    <div v-if="$slots.vocabularyDemo" v-show="vocabularyPreviewOpen" class="chat-main vocabulary-preview-surface" :inert="mobileHistoryOpen">
      <div class="chat-header"><div class="chat-header-left"><button type="button" class="round-button secondary" @click="vocabularyPreviewOpen = false">← 返回对话</button><div><div class="chat-header-title">背单词 · Seven老师</div><div class="chat-header-sub">卡片练习 · 前端体验</div></div></div></div>
      <slot name="vocabularyDemo" />
    </div>
    <div v-if="projectOverview && activeLearningProject" v-show="!vocabularyPreviewOpen" class="chat-main project-overview" :inert="mobileHistoryOpen">
      <small>我的学习项目</small><h1>{{activeLearningProject.name}}</h1><p>把同一个学习目标下的对话放在一起。</p>
      <div class="project-actions"><button class="new-chat-btn" @click="startNewSessionDraft(activeLearningProject)">＋ 项目内对话</button><button @click="editLearningProject">管理教材与要求</button></div>
      <section><h3>项目教材</h3><span v-for="id in activeLearningProject.kbIds" :key="id" class="project-book">{{availableKBs.find(k=>k.id===id)?.name||'教材暂不可用'}}</span><p v-if="!activeLearningProject.kbIds.length">未选教材，也可以直接开始对话。</p><p>{{activeLearningProject.requirements||'尚未添加学习要求'}}</p><small>用于之后的新对话，已有对话保留原范围。</small></section>
      <h3>项目对话</h3><button v-for="s in sessions.filter(s=>s.learningProjectId===activeLearningProjectId)" :key="s.id" class="project-history" @click="switchSession(s.id)">{{s.title||'新对话'}} →</button>
    </div>
    <div v-else v-show="!vocabularyPreviewOpen" class="chat-main" :inert="mobileHistoryOpen">
      <div class="chat-header">
        <div class="chat-header-left">
          <button type="button" class="history-expand" aria-label="展开历史对话" @click="desktopHistoryOpen = true"><Expand class="coach-icon" /></button>
          <span class="chat-header-icon"><Sunny class="coach-icon" aria-hidden="true" /></span>
          <div>
            <div class="chat-header-title">{{activeLearningProject?.name || '普通对话'}} · Seven老师</div>
            <div class="chat-header-sub">AI 学习教练 · {{ currentSubject || '学习教练' }}<template v-if="currentGrade"> / {{ currentGrade }}</template></div>
          </div>
        </div>
      </div>
      <router-link class="vocabulary-learning-entry" to="/student/ai-teacher/vocabulary"><span>Aa</span><span><strong>词汇学习</strong><small>听英音，中英双向复习</small></span><b>→</b></router-link>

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
          <div class="msg-avatar"><Sunny v-if="msg.role === 'assistant'" class="coach-icon" aria-hidden="true" /><User v-else class="coach-icon" aria-hidden="true" /></div>
          <div class="msg-bubble">
            <div class="msg-name">{{ msg.role === 'assistant' ? 'Seven老师' : '我' }}</div>
            <div v-if="msg.role === 'user' && editingMessageId === i" class="editing-area">
              <el-input v-model="editContent" type="textarea" :rows="3" aria-label="编辑问题" @keydown="handleEditKeydown($event, i)" />
              <div class="edit-actions">
                <el-button size="small" @click="cancelEdit">取消</el-button>
                <el-button size="small" type="primary" @click="confirmEdit(i)">保存并重新提问</el-button>
              </div>
            </div>
            <template v-else>
              <div class="msg-text loading-text" v-if="msg.streaming && !msg.content"><span class="dot">.</span><span class="dot">.</span><span class="dot">.</span></div>
              <div class="msg-text" v-else v-html="renderMarkdown(splitAiCoachMessage(msg.content).markdown)"></div>
            </template>
            <section v-if="msg.role === 'assistant' && coachQuestionForMessage(msg)" class="ai-coach-question-card" aria-label="AI 教练题目">
              <strong v-html="renderQuestionMath(coachQuestionForMessage(msg)?.stem || '')"></strong>
              <template v-if="coachQuestionForMessage(msg)?.type === 'single_choice'">
                <div class="ai-coach-options">
                  <button
                    v-for="option in coachChoiceOptions(msg)"
                    :key="option.label"
                    type="button"
                    :class="{ selected: coachAnswerDraft(i, msg) === option.label }"
                    :disabled="isAiCoachQuestionAnswered(i, coachQuestionForMessage(msg)?.id) || isLoading"
                    @click="setCoachAnswerDraft(i, msg, option.label)"
                  ><span>{{ option.label }}.</span><span v-html="renderQuestionMath(option.text)"></span></button>
                </div>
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
            <div v-if="msg.role === 'assistant' && msg.answerRef" class="answer-feedback" aria-label="回答反馈">
              <span v-if="msg.feedbackSubmitted" class="answer-feedback-thanks">已收到你的反馈</span>
              <template v-else>
                <button type="button" :disabled="msg.feedbackSubmitting" @click="submitAnswerFeedback(msg, 'HELPFUL')"><CircleCheck class="coach-icon" aria-hidden="true" /> 有帮助</button>
                <button type="button" :disabled="msg.feedbackSubmitting" @click="submitAnswerFeedback(msg, 'NOT_HELPFUL')"><ChatLineRound class="coach-icon" aria-hidden="true" /> 不满意</button>
              </template>
              <span v-if="msg.feedbackError" class="answer-feedback-error">{{ msg.feedbackError }}</span>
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
            <div class="msg-row-actions" v-if="msg.role === 'user' && !editingMessageId && !parseAiCoachAnswer(msg.content)">
              <button class="msg-action-btn" @click="startEdit(i, msg.content)" title="编辑问题">✏️</button>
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
        
        <div v-if="!currentSessionId" class="welcome-message">
          <div class="welcome-icon"><Sunny class="coach-icon" aria-hidden="true" /></div>
          <h3>{{ isNewSessionDraft ? '新对话草稿' : '你好！我是Seven老师' }}</h3>
          <p>{{ isNewSessionDraft ? '输入第一个问题后才会创建对话' : '写下题目、卡住的步骤，或上传题目图片。' }}</p>
          <button v-if="$slots.vocabularyDemo" type="button" class="vocabulary-preview-entry" @click="vocabularyPreviewOpen = true"><span class="vocabulary-preview-symbol">Aa</span><span><strong>背单词 · 听读音</strong><small>中英双向卡片，滑动复习</small></span><span aria-hidden="true">→</span></button>
        </div>
      </div>

      <div v-show="activeCoachSurface === 'dialogue'" class="input-area" @paste="handlePaste" @dragover.prevent @drop.prevent="handleDrop">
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
            <button class="pending-att-remove" @click="removeAttachment(i)" title="移除">✕</button>
          </div>
        </div>

        <div class="composer-toolbar">
          <div v-if="selectedKBs.length > 0" class="selected-kb-bar">
            <span class="kb-bar-label">教材 · {{ selectedKBs.length }} 本</span>
            <span class="kb-tag" v-for="kb in selectedKBs" :key="kb.id">
              <span class="kb-tag-name">{{ kb.name }}</span>
              <button type="button" class="kb-remove" :aria-label="`移除${kb.name}`" @click.stop="removeKb(kb.id)">✕</button>
            </span>
            <button class="kb-add-btn-first" @click="openKbSelector">{{ showKbSelector ? '收起' : '管理教材' }}</button>
          </div>
          <div v-else class="selected-kb-bar kb-bar-empty">
            <span class="kb-bar-label">未引用教材</span>
            <button class="kb-add-btn" @click="openKbSelector">{{ showKbSelector ? '收起' : '选择教材' }}</button>
          </div>

          <div class="model-selector-row">
            <button
              ref="modelSelectorRef"
              type="button"
              class="model-selector"
              aria-haspopup="listbox"
              aria-controls="teacher-model-list"
              :aria-expanded="showModelPanel"
              :disabled="modelSwitchPending"
              @click="showModelPanel = !showModelPanel"
              @keydown.down.prevent="openModelPanelFromKeyboard"
            >
              <span class="model-label">当前老师：</span>
              <span class="model-name">{{ modelSwitchPending ? '切换中…' : currentModelLabel }}</span>
              <span class="model-arrow">{{ showModelPanel ? '▲' : '▼' }}</span>
            </button>
            <div v-if="showModelPanel" id="teacher-model-list" ref="modelPanelRef" class="model-panel" role="listbox" aria-label="选择老师" @keydown="onModelPanelKeydown">
              <div class="model-panel-title">选择老师</div>
              <div class="model-list">
                <button v-for="m in availableModels" :key="m.id" type="button" role="option" class="model-item" :class="{ active: selectedModelId === m.id }" :aria-selected="selectedModelId === m.id" :disabled="modelSwitchPending" @click="selectModel(m.id)">
                  <div class="model-item-name">{{ m.displayName || m.label }}</div>
                  <div class="model-item-tag" v-if="m.usageTag">{{ m.usageTag }}</div>
                </button>
                <div v-if="availableModels.length === 0" class="model-empty">暂无可用老师，请联系老师配置AI模型</div>
              </div>
            </div>
          </div>
        </div>

        <div v-if="showKbSelector" class="kb-selector-dropdown">
          <div class="kb-selector-header">
            <div class="kb-header-title">选择教材 · 全部学科</div>
            <button class="kb-close-btn" @click="closeKbSelector">✕</button>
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
            <div v-if="Object.keys(groupedKBs).length === 0" class="kb-empty">暂无可用知识库</div>
            <div v-for="(group, textbook) in groupedKBs" :key="textbook" class="kb-group">
              <div class="kb-group-header" @click="toggleGroup(textbook)">
                <span class="kb-group-arrow">{{ expandedGroups.has(textbook) ? '▼' : '▶' }}</span>
                <span class="kb-group-name">{{ textbook || '未设置教材' }}</span>
                <span class="kb-group-count">（{{ group.length }}）</span>
              </div>
              <div v-if="kbSearchQuery.trim() || expandedGroups.has(textbook)" class="kb-group-items">
                <div v-for="kb in group" :key="kb.id" class="kb-option" :class="{ selected: isKbSelected(kb.id), 'kb-disabled': kb.studentUsable === false }" @click="toggleKb(kb)">
                  <div class="kb-check">{{ isKbSelected(kb.id) ? '✅' : (kb.studentUsable === false ? '🚫' : '⬜') }}</div>
                  <div class="kb-option-name">{{ getKbDisplayName(kb) }}</div>
                  <div class="kb-quality">
                    <span v-if="kb.documentStats" class="kb-doc-badge" :class="kb.documentStats.fail > 0 ? 'badge-fail' : kb.documentStats.warn > 0 ? 'badge-warn' : kb.documentStats.pass > 0 ? 'badge-pass' : ''">
                      {{ kb.documentStats.pass || 0 }}✅ {{ kb.documentStats.warn || 0 }}⚠️ {{ kb.documentStats.fail || 0 }}❌
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div class="kb-selector-footer">
            <button class="kb-save-btn" :disabled="kbSwitchPending" @click="confirmKbSelection">{{ kbSwitchPending ? '切换中…' : `确认选择（${draftSelectedKBs.length}）` }}</button>
          </div>
        </div>

        <div class="input-row">
          <!-- Phase26-A: 上传按钮 -->
          <button type="button" class="upload-btn" :aria-label="isUploading ? '文件上传中' : '上传题目或图片'" @click="triggerFileInput" :title="isUploading ? '上传中...' : '上传题目或图片'">
            <svg v-if="!isUploading" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
            <span v-else class="upload-spinner"></span>
            <span class="upload-btn-label">{{ isUploading ? '上传中' : '上传题目' }}</span>
          </button>
          <!-- Phase26-A: 隐藏的文件输入 -->
          <input ref="fileInputRef" type="file" accept="image/png,image/jpeg,image/webp,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" multiple style="display:none" @change="handleFileSelect" />
          <div class="chat-input-field">
            <textarea ref="chatInput" v-model="userInput" rows="1" class="chat-input" aria-label="输入问题" placeholder="输入问题，或说说你卡在哪里…" @input="resizeChatInput" @keydown="handleKeydown"></textarea>
            <span class="chat-input-hint">回车发送 · Shift+回车换行</span>
          </div>
          <button type="button" class="send-btn" :aria-label="isLoading ? '正在回复' : '发送'" @click="sendMessage()" :disabled="sessionHistoryState !== 'ready' || isLoading || isUploading || isCreatingSession || kbSwitchPending || (!userInput.trim() && pendingAttachments.length === 0)">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4 20-7z"/></svg>
          <span>发送</span></button>
        </div>
        </div>
      </div>
    </div>

    <LearningProjectEditor v-if="projectEditor" :project="projectEditor.project" :materials="availableKBs" @close="projectEditor=null" @saved="savedLearningProject" />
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
import { Sunny, User, Fold, Expand, EditPen, Delete, CircleCheck, ChatLineRound, FolderOpened } from '@element-plus/icons-vue'
import { ref, reactive, computed, onMounted, onUnmounted, nextTick, watch } from 'vue'
const props = defineProps<{ vocabularyDemoPreview?: boolean }>()
const isVocabularyDemoPreview = import.meta.env.DEV && props.vocabularyDemoPreview === true
const vocabularyPreviewOpen = ref(false)
import { useRoute, useRouter, onBeforeRouteLeave } from 'vue-router'
import { coachModelLabel } from '@/modules/coach-model-label'
import { ElMessage, ElMessageBox } from 'element-plus'
import { getChatSessions, createChatSession, updateChatSession, deleteChatSession, clearAllChatSessions, getChatMessages, uploadFile, getStudentAccount, learningRoundApi } from '@/api/student'
import { decodeStudentAccount } from '@/modules/student-account'
import type { Attachment } from '@/types/index'
import request from '@/api/request'
import { learningProjectsApi, type LearningProject } from '@/api/learning-projects'
import LearningProjectEditor from './components/LearningProjectEditor.vue'
import 'katex/dist/katex.min.css'
import { renderRichInline, renderRichMarkdown } from '@/utils/richMarkdown'
import { createLearningRoundResource, decodeLearningRoundStartMicroAssessmentAction } from '@/modules/learning-round'
import { createGoalSuggestionResource, type GoalSuggestion, type GoalSuggestionCandidate } from '@/modules/goal-suggestion'
import { subscribeSessionEpoch } from '@/modules/auth-session'
import { learningMaterialsHttpAdapter } from '@/api/learning-materials'
import { decodeLearningSourceCitations, type LearningSourceCitation } from '@/modules/learning-materials'
import { learningCoachActionHttpAdapter } from '@/api/learning-coach-action'
import type { LearningCoachTodayAction } from '@/modules/learning-coach-action'
import LearningAssessmentWorkspace from '@/components/student/LearningAssessmentWorkspace.vue'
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
const projectsError = ref(false)
const activeLearningProjectId = ref<number | null>(null)
const activeLearningProject = computed(() => learningProjects.value.find(p => p.id === activeLearningProjectId.value))
const projectOverview = ref(false)
const projectEditor = ref<{ project: LearningProject | null } | null>(null)
const draftProjectVersion = ref<number>()
let sessionSwitchRun = 0
const sessionHistoryState = ref<'ready' | 'loading' | 'failed'>('ready')
function contextMutationPending() {
  if (isUploading.value || kbSwitchPending.value || modelSwitchPending.value) {
    ElMessage.info('请等待上传或教材、老师切换完成')
    return true
  }
  return false
}
const composerDrafts = new Map<string, { text: string; attachments: any[]; books: any[]; version?: number }>()
function draftKey() { return currentSessionId.value ? `session:${currentSessionId.value}` : `project:${activeLearningProjectId.value}` }
function saveComposerDraft() {
  if (!projectOverview.value) composerDrafts.set(draftKey(), { text: userInput.value, attachments: [...pendingAttachments.value], books: [...selectedKBs.value], version: draftProjectVersion.value })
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
async function openLearningProject(project: LearningProject) {
  if (isLoading.value || isCreatingSession.value || contextMutationPending()) return
  saveComposerDraft(); ++sessionSwitchRun; invalidateGoalSuggestion()
  sessionHistoryState.value = 'ready'
  activeLearningProjectId.value = project.id; currentSessionId.value = null; projectOverview.value = true; mobileHistoryOpen.value = false
  await router.replace({ query: { project: String(project.id) } })
}
async function editLearningProject() {
  await Promise.all([loadKBs(), loadProjects()])
  if (activeLearningProject.value) projectEditor.value = { project: activeLearningProject.value }
}
function savedLearningProject(project: LearningProject) {
  learningProjects.value = [project, ...learningProjects.value.filter(p => p.id !== project.id)]
  const draft = composerDrafts.get(`project:${project.id}`)
  if (draft) {
    draft.books = project.kbIds.map(id => availableKBs.value.find(k => k.id === id) || { id, name: '教材暂不可用', studentUsable: false })
    draft.version = project.version
  }
  projectEditor.value = null
  void openLearningProject(project)
}
const currentGrade = ref('')
const sessions = ref<any[]>([])
const currentSessionId = ref<number | null>(null)
const isNewSessionDraft = ref(false)
const isCreatingSession = ref(false)
let createSessionRequest: Promise<boolean> | null = null
const creationRetries = new Map<string, { payload: string; key: string }>()
const messages = ref<any[]>([])
const desktopHistoryOpen = ref(true)
const mobileHistoryOpen = ref(false)
const historyPanel = ref<HTMLElement | null>(null)
const historyToggle = ref<HTMLButtonElement | null>(null)
const historyViewport = window.matchMedia('(max-width: 768px)')
function resetHistoryOnResize() { mobileHistoryOpen.value = false }
onMounted(() => historyViewport.addEventListener('change', resetHistoryOnResize))
onUnmounted(() => historyViewport.removeEventListener('change', resetHistoryOnResize))
watch(mobileHistoryOpen, async () => { await nextTick(); if (historyToggle.value?.getClientRects().length) historyToggle.value.focus() })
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
  if (!message?.answerRef || message.feedbackSubmitting || message.feedbackSubmitted) return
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
    message.feedbackError = error?.response?.data?.message || '反馈提交失败，请重试'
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
const selectedModelId = ref<number | null>(null)
const showModelPanel = ref(false)
const modelSwitchPending = ref(false)
const modelSelectorRef = ref<HTMLButtonElement | null>(null)
const modelPanelRef = ref<HTMLElement | null>(null)

const currentModelLabel = computed(() => {
  if (availableModels.value.length === 0) return '暂无可用老师'
  const m = availableModels.value.find(m => m.id === selectedModelId.value)
  return m ? m.label : (availableModels.value[0]?.label || '暂无可用老师')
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

function startEdit(idx: number, content: string) {
  editingMessageId.value = idx
  editContent.value = content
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
}
function closeKbSelector() {
  showKbSelector.value = false
  draftSelectedKBs.value = []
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
  const res = await createChatSession(payload)
  const session = res.data
  if (!sessions.value.some(item => item.id === session.id)) sessions.value.unshift(session)
  currentSessionId.value = session.id
  currentSubject.value = session.subject || ''
  await router.replace({ query: { ...route.query, session: String(session.id) } })
  isNewSessionDraft.value = false
  messages.value = []
  const persistedIds = parseSessionKbIds(session.selectedKbIds)
  selectedKBs.value = availableKBs.value.filter(kb => persistedIds.includes(kb.id))
  if (session.selectedModel?.id) selectedModelId.value = session.selectedModel.id
  ElMessage.success('已为新知识库新建对话，旧记录已保留')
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
      await createSessionForKnowledgeBases(nextKBs)
      return true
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

async function removeKb(id: number) {
  if (isLoading.value) {
    ElMessage.warning('请等待当前回答完成后再切换知识库')
    return
  }
  await showKbSelectorWithDraft(selectedKBs.value.filter(k => k.id !== id))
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
  if (date.toDateString() === now.toDateString()) return `今天 ${String(date.getHours()).padStart(2,'0')}:${String(date.getMinutes()).padStart(2,'0')}`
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
function renderMarkdown(text: string): string {
  return renderRichMarkdown(text)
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
  if (modelSwitchPending.value) return
  const model = availableModels.value.find(item => item.id === modelId)
  if (selectedModelId.value === modelId) {
    showModelPanel.value = false
    modelSelectorRef.value?.focus()
    return
  }
  if (!currentSessionId.value) {
    ++modelSelectionVersion
    selectedModelId.value = modelId
    showModelPanel.value = false
    ElMessage.success(`已切换为${coachModelLabel(model?.displayName || model?.label)}`)
    modelSelectorRef.value?.focus()
    return
  }
  modelSwitchPending.value = true
  ++modelSelectionVersion
  const sessionId = currentSessionId.value
  try {
    await request.put('/student/chat-sessions/' + sessionId + '/model', { modelId })
    const session = sessions.value.find(item => item.id === sessionId)
    if (session) session.selectedModel = { ...model, id: modelId }
    if (currentSessionId.value === sessionId) selectedModelId.value = modelId
    showModelPanel.value = false
    ElMessage.success(`已切换为${coachModelLabel(model?.displayName || model?.label)}`)
    await nextTick()
    modelSelectorRef.value?.focus()
  } catch (err: any) {
    ElMessage.error(err?.response?.data?.message || '切换模型失败，请重试')
  } finally {
    ++modelSelectionVersion
    modelSwitchPending.value = false
  }
}
async function openModelPanelFromKeyboard() {
  showModelPanel.value = true
  await nextTick()
  modelPanelRef.value?.querySelector<HTMLButtonElement>('.model-item:not(:disabled)')?.focus()
}
function onModelPanelKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault()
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
  if (isCreatingSession.value || isLoading.value) return false
  isCreatingSession.value = true
  try {
    const res = await createChatSession({
      title,
      subject: currentSubject.value,
      grade: currentGrade.value,
      kbIds: [knowledgeBase.id],
      ...(selectedModelId.value ? { modelId: selectedModelId.value } : {}),
    })
    const session = res.data
    if (!sessions.value.some(item => item.id === session.id)) sessions.value.unshift(session)
    currentSessionId.value = session.id
    isNewSessionDraft.value = false
    selectedKBs.value = [knowledgeBase]
    messages.value = []
    showKbSelector.value = false
    if (session.selectedModel?.id) selectedModelId.value = session.selectedModel.id
    return true
  } catch {
    connectionError.value = true
    ElMessage.error('进入 AI 教练对话失败，请重试')
    return false
  } finally {
    isCreatingSession.value = false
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
  const run = ++sessionsLoadRun
  const modelVersion = modelSelectionVersion
  try {
    const res = await getChatSessions()
    // A refresh started before/during a model change must not restore its old snapshot.
    if (run !== sessionsLoadRun || modelVersion !== modelSelectionVersion || modelSwitchPending.value) return
    sessions.value = res.data || []
    const requestedProject = learningProjects.value.find(p => p.id === Number(route.query.project))
    if (!currentSessionId.value && requestedProject && !route.query.session) { await startNewSessionDraft(requestedProject); return }
    if (currentSessionId.value && !sessions.value.some(s => s.id === currentSessionId.value)) {
      invalidateGoalSuggestion()
      currentSessionId.value = null; messages.value = []; selectedKBs.value = []
    }
    // 如果有历史对话且未选中任何对话，默认选中最近一次
    if (!currentSessionId.value && !isNewSessionDraft.value && sessions.value.length > 0) {
      const requestedSession = Number(route.query.session)
      const restored = requestedSession ? sessions.value.find(session => session.id === requestedSession) : undefined
      if (requestedSession && !restored) {
        ElMessage.warning('原对话暂不可用，请从历史记录重新选择。')
        return
      }
      await switchSession(restored?.id || sessions.value[0].id, true)
      return
    }
    if (currentSessionId.value) {
      const cur = sessions.value.find(s => s.id === currentSessionId.value)
      if (cur?.selectedModel?.id) selectedModelId.value = cur.selectedModel.id
    }
  } catch {
    // 不丢失已有会话—静默失败，保留当前显示的数据
    if (sessions.value.length === 0) connectionError.value = true
  }
}

async function switchSession(id: number, preserveRouteContext = false) {
  if (isCreatingSession.value || contextMutationPending()) return
  if (id === currentSessionId.value && sessionHistoryState.value === 'ready') { mobileHistoryOpen.value = false; return }
  if (isLoading.value || isCreatingSession.value || contextMutationPending()) return
  saveComposerDraft()
  const run = ++sessionSwitchRun
  sessionHistoryState.value = 'loading'
  mobileHistoryOpen.value = false
  invalidateGoalSuggestion()
  isNewSessionDraft.value = false
  currentSessionId.value = id; messages.value = []; selectedKBs.value = []; showKbSelector.value = false; showModelPanel.value = false
  const session = sessions.value.find(s => s.id === id)
  activeLearningProjectId.value = session?.learningProjectId ?? null
  currentSubject.value = session?.subject || ''
  projectOverview.value = false
  restoreComposerDraft()
  selectedKBs.value = parseSessionKbIds(session?.selectedKbIds).map(kbId => availableKBs.value.find(k=>k.id===kbId) || {id:kbId,name:'教材暂不可用',studentUsable:false})
  await router.replace({ query: { ...(preserveRouteContext ? route.query : {}), session: String(id), project: undefined } })
  try {
    const res = await getChatMessages(id)
    if (run !== sessionSwitchRun) return
    sessionHistoryState.value = 'ready'
    messages.value = Array.isArray(res.data)
      ? res.data.map((message: any) => ({ ...message, sources: decodeLearningSourceCitations(message?.sources) }))
      : []
    if (session?.selectedModel?.id) selectedModelId.value = session.selectedModel.id
    scrollToBottom(true)
  } catch {
    if (run === sessionSwitchRun) { connectionError.value = true; sessionHistoryState.value = 'failed' }
  }
}
async function startNewSessionDraft(project?: LearningProject) {
  vocabularyPreviewOpen.value = false
  if (contextMutationPending()) return
  if (isLoading.value || isCreatingSession.value) {
    ElMessage.warning('请等待当前回答完成后再新建对话')
    return
  }
  saveComposerDraft(); ++sessionSwitchRun
  sessionHistoryState.value = 'ready'
  activeLearningProjectId.value = project?.id ?? null
  projectOverview.value = false
  draftProjectVersion.value = project?.version
  currentSubject.value = ''
  selectedKBs.value = (project?.kbIds || []).map(id=>availableKBs.value.find(k=>k.id===id) || {id,name:'教材暂不可用',studentUsable:false})
  mobileHistoryOpen.value = false
  invalidateGoalSuggestion()
  isNewSessionDraft.value = true
  currentSessionId.value = null
  restoreComposerDraft()
  messages.value = []
  showKbSelector.value = false
  showModelPanel.value = false
  await router.replace({ query: {} })
}
async function createNewSession(): Promise<boolean> {
  if (currentSessionId.value) return true
  if (createSessionRequest) return createSessionRequest
  isCreatingSession.value = true
  createSessionRequest = (async () => {
    mobileHistoryOpen.value = false
    invalidateGoalSuggestion()
    const payload: any = { subject: currentSubject.value, grade: currentGrade.value }
    payload.kbIds = selectedKBs.value.map(k => k.id)
    if (activeLearningProjectId.value) { payload.learningProjectId = activeLearningProjectId.value; payload.learningProjectVersion = draftProjectVersion.value }
    payload.title = userInput.value.trim().slice(0, 80) || '新对话'
    if (selectedModelId.value) payload.modelId = selectedModelId.value
    try {
      const encoded = JSON.stringify(payload)
      let retry = creationRetries.get(draftKey())
      if (!retry || retry.payload !== encoded) { retry = { payload: encoded, key: crypto.randomUUID() }; creationRetries.set(draftKey(), retry) }
      const res = await createChatSession(payload, retry.key)
      const session = res.data
      creationRetries.delete(draftKey())
      composerDrafts.delete(draftKey())
      if (!sessions.value.some(item => item.id === session.id)) sessions.value.unshift(session)
      currentSessionId.value = session.id
      currentSubject.value = session.subject || ''
      await router.replace({ query: { ...route.query, session: String(session.id) } })
      isNewSessionDraft.value = false
      messages.value = []
      showKbSelector.value = false
      if (session.selectedModel) selectedModelId.value = session.selectedModel.id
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
    isCreatingSession.value = false
  }
}
function startRename(session: any) { editingId.value = session.id; renameTitle.value = session.title || '' }
function cancelRename() { editingId.value = null; renameTitle.value = '' }
async function confirmRename(id: number) {
  const session = sessions.value.find(s => s.id === id)
  if (!session) { cancelRename(); return }
  const newTitle = renameTitle.value.trim()
  if (newTitle === session.title) { cancelRename(); return }
  if (!newTitle) { ElMessage.warning('对话名称不能为空'); cancelRename(); return }
  try { await updateChatSession(id, { title: newTitle }); session.title = newTitle; cancelRename() }
  catch { ElMessage.error('保存失败'); cancelRename() }
}
async function deleteSession(id: number) {
  if (!confirm('确定要删除此对话吗？')) return
  if (currentSessionId.value === id) invalidateGoalSuggestion()
  try {
    await deleteChatSession(id)
    sessions.value = sessions.value.filter(s => s.id !== id)
    if (currentSessionId.value === id) { currentSessionId.value = null; messages.value = []; selectedKBs.value = [] }
  } catch {
    ElMessage.error('删除对话失败，请重试')
  }
}

async function clearAllSessions() {
  if (!confirm('⚠️ 确定要清空所有AI历史对话和记忆吗？此操作不可恢复！')) return
  invalidateGoalSuggestion()
  try {
    const res: any = await clearAllChatSessions()
    const d = res.data || res
    sessions.value = []
    currentSessionId.value = null
    messages.value = []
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
  if (isCreatingSession.value) return
  if (kbSwitchPending.value) {
    ElMessage.warning('知识库正在切换，请稍后再发送')
    return
  }
  const sendContent = edited?.content ?? userInput.value.trim()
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

  // Re-question appends a new turn, matching the persisted server history.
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
    let fullContent = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!isCurrentOperation()) return
      buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split('\n\n');
      buffer = parts.pop() || '';
      for (const part of parts) {
        if (part.startsWith('event: error')) {
          // SSE error event from backend — extract and throw to trigger fallback
          const dataMatch = part.match(/data:\s*(.*)/);
          const errorMsg = dataMatch ? dataMatch[1] : '未知错误';
          throw new Error('SSE error: ' + errorMsg);
        } else if (part.startsWith('event: done')) {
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
    assistantMessage.content = fullContent
    delete assistantMessage.streaming
  } catch (err) {
    if (streamTimedOut) return
    if (!isActiveOperation()) return
    if (operation.signal.aborted) {
      delete assistantMessage.streaming
      assistantMessage.content = '回答请求已取消。'
      return
    }
    clearResponseDeadline()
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
    clearResponseDeadline()
    if (isActiveOperation()) {
      isLoading.value = false
      void loadSessions()
    }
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
  // Phase26-B: 启动健康检查，后端断连时用户可见
  startHealthCheck()
})

onUnmounted(() => {
  ++kbLoadRun
  stopHealthCheck()
  stopGoalSuggestionSession()
  invalidateGoalSuggestion()
  goalSuggestionResource.dispose()
  learningRound.dispose()
})
function handleEditKeydown(event: KeyboardEvent, idx: number) {
  if (event.isComposing) return
  if (event.key === 'Escape') { event.preventDefault(); cancelEdit(); return }
  if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); void confirmEdit(idx) }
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

let draftLeaveConfirmationPending = false

let modelSelectionVersion = 0

let sessionsLoadRun = 0

onBeforeRouteLeave(confirmDraftLeave)

onMounted(() => window.addEventListener('beforeunload', protectDraftBeforeUnload))

onUnmounted(() => window.removeEventListener('beforeunload', protectDraftBeforeUnload))

</script>

<style scoped>
.vocabulary-preview-surface { overflow: hidden; }
.vocabulary-preview-entry { display:flex; align-items:center; gap:16px; margin:24px auto 0; padding:16px 20px; width:min(360px,100%); border:1px solid var(--coach-border,#cbd6dd); border-radius:12px; background:var(--coach-accent-soft,#eaf4fa); color:var(--coach-accent-strong,#195674); text-align:left; cursor:pointer; }
.vocabulary-preview-entry strong { display:block; font-size:15px; }
.vocabulary-preview-entry small { display:block; margin-top:6px; color:var(--coach-text,#63717b); font-size:12px; }
.vocabulary-preview-entry>span:last-child { margin-left:auto; }
.vocabulary-preview-symbol { font:26px Georgia,serif; }
.vocabulary-learning-entry { display:flex; align-items:center; gap:12px; margin:12px 20px 0; padding:12px 14px; border:1px solid var(--coach-border,#cbd6dd); border-radius:12px; background:var(--coach-accent-soft,#eaf4fa); color:inherit; text-decoration:none; }
.vocabulary-learning-entry>span:first-child { font:24px Georgia,serif; }.vocabulary-learning-entry strong,.vocabulary-learning-entry small { display:block; }.vocabulary-learning-entry small { color:var(--coach-text,#63717b); font-size:12px; margin-top:3px; }.vocabulary-learning-entry b { margin-left:auto; }
.project-list-heading button { border:0; background:transparent; font-size:22px; cursor:pointer; }
.learning-project-item button { display:block; width:100%; border:0; border-radius:8px; background:transparent; text-align:left; padding:10px; color:var(--coach-text); cursor:pointer; }
.learning-project-item button.active { background:var(--coach-border); }
.learning-project-item button:hover { background:var(--coach-border); }
.learning-project-item .project-conversation { padding-left:24px; font-size:13px; }
.project-overview { padding:clamp(24px,5vw,64px); overflow-y:auto!important; background:var(--coach-border); }
.project-overview h1 { margin:12px 0; font-size:30px; }
.project-overview p, .project-overview small { color:var(--coach-text); }
.project-overview section { margin:24px 0; padding:22px; border:1px solid var(--coach-border); border-radius:14px; background:white; }
.project-actions { display:flex; gap:12px; }
.project-actions button { width:auto; border:1px solid var(--coach-border); border-radius:10px; padding:10px 16px; cursor:pointer; }
.project-book { display:inline-block; margin:4px; padding:6px 10px; background:var(--coach-border); border-radius:8px; }
.project-history { text-align:left; border:0; border-bottom:1px solid var(--coach-border); background:transparent; padding:16px 0; cursor:pointer; }
/* Meadow 对话画布：保留既有数据/命令，仅调整密度、色彩与阅读宽度。 */
.coach-context-entry { display: grid; gap: 14px; margin: 12px 20px 0; border: 1px solid var(--coach-border); border-radius: 13px; padding: 16px; background: var(--coach-border); color: var(--coach-text); }
.coach-context-entry strong { color: var(--coach-text); }
.coach-context-entry p { margin: 5px 0 0; font-size: 13px; line-height: 1.5; }
.scope-picker-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; }
.scope-picker-status { display: flex; align-items: center; gap: 10px; color: var(--coach-text); font-size: 13px; }
.scope-picker { display: grid; gap: 14px; }
.scope-picker-step { display: grid; gap: 8px; }
.scope-picker-label { color: var(--coach-text); font-size: 12px; font-weight: 800; }
.scope-picker-course-title { margin: 0 !important; color: var(--coach-text) !important; font-weight: 800; }
.scope-lesson-unit { display: grid; gap: 7px; padding: 10px; border: 1px solid var(--coach-border); border-radius: 10px; background: #fff; color: var(--coach-text); font-size: 12px; }
.scope-card-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 8px; }
.scope-card { display: grid; min-height: 78px; gap: 4px; align-content: start; border: 1px solid var(--coach-border); border-radius: 10px; padding: 11px; background: #fff; color: var(--coach-text); text-align: left; cursor: pointer; font: inherit; }
.scope-card:hover:not(:disabled), .scope-card.active { border-color: var(--coach-text); background: var(--coach-border); color: var(--coach-text); box-shadow: 0 3px 10px rgb(73 125 28 / 10%); }
.scope-card:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
.scope-card:disabled { cursor: not-allowed; opacity: .55; }
.scope-card strong { color: inherit; font-size: 13px; }
.scope-knowledge-step { border-top: 1px solid var(--coach-border); padding-top: 14px; }
.scope-start-button { justify-self: start; }
.scope-card span, .scope-card small { color: var(--coach-text); font-size: 11px; line-height: 1.4; }
.scope-card.lesson-card { min-height: 58px; }
.knowledge-point-cards { width: min(100%, 680px); }
.coach-surface-tabs { display: flex; gap: 8px; padding: 10px 20px; border-bottom: 1px solid var(--coach-border); background: #fff; }
.coach-surface-tabs button { border: 1px solid var(--coach-border); border-radius: 9px; padding: 7px 13px; background: #fff; color: var(--coach-text); font: inherit; font-size: 13px; font-weight: 800; cursor: pointer; }
.coach-surface-tabs button.active { border-color: var(--coach-text); background: var(--coach-border); color: var(--coach-text); }
.coach-assessment-surface { display: flex; min-height: 0; flex: 1; overflow: hidden; }
.coach-assessment-surface :deep(.assessment-workspace) { width: 100%; }
.assessment-unavailable { align-self: center; width: min(620px, calc(100% - 32px)); margin: 0 auto; border: 1px solid var(--coach-border); border-radius: 16px; padding: 24px; background: var(--coach-border); }
.assessment-unavailable h2, .assessment-unavailable p { margin: 0; }
.assessment-unavailable h2 { color: var(--coach-text); font-size: 20px; }
.assessment-unavailable p { margin: 8px 0 18px; color: var(--coach-text); line-height: 1.6; }
.new-chat-btn:hover { border-color: var(--coach-text); background: var(--coach-border); }
.new-chat-btn:disabled { cursor: wait; opacity: .62; }
.conv-main { display: flex; gap: 9px; align-items: center; flex: 1; min-width: 0; cursor: pointer; padding: 7px 5px; }
.conv-info { min-width: 0; flex: 1; }
.conversation-item:hover .conv-actions { opacity: 1; }
.conv-btn:hover { background: var(--coach-border); }
.rename-input { width: 100%; height: 26px; border: 1px solid var(--coach-text); border-radius: 6px; padding: 0 6px; font-size: 12px; outline: none; }
.no-conv { padding: 28px 16px; color: var(--coach-text); font-size: 12px; line-height: 1.7; text-align: center; }
.chat-main { flex: 1; display: flex; flex-direction: column; min-width: 0; min-height: 0; overflow: hidden; }
.coach-scope-panel { display: grid; gap: 12px; padding: 14px clamp(24px, 5vw, 76px); border-bottom: 1px solid var(--coach-border); background: var(--coach-border); }
.coach-scope-copy { display: grid; gap: 3px; align-self: center; }
.coach-scope-copy strong { color: var(--coach-text); font-size: 13px; }
.coach-scope-copy span { color: var(--coach-text); font-size: 11px; line-height: 1.45; }
.coach-scope-step { display: grid; gap: 6px; }
.coach-scope-step-label { color: var(--coach-text); font-size: 11px; font-weight: 800; }
.coach-scope-cards { display: flex; flex-wrap: wrap; gap: 7px; }
.coach-scope-card { max-width: 280px; border: 1px solid var(--coach-border); border-radius: 9px; padding: 8px 11px; background: #fff; color: var(--coach-text); font-size: 12px; line-height: 1.35; text-align: left; cursor: pointer; }
.coach-scope-card:hover:not(:disabled) { border-color: var(--coach-text); background: var(--coach-border); }
.coach-scope-card:disabled { cursor: not-allowed; }
.coach-scope-empty { display: flex; grid-column: 1 / -1; align-items: center; gap: 10px; color: var(--coach-text); font-size: 12px; }
.coach-scope-empty button { border: 1px solid var(--coach-text); border-radius: 7px; padding: 4px 9px; background: #fff; color: var(--coach-text); font-size: 12px; cursor: pointer; }
.task-learning-banner { padding: 9px clamp(24px, 5vw, 76px); border-bottom: 1px solid var(--coach-accent-soft); background: #fff8ed; color: #9a6200; font-size: 13px; }
.learning-round-panel { padding: 12px clamp(24px, 5vw, 76px); border-bottom: 1px solid var(--coach-border); background: var(--coach-border); color: var(--coach-text); }
.learning-round-copy { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 12px; }
.learning-round-copy strong { font-size: var(--font-size-sm); }
.learning-round-copy p { margin: 0; color: var(--color-text-secondary); font-size: 12px; }
.round-actions { display: inline-flex; gap: 8px; }
.round-result-notice { color: var(--color-primary) !important; }
.round-action-hint { width: 100%; }
.round-button, .round-link-button { border: 1px solid var(--coach-text); border-radius: 8px; cursor: pointer; font-size: 12px; font-weight: 700; }
.round-button { padding: 7px 11px; }
.round-button:disabled { cursor: not-allowed; opacity: .55; }
.round-button.primary { border-color: var(--coach-text); background: var(--coach-accent-soft); color: #fff; }
.round-button.secondary, .round-link-button { background: #fff; color: var(--coach-text); }
.round-entry-assessment { margin: 8px 0; color: var(--color-text-secondary); }
.round-socratic-starter { display: grid; width: min(100%, 680px); gap: 7px; margin-top: 8px; padding: 12px; border: 1px solid var(--coach-border); border-radius: var(--radius-md); background: var(--coach-border); }
.round-socratic-starter strong { color: var(--coach-text); font-size: 13px; }
.round-socratic-starter p { margin: 0; color: var(--color-text-secondary); font-size: 13px; line-height: 1.65; }
.round-socratic-starter .round-button { justify-self: start; }
.round-link-button { padding: 1px 5px; }
.round-micro-assessment, .round-teachback { display: grid; width: min(100%, 680px); gap: 10px; margin-top: 6px; }
.round-reflection-result { display: grid; gap: 6px; padding: 12px; border: 1px solid rgba(124,181,24,.35); border-radius: var(--radius-md); background: var(--coach-border); }.round-reflection-result p { margin: 0; color: var(--color-text-secondary); font-size: 13px; }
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
.message-assessment-card { display: block; width: 100%; margin-top: 14px; }
.ai-coach-question-card { display: grid; gap: 12px; margin-top: 14px; border: 1px solid var(--coach-border); border-radius: 12px; padding: 14px; background: var(--coach-border); }
.ai-coach-question-card > strong { color: var(--coach-text); line-height: 1.6; }
.ai-coach-question-card > small { color: var(--coach-text); }
.ai-coach-options { display: grid; gap: 8px; }
.ai-coach-options button { border: 1px solid var(--coach-border); border-radius: 9px; padding: 9px 11px; background: #fff; color: var(--coach-text); font: inherit; text-align: left; cursor: pointer; }
.ai-coach-options button:hover:not(:disabled), .ai-coach-options button.selected { border-color: #e9a13a; background: #fff7e9; color: #8a550f; }
.ai-coach-fill { display: flex; gap: 8px; }
.ai-coach-fill input { flex: 1; min-width: 0; border: 1px solid var(--coach-border); border-radius: 9px; padding: 9px 11px; color: var(--coach-text); font: inherit; }
.ai-coach-submit { width: fit-content; border: 1px solid var(--coach-text); border-radius: 9px; padding: 8px 12px; background: var(--coach-accent-soft); color: #fff; font: inherit; font-weight: 700; cursor: pointer; }
.ai-coach-submit:disabled, .ai-coach-options button:disabled { cursor: not-allowed; opacity: .55; }
.loading-text .dot { display: inline-block; font-size: 24px; animation: blink 1.4s infinite; }
.loading-text .dot:nth-child(2) { animation-delay: 0.2s; }
.loading-text .dot:nth-child(3) { animation-delay: 0.4s; }
@keyframes blink { 0%, 80%, 100% { opacity:0 } 40% { opacity:1 } }
.welcome-message h3 { margin-bottom: 7px; color: var(--coach-text); font-size: 20px; }
.welcome-message p { color: var(--coach-text); font-size: 13px; }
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
.model-panel-title { padding: 12px 16px; font-size: 14px; font-weight: 600; border-bottom: 1px solid var(--color-border-light); }
.model-list { max-height: 260px; overflow-y: auto; padding: 4px; }
.model-item { width: 100%; display: flex; align-items: center; justify-content: space-between; padding: 10px 12px; border: 0; border-radius: var(--radius-md); background: #fff; font: inherit; text-align: left; cursor: pointer; }
.model-item:hover:not(:disabled) { background: var(--color-primary-bg); }
.model-item.active { background: var(--color-primary-bg); border: 1px solid var(--color-primary); }
.model-item:disabled { cursor: wait; opacity: .65; }
.model-item-name { font-size: 13px; font-weight: 500; color: var(--color-text-primary); }
.model-item-tag { font-size: 11px; color: var(--color-text-secondary); }
.model-empty { padding: 20px; text-align: center; color: var(--color-text-secondary); font-size: 13px; }
.send-btn:hover { background: #de7c00; transform: translateY(-1px); }
.msg-debug { font-size: 11px; margin-top: 6px; padding-top: 4px; border-top: 1px dashed #eee; }
.source-section { display: grid; gap: 5px; margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--color-border-light); }
.source-section-title { font-size: 12px; font-weight: 700; color: var(--color-text-secondary); }
.answer-feedback button:disabled { cursor: default; opacity: .6; }
.answer-feedback-thanks { color: var(--color-text-secondary); font-size: 12px; }
.answer-feedback-error { color: #d14343; font-size: 12px; }
.source-card:hover { border-color: var(--color-primary); box-shadow: 0 4px 12px rgba(253, 180, 65, .12); transform: translateY(-1px); }
.goal-suggestion-section { display: grid; gap: 8px; margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--color-border-light); }
.goal-suggestion-title { font-size: 12px; font-weight: 700; color: var(--color-text-secondary); }
.goal-suggestion-card { width: 100%; display: flex; justify-content: space-between; gap: 10px; padding: 10px 11px; border: 1px solid var(--coach-text); border-radius: 9px; background: var(--coach-border); color: inherit; text-align: left; cursor: pointer; }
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
.msg-action-btn:hover { background: var(--coach-border); color: #1E9BE0; }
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
.msg-text :deep(table) { width: 100%; min-width: 520px; margin: 12px 0; border-collapse: separate; border-spacing: 0; background: #FFF6E0; border: 1px solid var(--coach-accent-soft); border-radius: 12px; overflow: hidden; box-shadow: 0 4px 12px rgba(253, 180, 65, 0.08); font-size: 14px; }
.msg-text :deep(thead) { background: var(--coach-accent-soft); }
.msg-text :deep(th) { padding: 10px 12px; color: #333; font-weight: 700; text-align: left; border-bottom: 1px solid var(--coach-accent-soft); white-space: nowrap; }
.msg-text :deep(td) { padding: 10px 12px; color: #333; line-height: 1.7; vertical-align: top; border-bottom: 1px solid #FFF6E0; word-break: break-word; white-space: normal; }
.msg-text :deep(tbody tr:nth-child(even)) { background: #FFF6E0; }
.msg-text :deep(tbody tr:hover) { background: #fff7e8; }
.msg-text :deep(tbody tr:last-child td) { border-bottom: none; }
.msg-text :deep(td:first-child) { font-weight: 600; }
.msg-text :deep(.math-diagram) { width: min(560px, 100%); margin: 14px 0; padding: 12px; border: 1px solid var(--color-border-light); border-radius: var(--radius-md); background: #fff; }
.msg-text :deep(.math-diagram figcaption) { margin: 0 0 8px; color: var(--color-text-primary); font-size: 13px; font-weight: 700; text-align: center; }
.msg-text :deep(.math-diagram svg) { display: block; width: 100%; height: auto; min-height: 220px; }
.msg-text :deep(.math-grid) { stroke: var(--coach-border); stroke-width: 1; }
.msg-text :deep(.math-axis) { stroke: var(--coach-text); stroke-width: 1.4; }
.msg-text :deep(.math-shape) { fill: none; stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; }
.msg-text :deep(.math-dashed) { stroke-dasharray: 7 6; }
.msg-text :deep(.math-label) { fill: var(--coach-text); font-size: 13px; font-weight: 600; paint-order: stroke; stroke: #fff; stroke-width: 4px; stroke-linejoin: round; }
.msg-text :deep(.math-point) { stroke: #fff; stroke-width: 1.5; }
/* 过宽表格在当前消息气泡内横向滚动 */

@media (max-width: 768px) {
  .task-learning-banner, .learning-round-panel { padding-right: 16px; padding-left: 16px; }
  .chat-main { min-height: 0; overflow: hidden; }
  .coach-scope-panel { grid-template-columns: 1fr; align-items: stretch; padding: 12px 16px; }
  .coach-context-entry { margin: 10px 14px 0; }
  .scope-picker-heading { align-items: stretch; flex-direction: column; }
  .scope-card-grid { grid-template-columns: 1fr; }
  .learning-round-copy { align-items: flex-start; }
  .round-target-select { width: 100%; max-width: none; }
  .round-micro-assessment, .round-teachback { width: 100%; }
  .ai-coach-fill { align-items: stretch; flex-direction: column; }
  .msg-text :deep(table) { min-width: 480px; font-size: 13px; }
  .msg-text :deep(th), .msg-text :deep(td) { padding: 8px 10px; }
}

.msg-text code { background: var(--coach-border); padding: 1px 5px; border-radius: 3px; font-size: 12px; font-family: 'Menlo', 'Monaco', monospace; color: #d63384; }
.msg-text pre { background: var(--coach-border); padding: 12px 16px; border-radius: 6px; overflow-x: auto; margin: 8px 0; }
.msg-text pre code { background: none; padding: 0; color: #333; font-size: 13px; }
.msg-text hr { border: none; border-top: 1px solid var(--coach-border); margin: 16px 0; }
.msg-text h1 { font-size: 18px; }
.msg-text h2 { font-size: 16px; }
.msg-text h3 { font-size: 15px; }
.msg-text p { margin: 6px 0; line-height: 1.7; }
.msg-text ul, .msg-text ol { padding-left: 20px; margin: 6px 0; }
.msg-text li { margin: 2px 0; }

/* ═══ Phase26-A: 附件样式 ═══ */
/* 发送前附件预览 */
.pending-attachments { display: flex; gap: 8px; padding: 8px 16px; border-bottom: 1px solid var(--color-border-light); overflow-x: auto; background: var(--coach-border); flex-shrink: 0; }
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
.msg-att-size { font-size: 10px; color: var(--color-text-placeholder); }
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
.clear-all-btn:hover:not(:disabled) { background: #fef0f0; }
.clear-all-btn:disabled { border-color: var(--color-border); color: var(--color-text-placeholder); cursor: not-allowed; }

/* 青苗绿野学习工作台：绿为学习状态，橙为行动，蓝为资料。 */

.new-chat-btn:hover {
  border-color: var(--meadow-green);
  background: var(--coach-accent-soft);
}
.conversation-list.is-empty { display: flex; }
.conversation-list.is-empty .no-conv { display: flex; flex: 1; align-items: center; justify-content: center; padding: 24px 16px; text-align: center; }
.no-conv { color: var(--coach-muted); }

.mobile-new-chat-btn { display: none; }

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
.send-btn:hover { background: var(--meadow-sun-hover); }

.learning-round-panel { border-color: var(--meadow-green-line); background: var(--meadow-green-soft); }
.round-button.primary { border-color: var(--meadow-sun-deep); background: var(--meadow-sun-deep); }
.round-button.secondary, .round-link-button { border-color: var(--meadow-green-muted-line); color: var(--meadow-green-ink); }

.selected-kb-bar, .kb-bar-empty {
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

.kb-tag, .model-selector {
  border-color: var(--meadow-line);
  background: var(--meadow-panel);
}

.kb-add-btn, .kb-add-btn-first {
  border-color: var(--coach-accent);
  color: var(--coach-accent);
}

.kb-add-btn-first, .kb-save-btn {
  background: var(--meadow-green-deep);
  color: #fff;
}

.model-name { color: var(--meadow-green-deep); }
.model-selector-row { position: relative; flex: 0 0 auto; padding: 0; }
.model-selector { min-height: 32px; padding: 4px 9px; border-radius: 8px; }
.kb-selector-dropdown { bottom: calc(100% + 8px); border-radius: 12px; box-shadow: 0 14px 36px rgb(32 41 32 / 16%); }

.msg-text :deep(table), .msg-text :deep(tbody tr:nth-child(even)) {
  border-color: var(--coach-border);
  background: var(--meadow-green-wash);
  box-shadow: none;
}

.source-card:hover { border-color: #8BC7EC; box-shadow: none; }
.source-label, .source-open { color: var(--meadow-blue-deep); }
.msg-text :deep(thead) { background: #EAF6FC; }
.msg-text :deep(th), .msg-text :deep(td) { border-color: var(--coach-border); }

.source-section { margin-top: 16px; padding-top: 12px; }
.source-document { max-width: 46%; }

.mobile-history-toggle, .mobile-history-backdrop { display: none; }

@media (max-width: 768px) {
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
  .conversation-sidebar .conversation-list, .conversation-sidebar .sidebar-footer { display: none; }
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
  .selected-kb-bar, .kb-bar-empty { flex-basis: calc(100% - 150px); }
  .model-selector { max-width: 100%; }
  .model-label { display: none; }
}

.conv-select { display: flex; align-items: center; gap: 9px; width: 100%; min-width: 0; min-height: 44px; padding: 0; border: 0; background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.conv-select .conv-info { display: flex; align-items: center; gap: 10px; width: 100%; }
.conv-select .conv-title { flex: 1; min-width: 0; }
.conv-select .conv-time { flex: 0 0 auto; margin-top: 0; white-space: nowrap; }
.conversation-item:focus-within .conv-actions { opacity: 1; }
.no-conv, .coach-scope-copy span, .coach-scope-step-label, .coach-scope-empty { color: var(--color-text-secondary); font-size: 13px; line-height: 1.6; }
.coach-scope-copy strong { font-size: 16px; }
.coach-scope-card { min-height: 44px; font-size: 14px; line-height: 1.6; overflow-wrap: anywhere; }
.coach-scope-empty button { min-height: 44px; font-size: 14px; }
.welcome-message p { color: var(--color-text-secondary); font-size: 14px; line-height: 1.7; }
.coach-scope-panel { max-height: min(38dvh, 360px); overflow-y: auto; flex-shrink: 1; }
.coach-material-search { width: min(100%, 360px); min-height: 44px; padding: 9px 12px; border: 1px solid var(--color-control-border); border-radius: 9px; background: #fff; color: var(--color-text-primary); font: inherit; font-size: 14px; }
.coach-material-search::placeholder { color: var(--color-text-placeholder); }
.coach-scope-card { min-height: 44px; }
.coach-material-search:focus-visible, .coach-scope-card:focus-visible, .conv-select:focus-visible, .conv-btn:focus-visible, .mobile-history-toggle:focus-visible, .coach-return:focus-visible { outline: 3px solid var(--color-focus-ring); outline-offset: 2px; }
.model-name { color: var(--color-brand-ink); }
.chat-input::placeholder { color: var(--color-text-placeholder); }

/* 对话是孩子持续阅读的主界面：正文、重点和题目按明确层级展开。 */
.msg-text :deep(h1), .msg-text :deep(h2), .msg-text :deep(h3) { color: var(--coach-text); font-weight: 750; text-wrap: balance; }
.msg-text :deep(h1) { margin: 1.5rem 0 .75rem; font-size: 1.5rem; line-height: 1.28; }
.msg-text :deep(h2) { margin: 1.25rem 0 .625rem; font-size: 1.25rem; line-height: 1.35; }
.msg-text :deep(h3) { margin: 1rem 0 .5rem; font-size: 1.125rem; line-height: 1.45; }
.msg-text :deep(p) { margin: 0 0 .875rem; line-height: 1.8; }
.msg-text :deep(p:last-child) { margin-bottom: 0; }
.msg-text :deep(ul), .msg-text :deep(ol) { margin: .875rem 0; padding-left: 1.5rem; }
.msg-text :deep(li) { margin: .45rem 0; line-height: 1.72; }
.msg-text :deep(strong) { color: var(--coach-text); font-weight: 750; letter-spacing: .01em; }
.ai-coach-question-card { gap: .875rem; margin-top: 1.125rem; padding: 1.125rem; font-size: 1rem; line-height: 1.65; }
.ai-coach-question-card > strong { font-size: 1.125rem; font-weight: 750; line-height: 1.6; }
.ai-coach-options { gap: .625rem; }
.ai-coach-options button, .ai-coach-fill input { min-height: 2.875rem; padding: .75rem .875rem; font-size: 1rem; line-height: 1.55; }
.ai-coach-submit { min-height: 2.75rem; padding: .625rem 1rem; font-size: 1rem; }
.selected-kb-bar { gap: .5rem; }
.kb-bar-label { color: var(--coach-muted); font-size: .8125rem; font-weight: 700; white-space: nowrap; }
.kb-add-btn-first { min-height: 2rem; padding: .25rem .625rem; font-size: .8125rem; }
.kb-tag { max-width: min(44vw, 28rem); min-height: 2rem; padding-left: .625rem; font-size: .8125rem; }
.upload-btn-label { line-height: 1; }
@media (max-width: 768px) {
  .msg-text :deep(h1) { font-size: 1.375rem; }
  .msg-text :deep(h2) { font-size: 1.1875rem; }
  .msg-text :deep(h3) { font-size: 1.0625rem; }
  .ai-coach-question-card { padding: 1rem; }
  .kb-tag { max-width: min(50vw, 13rem); }
  .mobile-history-toggle, .conversation-sidebar .new-chat-btn { min-height: 44px; }
  .coach-scope-panel { max-height: 30dvh; min-height: 80px; }
  .coach-scope-card { width: 100%; max-width: none; }
}


.conversation-list.is-empty { display:block; }
.conversation-list.is-empty .no-conv { display:block; }
@media(max-width:768px) {
  .project-overview h1 { font-size:24px; }
  .project-actions { flex-wrap:wrap; }
}


/* 对话页视觉收束：保留学生端品牌色，但将注意力还给项目树和阅读内容。 */
.project-list-heading button {
  width: 28px;
  height: 28px;
  padding: 0;
  border-radius: 7px;
  color: var(--coach-text);
  font-size: 21px;
  line-height: 1;
}
.project-list-heading button:hover:not(:disabled) { background: var(--coach-border); }

.learning-project-item { margin: 1px 0 8px; }
.learning-project-item > button:first-child::first-letter { color: var(--coach-text); }
.learning-project-item > button:first-child:hover:not(:disabled) { background: var(--coach-border); }
.learning-project-item > .project-conversation {
  position: relative;
  width: calc(100% - 20px);
  min-height: 34px;
  margin-left: 20px;
  padding: 7px 10px 7px 14px;
  border-radius: 7px;
  color: var(--coach-text);
  font-size: 13px;
}
.learning-project-item > .project-conversation::before {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  width: 1px;
  background: var(--coach-border);
  content: '';
}
.learning-project-item > .project-conversation:hover { background: var(--coach-border); color: var(--coach-text); }
.learning-project-item > .project-conversation:last-child { color: var(--coach-text); }
.conv-main { padding: 8px 6px; }
.message-row.assistant .source-section { border-color: var(--coach-border); }
.message-row.assistant .source-card { background: #fff; }

.project-overview { background: var(--meadow-bg); }
.project-overview section { border-color: var(--meadow-line); box-shadow: none; }

/* Book blue is scoped to the approved learning-coach surface. */
.ai-teacher-page {
  --coach-accent: #2786b7;
  --coach-action: #237ba9;
  --coach-accent-strong: #195674;
  --coach-accent-soft: #eaf4fa;
  --coach-border: #e1e7eb;
  --coach-text: #28353d;
  --coach-muted: #63717b;
  --meadow-bg: #f8fafb;
  --meadow-panel: #fff;
  --meadow-top: #f3f6f8;
  --meadow-line: var(--coach-border);
  --meadow-green: var(--coach-accent);
  --meadow-green-deep: var(--coach-accent-strong);
  --meadow-green-ink: var(--coach-accent-strong);
  --meadow-green-soft: var(--coach-accent-soft);
  --meadow-green-wash: var(--meadow-top);
  --meadow-green-line: #c6deed;
  --meadow-green-muted-line: #8eafc1;
  --meadow-avatar: var(--coach-accent-soft);
  --meadow-blue: var(--coach-accent);
  --meadow-blue-deep: var(--coach-accent-strong);
  --meadow-sun: var(--coach-accent);
  --meadow-sun-deep: var(--coach-action);
  --meadow-sun-hover: #206e97;
  --color-primary: var(--coach-accent);
  --color-primary-dark: var(--coach-accent-strong);
  --color-primary-bg: var(--coach-accent-soft);
  --color-brand-ink: var(--coach-text);
  --color-text-primary: var(--coach-text);
  --color-text-regular: var(--coach-text);
  --color-text-secondary: var(--coach-muted);
  --color-text-placeholder: var(--coach-muted);
  --color-border: var(--coach-border);
  --color-border-light: var(--coach-border);
  --color-control-border: #8eafc1;
  --color-focus-ring: var(--coach-accent-strong);
  --gradient-sun: linear-gradient(var(--coach-action), var(--coach-action));
  --color-text-on-bright: #fff;
  --shadow-primary: none;
  --color-bg: var(--meadow-bg);
  display: flex; flex-direction: column; height: 100%; min-height: 0; overflow: hidden;
  color: var(--coach-text); background: var(--meadow-bg);
}
.ai-teacher-layout { display: flex; flex: 1; min-height: 0; gap: 0; overflow: hidden; background: var(--meadow-bg); }
.conversation-sidebar { width: 244px; border-right: 1px solid var(--coach-border); display: flex; flex-direction: column; background: var(--meadow-top); flex-shrink: 0; min-height: 0; }
.sidebar-header { display: grid; gap: 14px; padding: 24px 16px 12px; border: 0; }
.history-heading { display: flex; align-items: center; justify-content: space-between; gap: 8px; color: var(--coach-text); font-size: 16px; }
.history-collapse, .history-expand { display: inline-flex; align-items: center; justify-content: center; width: 36px; height: 36px; flex-shrink: 0; border: 1px solid var(--coach-border); border-radius: 9px; background: #fff; color: var(--coach-muted); cursor: pointer; }
.history-expand { display: none; }
.history-collapsed .conversation-sidebar { display: none; }
.history-collapsed .history-expand { display: inline-flex; }
.coach-return { display: none; }
.new-chat-btn { width: 100%; min-height: 44px; padding: 10px 12px; border: 1px solid var(--coach-border); border-radius: 10px; background: #fff; color: var(--coach-accent-strong); font-size: 14px; font-weight: 650; cursor: pointer; white-space: nowrap; text-align: left; }
.new-chat-btn:hover:not(:disabled) { background: var(--coach-accent-soft); border-color: #c6deed; }
.conversation-list { flex: 1; overflow-y: auto; padding: 10px 14px; }
.conversation-item { display: flex; align-items: center; padding: 4px; border: 1px solid transparent; border-radius: 10px; margin-bottom: 4px; }
.conversation-item:hover { background: #fff; }
.conversation-item.active { border-color: transparent; background: #fff; box-shadow: inset 3px 0 var(--coach-accent); }
.conv-icon { display: none; }
.conv-title { color: var(--coach-text); font-size: 14px; font-weight: 600; line-height: 1.6; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.conv-time { color: var(--coach-muted); font-size: 13px; line-height: 1.6; margin-top: 3px; }
.conv-actions { display: flex; flex-shrink: 0; gap: 2px; opacity: 0; }
.conv-btn { display: grid; place-items: center; min-width: 30px; min-height: 36px; border: 0; border-radius: 6px; padding: 5px; background: transparent; color: var(--coach-muted); cursor: pointer; }
.sidebar-footer { padding: 10px 14px 16px; border-top: 1px solid var(--coach-border); }

.clear-all-btn { width: 100%; padding: 8px; border: 0; background: transparent; color: #9c4949; text-align: left; cursor: pointer; }
.project-list-heading { display: flex; align-items: center; justify-content: space-between; padding: 14px 8px 10px; font-size: 13px; color: var(--coach-muted); }
.learning-project-item > button:first-child { display: flex; align-items: center; gap: 8px; background: #fff; border: 1px solid var(--coach-border); border-radius: 10px; min-height: 44px; color: var(--coach-text); }
.learning-project-item > button:first-child.active { border-color: #c6deed; color: var(--coach-accent-strong); }
.chat-header { display: flex; justify-content: space-between; align-items: center; min-height: 82px; padding: 14px 32px; border-bottom: 1px solid var(--coach-border); background: #fff; gap: 12px; }
.chat-header-left { display: flex; align-items: center; gap: 12px; min-width: 0; }
.chat-header-icon { display: grid; place-items: center; width: 38px; height: 38px; border-radius: 12px; background: var(--coach-accent-soft); color: var(--coach-accent-strong); flex-shrink: 0; }
.chat-header-title { font-size: 16px; font-weight: 650; color: var(--coach-text); overflow-wrap: anywhere; }
.chat-header-sub { display: block; margin-top: 2px; color: var(--coach-muted); font-size: 12px; font-weight: 400; }
.messages-area { flex: 1; min-height: 0; overflow-y: auto; padding: 30px max(24px, calc((100% - 840px) / 2)) 16px; display: flex; flex-direction: column; gap: 24px; background: var(--meadow-bg); scroll-behavior: smooth; }
.messages-area:has(.message-row)::before { content: ''; flex: 1; }
.message-row { display: flex; gap: 12px; width: 100%; max-width: 840px; flex-shrink: 0; }
.message-row.user { align-self: flex-end; flex-direction: row-reverse; }
.message-row.assistant { align-self: flex-start; }
.msg-avatar { display: grid; place-items: center; width: 28px; height: 28px; margin-top: 18px; border-radius: 9px; background: var(--coach-accent-soft); color: var(--coach-accent-strong); flex-shrink: 0; }
.message-row.user .msg-avatar { display: none; }
.msg-bubble { min-width: 0; padding: 18px 0; }
.message-row.assistant .msg-bubble { width: 100%; max-width: 100%; border: 0; border-radius: 0; background: transparent; box-shadow: none; padding: 18px 0; }
.message-row.user .msg-bubble { max-width: min(77%, 640px); padding: 14px 20px; background: #edf1f4; border: 1px solid var(--coach-border); border-radius: 16px 16px 4px 16px; color: var(--coach-text); box-shadow: none; }
.msg-name { margin-bottom: 12px; color: var(--coach-muted); font-size: 13px; font-weight: 600; }
.message-row.user .msg-name { color: var(--coach-muted); }
.msg-text { color: var(--coach-text); max-width: 68ch; font-size: 17px; line-height: 1.9; overflow-x: auto; overflow-wrap: anywhere; }
.message-row.user .msg-text { color: var(--coach-text); font-size: 16px; line-height: 1.85; }
.message-row.user .msg-att-name { color: var(--coach-text); }
.message-row.user .msg-att-size { color: var(--coach-muted); }
.input-area { flex-shrink: 0; padding: 12px 0 max(18px, env(safe-area-inset-bottom)); border: 0; background: var(--meadow-bg); box-shadow: none; }
.composer-shell { display: flex; flex-direction: column; position: relative; width: min(840px, calc(100% - 48px)); margin-inline: auto; overflow: visible; border: 1px solid #cbd6dd; border-radius: 16px; background: #fff; box-shadow: 0 8px 30px rgb(40 53 61 / 6%); }
.composer-shell:focus-within { border-color: var(--coach-accent); box-shadow: 0 0 0 2px rgb(39 134 183 / 10%); }
.composer-toolbar { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; min-height: 44px; padding: 8px 14px; border: 0; border-bottom: 1px solid var(--coach-border); background: #fff; border-radius: 16px 16px 0 0; }
.input-row { display: flex; align-items: flex-end; gap: 10px; padding: 12px 14px; background: #fff; border-radius: 0 0 16px 16px; }
.chat-input-field { display: grid; min-width: 0; flex: 1; border: 0; border-radius: 0; }
.chat-input-field:focus-within { border: 0; box-shadow: none; }
.chat-input { width: 100%; min-height: 58px; max-height: 160px; resize: none; overflow-y: auto; padding: 4px 2px; border: 0; border-radius: 0; outline: none; color: var(--coach-text); background: #fff; font: inherit; font-size: 16px; line-height: 1.7; }
.chat-input:focus { border: 0; box-shadow: none; }
.chat-input-hint { padding: 2px; color: var(--coach-muted); font-size: 12px; text-align: right; }
.upload-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-width: 98px; min-height: 44px; width: auto; height: 44px; padding: 0 10px; border: 1px solid var(--coach-border); border-radius: 9px; color: var(--coach-muted); background: #fff; cursor: pointer; font-size: 13px; }
.send-btn { display: inline-flex; align-items: center; justify-content: center; gap: 7px; width: auto; min-width: 76px; min-height: 44px; padding: 10px 14px; border: 0; border-radius: 10px; background: var(--coach-action); color: #fff; cursor: pointer; font-size: 14px; font-weight: 650; flex-shrink: 0; }
.send-btn:hover:not(:disabled) { background: #206e97; transform: none; }
.send-btn:disabled { opacity: 1; color: #526572; background: #e1e9ee; cursor: not-allowed; box-shadow: none; }
.answer-feedback { display: flex; flex-wrap: wrap; gap: 16px; margin-top: 16px; }
.answer-feedback button { display: inline-flex; align-items: center; gap: 6px; border: 0; border-radius: 6px; background: transparent; color: var(--coach-muted); font-size: 13px; padding: 6px 0; cursor: pointer; }
.answer-feedback button:hover { background: transparent; color: var(--coach-accent-strong); }
.source-card { width: 100%; display: flex; align-items: center; gap: 10px; padding: 12px; border: 1px solid #c6deed; border-radius: 10px; background: #fff; color: var(--coach-text); text-align: left; cursor: pointer; }
.welcome-message { margin: auto; width: min(640px, 100%); padding: 32px 16px; border: 0; background: transparent; box-shadow: none; text-align: center; }
.welcome-icon { display: grid; place-items: center; width: 52px; height: 52px; border-radius: 16px; margin: 0 auto 16px; background: var(--coach-accent-soft); color: var(--coach-accent-strong); }
.coach-icon { width: 20px; height: 20px; vertical-align: middle; flex-shrink: 0; }
.msg-avatar .coach-icon { width: 17px; height: 17px; }
.conv-btn .coach-icon, .answer-feedback .coach-icon { width: 16px; height: 16px; }
.history-collapse:focus-visible, .history-expand:focus-visible { outline: 3px solid var(--coach-accent-strong); outline-offset: 2px; }
@media (max-width: 1024px) { .conversation-sidebar { width: 230px; } }
@media (max-width: 768px) {
  .ai-teacher-layout { position: relative; flex-direction: column; }
  .conversation-sidebar, .history-collapsed .conversation-sidebar { display: flex; width: 100%; max-height: none; flex: 0 0 auto; border-right: 0; border-bottom: 1px solid var(--coach-border); }
  .history-heading, .history-collapse, .history-expand, .history-collapsed .history-expand { display: none; }
  .sidebar-header { display: flex; align-items: center; gap: 10px; padding: 6px 14px; }
  .sidebar-header .new-chat-btn { width: auto; margin-left: auto; }
  .coach-return { display: inline-flex; font-size: 13px; color: var(--coach-text); text-decoration: none; min-height: 44px; align-items: center; }
  .conversation-sidebar:not(.mobile-open) .conversation-list { display: none; }
  .conversation-sidebar.mobile-open .conversation-list { display: block; flex: 1; overflow-y: auto; padding: 8px; }
  .conversation-sidebar.mobile-open { position: absolute; z-index: 20; inset: 0 0 auto; height: min(62dvh, 520px); max-height: none; box-shadow: 0 12px 28px rgb(40 53 61 / 18%); }
  .chat-header { min-height: 68px; padding: 10px 16px; }
  .chat-header-title { font-size: 14px; }
  .messages-area { min-height: 0; padding: 20px 16px 12px; overflow-y: auto; gap: 16px; }
  .message-row { max-width: 100%; gap: 8px; }
  .message-row.user .msg-bubble { max-width: 95%; padding: 12px 14px; }
  .msg-avatar { display: none; }
  .msg-text { font-size: 16px; line-height: 1.85; }
  .input-area { padding: 8px 0 max(10px, env(safe-area-inset-bottom)); }
  .composer-shell { width: calc(100% - 28px); }
  .composer-toolbar { gap: 6px; padding: 6px 10px; }
  .input-row { display: grid; grid-template-columns: minmax(0, 1fr) auto; padding: 10px; gap: 8px; }
  .chat-input-field { grid-column: 1 / -1; grid-row: 1; }
  .upload-btn { grid-column: 1; justify-self: start; min-width: 98px; }
  .send-btn { grid-column: 2; }
  .chat-input { min-height: 44px; }
  .chat-input-hint { font-size: 11px; }
  .model-panel { width: min(280px, calc(100vw - 50px)); left: auto; right: 0; }
  .conv-actions { opacity: 1; }
  .conv-btn { min-width: 40px; min-height: 44px; }
}
@media (prefers-reduced-motion: reduce) { .messages-area { scroll-behavior: auto; } }
</style>
