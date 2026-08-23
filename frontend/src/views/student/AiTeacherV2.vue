<template>
<div class="ai-teacher-v2-page">
  <PageHeader title="AI对话 · 新版" description="全新的AI学习对话体验" />

  <div class="ai-teacher-layout">
    <!-- ─── 左侧：对话列表 ─── -->
    <div class="conversation-sidebar">
      <div class="sidebar-header">
        <h3>💬 对话</h3>
        <button class="new-chat-btn" :disabled="!currentSubjectV2" @click="handleNewChat">+ 新建对话</button>
      </div>
      <div class="conversation-list">
        <div v-for="item in filteredSessions" :key="item.id"
          class="conversation-item" :class="{ active: activeSessionId === item.id }"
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
              <div class="message-text">{{ msg.content }}</div>
            </div>
            <div v-if="msg.role === 'assistant' && msg.sources?.length" class="source-section">
              <div class="source-heading">教材来源</div>
              <button
                v-for="source in msg.sources"
                :key="`${msg.id}-${source.citationLabel}-${source.chunkId}`"
                type="button"
                class="source-card"
                :disabled="openingSourceKey === sourceKey(source)"
                @click="openSource(source)"
              >
                <span class="source-label">{{ source.citationLabel }}</span>
                <span class="source-main">
                  <strong>{{ source.documentName }}</strong>
                  <span class="source-position">
                    {{ source.chapter || '教材原文' }}
                    <template v-if="source.pageStart">，PDF 第 {{ source.pageStart }}<template v-if="source.pageEnd && source.pageEnd !== source.pageStart">-{{ source.pageEnd }}</template> 页</template>
                  </span>
                  <span class="source-snippet">{{ source.snippet }}</span>
                </span>
                <span class="source-action">{{ openingSourceKey === sourceKey(source) ? '打开中' : '查看原页' }}</span>
              </button>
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
          <span class="footer-name">Seven老师正在为您服务</span>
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
  </div>
</div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, nextTick } from 'vue'
import { ElMessage } from 'element-plus'
import PageHeader from '@/components/PageHeader.vue'

const API_BASE = '/api/student-v2'

