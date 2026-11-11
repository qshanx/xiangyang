<template>
<div class="ai-teacher-v2-page" :data-active-session-id="activeSessionId || undefined">
  <PageHeader title="AI对话 · 新版" description="兼容入口：历史对话、发送和反馈保持原有语义。" />
  <div class="v2-compatibility-notice" role="status">
    <span>新的学习教练入口已统一到 AI 学习教练；此处的历史会话不会自动合并。</span>
    <button type="button" @click="openCanonicalCoach">进入 AI 学习教练</button>
  </div>

  <div class="ai-teacher-layout">
    <!-- ─── 左侧：对话列表 ─── -->
    <div class="conversation-sidebar">
      <div class="sidebar-header">
        <h3>💬 对话</h3>
        <button class="new-chat-btn" :disabled="!currentSubjectV2" @click="handleNewChat">+ 新建对话</button>
      </div>
      <div class="conversation-list">
        <div v-for="item in filteredSessions" :key="item.id"
          class="conversation-item" :class="{ active: activeSessionId === item.id }" :data-session-id="item.id"
          @click="switchSession(item.id)">
          <div class="conv-main">
            <div class="conv-icon">{{ subjectIcon(item.subject) }}</div>
            <div class="conv-info">
              <div class="conv-title">{{ item.title }}</div>
              <div class="conv-time">{{ formatTime(item.updatedAt) }}</div>
              <div class="conv-kb-name" v-if="item.knowledgeBaseId">📚 已选知识库</div>
            </div>
          </div>
          <div class="conv-subject-tag">{{ item.subject }}</div>
          <button class="conv-del-btn" title="删除对话" @click.stop="deleteSession(item.id)">✕</button>
        </div>
        <div v-if="!currentSubjectV2" class="no-conv">请先选择一个学科</div>
        <div v-else-if="filteredSessions.length === 0" class="no-conv">当前「{{ currentSubjectV2 }}」学科还没有对话<br>点击「+ 新建对话」开始</div>
      </div>
      <div class="sidebar-footer">
        <button class="clear-all-btn" :disabled="!currentSubjectV2 || filteredSessions.length === 0" @click="handleClearAllInSubject">🗑️ 清空当前学科对话</button>
      </div>
    </div>

    <!-- ─── 右侧：对话主体区域 ─── -->
    <div class="chat-main">
      <!-- 顶部：AI老师信息 + KB状态 -->
      <div class="chat-header">
        <div class="chat-header-left">
          <span class="chat-header-icon">🤖</span>
          <div>
            <div class="chat-header-title">Seven老师 · 新版</div>
            <div class="chat-header-sub">{{ currentSlogan }}</div>
          </div>
        </div>
        <div class="chat-header-right">
          <span class="header-badge badge-on">✅ 新版独立页面</span>
        </div>
      </div>

      <!-- 学科选择 -->
      <div class="subject-selector">
        <span class="subj-label">学科：</span>
        <span v-for="sub in subjects" :key="sub"
          class="subj-tag" :class="{ active: currentSubjectV2 === sub }"
          @click="selectSubject(sub)">{{ sub }}</span>
      </div>

      <!-- ★ 知识库状态栏（当前会话有KB选择时显示） -->
      <div class="kb-status-bar" v-if="activeSessionId">
        <div v-if="activeSessionKbName" class="kb-selected">
          <span>📚 当前会话已选择知识库：</span>
          <strong>{{ activeSessionKbName }}</strong>
          <span class="kb-mode-badge" v-if="activeSessionKbMode">{{ activeSessionKbMode }}</span>
          <button class="kb-change-btn" @click="showKbSelector = true">更换</button>
        </div>
        <div v-else class="kb-none">
          <span>⚠️ 当前会话未选择知识库</span>
          <button class="kb-select-btn" @click="showKbSelector = true">选择知识库</button>
        </div>
      </div>

      <!-- ★ 知识库选择面板 -->
      <div class="kb-selector-panel" v-if="showKbSelector && activeSessionId">
        <div class="kb-panel-header">
          <span>选择知识库（{{ currentSubjectV2 }}）</span>
          <button class="kb-close-btn" @click="showKbSelector = false">✕</button>
        </div>
        <div class="kb-loading" v-if="isLoadingKbs">加载中...</div>
        <div class="kb-empty" v-else-if="availableKbs.length === 0">当前学科没有可用的知识库</div>
        <div class="kb-list" v-else>
          <div v-for="kb in availableKbs" :key="kb.id"
            class="kb-item" :class="{ 'kb-item-active': currentKbId === kb.id }"
            :data-kb-id="kb.id"
            @click="selectKbForSession(kb.id)">
            <div class="kb-item-name">{{ kb.name }}</div>
            <div class="kb-item-meta">
              <span v-if="kb.grade">{{ kb.grade }}</span>
              <span v-if="kb.textbook">{{ kb.textbook }}</span>
              <span>{{ kb.availableDocs }} 份文档</span>
              <span>{{ retrievalModeLabel(kb.embeddingStatus) }}</span>
            </div>
          </div>
        </div>
        <div class="kb-panel-footer" v-if="currentKbId">
          <button class="kb-deselect-btn" @click="deselectKb">取消选择</button>
        </div>
      </div>

      <!-- 消息展示区域 -->
      <div class="messages-area" ref="messagesRef">
        <div v-if="messages.length === 0" class="empty-state">
          <div class="empty-icon">🤖</div>
          <div class="empty-title">Seven老师 · 新版</div>
          <div class="empty-desc" v-if="!currentSubjectV2">请先选择一个学科</div>
          <div class="empty-desc" v-else-if="filteredSessions.length === 0">当前「{{ currentSubjectV2 }}」学科还没有对话，请新建对话</div>
          <div class="empty-desc" v-else-if="!activeSessionId">请选择一个对话，或新建对话</div>
          <div class="empty-desc" v-else>开始提问吧！</div>
          <div class="empty-subjects" v-if="!currentSubjectV2">
            <span v-for="sub in subjects" :key="sub" class="empty-subj-tag" @click="selectSubject(sub)">{{ sub }}</span>
          </div>
        </div>

        <div v-for="(msg, idx) in messages" :key="idx" class="message-item" :class="'message-' + msg.role">
          <div class="message-avatar">{{ msg.role === 'user' ? '👤' : '🤖' }}</div>
          <div class="message-content">
            <div class="message-bubble">
              <div
                v-if="msg.role === 'assistant'"
                class="message-text message-markdown"
                v-html="renderMessageMarkdown(msg)"
                @click="handleMessageClick($event, msg)"
              ></div>
              <div v-else class="message-text">{{ msg.content }}</div>
            </div>
            <div v-if="msg.role === 'assistant' && msg.sources?.length" class="source-section">
              <div class="source-heading">教材来源</div>
              <button
                v-for="source in msg.sources"
                :key="`${msg.id}-${source.citationLabel}-${source.documentRef}-${source.chunkRef || ''}`"
                type="button"
                class="source-card"
                :data-section-code="source.sectionCode || undefined"
                :data-page-start="source.pageStart || undefined"
                :data-page-end="source.pageEnd || undefined"
                :disabled="openingSourceKey === sourceKey(source)"
                @click="openSource(source)"
              >
                <span class="source-label">{{ source.citationLabel }}</span>
                <span class="source-main">
                  <strong>{{ source.documentName }}</strong>
                  <span class="source-position">
                    {{ source.section || source.chapter || '教材原文' }}<template v-if="source.sectionCode"> ({{ source.sectionCode }})</template>
                    <template v-if="source.pageStart">，PDF 第 {{ source.pageStart }}<template v-if="source.pageEnd && source.pageEnd !== source.pageStart">-{{ source.pageEnd }}</template> 页</template>
                  </span>
                  <span class="source-snippet">{{ source.snippet }}</span>
                </span>
                <span class="source-action">{{ openingSourceKey === sourceKey(source) ? '打开中' : '查看原文' }}</span>
              </button>
            </div>
            <div v-if="msg.role === 'assistant' && msg.id > 0" class="answer-feedback" :data-message-id="msg.id">
              <template v-if="msg.feedback">
                <span class="feedback-submitted">
                  {{ msg.feedback.rating === 'HELPFUL' ? '✓ 已记录有帮助' : '✓ 已提交问题' }}
                </span>
                <button type="button" class="feedback-link" @click="openNegativeFeedback(msg)">修改反馈</button>
                <button v-if="msg.feedback.rating === 'NOT_HELPFUL'" type="button" class="feedback-link" @click="submitHelpful(msg)">改为有帮助</button>
              </template>
              <template v-else>
                <span>这个回答有帮助吗？</span>
                <button
                  type="button"
                  class="feedback-button"
                  :disabled="feedbackSubmittingId === msg.id"
                  @click="submitHelpful(msg)"
                >👍 有帮助</button>
                <button
                  type="button"
                  class="feedback-button"
                  :disabled="feedbackSubmittingId === msg.id"
                  @click="openNegativeFeedback(msg)"
                >👎 不满意</button>
              </template>
            </div>
          </div>
        </div>
        <div v-if="isThinking" class="message-item message-assistant">
          <div class="message-avatar">🤖</div>
          <div class="message-content">
            <div class="message-bubble thinking-dots"><span class="dot">.</span><span class="dot">.</span><span class="dot">.</span></div>
          </div>
        </div>
      </div>

      <!-- 底部：输入框 -->
      <div class="chat-footer">
        <div class="footer-teacher-info">
          <span class="footer-avatar">🤖</span>
          <div class="footer-model-selector">
            <button
              type="button"
              class="model-selector-trigger"
              :disabled="availableModelCount === 0"
              :aria-expanded="showModelPanel"
              @click="showModelPanel = !showModelPanel"
            >
              <span>当前老师：</span>
              <strong>{{ currentModelLabel }}</strong>
              <span class="model-arrow">{{ showModelPanel ? '▲' : '▼' }}</span>
            </button>
            <div v-if="showModelPanel" class="model-selector-panel">
              <div class="model-panel-title">选择老师 <small>{{ availableModelCount }}/{{ availableModels.length }} 可用</small></div>
              <button
                v-for="model in availableModels"
                :key="model.id"
                type="button"
                class="model-option"
                :class="{ active: selectedModelId === model.id, unavailable: !model.available }"
                :disabled="!model.available"
                @click="selectModel(model.id)"
              >
                <span>{{ model.displayName }}</span>
                <small :class="{ 'model-status-unavailable': !model.available }">
                  {{ model.available ? (model.usageTag || '可用') : model.statusLabel }}
                </small>
              </button>
            </div>
          </div>
          <span class="footer-session-subject" v-if="activeSessionSubject"> · {{ activeSessionSubject }}</span>
          <span class="footer-kb" v-if="activeSessionKbName"> · 📚 {{ activeSessionKbName }}</span>
        </div>
        <div class="input-area">
          <button class="upload-btn" title="上传文件（暂未开放）">📎</button>
          <input ref="inputRef" v-model="userInput" class="chat-input"
            :placeholder="inputPlaceholder" :disabled="isThinking || !activeSessionId"
            @keydown="handleKeydown" />
          <button class="send-btn" :disabled="!userInput.trim() || isThinking || !activeSessionId"
            @click="handleSend">{{ isThinking ? '...' : '发送' }}</button>
        </div>
      </div>
    </div>

    <aside v-if="selectedSource" class="source-preview-panel" aria-label="教材原文溯源">
      <div class="source-preview-header">
        <div>
          <span class="source-preview-kicker">原文溯源</span>
          <strong>{{ selectedSource.documentName }}</strong>
        </div>
        <button type="button" class="source-preview-close" aria-label="关闭原文面板" @click="closeSourcePreview">×</button>
      </div>

      <div class="source-preview-meta">
        <span class="source-preview-label">{{ selectedSource.citationLabel }}</span>
        <span>{{ selectedSource.chapter || '教材原文' }}</span>
        <span v-if="selectedSource.pageStart">PDF 第 {{ selectedSource.pageStart }}<template v-if="selectedSource.pageEnd && selectedSource.pageEnd !== selectedSource.pageStart">-{{ selectedSource.pageEnd }}</template> 页</span>
      </div>

      <div v-if="sourcePreviewLoading" class="source-preview-state" aria-live="polite">
        <span class="source-skeleton source-skeleton-title"></span>
        <span class="source-skeleton"></span>
        <span class="source-skeleton"></span>
        <span class="source-skeleton source-skeleton-short"></span>
      </div>
      <div v-else-if="sourcePreviewError" class="source-preview-state source-preview-error">
        <strong>原文加载失败</strong>
        <span>{{ sourcePreviewError }}</span>
        <button type="button" @click="openSource(selectedSource)">重新加载</button>
      </div>
      <template v-else>
        <blockquote v-if="sourcePreviewContent" class="source-preview-quote">{{ sourcePreviewContent }}</blockquote>
        <div v-if="sourceFrameUrl" class="source-pdf-reader">
          <iframe :key="sourceFrameUrl" :src="sourceFrameUrl" :title="`${selectedSource.documentName} 原文`" />
        </div>
        <div v-else-if="sourcePreviewContent" class="source-text-reader">{{ sourcePreviewContent }}</div>
        <div v-else class="source-preview-state">当前来源没有可预览的原文。</div>
      </template>

      <div class="source-preview-footer">
        <button type="button" class="source-window-button" :disabled="sourcePreviewLoading" @click="openSourceInNewWindow">新窗口打开原文</button>
      </div>
    </aside>
  </div>

  <div v-if="feedbackTarget" class="feedback-dialog-backdrop" role="presentation" @click.self="closeFeedbackDialog">
    <section class="feedback-dialog" role="dialog" aria-modal="true" aria-labelledby="feedback-dialog-title">
      <div class="feedback-dialog-header">
        <div>
          <strong id="feedback-dialog-title">这个回答哪里有问题？</strong>
          <span>你的反馈会连同问题和教材来源交给人工复核。</span>
        </div>
        <button type="button" aria-label="关闭反馈弹窗" @click="closeFeedbackDialog">×</button>
      </div>
      <div class="feedback-options">
        <label v-for="option in feedbackOptions" :key="option.value" :class="{ active: feedbackCategory === option.value }">
          <input v-model="feedbackCategory" type="radio" name="feedback-category" :value="option.value" />
          <span>{{ option.label }}</span>
        </label>
      </div>
      <label class="feedback-detail-label">
        <span>补充说明（选填）</span>
        <textarea v-model="feedbackDetail" maxlength="1000" rows="3" placeholder="例如：第 8-2 节页码不对，或回答在中间断了。"></textarea>
      </label>
      <label class="feedback-detail-label">
        <span>建议如何纠正（选填）</span>
        <textarea v-model="feedbackCorrection" maxlength="2000" rows="3" placeholder="例如：正确章节应为第 8-2 节，教材 PDF 第 71 页。"></textarea>
      </label>
      <div class="feedback-dialog-actions">
        <button type="button" class="feedback-cancel" :disabled="feedbackSubmittingId !== null" @click="closeFeedbackDialog">取消</button>
        <button type="button" class="feedback-submit" :disabled="!feedbackCategory || feedbackSubmittingId !== null" @click="submitNegativeFeedback">
          {{ feedbackSubmittingId !== null ? '提交中...' : '提交问题' }}
        </button>
      </div>
    </section>
  </div>
