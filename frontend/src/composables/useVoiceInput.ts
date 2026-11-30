import { onMounted, onUnmounted, ref, watch } from 'vue'
import request from '@/api/request'

type VoiceSurface = 'ai_coach' | 'wrong_question' | 'photo_session'
type VoiceContext = number | string
type VoiceInputState = 'idle' | 'preparing' | 'recording' | 'transcribing'

type VoiceInputOptions = {
  surface: VoiceSurface
  contextId: () => VoiceContext | null
  /** Creates the authoritative conversation after a confirmed recording gesture. */
  ensureContext?: () => Promise<VoiceContext | null>
  /** Includes stage when a page has more than one draft for the same object. */
  targetKey?: (contextId: VoiceContext) => string
  draft?: () => string
  draftRevision?: () => number
  onTranscript: (text: string, caret: number) => void
  onError: (message: string) => void
}

type VoiceOperation = {
  id: number
  contextId: VoiceContext | null
  targetKey: string | null
  draftRevision: number | undefined
  draft: string
  insertAt: number
  controller: AbortController
}

const LONG_PRESS_MS = 350
const SPACE_HOLD_MS = 300
const AVAILABILITY_TIMEOUT_MS = 5_000
const TRANSCRIPTION_TIMEOUT_MS = 5_000

// getUserMedia cannot be aborted. Keep its pending request across component lifetimes.
let pendingMicrophoneRequest: Promise<MediaStream> | undefined

