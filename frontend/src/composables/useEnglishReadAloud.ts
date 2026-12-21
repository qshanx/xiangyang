import { reactive, ref, computed, watch, onUnmounted, type FunctionDirective } from 'vue'
import { ElMessage } from 'element-plus'
import request from '@/api/request'
import '@/styles/english-read-aloud.css'

// The service reads only prose before a practice card and skips paragraphs
// containing math. Leave markup that may be rewritten on the server alone.
function mayHaveEnglishProse(content: string) {
  const prose = content.split('[AI_COACH_QUESTION]', 1)[0] || ''
  if (!/[A-Za-z]/.test(prose)) return false
  if (prose.includes('[') || prose.includes('`') || prose.includes('\\n')) return true
  return prose.split('\n').some(line => /[A-Za-z]/.test(line) && !/\$[^$]+\$/.test(line))
}

/** One player and failure contract for chat and wrongbook; callers supply saved source references only. */
export function useEnglishReadAloud(options: {
  scope: () => string | null
  sourceType: 'assistant_message' | 'wrong_question'
  sourceRef: (messageId: string) => string
  blockPath: (messageId: string) => string
  messages: () => Record<string, unknown>[]
  reload: () => Promise<unknown>
  context?: () => unknown
  stableDesktop?: () => boolean
}) {
  type ReadAloudDirectiveValue = {
    message: Record<string, unknown>
    blocks: ReadAloudBlock[]
    failed: boolean
    enabled: boolean
  }

  type ReadAloudBlock = {
    id: string
    displayText: string
    text: string
  }

  let activeReadAloudSource: ReadAloudPlayback | undefined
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
  const serverVersions = new Map<string, string>()
  const contentIdentities = new Map<string, { content: string; version: string }>()
  let nextContentVersion = 0
  const readAloudBlocks = reactive(new Map<string, ReadAloudBlock[]>())
  const readAloudBlockFailures = reactive(new Set<string>())
  const readAloudBlockLoads = new Map<string, Promise<void>>()
  const desktopWrongBook = () => options.sourceType === 'wrong_question' && options.stableDesktop?.()
  const maxHistoryReads = 4
  let queuedHistory: Record<string, unknown>[] = []
  let historyController: AbortController | undefined
  const READ_ALOUD_REQUEST_TIMEOUT_MS = 30_000
  const readAloudExpanded = ref(false)
  // Match the wide coaching layout and exclude ordinary chat's short landscape layout.
  const desktopViewport = window.matchMedia('(min-width: 901px), (min-width: 900px) and (min-height: 501px)')
  const readAloudRate = ref<1 | 0.8 | undefined>(desktopViewport.matches ? 1 : undefined)

  function setReadAloudRate(rate: 1 | 0.8 | undefined) {
    readAloudRate.value = rate
    if (activeReadAudio) activeReadAudio.playbackRate = rate ?? 1
  }

  function syncReadAloudViewport() {
    setReadAloudRate(desktopViewport.matches ? 1 : undefined)
  }

  function toggleReadAloudSlow() {
    if (readAloudRate.value !== undefined) setReadAloudRate(readAloudRate.value === 1 ? 0.8 : 1)
  }

  desktopViewport.addEventListener('change', syncReadAloudViewport)

  // A display heuristic, not a grammar check. Never join words across Chinese
  // explanations or slash-separated lists to manufacture a sentence.
  function isReadAloudSentence(block: Pick<ReadAloudBlock, 'displayText'>) {
    return /\b[A-Za-z][A-Za-z'’\-]*(?:\s+[A-Za-z0-9][A-Za-z0-9'’\-]*){2,}[.!?](?=\s|$|[^A-Za-z0-9])/.test(block.displayText)
  }

  // The composer can update without changing the answer. Only retain controls
  // while the rendered HTML, saved source and the visible block set all match.
  // Playback and preparation update their button states independently.
  const decorated = new WeakMap<HTMLElement, { key: string; content: unknown }>()
  const vReadAloud: FunctionDirective<HTMLElement, ReadAloudDirectiveValue> = (element, { value, oldValue }, node, previous) => {
    if (!options.stableDesktop?.() || value.failed || !value.enabled || !value.blocks.length) {
      decorated.delete(element)
      return decorateReadAloudParagraphs(element, value)
    }
    const old = decorated.get(element)
    const key = readAloudBlockCacheKey(String(value.message.id), readAloudContentVersion(value.message) || '')
    if (old?.key === key && old.content === value.message.content && oldValue
      && typeof node.props?.innerHTML === 'string' && previous?.props?.innerHTML === node.props.innerHTML
      && oldValue.blocks.length === value.blocks.length && oldValue.blocks.every((block, i) => block === value.blocks[i])) return
    decorateReadAloudParagraphs(element, value)
    decorated.set(element, { key, content: value.message.content })
  }

  function decorateReadAloudParagraphs(element: HTMLElement, value: ReadAloudDirectiveValue) {
    element.querySelectorAll('.inline-read-aloud, .inline-read-aloud-retry').forEach(button => button.remove())
    const messageId = String(value.message?.id ?? '')
    const contentVersion = readAloudContentVersion(value.message)
    if (!value.enabled || !messageId || !contentVersion) return
    const sessionId = options.scope()
    const sourceRef = options.sourceRef(messageId)
    const visibleContent = value.message.content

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
      button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/></svg><span class="inline-read-aloud-spinner" aria-hidden="true"></span><span class="inline-read-aloud-label" role="status" aria-live="polite"></span>'
      syncReadAloudButton(button, key)
      button.addEventListener('click', () => void playReadAloud({
        key, sessionId, messageId, blockRef: block.id, sourceRef, visibleContent, visibleVersion: contentVersion,
        contentVersion: serverVersions.get(readAloudBlockCacheKey(messageId, contentVersion)) || contentVersion,
      }))
      paragraph.append(button)
    }
    if (value.failed) {
      for (const paragraph of rendered) {
        if (!isReadAloudSentence({ displayText: paragraph.textContent || '' }) || paragraph.querySelector('.inline-read-aloud-retry')) continue
        const retry = document.createElement('button')
        retry.type = 'button'
        retry.className = 'inline-read-aloud-retry'
        retry.title = '英文朗读加载失败，点击重试'
        retry.setAttribute('aria-label', retry.title)
        retry.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/></svg>'
        retry.addEventListener('click', () => void loadReadAloudBlocks(value.message as Record<string, unknown>, options.scope(), true))
        paragraph.append(retry)
      }
    }
  }

  function allReadAloudBlocksFor(message: Record<string, unknown>) {
    const messageId = String(message.id ?? '')
    const contentVersion = readAloudContentVersion(message)
    if (!messageId || !contentVersion) return []
    return readAloudBlocks.get(readAloudBlockCacheKey(messageId, contentVersion)) || []
  }

  function readAloudBlocksFor(message: Record<string, unknown>) {
    const blocks = allReadAloudBlocksFor(message)
    return readAloudExpanded.value ? blocks : blocks.filter(isReadAloudSentence)
  }

  const hasReadAloudContent = computed(() => options.messages().some(message =>
    message.role === 'assistant' && !message.streaming && allReadAloudBlocksFor(message).length > 0,
  ))

  function toggleReadAloudExtras() {
    if (readAloudExpanded.value) stopReadAloud()
    readAloudExpanded.value = !readAloudExpanded.value
  }

  function readAloudBlocksFailedFor(message: Record<string, unknown>) {
    const messageId = String(message.id ?? '')
    const contentVersion = readAloudContentVersion(message)
    return Boolean(messageId) && Boolean(contentVersion) && readAloudBlockFailures.has(readAloudBlockCacheKey(messageId, contentVersion!))
  }

  function normalizeReadAloudText(value: string) {
    return value.replace(/\s+/g, '').trim()
  }

  function readAloudContentVersion(message: Record<string, unknown>) {
    if (options.sourceType === 'wrong_question') {
      if (typeof message.content !== 'string' || !message.content) return undefined
      const identity = options.scope() + ':' + String(message.id)
      const cached = contentIdentities.get(identity)
      if (cached?.content === message.content) return cached.version
      const version = 'local:' + ++nextContentVersion
      contentIdentities.set(identity, { content: message.content, version })
      return version
    }
    const value = message.createdAt
    if (typeof value !== 'string' && !(value instanceof Date)) return undefined
    const parsed = new Date(value)
    return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString()
  }

  function readAloudBlockCacheKey(messageId: string, contentVersion: string) {
    return options.scope() + ':' + messageId + ':' + contentVersion
  }

  function readAloudKey(messageId: string, blockRef: string, contentVersion: string) {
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
    button.setAttribute('aria-busy', String(status === 'loading'))
    button.classList.toggle('is-requested-loading', status === 'loading')
    const label = button.querySelector<HTMLElement>('.inline-read-aloud-label')
    if (label) label.textContent = status === 'loading' ? '正在准备语音…' : status === 'error' ? '重试' : status === 'cooldown' ? '稍后重试' : status === 'blocked' ? '暂不可用' : status === 'idle' && preparingReadAloud.has(key) ? '准备中' : status === 'idle' && preparedReadAloud.has(key) ? '可播放' : ''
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
    activeReadAloudSource = undefined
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

  type ReadAloudInput = { key: string; sessionId: string | null; messageId: string; blockRef: string; contentVersion: string }
  type ReadAloudPlayback = ReadAloudInput & { sourceRef: string; visibleContent: unknown; visibleVersion: string }
  const preparedReadAloud = new Map<string, Blob>()
  const preparingReadAloud = new Map<string, Promise<Blob>>()
  let preparationEpoch = 0
  let preparationNavigation = 0
  let preparedMessage = ''
  const preparationControllers = new Set<AbortController>()

  async function fetchReadAloudBlob(input: ReadAloudInput, signal: AbortSignal): Promise<Blob> {
      const token = localStorage.getItem('xy-token')
      const baseUrl = import.meta.env.VITE_API_BASE_URL || '/api'
      const response = await fetch(baseUrl + input.sessionId + '/read-aloud', {
        method: 'POST',
        signal: signal,
        headers: {
          'Content-Type': 'application/json',
          'X-Request-ID': crypto.randomUUID(),
          ...(token ? { Authorization: 'Bearer ' + token } : {}),
        },
        body: JSON.stringify({
          sourceType: options.sourceType,
          sourceRef: options.sourceRef(input.messageId),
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

  async function prepareReadAloud(message: Record<string, unknown>, sessionId: string) {
    const latest = [...options.messages()].reverse().find(item => item.role === 'assistant')
    if (!readAloudMounted || options.scope() !== sessionId || latest?.streaming || String(latest?.id ?? '') !== String(message.id ?? '')) return
    const version = readAloudContentVersion(message)
    if (!version) return
    const identity = String(sessionId) + ':' + readAloudBlockCacheKey(String(message.id ?? ''), version)
    if (preparedMessage === identity) return
    preparedMessage = identity
    const epoch = ++preparationEpoch
    for (const block of allReadAloudBlocksFor(message).filter(isReadAloudSentence)) {
      if (!readAloudMounted || epoch !== preparationEpoch || options.scope() !== sessionId) break
      const key = readAloudKey(String(message.id ?? ''), block.id, version)
      if (preparedReadAloud.has(key)) continue
      const controller = new AbortController()
      preparationControllers.add(controller)
      const timer = window.setTimeout(() => controller.abort(), READ_ALOUD_REQUEST_TIMEOUT_MS)
      const pending = fetchReadAloudBlob({ key, sessionId, messageId: String(message.id ?? ''), blockRef: block.id, contentVersion: serverVersions.get(readAloudBlockCacheKey(String(message.id), version)) || version }, controller.signal)
      preparingReadAloud.set(key, pending)
      syncReadAloudButtons()
      try {
        const blob = await pending
        if (readAloudMounted && options.scope() === sessionId && !controller.signal.aborted) {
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
    readAloudExpanded.value = false
    preparationEpoch += 1
    preparationNavigation += 1
    preparedMessage = ''
    preparationControllers.forEach(controller => controller.abort())
    preparationControllers.clear()
    preparingReadAloud.clear()
    preparedReadAloud.clear()
    serverVersions.clear()
    contentIdentities.clear()
    queuedHistory = []
    historyController?.abort()
    historyController = undefined
    readAloudBlocks.clear()
    readAloudBlockLoads.clear()
  }

  function isCurrentReadAloudSource(input: ReadAloudPlayback, messages = options.messages()) {
    return options.scope() === input.sessionId && options.sourceRef(input.messageId) === input.sourceRef
      && messages.some(message => String(message.id ?? '') === input.messageId
        && message.role === 'assistant' && !message.streaming && message.content === input.visibleContent
        && !(typeof message.contentType === 'string' && message.contentType.startsWith('process_'))
        && readAloudContentVersion(message) === input.visibleVersion)
  }

  async function playReadAloud(input: ReadAloudPlayback) {
    if (!input.sessionId || !isCurrentReadAloudSource(input)) return
    if (readAloudState.key === input.key && activeReadAudio) {
      const audio = activeReadAudio
      if (audio.paused) await startReadAloudPlayback(audio, input.key, readAloudRequestId)
      else audio.pause()
      return
    }
    if (isReadAloudCoolingDown(input.key)) return
    if (readAloudState.key === input.key && ['loading', 'cooldown', 'blocked'].includes(readAloudState.status)) return
    stopReadAloud()
    activeReadAloudSource = input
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
      if (!readAloudMounted || requestId !== readAloudRequestId) return
      if (!isCurrentReadAloudSource(input)) { stopReadAloud(); return }
      activeReadUrl = URL.createObjectURL(blob)
      const audio = new Audio(activeReadUrl)
      audio.playbackRate = readAloudRate.value ?? 1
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
      if (!isCurrentReadAloudSource(input)) { stopReadAloud(); return }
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
        await options.reload()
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

  async function loadReadAloudBlocks(message: Record<string, unknown>, sessionId = options.scope(), force = false, staleRecovery = false) {
    const desktop = desktopWrongBook()
    if (desktop && typeof message.content === 'string' && !mayHaveEnglishProse(message.content)) return
    const messageId = String(message.id ?? '')
    const contentVersion = readAloudContentVersion(message)
    if (!sessionId || !messageId || !contentVersion) return
    const key = readAloudBlockCacheKey(messageId, contentVersion)
    if (force) {
      readAloudBlocks.delete(key)
      readAloudBlockFailures.delete(key)
    }
    if (readAloudBlocks.has(key) || readAloudBlockLoads.has(key)) return readAloudBlockLoads.get(key)
    const navigation = preparationNavigation
    if (desktop) historyController ??= new AbortController()
    const load = request.get(sessionId + options.blockPath(messageId), {
      signal: desktop ? historyController?.signal : undefined,
      params: options.sourceType === 'wrong_question' ? { sourceRef: options.sourceRef(messageId) } : { contentVersion },
    }).then((response: any) => {
      if (!readAloudMounted || options.scope() !== sessionId || navigation !== preparationNavigation) return
      if (typeof response.data?.contentVersion === 'string') serverVersions.set(key, response.data.contentVersion)
      const blocks = Array.isArray(response.data?.blocks) ? response.data.blocks : []
      readAloudBlockFailures.delete(key)
      readAloudBlocks.set(key, blocks.filter((block: unknown): block is ReadAloudBlock => {
        const value = block as ReadAloudBlock
        return typeof value?.id === 'string' && typeof value?.displayText === 'string' && typeof value?.text === 'string'
      }))
      if (response.data?.prepareAudio === true) void prepareReadAloud(message, sessionId)
    }).catch(async (error: any) => {
      if (!readAloudMounted || options.scope() !== sessionId || navigation !== preparationNavigation) return
      if (error?.response?.status === 409 && !staleRecovery) {
        readAloudBlocks.delete(key)
        readAloudBlockFailures.delete(key)
        readAloudBlockLoads.delete(key)
        ElMessage.warning('内容已更新，正在重新加载对话')
        await options.reload()
        const refreshed = options.messages().find(item => String(item.id) === messageId)
        if (refreshed) await loadReadAloudBlocks(refreshed as Record<string, unknown>, sessionId, true, true)
        return
      }
      readAloudBlockFailures.add(key)
    }).finally(() => {
      if (readAloudBlockLoads.get(key) === load) readAloudBlockLoads.delete(key)
      if (navigation === preparationNavigation) readHistory()
    })
    readAloudBlockLoads.set(key, load)
    return load
  }

  // Starting a load reserves a slot synchronously. Cached and non-English
  // messages skip the request, so they do not hold up the rest of the page.
  function readHistory() {
    while (queuedHistory.length && readAloudBlockLoads.size < maxHistoryReads) {
      void loadReadAloudBlocks(queuedHistory.pop()!)
    }
  }

  watch([() => options.scope(), () => options.context?.()], () => { stopReadAloud(); resetReadAloudPreparation() })
  watch(() => options.messages().map(message => [message.id, message.createdAt, message.content, message.role, message.streaming, message.contentType]), () => {
    const messages = options.messages()
    if (activeReadAloudSource && !isCurrentReadAloudSource(activeReadAloudSource, messages)) stopReadAloud()
    const replies = messages.filter(message => message.role === 'assistant' && !message.streaming)
    if (desktopWrongBook()) {
      // Replace stale work on refresh. Read the learning map and newest replies first.
      queuedHistory = replies
      if (replies[0]?.id === 'learning-map') queuedHistory.push(queuedHistory.shift()!)
      readHistory()
    } else {
      queuedHistory = []
      for (const message of replies) void loadReadAloudBlocks(message)
    }
  }, { deep: true, flush: 'post' })
  onUnmounted(() => {
    desktopViewport.removeEventListener('change', syncReadAloudViewport)
    readAloudMounted = false; stopReadAloud(); resetReadAloudPreparation(); disposeReadAloudCooldowns()
  })

  return { vReadAloud, readAloudBlocksFor, readAloudBlocksFailedFor, stopReadAloud, readAloudExpanded, hasReadAloudContent, toggleReadAloudExtras, readAloudRate, toggleReadAloudSlow }
}