</div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import 'katex/dist/katex.min.css'
import PageHeader from '@/components/PageHeader.vue'
import { renderRichMarkdown } from '@/utils/richMarkdown'
import { learningMaterialsHttpAdapter } from '@/api/learning-materials'
import { decodeLearningSourceCitations, type LearningSourceCitation } from '@/modules/learning-materials'
import { trackAiAnswer, trackRenderTiming, beginViewRender } from '@/modules/product-analytics'

const API_BASE = '/api/student-v2'
const router = useRouter()
const viewRender = beginViewRender('chat_v2')

function openCanonicalCoach() {
  void router.push({ name: 'StudentAiTeacher' })
}

interface SessionV2 {
  id: number; title: string; subject: string
  knowledgeBaseId?: number | null
  totalMessages: number; status: number; createdAt: string; updatedAt: string
}
interface MessageV2 {
  id: number; sessionId: number; role: string; content: string; sources?: LearningSourceCitation[]; sequence: number; createdAt: string
  feedback?: MessageFeedbackV2 | null
  feedbackRequest?: { signature: string; idempotencyKey: string }
}
interface MessageFeedbackV2 {
  id: number
  rating: 'HELPFUL' | 'NOT_HELPFUL'
  category?: string | null
  detail?: string | null
  correction?: string | null
  reviewStatus: 'PENDING' | 'NOT_REQUIRED' | string
  stateVersion?: number
  updatedAt: string
}
interface KnowledgeBaseV2 {
  id: number; name: string; description?: string | null
  grade?: string | null; textbook?: string | null; version?: string | null
  totalChunks: number; parseStatus: number; embeddingStatus: number; availableDocs: number
}
interface AvailableModelV2 {
  id: number
  displayName: string
  usageTag?: string | null
  label: string
  isDefault: boolean
  available: boolean
  statusLabel: string
}

