import { onMounted, onUnmounted, ref, watch } from 'vue'
import request from '@/api/request'

type VoiceSurface = 'ai_coach' | 'wrong_question'
type VoiceInputState = 'idle' | 'preparing' | 'recording' | 'transcribing'

type VoiceInputOptions = {
  surface: VoiceSurface
  contextId: () => number | null
  /** Creates the authoritative conversation only after a confirmed long press. */
  ensureContext?: () => Promise<number | null>
  /** Includes stage when a page has more than one draft for the same object. */
  targetKey?: (contextId: number) => string
  draftRevision?: () => number
  onTranscript: (text: string) => void
  onError: (message: string) => void
}

type VoiceOperation = {
  id: number
  contextId: number | null
  targetKey: string | null
  draftRevision: number | undefined
  controller: AbortController
}

const LONG_PRESS_MS = 350
const TRANSCRIPTION_TIMEOUT_MS = 5_000

export function useVoiceInput(options: VoiceInputOptions) {
  const available = ref(false)
  const state = ref<VoiceInputState>('idle')
  let stream: MediaStream | undefined
  let recorder: MediaRecorder | undefined
  let chunks: Blob[] = []
  let holdTimer: number | undefined
  let maxTimer: number | undefined
  let pointerId: number | undefined
  let nextOperationId = 0
  let operation: VoiceOperation | undefined

  async function refreshAvailability() {
    try {
      const response: any = await request.get('/student/voice-input/availability')
      const value = response?.data || response
      available.value = value?.enabled === true
    } catch {
      available.value = false
    }
  }

  function begin(event: PointerEvent) {
    if (!available.value || state.value !== 'idle') return
    pointerId = event.pointerId
    ;(event.currentTarget as HTMLElement | null)?.setPointerCapture?.(event.pointerId)
    const current = startOperation()
    holdTimer = window.setTimeout(() => { void startRecording(current) }, LONG_PRESS_MS)
  }

  function finish(event?: PointerEvent) {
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
    if (state.value === 'recording' && operation) recorder?.stop()
  }

  function cancel(event?: PointerEvent) {
    if (event && pointerId !== undefined && event.pointerId !== pointerId) return
    releasePointer(event)
    invalidate('idle')
  }

  function startOperation(): VoiceOperation {
    const current = {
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
    try {
      const contextId = options.contextId() ?? await options.ensureContext?.()
      if (!Number.isSafeInteger(contextId) || (contextId as number) < 1) {
        if (isCurrent(current)) {
          invalidate('idle')
          options.onError('当前没有可用对话，请稍后重试。')
        }
        return
      }
      current.contextId = contextId as number
      current.targetKey = targetKeyFor(current.contextId)
      const candidate = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (!isCurrent(current)) {
        stopTracks(candidate)
        return
      }
      stream = candidate
      const mimeType = preferredMimeType()
      recorder = new MediaRecorder(candidate, mimeType ? { mimeType } : undefined)
      chunks = []
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data) }
      recorder.onstop = () => { void submitRecording(current, mimeType || recorder?.mimeType || 'audio/webm') }
      recorder.start()
      state.value = 'recording'
      maxTimer = window.setTimeout(() => finish(), 60_000)
    } catch (error: any) {
      if (!isCurrent(current)) return
      invalidate('idle')
      if (error?.name !== 'AbortError') options.onError('无法使用麦克风，请检查浏览器授权后重试。')
    }
  }

  async function submitRecording(current: VoiceOperation, mimeType: string) {
    if (!isCurrent(current)) return
    const audio = new Blob(chunks, { type: mimeType })
    releaseMedia()
    pointerId = undefined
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
        signal: current.controller.signal,
        timeout: TRANSCRIPTION_TIMEOUT_MS,
      })
      if (!isCurrent(current)) return
      const payload = response?.data || response
      const text = typeof payload?.text === 'string' ? payload.text.trim() : ''
      if (!text) throw new Error('没有识别到可用文字，请重试。')
      if (current.draftRevision !== undefined && options.draftRevision?.() !== current.draftRevision) {
        options.onError('草稿已更新，未用语音结果覆盖当前内容。')
        return
      }
      options.onTranscript(text)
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
    state.value = nextState
  }

  function owns(current: VoiceOperation) { return operation?.id === current.id }

  function isCurrent(current: VoiceOperation) {
    return owns(current)
      && !current.controller.signal.aborted
      && (!current.targetKey || targetKeyFor(current.contextId!) === current.targetKey)
  }

  function targetKeyFor(contextId: number) {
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
    void refreshAvailability()
    document.addEventListener('visibilitychange', cancelWhenHidden)
    window.addEventListener('pagehide', cancelOnPageHide)
  })
  onUnmounted(() => {
    document.removeEventListener('visibilitychange', cancelWhenHidden)
    window.removeEventListener('pagehide', cancelOnPageHide)
    cancel()
  })
  return { available, state, begin, finish, cancel, refreshAvailability }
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