export function useVoiceInput(options: VoiceInputOptions) {
  const checkOnGesture = options.surface === 'photo_session'
  const available = ref(false)
  const availabilityStatus = ref<'unchecked' | 'loading' | 'ready' | 'disabled' | 'error'>(checkOnGesture ? 'unchecked' : 'loading')
  let availabilityRevision = 0, mounted = true
  const state = ref<VoiceInputState>('idle')
  const keyboardHeld = ref(false)
  const holdHint = window.matchMedia?.('(pointer: fine)').matches
    ? '按住空格说话' : '按住输入框说话'
  let stream: MediaStream | undefined
  let recorder: MediaRecorder | undefined
  let chunks: Blob[] = []
  let holdTimer: number | undefined
  let maxTimer: number | undefined
  let pointerId: number | undefined
  let nextOperationId = 0
  let operation: VoiceOperation | undefined

  async function refreshAvailability(signal?: AbortSignal) {
    const revision = ++availabilityRevision
    const previousStatus = availabilityStatus.value
    availabilityStatus.value = 'loading'
    try {
      const response: any = await request.get('/student/voice-input/availability',
        checkOnGesture ? { signal, timeout: AVAILABILITY_TIMEOUT_MS } : undefined)
      if (!mounted || revision !== availabilityRevision || signal?.aborted) return false
      const value = response?.data || response
      available.value = value?.enabled === true
      availabilityStatus.value = available.value ? 'ready' : value?.reason === 'temporarily_unavailable' ? 'error' : 'disabled'
    } catch {
      if (!mounted || revision !== availabilityRevision || signal?.aborted) return false
      available.value = false
      availabilityStatus.value = 'error'
    } finally {
      if (mounted && revision === availabilityRevision && signal?.aborted) availabilityStatus.value = previousStatus
    }
    return available.value
  }

  function canBeginGesture() {
    return checkOnGesture ? availabilityStatus.value === 'unchecked' || availabilityStatus.value === 'ready' : available.value
  }

  function begin(event: PointerEvent) {
    if (!canBeginGesture() || state.value !== 'idle' || operation || keyboardHeld.value) return
    pointerId = event.pointerId
    ;(event.currentTarget as HTMLElement | null)?.setPointerCapture?.(event.pointerId)
    const current = startOperation(event.currentTarget as HTMLTextAreaElement | null)
    holdTimer = window.setTimeout(() => { void startRecording(current) }, LONG_PRESS_MS)
  }

  function keydown(event: KeyboardEvent, canStart = true): boolean {
    if (event.code !== 'Space' || event.key !== ' ' || event.isComposing || event.keyCode === 229
      || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) {
      cancelKeyboard()
      return false
    }
    if (keyboardHeld.value) { event.preventDefault(); return true }
    const target = event.currentTarget as HTMLTextAreaElement | null
    if (!canStart || !canBeginGesture() || state.value !== 'idle' || operation || event.repeat || !target) return false
    const original = target.value
    const start = target.selectionStart, end = target.selectionEnd
    const withSpace = original.slice(0, start) + ' ' + original.slice(end)
    keyboardHeld.value = true
    // Let the first keydown insert its native space, preserving typing and undo.
    // Only undo that exact insertion if the user keeps holding without editing.
    holdTimer = window.setTimeout(() => {
      holdTimer = undefined
      if (!keyboardHeld.value || target.value !== withSpace
        || target.selectionStart !== start + 1 || target.selectionEnd !== start + 1) {
        cancelKeyboard()
        return
      }
      target.value = original
      target.setSelectionRange(start, end)
      target.dispatchEvent(new Event('input', { bubbles: true }))
      void startRecording(startOperation(target))
    }, SPACE_HOLD_MS)
    return true
  }

  function keyup(event: KeyboardEvent) {
    if (event.code !== 'Space' || !keyboardHeld.value) return
    event.preventDefault()
    keyboardHeld.value = false
    finish()
  }

  function cancelKeyboard() { if (keyboardHeld.value) cancel() }

  function finish(event?: PointerEvent) {
    if (event && keyboardHeld.value) return
    if (event && pointerId !== undefined && event.pointerId !== pointerId) return
    releasePointer(event)
    if (holdTimer !== undefined) {
      window.clearTimeout(holdTimer)
      holdTimer = undefined
      invalidate('idle')
      return
    }
    if (state.value === 'preparing') {
      invalidate('idle')
      return
    }
    if (state.value === 'recording' && operation && recorder?.state === 'recording') {
      keyboardHeld.value = false
      recorder.stop()
    }
  }

  function cancel(event?: PointerEvent) {
    if (event && keyboardHeld.value) return
    if (event && pointerId !== undefined && event.pointerId !== pointerId) return
    releasePointer(event)
    invalidate('idle')
  }

  function startOperation(target?: HTMLTextAreaElement | null): VoiceOperation {
    const draft = options.draft?.() ?? ''
    const current = {
      draft,
      insertAt: Math.min(target?.selectionStart ?? draft.length, draft.length),
      id: ++nextOperationId,
      contextId: null,
      targetKey: null,
      draftRevision: options.draftRevision?.(),
      controller: new AbortController(),
    }
    operation = current
    return current
  }

  async function startRecording(current: VoiceOperation) {
    holdTimer = undefined
    if (!isCurrent(current)) return
    state.value = 'preparing'
    let stage = '准备对话'
    try {
      if (window.isSecureContext === false) {
        invalidate('idle')
        options.onError('请使用 HTTPS 安全链接打开页面后再录音。')
        return
      }
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
        invalidate('idle')
        options.onError('当前浏览器不支持网页录音，请在支持录音的浏览器中打开；也可用键盘语音输入。')
        return
      }
      const contextId = options.contextId() ?? await options.ensureContext?.()
      if (!isCurrent(current)) return
      if (options.surface === 'photo_session' ? typeof contextId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(contextId) : !Number.isSafeInteger(contextId) || (contextId as number) < 1) {
        if (isCurrent(current)) {
          invalidate('idle')
          options.onError('当前没有可用对话，请稍后重试。')
        }
        return
      }
      current.contextId = contextId as VoiceContext
      current.targetKey = targetKeyFor(current.contextId)
      if (checkOnGesture) {
        const enabled = await refreshAvailability(current.controller.signal)
        if (!isCurrent(current)) return
        if (!enabled) {
          invalidate('idle')
          return
        }
      }
      stage = '申请麦克风'
      const candidate = await acquireMicrophone(() => isCurrent(current))
      if (!candidate) return
      if (!isCurrent(current)) {
        stopTracks(candidate)
        return
      }
      stream = candidate
      stage = '创建录音器'
      const mimeType = preferredMimeType()
      recorder = new MediaRecorder(candidate, mimeType ? { mimeType } : undefined)
      chunks = []
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data) }
      recorder.onstop = () => { void submitRecording(current, mimeType || recorder?.mimeType || 'audio/webm') }
      stage = '启动录音器'
      recorder.start()
      state.value = 'recording'
      maxTimer = window.setTimeout(() => finish(), 60_000)
    } catch (error: any) {
      if (!isCurrent(current)) return
      invalidate('idle')
      options.onError(recordingStartError(error?.name, stage))
    }
  }

  async function submitRecording(current: VoiceOperation, mimeType: string) {
    if (!isCurrent(current)) return
    const audio = new Blob(chunks, { type: mimeType })
    releaseMedia()
    pointerId = undefined
    keyboardHeld.value = false
    if (!current.contextId || audio.size === 0) {
      if (isCurrent(current)) {
        invalidate('idle')
        if (audio.size === 0) options.onError('录音时间太短，请按住后再说。')
      }
      return
    }
    state.value = 'transcribing'
    const timeout = window.setTimeout(() => {
      if (!owns(current)) return
      current.controller.abort()
      invalidate('idle')
      options.onError('语音识别超时，请重试。')
    }, TRANSCRIPTION_TIMEOUT_MS)
    try {
      const form = new FormData()
      form.set('surface', options.surface)
      form.set('contextId', String(current.contextId))
      form.set('audio', audio, fileNameFor(mimeType))
      const response: any = await request.post('/student/voice-input/transcriptions', form, {
        // Override the shared JSON default; the browser must supply the multipart boundary.
        headers: { 'Content-Type': undefined },
        signal: current.controller.signal,
        timeout: TRANSCRIPTION_TIMEOUT_MS,
      })
      if (!isCurrent(current)) return
      const payload = response?.data || response
      const text = typeof payload?.text === 'string' ? payload.text.trim() : ''
      if (!text) throw new Error('没有识别到可用文字，请重试。')
      if ((current.draftRevision !== undefined && options.draftRevision?.() !== current.draftRevision)
        || (options.draft && options.draft() !== current.draft)) {
        options.onError('草稿已更新，未用语音结果覆盖当前内容。')
        return
      }
      const merged = current.draft.slice(0, current.insertAt) + text + current.draft.slice(current.insertAt)
      options.onTranscript(merged, current.insertAt + text.length)
    } catch (error: any) {
      if (!owns(current) || error?.name === 'CanceledError' || error?.name === 'AbortError') return
      options.onError(error?.response?.data?.message || error?.message || '语音识别暂时不可用，请重试。')
    } finally {
      window.clearTimeout(timeout)
      if (owns(current)) invalidate('idle')
    }
  }

  function invalidate(nextState: VoiceInputState) {
    const current = operation
    operation = undefined
    current?.controller.abort()
    if (holdTimer !== undefined) window.clearTimeout(holdTimer)
    holdTimer = undefined
    releaseMedia()
    pointerId = undefined
    keyboardHeld.value = false
    state.value = nextState
  }

  function owns(current: VoiceOperation) { return operation?.id === current.id }

  function isCurrent(current: VoiceOperation) {
    return owns(current)
      && !current.controller.signal.aborted
      && (!current.targetKey || targetKeyFor(current.contextId!) === current.targetKey)
  }

  function targetKeyFor(contextId: VoiceContext) {
    return options.targetKey?.(contextId) || `${options.surface}:${contextId}`
  }

  function releasePointer(event?: PointerEvent) {
    const target = event?.currentTarget as HTMLElement | null | undefined
    if (event && pointerId === event.pointerId) target?.releasePointerCapture?.(event.pointerId)
    pointerId = undefined
  }

  function releaseMedia() {
    if (maxTimer !== undefined) window.clearTimeout(maxTimer)
    maxTimer = undefined
    stopTracks(stream)
    stream = undefined
    recorder = undefined
    chunks = []
  }

  watch(() => {
    const contextId = options.contextId()
    return contextId ? targetKeyFor(contextId) : null
  }, key => {
    if (operation?.targetKey && key !== operation.targetKey) cancel()
  })

  const cancelWhenHidden = () => { if (document.visibilityState === 'hidden') cancel() }
  const cancelOnPageHide = () => cancel()
  onMounted(() => {
    if (!checkOnGesture) void refreshAvailability()
    document.addEventListener('visibilitychange', cancelWhenHidden)
    window.addEventListener('pagehide', cancelOnPageHide)
    window.addEventListener('blur', cancelKeyboard)
  })
  onUnmounted(() => {
    mounted = false
    availabilityRevision++
    document.removeEventListener('visibilitychange', cancelWhenHidden)
    window.removeEventListener('pagehide', cancelOnPageHide)
    window.removeEventListener('blur', cancelKeyboard)
    cancel()
  })
  return { available, availabilityStatus, state, keyboardHeld, holdHint, begin, finish, cancel, keydown, keyup, cancelKeyboard, refreshAvailability }
}