const subjects = ['语文', '数学', '英语', '物理', '化学', '生物', '地理']
const subjectIconMap: Record<string, string> = {
  '语文': '📖', '数学': '📐', '英语': '🌍', '物理': '⚛️',
  '化学': '🧪', '生物': '🧬', '地理': '🌏',
}
function subjectIcon(subject: string): string { return subjectIconMap[subject] || '💬' }

// ─── 核心状态 ───
const currentSubjectV2 = ref('')
const currentSlogan = ref('选择学科开始对话')
const messages = ref<MessageV2[]>([])
const userInput = ref('')
const isThinking = ref(false)
const activeSessionId = ref<number | null>(null)
const sessionList = ref<SessionV2[]>([])
const messagesRef = ref<HTMLElement | null>(null)
const inputRef = ref<HTMLInputElement | null>(null)
const openingSourceKey = ref('')
const selectedSource = ref<LearningSourceCitation | null>(null)
const sourcePreviewContent = ref('')
const sourcePreviewLoading = ref(false)
let sourcePreviewRun = 0
let sourcePreviewController: AbortController | undefined
const sourcePreviewError = ref('')
const sourceFileUrl = ref('')
const feedbackTarget = ref<MessageV2 | null>(null)
const feedbackCategory = ref('')
const feedbackDetail = ref('')
const feedbackCorrection = ref('')
const feedbackSubmittingId = ref<number | null>(null)
const feedbackOptions = [
  { value: 'ANSWER_INCORRECT', label: '回答不准确' },
  { value: 'CHAPTER_PAGE_WRONG', label: '章节或页码错误' },
  { value: 'SOURCE_WRONG', label: '原文来源错误或打不开' },
  { value: 'INCOMPLETE', label: '内容不完整或断块' },
  { value: 'IRRELEVANT', label: '与问题无关' },
  { value: 'OTHER', label: '其他' },
]

// ─── AI 老师状态 ───
const availableModels = ref<AvailableModelV2[]>([])
const selectedModelId = ref<number | null>(null)
const showModelPanel = ref(false)
const availableModelCount = computed(() => availableModels.value.filter(model => model.available).length)

// ─── 知识库状态 ───
const availableKbs = ref<KnowledgeBaseV2[]>([])
const showKbSelector = ref(false)
const isLoadingKbs = ref(false)

const filteredSessions = computed(() => {
  if (!currentSubjectV2.value) return []
  return sessionList.value.filter(s => s.subject === currentSubjectV2.value)
})

const activeSessionSubject = computed(() => {
  if (!activeSessionId.value) return ''
  const s = sessionList.value.find(x => x.id === activeSessionId.value)
  return s?.subject || ''
})

/** 当前活跃会话已选知识库ID */
const currentKbId = computed(() => {
  if (!activeSessionId.value) return null
  const s = sessionList.value.find(x => x.id === activeSessionId.value)
  return s?.knowledgeBaseId ?? null
})

/** 当前活跃会话已选知识库名称 */
const activeSessionKbName = computed(() => {
  const kid = currentKbId.value
  if (!kid) return ''
  const kb = availableKbs.value.find(k => k.id === kid)
  return kb?.name || `知识库#${kid}`
})

const activeSessionKbMode = computed(() => {
  const kid = currentKbId.value
  if (!kid) return ''
  const kb = availableKbs.value.find(item => item.id === kid)
  if (!kb) return ''
  return retrievalModeLabel(kb.embeddingStatus)
})

const currentModelLabel = computed(() => {
  const selected = availableModels.value.find(model => model.id === selectedModelId.value)
  return selected?.label || '暂无可用老师'
})

function retrievalModeLabel(embeddingStatus: number): string {
  if (embeddingStatus === 2) return '语义检索'
  if (embeddingStatus === 1) return '语义索引生成中'
  return '语义索引未就绪'
}

const inputPlaceholder = computed(() => {
  if (isThinking.value) return '查询中...'
  if (!currentSubjectV2.value) return '请先选择学科'
  if (filteredSessions.value.length === 0) return '请先新建对话'
  if (!activeSessionId.value) return '请选择一个对话'
  return '输入你的问题...'
})

function getToken(): string { return localStorage.getItem('xy-token') || '' }

async function authFetch(url: string, options: RequestInit = {}): Promise<any> {
  const token = getToken()
  const res = await fetch(url, {
    ...options, headers: {
      'Content-Type': 'application/json', 'Authorization': `Bearer ${token}`,
      ...(options.headers || {}),
    },
  })
  const json = await res.json()
  if (json.code >= 400) throw new Error(json.message || '请求失败')
  return json.data
}

function sourceKey(source: LearningSourceCitation): string {
  return `${source.documentRef}-${source.chunkRef || ''}-${source.revisionRef}`
}

function citationNumber(label: string): string {
  return label.replace(/^S/i, '') || label
}

function renderMessageMarkdown(message: MessageV2): string {
  const sourceLabels = new Set(message.sources?.map(source => source.citationLabel.toUpperCase()) || [])
  const contentWithCitations = message.content.replace(/\[(S\d+(?:\s*,\s*S\d+)*)\]/gi, (original, labels: string) => {
    const links = labels.split(',').map(label => label.trim().toUpperCase())
    if (!links.every(label => sourceLabels.has(label))) return original
    return links.map(label => `[${citationNumber(label)}](#citation-${label})`).join(' ')
  })
  return renderRichMarkdown(contentWithCitations)
}

function handleMessageClick(event: MouseEvent, message: MessageV2) {
  const target = event.target as HTMLElement
  const citation = target.closest<HTMLAnchorElement>('a[href^="#citation-"]')
  if (!citation) return
  event.preventDefault()
  const label = citation.getAttribute('href')?.replace('#citation-', '').toUpperCase()
  const source = message.sources?.find(item => item.citationLabel.toUpperCase() === label)
  if (source && openingSourceKey.value !== sourceKey(source)) openSource(source)
}

const sourceFrameUrl = computed(() => {
  if (!sourceFileUrl.value || !selectedSource.value) return ''
  const pageAnchor = selectedSource.value.pageStart ? `#page=${selectedSource.value.pageStart}&view=FitH` : ''
  return `${sourceFileUrl.value}${pageAnchor}`
})

function releaseSourceBlob() {
  if (sourceFileUrl.value) URL.revokeObjectURL(sourceFileUrl.value)
  sourceFileUrl.value = ''
}

function closeSourcePreview() {
  ++sourcePreviewRun
  sourcePreviewController?.abort()
  openingSourceKey.value = ''
  sourcePreviewLoading.value = false
  selectedSource.value = null
  sourcePreviewContent.value = ''
  sourcePreviewError.value = ''
  releaseSourceBlob()
}