interface SessionV2 {
  id: number; title: string; subject: string
  knowledgeBaseId?: number | null
  totalMessages: number; status: number; createdAt: string; updatedAt: string
}
interface MessageV2 {
  id: number; sessionId: number; role: string; content: string; sources?: SourceCitationV2[]; sequence: number; createdAt: string
}
interface SourceCitationV2 {
  citationLabel: string
  knowledgeBaseId: number
  knowledgeBaseName: string
  documentId: number
  chunkId: number
  documentName: string
  fileType: string
  fileHash: string
  chapter?: string
  pageStart?: number
  pageEnd?: number
  snippet: string
}
interface KnowledgeBaseV2 {
  id: number; name: string; description?: string | null
  grade?: string | null; textbook?: string | null; version?: string | null
  totalChunks: number; parseStatus: number; embeddingStatus: number; availableDocs: number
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

function sourceKey(source: SourceCitationV2): string {
  return `${source.documentId}-${source.chunkId}`
}

async function openSource(source: SourceCitationV2) {
  const key = sourceKey(source)
  if (openingSourceKey.value) return
  openingSourceKey.value = key
  const target = window.open('about:blank', '_blank')
  try {
    const hashQuery = source.fileHash ? `?fileHash=${encodeURIComponent(source.fileHash)}` : ''
    const response = await fetch(`/api/student/sources/${source.documentId}/file${hashQuery}`, {
      headers: { Authorization: `Bearer ${getToken()}` },
    })
    if (!response.ok) throw new Error('原文件读取失败')
    const blob = await response.blob()
    const blobUrl = URL.createObjectURL(blob)
    const pageAnchor = source.pageStart ? `#page=${source.pageStart}` : ''
    if (target) target.location.href = `${blobUrl}${pageAnchor}`
    else window.open(`${blobUrl}${pageAnchor}`, '_blank', 'noopener,noreferrer')
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 10 * 60 * 1000)
  } catch (error: any) {
    target?.close()
    console.warn('[V2] 来源打开失败:', error)
    ElMessage.error(`教材原文件打开失败：${error?.message || '未知错误'}`)
  } finally {
    openingSourceKey.value = ''
  }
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

async function loadSessions() {
  try {
    const data = await authFetch(`${API_BASE}/sessions`)
    sessionList.value = data || []
  } catch { console.warn('[V2] 加载会话列表失败') }
}

async function loadMessages(sessionId: number) {
  try {
    const data = await authFetch(`${API_BASE}/sessions/${sessionId}/messages`)
    messages.value = data || []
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

  const optSeq = messages.value.length + 1
  messages.value.push({
    id: -optSeq, sessionId: activeSessionId.value, role: 'user',
    content: text, sequence: optSeq, createdAt: new Date().toISOString(),
  })
  scrollToBottom()
  isThinking.value = true

  try {
    const result = await authFetch(`${API_BASE}/sessions/${activeSessionId.value}/messages`, {
      method: 'POST', body: JSON.stringify({ content: text }),
    })
    if (result.userMessage) {
      const idx = messages.value.findIndex(m => m.role === 'user' && m.content === text && m.id < 0)
      if (idx >= 0) messages.value[idx] = result.userMessage
    }
    if (result.assistantMessage) {
      messages.value.push(result.assistantMessage)
    }
    const localSession = sessionList.value.find(s => s.id === activeSessionId.value)
    if (localSession) { localSession.totalMessages += 2; localSession.updatedAt = new Date().toISOString() }
  } catch (e: any) {
    console.warn('[V2] 发送消息失败:', e.message)
    messages.value = messages.value.filter(m => m.id > 0)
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
</script>

<style scoped>
.ai-teacher-v2-page { height: 100%; display: flex; flex-direction: column; }
.ai-teacher-layout { flex: 1; display: flex; border-radius: var(--radius-lg); overflow: hidden; background: var(--color-bg-card); box-shadow: var(--shadow-sm); min-height: 0; }
.conversation-sidebar { width: 260px; border-right: 1px solid var(--color-border-light); display: flex; flex-direction: column; background: #fafaf8; flex-shrink: 0; }
.sidebar-header { display: flex; align-items: center; justify-content: space-between; padding: var(--space-md) var(--space-lg); border-bottom: 1px solid var(--color-border-light); flex-shrink: 0; }
.sidebar-header h3 { margin: 0; font-size: 15px; }
.new-chat-btn { padding: 6px 14px; background: var(--color-primary); color: #fff; border: none; border-radius: var(--radius-md); font-size: 12px; cursor: pointer; white-space: nowrap; }
.new-chat-btn:hover:not(:disabled) { opacity: 0.9; }
.new-chat-btn:disabled { opacity: 0.4; cursor: not-allowed; }
.conversation-list { flex: 1; overflow-y: auto; padding: var(--space-xs) 0; }
.conversation-item { display: flex; align-items: center; padding: 10px 16px; cursor: pointer; border-left: 3px solid transparent; transition: all 0.15s; gap: 8px; }
.conversation-item:hover { background: var(--color-bg); }
.conversation-item.active { background: #e8f4fd; border-left-color: var(--color-primary); }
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
.badge-on { background: #f0faf4; color: #52b87a; }
.subject-selector { display: flex; align-items: center; gap: var(--space-sm); padding: var(--space-sm) var(--space-lg); border-bottom: 1px solid var(--color-border-light); flex-shrink: 0; background: #fafaf8; }
.subj-label { font-size: 12px; color: var(--color-text-secondary); white-space: nowrap; }
.subj-tag { padding: 4px 14px; border-radius: 14px; font-size: 12px; cursor: pointer; transition: all 0.2s; background: var(--color-bg); color: var(--color-text-secondary); user-select: none; }
.subj-tag:hover { background: #e8f4fd; color: var(--color-primary); }
.subj-tag.active { background: var(--color-primary); color: #fff; }

/* ★ 知识库状态栏 */
.kb-status-bar { padding: 4px 16px; border-bottom: 1px solid var(--color-border-light); background: #f8faff; flex-shrink: 0; display: flex; align-items: center; gap: 8px; font-size: 12px; }
.kb-selected { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; color: #1a6b3c; }
.kb-selected strong { max-width: 300px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.kb-mode-badge { padding: 1px 8px; border-radius: 10px; background: #fff3d6; color: #9a5b00; font-size: 10px; }
.kb-none { display: flex; align-items: center; gap: 8px; color: #b85c00; }
.kb-select-btn, .kb-change-btn { padding: 2px 10px; border-radius: 10px; font-size: 11px; cursor: pointer; border: 1px solid var(--color-primary); background: #fff; color: var(--color-primary); }
.kb-select-btn:hover, .kb-change-btn:hover { background: var(--color-primary); color: #fff; }
.kb-deselect-btn { padding: 2px 10px; border-radius: 10px; font-size: 11px; cursor: pointer; border: 1px solid #f56c6c; background: #fff; color: #f56c6c; }
.kb-deselect-btn:hover { background: #fef0f0; }

/* ★ 知识库选择面板 */
.kb-selector-panel { border-bottom: 1px solid var(--color-border-light); padding: 8px 16px; background: #f8faff; flex-shrink: 0; max-height: 240px; overflow-y: auto; }
.kb-panel-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; }
.kb-panel-header span { font-size: 12px; font-weight: 600; color: var(--color-text-primary); }
.kb-close-btn { border: none; background: none; cursor: pointer; font-size: 14px; color: var(--color-text-secondary); }
.kb-loading, .kb-empty { font-size: 12px; color: var(--color-text-secondary); padding: 8px 0; text-align: center; }
.kb-list { display: flex; flex-direction: column; gap: 4px; }
.kb-item { padding: 6px 10px; border-radius: var(--radius-sm); cursor: pointer; border: 1px solid var(--color-border); transition: all 0.15s; }
.kb-item:hover { border-color: var(--color-primary); background: #e8f4fd; }
.kb-item-active { border-color: var(--color-primary); background: #e8f4fd; }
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
.thinking-dots { display: flex; gap: 2px; align-items: center; padding: 10px 14px; font-size: 24px; }
.dot { animation: blink 1.4s infinite; opacity: 0.3; }
.dot:nth-child(2) { animation-delay: 0.2s; }
.dot:nth-child(3) { animation-delay: 0.4s; }
@keyframes blink { 0%, 100% { opacity: 0.3; } 50% { opacity: 1; } }
.chat-footer { border-top: 1px solid var(--color-border-light); flex-shrink: 0; }
.footer-teacher-info { display: flex; align-items: center; gap: 6px; padding: 6px 16px; font-size: 12px; color: var(--color-text-secondary); background: #fafaf8; }
.footer-avatar { font-size: 14px; }
.footer-name { font-size: 12px; }
.footer-session-subject { color: var(--color-primary); font-weight: 500; }
.footer-kb { color: #1a6b3c; }
.input-area { display: flex; align-items: center; gap: var(--space-sm); padding: var(--space-sm) var(--space-lg); }
.upload-btn { width: 36px; height: 36px; border: 1px solid var(--color-border); border-radius: var(--radius-md); background: #fff; cursor: pointer; font-size: 16px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; opacity: 0.5; cursor: not-allowed; }
.chat-input { flex: 1; border: 1px solid var(--color-border); border-radius: var(--radius-md); padding: 10px 14px; font-size: 14px; outline: none; transition: border-color 0.2s; background: var(--color-bg-card); }
.chat-input:focus { border-color: var(--color-primary); }
.chat-input:disabled { background: var(--color-bg); cursor: not-allowed; }
.send-btn { padding: 8px 20px; background: var(--color-primary); color: #fff; border: none; border-radius: var(--radius-md); font-size: 14px; cursor: pointer; white-space: nowrap; }
.send-btn:hover:not(:disabled) { opacity: 0.9; }
.send-btn:disabled { opacity: 0.5; cursor: not-allowed; }
@media (max-width: 768px) { .conversation-sidebar { width: 180px; } .message-item { max-width: 95%; } .source-card { grid-template-columns: auto minmax(0, 1fr); } .source-action { grid-column: 2; justify-self: start; } }
</style>
