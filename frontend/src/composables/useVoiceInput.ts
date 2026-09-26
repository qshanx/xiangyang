import { onMounted, onUnmounted, ref } from 'vue'
import request from '@/api/request'

type VoiceSurface = 'ai_coach' | 'wrong_question'

type VoiceInputOptions = {
  surface: VoiceSurface
  contextId: () => number | null
  onTranscript: (text: string) => void
  onError: (message: string) => void
}

const LONG_PRESS_MS = 350

export function useVoiceInput(options: VoiceInputOptions) {
  const available = ref(false)
  const state = ref<'idle' | 'recording' | 'transcribing'>('idle')
  let stream: MediaStream | undefined
  let recorder: MediaRecorder | undefined
  let chunks: Blob[] = []
  let holdTimer: number | undefined
  let maxTimer: number | undefined
  let pointerId: number | undefined
  let releasePending = false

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
    if (!available.value || state.value !== 'idle' || !options.contextId()) return
    pointerId = event.pointerId
    releasePending = false
    holdTimer = window.setTimeout(() => { void startRecording() }, LONG_PRESS_MS)
  }

  function finish(event?: PointerEvent) {
    if (event && pointerId !== undefined && event.pointerId !== pointerId) return
    releasePending = true
    if (holdTimer !== undefined) {
      window.clearTimeout(holdTimer)
      holdTimer = undefined
      pointerId = undefined
      return
    }
    if (state.value === 'recording') recorder?.stop()
  }

  function cancel() {
    releasePending = true
    if (holdTimer !== undefined) window.clearTimeout(holdTimer)
    holdTimer = undefined
    pointerId = undefined
    if (recorder?.state === 'recording') {
      recorder.ondataavailable = null
      recorder.onstop = null
    }
    recorder?.stop()
    cleanup()
    state.value = 'idle'
  }

  async function startRecording() {
    holdTimer = undefined
    if (releasePending) return
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (releasePending) { cleanup(); return }
      const mimeType = preferredMimeType()
      recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
      chunks = []
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data) }
      recorder.onstop = () => { void submitRecording(mimeType || recorder?.mimeType || 'audio/webm') }
      recorder.start()
      state.value = 'recording'
      maxTimer = window.setTimeout(() => finish(), 60_000)
    } catch {
      cleanup()
      state.value = 'idle'
      options.onError('无法使用麦克风，请检查浏览器授权后重试。')
    }
  }

  async function submitRecording(mimeType: string) {
    const contextId = options.contextId()
    const audio = new Blob(chunks, { type: mimeType })
    cleanup()
    pointerId = undefined
    if (!contextId || audio.size === 0) {
      state.value = 'idle'
      if (audio.size === 0) options.onError('录音时间太短，请按住后再说。')
      return
    }
    state.value = 'transcribing'
    try {
      const form = new FormData()
      form.set('surface', options.surface)
      form.set('contextId', String(contextId))
      form.set('audio', audio, fileNameFor(mimeType))
      const response: any = await request.post('/student/voice-input/transcriptions', form)
      const payload = response?.data || response
      const text = typeof payload?.text === 'string' ? payload.text.trim() : ''
      if (!text) throw new Error('没有识别到可用文字，请重试。')
      options.onTranscript(text)
    } catch (error: any) {
      options.onError(error?.response?.data?.message || error?.message || '语音识别暂时不可用，请重试。')
    } finally {
      state.value = 'idle'
    }
  }

  function cleanup() {
    if (maxTimer !== undefined) window.clearTimeout(maxTimer)
    maxTimer = undefined
    stream?.getTracks().forEach(track => track.stop())
    stream = undefined
    recorder = undefined
    chunks = []
  }

  onMounted(() => { void refreshAvailability() })
  onUnmounted(cancel)
  return { available, state, begin, finish, cancel, refreshAvailability }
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