async function openSource(source: LearningSourceCitation) {
  const key = sourceKey(source)
  const current = ++sourcePreviewRun
  sourcePreviewController?.abort()
  const controller = new AbortController()
  sourcePreviewController = controller
  openingSourceKey.value = key
  selectedSource.value = source
  sourcePreviewLoading.value = true
  sourcePreviewError.value = ''
  sourcePreviewContent.value = source.snippet || ''
  releaseSourceBlob()
  try {
    const previewPromise = learningMaterialsHttpAdapter.preview(
      source.documentRef,
      source.chunkRef,
      source.revisionRef,
      controller.signal,
      source.documentVersionId,
    )
    const filePromise = source.fileType.toLowerCase() === 'pdf'
      ? learningMaterialsHttpAdapter.file(source.documentRef, source.revisionRef, controller.signal, source.documentVersionId)
      : Promise.resolve(null)
    const [preview, fileAccess] = await Promise.all([previewPromise, filePromise])
    if (current !== sourcePreviewRun) return
    sourcePreviewContent.value = preview.content || source.snippet || ''
    if (fileAccess) {
      sourceFileUrl.value = URL.createObjectURL(fileAccess)
    }
  } catch (error: any) {
    if (current !== sourcePreviewRun) return
    controller.abort()
    console.warn('[V2] 来源打开失败:', error)
    sourcePreviewError.value = error?.message || '未知错误'
    ElMessage.error(`教材原文加载失败：${sourcePreviewError.value}`)
  } finally {
    if (current === sourcePreviewRun) {
      openingSourceKey.value = ''
      sourcePreviewLoading.value = false
    }
  }
}

async function openSourceInNewWindow() {
  if (!selectedSource.value) return
  if (sourceFrameUrl.value) {
    window.open(sourceFrameUrl.value, '_blank', 'noopener,noreferrer')
    return
  }
  ElMessage.error('请先从来源卡片打开教材原文')
}

function applyMessageFeedback(messageId: number, feedback: MessageFeedbackV2) {
  const message = messages.value.find(item => item.id === messageId)
  if (message) message.feedback = feedback
}

async function submitFeedback(message: MessageV2, payload: { rating: 'HELPFUL' | 'NOT_HELPFUL'; category?: string; detail?: string; correction?: string }) {
  if (feedbackSubmittingId.value !== null) return
  const body = {
    ...payload,
    ...(Number.isSafeInteger(message.feedback?.stateVersion) ? { expectedStateVersion: message.feedback!.stateVersion } : {}),
  }
  const signature = JSON.stringify(body)
  const idempotencyKey = message.feedbackRequest?.signature === signature
    ? message.feedbackRequest.idempotencyKey
    : crypto.randomUUID()
  message.feedbackRequest = { signature, idempotencyKey }
  feedbackSubmittingId.value = message.id
  try {
    const feedback = await authFetch(`${API_BASE}/messages/${message.id}/feedback`, {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify(body),
    })
    applyMessageFeedback(message.id, feedback)
    ElMessage.success(payload.rating === 'HELPFUL' ? '谢谢你的反馈' : '问题已提交，将进入待复核 benchmark')
    feedbackTarget.value = null
    feedbackCategory.value = ''
    feedbackDetail.value = ''
    feedbackCorrection.value = ''
  } catch (error: any) {
    ElMessage.error(error?.message || '反馈提交失败')
  } finally {
    feedbackSubmittingId.value = null
  }
}

function submitHelpful(message: MessageV2) {
  return submitFeedback(message, { rating: 'HELPFUL' })
}

function openNegativeFeedback(message: MessageV2) {
  feedbackTarget.value = message
  feedbackCategory.value = message.feedback?.rating === 'NOT_HELPFUL' ? message.feedback.category || '' : ''
  feedbackDetail.value = message.feedback?.rating === 'NOT_HELPFUL' ? message.feedback.detail || '' : ''
  feedbackCorrection.value = message.feedback?.rating === 'NOT_HELPFUL' ? message.feedback.correction || '' : ''
}

function closeFeedbackDialog() {
  if (feedbackSubmittingId.value !== null) return
  feedbackTarget.value = null
  feedbackCategory.value = ''
  feedbackDetail.value = ''
  feedbackCorrection.value = ''
}

function submitNegativeFeedback() {
  if (!feedbackTarget.value || !feedbackCategory.value) return
  return submitFeedback(feedbackTarget.value, {
    rating: 'NOT_HELPFUL',
    category: feedbackCategory.value,
    detail: feedbackDetail.value.trim() || undefined,
    correction: feedbackCorrection.value.trim() || undefined,
  })
}

// ─── 加载当前学科的知识库列表 ───
async function loadKbsForSubject() {
  if (!currentSubjectV2.value) return
  isLoadingKbs.value = true
  try {
    const data = await authFetch(`${API_BASE}/knowledge-bases?subject=${encodeURIComponent(currentSubjectV2.value)}`)
    availableKbs.value = data || []
  } catch { availableKbs.value = [] }
  finally { isLoadingKbs.value = false }
}

// ─── 选择知识库到当前会话 ───
async function selectKbForSession(kbId: number) {
  if (!activeSessionId.value) return
  try {
    await authFetch(`${API_BASE}/sessions/${activeSessionId.value}/knowledge-base`, {
      method: 'PATCH', body: JSON.stringify({ knowledgeBaseId: kbId }),
    })
    // 更新本地 session 缓存
    const s = sessionList.value.find(x => x.id === activeSessionId.value)
    if (s) s.knowledgeBaseId = kbId
    showKbSelector.value = false
    // 刷新消息区域（可能已有选择状态变化）
    await loadMessages(activeSessionId.value)
  } catch (e: any) { console.warn('[V2] 选择知识库失败:', e.message) }
}

// ─── 取消选择知识库 ───
async function deselectKb() {
  if (!activeSessionId.value) return
  try {
    await authFetch(`${API_BASE}/sessions/${activeSessionId.value}/knowledge-base`, {
      method: 'PATCH', body: JSON.stringify({ knowledgeBaseId: null }),
    })
    const s = sessionList.value.find(x => x.id === activeSessionId.value)
    if (s) s.knowledgeBaseId = null
    showKbSelector.value = false
  } catch (e: any) { console.warn('[V2] 取消知识库失败:', e.message) }
}

// ─── API 方法 ───

async function loadAvailableModels() {
  try {
    const models = await authFetch(`${API_BASE}/models`)
    availableModels.value = models || []
    if (!availableModels.value.some(model => model.id === selectedModelId.value && model.available)) {
      selectedModelId.value = availableModels.value.find(model => model.isDefault && model.available)?.id
        ?? availableModels.value.find(model => model.available)?.id
        ?? null
    }
  } catch {
    availableModels.value = []
    selectedModelId.value = null
    console.warn('[V2] 加载 AI 老师列表失败')
  }
}

function selectModel(modelId: number) {
  if (!availableModels.value.some(model => model.id === modelId && model.available)) return
  selectedModelId.value = modelId
  showModelPanel.value = false
}

async function loadSessions() {
  try {
    const data = await authFetch(`${API_BASE}/sessions`)
    sessionList.value = data || []
  } catch { console.warn('[V2] 加载会话列表失败') }
}

async function loadMessages(sessionId: number) {
  try {
    const data = await authFetch(`${API_BASE}/sessions/${sessionId}/messages`)
    const dataReadyAt = performance.now()
    messages.value = Array.isArray(data)
      ? data.map(message => ({ ...message, sources: decodeLearningSourceCitations(message?.sources) }))
      : []
    await nextTick()
    trackRenderTiming('chat_v2', 'history_rendered', Math.max(0, Math.round(performance.now() - dataReadyAt)))
  } catch { console.warn('[V2] 加载消息失败') }
}

async function switchSession(id: number) {
  if (activeSessionId.value === id) return
  const target = sessionList.value.find(s => s.id === id)
  if (!target) return
  if (currentSubjectV2.value && target.subject !== currentSubjectV2.value) {
    currentSubjectV2.value = target.subject
  }
  activeSessionId.value = id
  messages.value = []
  showKbSelector.value = false
  await loadMessages(id)
  await loadKbsForSubject()
  currentSlogan.value = `${target.subject} · 对话中`
  scrollToBottom()
}