async function acquireMicrophone(isActive: () => boolean): Promise<MediaStream | undefined> {
  while (pendingMicrophoneRequest) {
    // The owner releases obsolete tracks before waking the next waiter.
    try { await pendingMicrophoneRequest } catch { /* The owner reports its own error. */ }
    if (!isActive()) return
  }
  if (!isActive()) return
  const request = navigator.mediaDevices.getUserMedia({ audio: true })
  pendingMicrophoneRequest = request
  try {
    const candidate = await request
    if (!isActive()) {
      stopTracks(candidate)
      return
    }
    return candidate
  } finally {
    if (pendingMicrophoneRequest === request) pendingMicrophoneRequest = undefined
  }
}

function recordingStartError(name: string | undefined, stage: string) {
  // Keep raw exception messages (which may contain identifiers) out of the UI.
  const code = ['NotAllowedError', 'PermissionDeniedError', 'SecurityError', 'NotFoundError',
    'DevicesNotFoundError', 'NotReadableError', 'TrackStartError', 'NotSupportedError',
    'AbortError', 'InvalidStateError', 'OverconstrainedError', 'TypeError'].includes(name || '')
    ? name : 'UnknownError'
  const message = stage === '准备对话' ? '对话准备失败，请稍后重试。' : microphoneErrorMessage(name)
  return `${message}（${stage} / ${code}）`
}

function microphoneErrorMessage(name: string | undefined) {
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    return '麦克风访问被阻止，请在系统设置中允许浏览器使用麦克风，并在网站权限中允许录音后重试。'
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return '未检测到麦克风，请连接或启用麦克风后重试。'
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return '浏览器未能启动录音，原因尚未确定；请保留下面的步骤和错误码用于排查。'
  }
  if (name === 'NotSupportedError') {
    return '当前浏览器不支持这种录音格式，请更新浏览器后重试；也可用键盘语音输入。'
  }
  return '录音未能启动，请重新打开页面后重试；也可用键盘语音输入。'
}

function stopTracks(candidate: MediaStream | undefined) {
  candidate?.getTracks().forEach(track => track.stop())
}

function preferredMimeType() {
  return ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4']
    .find(value => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(value))
}

function fileNameFor(contentType: string) {
  if (contentType.startsWith('audio/ogg')) return 'voice.ogg'
  if (contentType.startsWith('audio/mp4')) return 'voice.mp4'
  return 'voice.webm'
}