function selectSubject(sub: string) {
  if (currentSubjectV2.value === sub) return
  currentSubjectV2.value = sub
  currentSlogan.value = `当前学科：${sub}`
  activeSessionId.value = null
  messages.value = []
  showKbSelector.value = false
  availableKbs.value = []
  const subjectSessions = sessionList.value.filter(s => s.subject === sub)
  if (subjectSessions.length > 0) {
    const first = subjectSessions[0]
    activeSessionId.value = first.id
    currentSlogan.value = `${sub} · 对话中`
    loadMessages(first.id)
    loadKbsForSubject()
  }
  scrollToBottom()
}

async function handleNewChat() {
  if (!currentSubjectV2.value) return
  try {
    const session = await authFetch(`${API_BASE}/sessions`, {
      method: 'POST', body: JSON.stringify({ subject: currentSubjectV2.value }),
    })
    sessionList.value.unshift(session)
    activeSessionId.value = session.id
    messages.value = []
    showKbSelector.value = false
    currentSlogan.value = `${currentSubjectV2.value} · 新对话`
    await loadKbsForSubject()
    scrollToBottom()
  } catch (e: any) { console.warn('[V2] 创建会话失败:', e.message) }
}

/** 发送消息 — 有KB时自动查询知识库 */
async function handleSend() {
  const text = userInput.value.trim()
  if (!text || !activeSessionId.value || isThinking.value) return
  userInput.value = ''
  const startedAt = performance.now()

  const optSeq = messages.value.length + 1
  messages.value.push({
    id: -optSeq, sessionId: activeSessionId.value, role: 'user',
    content: text, sequence: optSeq, createdAt: new Date().toISOString(),
  })
  scrollToBottom()
  isThinking.value = true

  try {
    const messagePayload: { content: string; modelId?: number } = { content: text }
    if (selectedModelId.value !== null) messagePayload.modelId = selectedModelId.value
    const result = await authFetch(`${API_BASE}/sessions/${activeSessionId.value}/messages`, {
      method: 'POST', body: JSON.stringify(messagePayload),
    })
    if (result.userMessage) {
      const idx = messages.value.findIndex(m => m.role === 'user' && m.content === text && m.id < 0)
      if (idx >= 0) messages.value[idx] = { ...result.userMessage, sources: decodeLearningSourceCitations(result.userMessage?.sources) }
    }
    if (result.assistantMessage) {
      messages.value.push({ ...result.assistantMessage, sources: decodeLearningSourceCitations(result.assistantMessage?.sources) })
    }
    const localSession = sessionList.value.find(s => s.id === activeSessionId.value)
    if (localSession) { localSession.totalMessages += 2; localSession.updatedAt = new Date().toISOString() }
    const reply = result.assistantMessage
    const elapsedMs = Math.max(0, Math.round(performance.now() - startedAt))
    // V2 is non-streaming: first content arrives with the whole answer, so no separate firstContentMs.
    trackAiAnswer('chat_v2', 'success', elapsedMs,
      reply?.content ? { chars: String(reply.content).length } : undefined)
    if (reply?.content) {
      const renderedFrom = performance.now()
      await nextTick()
      trackRenderTiming('chat_v2', 'answer_rendered', Math.max(0, Math.round(performance.now() - renderedFrom)))
    }
  } catch (e: any) {
    console.warn('[V2] 发送消息失败:', e.message)
    messages.value = messages.value.filter(m => m.id > 0)
    trackAiAnswer('chat_v2', 'failed', Math.max(0, Math.round(performance.now() - startedAt)))
  } finally {
    isThinking.value = false
    scrollToBottom()
  }
}

async function handleClearAllInSubject() {
  const targetIds = filteredSessions.value.map(s => s.id)
  if (!targetIds.length) return
  try {
    for (const id of targetIds) {
      await authFetch(`${API_BASE}/sessions/${id}`, { method: 'DELETE' })
    }
    sessionList.value = sessionList.value.filter(s => !targetIds.includes(s.id))
    activeSessionId.value = null; messages.value = []; showKbSelector.value = false
    currentSlogan.value = `当前学科：${currentSubjectV2.value}`
  } catch (e: any) { console.warn('[V2] 清空学科会话失败:', e.message) }
}

async function deleteSession(sessionId: number) {
  try {
    await authFetch(`${API_BASE}/sessions/${sessionId}`, { method: 'DELETE' })
    sessionList.value = sessionList.value.filter(s => s.id !== sessionId)
    if (activeSessionId.value === sessionId) {
      activeSessionId.value = null; messages.value = []; showKbSelector.value = false
      const remaining = sessionList.value.filter(s => s.subject === currentSubjectV2.value)
      if (remaining.length > 0) await switchSession(remaining[0].id)
      else currentSlogan.value = currentSubjectV2.value ? `当前学科：${currentSubjectV2.value}` : '选择学科开始对话'
    }
  } catch (e: any) { console.warn('[V2] 删除会话失败:', e.message) }
}

function handleKeydown(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); handleSend() }
}

function formatTime(dateStr: string): string {
  const d = new Date(dateStr), now = new Date()
  const pad = (n: number) => n.toString().padStart(2, '0')
  const isToday = d.toDateString() === now.toDateString()
  return isToday
    ? `${pad(d.getHours())}:${pad(d.getMinutes())}`
    : `${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function scrollToBottom() {
  nextTick(() => {
    if (messagesRef.value) messagesRef.value.scrollTop = messagesRef.value.scrollHeight
    inputRef.value?.focus()
  })
}

// ─── 初始化 ───
onMounted(async () => {
  viewRender.viewReady()
  await loadAvailableModels()
  await loadSessions()
  if (sessionList.value.length > 0) {
    const first = sessionList.value[0]
    currentSubjectV2.value = first.subject
    activeSessionId.value = first.id
    currentSlogan.value = `${first.subject} · 对话中`
    await loadMessages(first.id)
    await loadKbsForSubject()
  }
})

onBeforeUnmount(() => closeSourcePreview())
</script>

<style scoped>
.ai-teacher-v2-page { height: 100%; display: flex; flex-direction: column; }
.ai-teacher-layout { position: relative; flex: 1; display: flex; border-radius: var(--radius-lg); overflow: hidden; background: var(--color-bg-card); box-shadow: var(--shadow-sm); min-height: 0; }
.conversation-sidebar { width: 260px; border-right: 1px solid var(--color-border-light); display: flex; flex-direction: column; background: #F3FAE9; flex-shrink: 0; }
.sidebar-header { display: flex; align-items: center; justify-content: space-between; padding: var(--space-md) var(--space-lg); border-bottom: 1px solid var(--color-border-light); flex-shrink: 0; }
.sidebar-header h3 { margin: 0; font-size: 15px; }
.new-chat-btn { padding: 6px 14px; background: var(--color-primary); color: #fff; border: none; border-radius: var(--radius-md); font-size: 12px; cursor: pointer; white-space: nowrap; }
.new-chat-btn:hover:not(:disabled) { opacity: 0.9; }
.new-chat-btn:disabled { opacity: 0.4; cursor: not-allowed; }
.conversation-list { flex: 1; overflow-y: auto; padding: var(--space-xs) 0; }
.conversation-item { display: flex; align-items: center; padding: 10px 16px; cursor: pointer; border-left: 3px solid transparent; transition: all 0.15s; gap: 8px; }
.conversation-item:hover { background: var(--color-bg); }
.conversation-item.active { background: var(--color-primary-bg); border-left-color: var(--color-primary); }
.conv-main { flex: 1; display: flex; align-items: center; gap: 10px; min-width: 0; }
.conv-icon { font-size: 16px; flex-shrink: 0; }
.conv-info { flex: 1; min-width: 0; }
.conv-title { font-size: 13px; color: var(--color-text-primary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.conv-time { font-size: 11px; color: var(--color-text-secondary); }
.conv-kb-name { font-size: 10px; color: var(--color-primary); margin-top: 1px; }
.conv-subject-tag { font-size: 10px; padding: 1px 6px; border-radius: 8px; background: var(--color-bg); color: var(--color-text-secondary); white-space: nowrap; flex-shrink: 0; }
.conv-del-btn { width: 18px; height: 18px; border: none; background: transparent; color: var(--color-text-placeholder); font-size: 12px; cursor: pointer; border-radius: 50%; display: flex; align-items: center; justify-content: center; flex-shrink: 0; opacity: 0; transition: all 0.15s; }
.conversation-item:hover .conv-del-btn { opacity: 1; }
.conv-del-btn:hover { background: #fee; color: #f56c6c; }
.no-conv { text-align: center; padding: 40px 16px; color: var(--color-text-secondary); font-size: 13px; line-height: 1.8; }
.sidebar-footer { padding: 8px 12px; border-top: 1px solid var(--color-border-light); flex-shrink: 0; }
.clear-all-btn { width: 100%; padding: 8px; border: 1px solid #f56c6c; background: #fff; color: #f56c6c; border-radius: var(--radius-md); font-size: 12px; cursor: pointer; transition: all 0.2s; }
.clear-all-btn:hover:not(:disabled) { background: #fef0f0; }
.clear-all-btn:disabled { border-color: var(--color-border); color: var(--color-text-placeholder); cursor: not-allowed; }
.chat-main { flex: 1; display: flex; flex-direction: column; min-width: 0; }
.chat-header { display: flex; align-items: center; justify-content: space-between; padding: var(--space-md) var(--space-lg); border-bottom: 1px solid var(--color-border-light); flex-shrink: 0; }
.chat-header-left { display: flex; align-items: center; gap: var(--space-sm); }
.chat-header-icon { font-size: 28px; }
.chat-header-title { font-size: var(--font-size-md); font-weight: var(--font-weight-semibold); color: var(--color-text-primary); }
.chat-header-sub { font-size: var(--font-size-xs); color: var(--color-text-secondary); margin-top: 1px; }
.chat-header-right { display: flex; align-items: center; gap: var(--space-sm); }
.header-badge { font-size: 11px; padding: 3px 10px; border-radius: 12px; white-space: nowrap; }
.badge-on { background: #F0F7E4; color: #7CB518; }
.subject-selector { display: flex; align-items: center; gap: var(--space-sm); padding: var(--space-sm) var(--space-lg); border-bottom: 1px solid var(--color-border-light); flex-shrink: 0; background: #F3FAE9; }
.subj-label { font-size: 12px; color: var(--color-text-secondary); white-space: nowrap; }
.subj-tag { padding: 4px 14px; border-radius: 14px; font-size: 12px; cursor: pointer; transition: all 0.2s; background: var(--color-bg); color: var(--color-text-secondary); user-select: none; }
.subj-tag:hover { background: var(--color-primary-bg); color: var(--color-primary); }
.subj-tag.active { background: var(--color-primary); color: #fff; }

/* ★ 知识库状态栏 */
.kb-status-bar { padding: 4px 16px; border-bottom: 1px solid var(--color-border-light); background: var(--color-primary-bg); flex-shrink: 0; display: flex; align-items: center; gap: 8px; font-size: 12px; }
.kb-selected { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; color: #5E9A0E; }
.kb-selected strong { max-width: 300px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.kb-mode-badge { padding: 1px 8px; border-radius: 10px; background: #FFE1A8; color: #9A6200; font-size: 10px; }
.kb-none { display: flex; align-items: center; gap: 8px; color: #9A6200; }
.kb-select-btn, .kb-change-btn { padding: 2px 10px; border-radius: 10px; font-size: 11px; cursor: pointer; border: 1px solid var(--color-primary); background: #fff; color: var(--color-primary); }
.kb-select-btn:hover, .kb-change-btn:hover { background: var(--color-primary); color: #fff; }
.kb-deselect-btn { padding: 2px 10px; border-radius: 10px; font-size: 11px; cursor: pointer; border: 1px solid #f56c6c; background: #fff; color: #f56c6c; }
.kb-deselect-btn:hover { background: #fef0f0; }

/* ★ 知识库选择面板 */
.kb-selector-panel { border-bottom: 1px solid var(--color-border-light); padding: 8px 16px; background: var(--color-primary-bg); flex-shrink: 0; max-height: 240px; overflow-y: auto; }
.kb-panel-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; }
.kb-panel-header span { font-size: 12px; font-weight: 600; color: var(--color-text-primary); }
.kb-close-btn { border: none; background: none; cursor: pointer; font-size: 14px; color: var(--color-text-secondary); }
.kb-loading, .kb-empty { font-size: 12px; color: var(--color-text-secondary); padding: 8px 0; text-align: center; }
.kb-list { display: flex; flex-direction: column; gap: 4px; }
.kb-item { padding: 6px 10px; border-radius: var(--radius-sm); cursor: pointer; border: 1px solid var(--color-border); transition: all 0.15s; }
.kb-item:hover { border-color: var(--color-primary); background: var(--color-primary-bg); }
.kb-item-active { border-color: var(--color-primary); background: var(--color-primary-bg); }
.kb-item-name { font-size: 13px; color: var(--color-text-primary); font-weight: 500; }
.kb-item-meta { font-size: 11px; color: var(--color-text-secondary); margin-top: 2px; display: flex; gap: 8px; flex-wrap: wrap; }
.kb-panel-footer { margin-top: 6px; text-align: right; }

.messages-area { flex: 1; overflow-y: auto; padding: var(--space-lg); display: flex; flex-direction: column; gap: var(--space-md); }
.empty-state { display: flex; flex-direction: column; align-items: center; justify-content: center; flex: 1; text-align: center; padding: 60px 20px; }
.empty-icon { font-size: 56px; margin-bottom: 16px; }
.empty-title { font-size: 18px; font-weight: 600; color: var(--color-text-primary); margin-bottom: 8px; }
.empty-desc { font-size: 14px; color: var(--color-text-secondary); margin-bottom: 20px; }
.empty-subjects { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; }
.empty-subj-tag { padding: 6px 18px; border-radius: 16px; font-size: 13px; cursor: pointer; background: var(--color-bg); color: var(--color-text-secondary); border: 1px solid var(--color-border); transition: all 0.2s; }
.empty-subj-tag:hover { border-color: var(--color-primary); color: var(--color-primary); }
.message-item { display: flex; gap: var(--space-sm); max-width: 85%; }
.message-user { align-self: flex-end; flex-direction: row-reverse; }
.message-assistant { align-self: flex-start; }
.message-avatar { width: 32px; height: 32px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 16px; flex-shrink: 0; background: var(--color-bg); }
.message-text { white-space: pre-wrap; word-break: break-word; }
.message-markdown { max-width: 72ch; overflow-x: auto; white-space: normal; line-height: 1.72; }
.message-markdown :deep(> :first-child) { margin-top: 0; }
.message-markdown :deep(> :last-child) { margin-bottom: 0; }
.message-markdown :deep(p) { margin: 0 0 10px; }
.message-markdown :deep(h1),
.message-markdown :deep(h2),
.message-markdown :deep(h3),
.message-markdown :deep(h4) { margin: 18px 0 8px; color: var(--color-text-primary); font-weight: 700; line-height: 1.4; }
.message-markdown :deep(h1) { font-size: 20px; }
.message-markdown :deep(h2) { padding-bottom: 5px; border-bottom: 1px solid var(--color-border-light); font-size: 17px; }
.message-markdown :deep(h3) { font-size: 15px; }
.message-markdown :deep(h4) { font-size: 14px; }
.message-markdown :deep(strong) { color: #3F6212; font-weight: 750; }
.message-markdown :deep(ul),
.message-markdown :deep(ol) { margin: 8px 0 12px; padding-left: 24px; }
.message-markdown :deep(li) { margin: 5px 0; padding-left: 2px; }
.message-markdown :deep(li::marker) { color: var(--color-primary); font-weight: 700; }
.message-markdown :deep(blockquote) { margin: 12px 0; padding: 9px 13px; border-left: 3px solid var(--color-primary); border-radius: 0 var(--radius-sm) var(--radius-sm) 0; background: var(--color-primary-bg); color: var(--color-text-secondary); }
.message-markdown :deep(blockquote p) { margin: 0; }
.message-markdown :deep(code) { padding: 2px 5px; border-radius: 4px; background: #EAF4DA; color: #a43d57; font-family: 'SFMono-Regular', Consolas, monospace; font-size: .88em; }
.message-markdown :deep(pre) { margin: 12px 0; padding: 14px 16px; overflow-x: auto; border: 1px solid #dfe5e1; border-radius: var(--radius-md); background: #F3FAE9; line-height: 1.65; }
.message-markdown :deep(pre code) { padding: 0; background: transparent; color: #2C4420; }
.message-markdown :deep(hr) { margin: 18px 0; border: 0; border-top: 1px solid var(--color-border); }
.message-markdown :deep(table) { width: 100%; min-width: 480px; margin: 12px 0; border-collapse: collapse; background: var(--color-bg-card); font-size: 13px; }
.message-markdown :deep(th),
.message-markdown :deep(td) { padding: 9px 11px; border: 1px solid var(--color-border-light); text-align: left; vertical-align: top; }
.message-markdown :deep(th) { background: var(--color-primary-bg); font-weight: 700; }
.message-markdown :deep(a) { color: var(--color-primary); font-weight: 600; text-underline-offset: 3px; }
.message-markdown :deep(a[href^="#citation-"]) { display: inline-flex; min-width: 20px; height: 20px; margin: 0 2px; padding: 0 6px; align-items: center; justify-content: center; border-radius: 7px; background: #F0F7E4; color: #5E9A0E; font-size: 11px; font-weight: 700; line-height: 1; text-decoration: none; vertical-align: 1px; }
.message-markdown :deep(a[href^="#citation-"]:hover) { background: #C6E39A; color: #3F6212; }
.message-markdown :deep(a[href^="#citation-"]:focus-visible) { outline: 2px solid #5E9A0E; outline-offset: 2px; }
.message-markdown :deep(.math-diagram) { width: min(560px, 100%); margin: 14px 0; padding: 12px; border: 1px solid var(--color-border-light); border-radius: var(--radius-md); background: #fff; }
.message-markdown :deep(.math-diagram figcaption) { margin: 0 0 8px; color: var(--color-text-primary); font-size: 13px; font-weight: 700; text-align: center; }
.message-markdown :deep(.math-diagram svg) { display: block; width: 100%; height: auto; min-height: 220px; }
.message-markdown :deep(.math-grid) { stroke: #EAF4DA; stroke-width: 1; }
.message-markdown :deep(.math-axis) { stroke: #6B8460; stroke-width: 1.4; }
.message-markdown :deep(.math-shape) { fill: none; stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; }
.message-markdown :deep(.math-dashed) { stroke-dasharray: 7 6; }
.message-markdown :deep(.math-label) { fill: #2C4420; font-size: 13px; font-weight: 600; paint-order: stroke; stroke: #fff; stroke-width: 4px; stroke-linejoin: round; }
.message-markdown :deep(.math-point) { stroke: #fff; stroke-width: 1.5; }
.message-bubble { padding: 10px 14px; border-radius: var(--radius-md); font-size: 14px; line-height: 1.6; }
.message-user .message-bubble { background: var(--color-primary); color: #fff; border-bottom-right-radius: 4px; }
.message-assistant .message-bubble { background: var(--color-bg); color: var(--color-text-primary); border-bottom-left-radius: 4px; }
.source-section { display: grid; gap: 8px; margin-top: 10px; width: min(620px, 100%); }
.source-heading { color: var(--color-text-secondary); font-size: 12px; font-weight: 600; }
.source-card { width: 100%; display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: start; gap: 10px; padding: 12px; border: 1px solid var(--color-border-light); border-radius: var(--radius-md); background: var(--color-bg-card); color: inherit; text-align: left; cursor: pointer; transition: border-color .2s, background-color .2s, transform .2s; }
.source-card:hover:not(:disabled) { border-color: var(--color-primary); background: var(--color-primary-bg); }
.source-card:active:not(:disabled) { transform: translateY(1px); }
.source-card:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
.source-card:disabled { cursor: wait; opacity: .65; }
.source-label { display: inline-flex; align-items: center; justify-content: center; min-width: 30px; height: 24px; padding: 0 7px; border-radius: var(--radius-md); background: var(--color-primary); color: #fff; font-size: 12px; font-weight: 700; }
.source-main { min-width: 0; display: grid; gap: 4px; }
.source-main strong { overflow: hidden; color: var(--color-text-primary); font-size: 13px; text-overflow: ellipsis; white-space: nowrap; }
.source-position { color: var(--color-primary); font-size: 12px; line-height: 1.5; }
.source-snippet { display: -webkit-box; overflow: hidden; color: var(--color-text-secondary); font-size: 12px; line-height: 1.55; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.source-action { align-self: center; color: var(--color-primary); font-size: 12px; font-weight: 600; white-space: nowrap; }
.answer-feedback { display: flex; flex-wrap: wrap; align-items: center; gap: 7px; margin-top: 8px; color: var(--color-text-secondary); font-size: 11px; }
.feedback-button, .feedback-link { padding: 3px 8px; border: 1px solid var(--color-border-light); border-radius: 12px; background: #fff; color: var(--color-text-secondary); font-size: 11px; cursor: pointer; }
.feedback-button:hover:not(:disabled), .feedback-link:hover { border-color: var(--color-primary); color: var(--color-primary); }
.feedback-button:disabled { cursor: wait; opacity: .55; }
.feedback-submitted { color: #5E9A0E; font-weight: 600; }
.feedback-link { padding: 0; border: 0; border-radius: 0; background: transparent; text-decoration: underline; text-underline-offset: 2px; }
.feedback-dialog-backdrop { position: fixed; z-index: 30; inset: 0; display: grid; place-items: center; padding: 20px; background: rgb(23 31 27 / 38%); }
.feedback-dialog { width: min(520px, 100%); padding: 20px; border-radius: var(--radius-lg); background: #fff; box-shadow: 0 24px 70px rgb(20 35 27 / 24%); }
.feedback-dialog-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 18px; }
.feedback-dialog-header > div { display: grid; gap: 5px; }
.feedback-dialog-header strong { color: var(--color-text-primary); font-size: 17px; }
.feedback-dialog-header span { color: var(--color-text-secondary); font-size: 12px; line-height: 1.6; }
.feedback-dialog-header > button { width: 30px; height: 30px; border: 0; background: transparent; color: var(--color-text-secondary); font-size: 24px; cursor: pointer; }
.feedback-options { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 18px 0; }
.feedback-options label { display: flex; align-items: center; gap: 8px; padding: 9px 10px; border: 1px solid var(--color-border-light); border-radius: var(--radius-md); color: var(--color-text-primary); font-size: 13px; cursor: pointer; }
.feedback-options label.active { border-color: var(--color-primary); background: var(--color-primary-bg); }
.feedback-options input { accent-color: var(--color-primary); }
.feedback-detail-label { display: grid; gap: 7px; color: var(--color-text-secondary); font-size: 12px; }
.feedback-detail-label textarea { box-sizing: border-box; width: 100%; resize: vertical; padding: 10px 12px; border: 1px solid var(--color-border); border-radius: var(--radius-md); color: var(--color-text-primary); font: inherit; line-height: 1.6; }
.feedback-detail-label textarea:focus { border-color: var(--color-primary); outline: none; }
.feedback-dialog-actions { display: flex; justify-content: flex-end; gap: 9px; margin-top: 18px; }
.feedback-dialog-actions button { padding: 8px 16px; border-radius: var(--radius-md); font-size: 13px; cursor: pointer; }
.feedback-cancel { border: 1px solid var(--color-border); background: #fff; color: var(--color-text-secondary); }
.feedback-submit { border: 1px solid var(--color-primary); background: var(--color-primary); color: #fff; }
.feedback-dialog-actions button:disabled { cursor: not-allowed; opacity: .5; }
.source-preview-panel { width: 430px; min-width: 360px; display: flex; flex-direction: column; border-left: 1px solid var(--color-border-light); background: #fff; color: var(--color-text-primary); }
.source-preview-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; padding: 18px 18px 14px; border-bottom: 1px solid var(--color-border-light); }
.source-preview-header > div { min-width: 0; display: grid; gap: 4px; }
.source-preview-header strong { overflow: hidden; font-size: 15px; line-height: 1.45; text-overflow: ellipsis; white-space: nowrap; }
.source-preview-kicker { color: #5E9A0E; font-size: 12px; font-weight: 700; }
.source-preview-close { width: 30px; height: 30px; flex: 0 0 auto; border: 1px solid var(--color-border); border-radius: var(--radius-md); background: #fff; color: var(--color-text-secondary); font-size: 22px; line-height: 1; cursor: pointer; }
.source-preview-close:hover { border-color: #5E9A0E; color: #5E9A0E; }
.source-preview-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 10px 18px; border-bottom: 1px solid var(--color-border-light); color: var(--color-text-secondary); font-size: 12px; }
.source-preview-label { display: inline-flex; min-width: 28px; height: 22px; align-items: center; justify-content: center; border-radius: 7px; background: #F0F7E4; color: #5E9A0E; font-weight: 700; }
.source-preview-state { display: grid; gap: 9px; padding: 22px 18px; color: var(--color-text-secondary); font-size: 13px; line-height: 1.7; }
.source-preview-error { margin: 18px; border: 1px solid #f2c8c8; border-radius: var(--radius-md); background: #fff7f7; color: #b83b3b; }
.source-preview-error button { width: max-content; padding: 6px 12px; border: 1px solid #b83b3b; border-radius: var(--radius-md); background: #fff; color: #b83b3b; cursor: pointer; }
.source-skeleton { display: block; height: 13px; border-radius: 6px; background: #EAF4DA; animation: source-pulse 1.2s ease-in-out infinite alternate; }
.source-skeleton-title { width: 72%; height: 18px; }
.source-skeleton-short { width: 48%; }
@keyframes source-pulse { from { opacity: .55; } to { opacity: 1; } }
.source-preview-quote { margin: 14px 18px; padding: 12px 14px; border-left: 3px solid #65af82; border-radius: 0 var(--radius-md) var(--radius-md) 0; background: #F3FAE9; color: #2C4420; font-size: 12px; line-height: 1.7; }
.source-pdf-reader { flex: 1; min-height: 0; margin: 0 12px 12px; overflow: hidden; border: 1px solid var(--color-border-light); border-radius: var(--radius-md); background: #EAF4DA; }
.source-pdf-reader iframe { width: 100%; height: 100%; min-height: 460px; border: 0; }
.source-text-reader { flex: 1; min-height: 0; margin: 0 18px 12px; padding: 16px; overflow-y: auto; border: 1px solid var(--color-border-light); border-radius: var(--radius-md); background: #F3FAE9; font-size: 13px; line-height: 1.85; white-space: pre-wrap; }
.source-preview-footer { padding: 12px 18px; border-top: 1px solid var(--color-border-light); }
.source-window-button { width: 100%; padding: 9px 14px; border: 1px solid #5E9A0E; border-radius: var(--radius-md); background: #fff; color: #5E9A0E; font-size: 13px; font-weight: 600; cursor: pointer; }
.source-window-button:hover:not(:disabled) { background: #EAF4DA; }
.source-window-button:disabled { cursor: wait; opacity: .55; }
.thinking-dots { display: flex; gap: 2px; align-items: center; padding: 10px 14px; font-size: 24px; }
.dot { animation: blink 1.4s infinite; opacity: 0.3; }
.dot:nth-child(2) { animation-delay: 0.2s; }
.dot:nth-child(3) { animation-delay: 0.4s; }
@keyframes blink { 0%, 100% { opacity: 0.3; } 50% { opacity: 1; } }
.chat-footer { border-top: 1px solid var(--color-border-light); flex-shrink: 0; }
.footer-teacher-info { display: flex; align-items: center; gap: 6px; padding: 6px 16px; font-size: 12px; color: var(--color-text-secondary); background: #F3FAE9; }
.footer-avatar { font-size: 14px; }
.footer-model-selector { position: relative; }
.model-selector-trigger { display: inline-flex; align-items: center; gap: 5px; padding: 3px 8px; border: 1px solid var(--color-border); border-radius: var(--radius-md); background: #fff; color: var(--color-text-secondary); font-size: 12px; cursor: pointer; }
.model-selector-trigger strong { color: var(--color-primary); font-weight: 600; }
.model-selector-trigger:hover:not(:disabled) { border-color: var(--color-primary); }
.model-selector-trigger:disabled { cursor: not-allowed; opacity: .65; }
.model-arrow { color: var(--color-text-placeholder); font-size: 10px; }
.model-selector-panel { position: absolute; z-index: 6; bottom: calc(100% + 7px); left: 0; width: 300px; overflow: hidden; border: 1px solid var(--color-border); border-radius: var(--radius-md); background: #fff; box-shadow: 0 -8px 24px rgb(51 54 52 / 14%); }
.model-panel-title { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 12px; border-bottom: 1px solid var(--color-border-light); color: var(--color-text-primary); font-size: 13px; font-weight: 600; }
.model-panel-title small { color: var(--color-text-secondary); font-size: 10px; font-weight: 500; }
.model-option { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 12px; border: 0; border-bottom: 1px solid var(--color-border-light); background: #fff; color: var(--color-text-primary); text-align: left; cursor: pointer; }
.model-option:last-child { border-bottom: 0; }
.model-option:hover:not(:disabled) { background: #F3FAE9; }
.model-option.active { background: var(--color-primary-bg); color: var(--color-primary); }
.model-option small { color: var(--color-text-secondary); font-size: 11px; }
.model-option.unavailable { cursor: not-allowed; background: #F3FAE9; color: var(--color-text-placeholder); }
.model-option.unavailable small, .model-status-unavailable { color: #b56b6b; }
.footer-session-subject { color: var(--color-primary); font-weight: 500; }
.footer-kb { color: #5E9A0E; }
.input-area { display: flex; align-items: center; gap: var(--space-sm); padding: var(--space-sm) var(--space-lg); }
.upload-btn { width: 36px; height: 36px; border: 1px solid var(--color-border); border-radius: var(--radius-md); background: #fff; cursor: pointer; font-size: 16px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; opacity: 0.5; cursor: not-allowed; }
.chat-input { flex: 1; border: 1px solid var(--color-border); border-radius: var(--radius-md); padding: 10px 14px; font-size: 14px; outline: none; transition: border-color 0.2s; background: var(--color-bg-card); }
.chat-input:focus { border-color: var(--color-primary); }
.chat-input:disabled { background: var(--color-bg); cursor: not-allowed; }
.send-btn { padding: 8px 20px; background: var(--color-primary); color: #fff; border: none; border-radius: var(--radius-md); font-size: 14px; cursor: pointer; white-space: nowrap; }
.send-btn:hover:not(:disabled) { opacity: 0.9; }
.send-btn:disabled { opacity: 0.5; cursor: not-allowed; }
@media (max-width: 1280px) {
  .source-preview-panel { position: absolute; z-index: 4; inset: 0 0 0 auto; width: min(460px, 88%); min-width: 0; box-shadow: -18px 0 48px rgb(64 71 66 / 16%); }
}
@media (max-width: 768px) {
  .conversation-sidebar { width: 180px; }
  .message-item { max-width: 95%; }
  .source-card { grid-template-columns: auto minmax(0, 1fr); }
  .source-action { grid-column: 2; justify-self: start; }
  .source-preview-panel { width: 100%; }
  .source-pdf-reader iframe { min-height: 380px; }
  .feedback-options { grid-template-columns: 1fr; }
}
@media (prefers-reduced-motion: reduce) {
  .source-skeleton { animation: none; }
}
</style>
