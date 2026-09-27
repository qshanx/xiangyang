import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import ts from 'typescript'

const flush = async () => { for (let index = 0; index < 8; index++) await Promise.resolve() }
const deferred = () => { let resolve, reject; const promise = new Promise((done, fail) => { resolve = done; reject = fail }); return { promise, resolve, reject } }

function createVoiceInput({ contextId = () => 31, ensureContext, draftRevision = () => 0 } = {}) {
  let nextTimer = 0
  const timers = new Map()
  const tracks = []
  const recorders = []
  const requests = []
  const callbacks = []
  const watches = []
  const documentListeners = new Map()
  const document = {
    visibilityState: 'visible',
    addEventListener: (name, callback) => documentListeners.set(name, callback),
    removeEventListener: name => documentListeners.delete(name),
  }
  const source = readFileSync(new URL('../src/composables/useVoiceInput.ts', import.meta.url), 'utf8')
    .replace(/import[^\n]+\n/g, '')
    .replace('export function useVoiceInput', 'function useVoiceInput')
  const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
  const ref = value => ({ value })
  const window = {
    setTimeout: callback => { const id = ++nextTimer; timers.set(id, callback); return id },
    clearTimeout: id => timers.delete(id),
  }
  const navigator = { mediaDevices: { getUserMedia: () => {
    const request = deferred()
    const track = { stopped: false, stop() { this.stopped = true } }
    const stream = { getTracks: () => [track] }
    request.stream = stream
    tracks.push({ track, request })
    return request.promise
  } } }
  class MediaRecorder {
    static isTypeSupported() { return true }
    constructor(stream) { this.stream = stream; this.state = 'inactive'; recorders.push(this) }
    start() { this.state = 'recording' }
    stop() {
      if (this.state !== 'recording') return
      this.state = 'inactive'
      this.ondataavailable?.({ data: new Blob(['voice']) })
      this.onstop?.()
    }
  }
  const request = {
    get: async () => ({ enabled: true }),
    post: (_url, _body, options) => {
      const pending = deferred()
      requests.push({ ...pending, options })
      return pending.promise
    },
  }
  window.addEventListener = () => {}
  window.removeEventListener = () => {}
  const factory = new Function('onMounted', 'onUnmounted', 'ref', 'watch', 'request', 'window', 'navigator', 'MediaRecorder', 'FormData', 'Blob', 'document', `${js}; return useVoiceInput`)
  const useVoiceInput = factory(callback => callbacks.push(callback), callback => callbacks.push(callback), ref, (source, callback) => watches.push({ source, callback }), request, window, navigator, MediaRecorder, FormData, Blob, document)
  const transcripts = [], errors = []
  const voice = useVoiceInput({ surface: 'ai_coach', contextId, ensureContext, draftRevision, onTranscript: text => transcripts.push(text), onError: error => errors.push(error) })
  const event = pointerId => ({ pointerId, currentTarget: { setPointerCapture() {}, releasePointerCapture() {} } })
  const runNextTimer = () => { const [id, callback] = timers.entries().next().value; timers.delete(id); callback() }
  return { voice, event, runNextTimer, tracks, recorders, requests, transcripts, errors, callbacks, watches, document, documentListeners }
}

test('cancelled or switched voice input ignores late transcription results', async () => {
  const fixture = createVoiceInput()
  fixture.voice.available.value = true
  fixture.voice.begin(fixture.event(1)); fixture.runNextTimer(); await flush()
  fixture.tracks[0].request.resolve(fixture.tracks[0].request.stream); await flush()
  fixture.voice.finish(fixture.event(1)); await flush()
  assert.equal(fixture.requests.length, 1)
  fixture.voice.cancel()
  assert.equal(fixture.requests[0].options.signal.aborted, true)
  fixture.requests[0].resolve({ text: '过期转写' }); await flush()
  assert.deepEqual(fixture.transcripts, [])
  assert.equal(fixture.voice.state.value, 'idle')
})

test('late microphone permission releases its own stream and cannot start a newer operation', async () => {
  const fixture = createVoiceInput()
  fixture.voice.available.value = true
  fixture.voice.begin(fixture.event(1)); fixture.runNextTimer(); await flush()
  fixture.voice.finish(fixture.event(1))
  fixture.voice.begin(fixture.event(2)); fixture.runNextTimer(); await flush()
  fixture.tracks[0].request.resolve(fixture.tracks[0].request.stream); await flush()
  assert.equal(fixture.tracks[0].track.stopped, true)
  assert.equal(fixture.recorders.length, 0)
  fixture.tracks[1].request.resolve(fixture.tracks[1].request.stream); await flush()
  assert.equal(fixture.recorders.length, 1)
  fixture.voice.cancel()
  assert.equal(fixture.tracks[1].track.stopped, true)
})

test('a new coach conversation is created only after the long press threshold', async () => {
  let creates = 0
  const fixture = createVoiceInput({ contextId: () => null, ensureContext: async () => { creates++; return 44 } })
  fixture.voice.available.value = true
  fixture.voice.begin(fixture.event(1))
  assert.equal(creates, 0)
  fixture.runNextTimer(); await flush()
  assert.equal(creates, 1)
  fixture.voice.cancel()
})

test('a late transcript cannot overwrite a programmatically updated draft', async () => {
  let revision = 0
  const fixture = createVoiceInput({ draftRevision: () => revision })
  fixture.voice.available.value = true
  fixture.voice.begin(fixture.event(1)); fixture.runNextTimer(); await flush()
  fixture.tracks[0].request.resolve(fixture.tracks[0].request.stream); await flush()
  fixture.voice.finish(fixture.event(1)); await flush()
  revision++
  fixture.requests[0].resolve({ text: '过期结果' }); await flush()
  assert.deepEqual(fixture.transcripts, [])
  assert.match(fixture.errors[0], /草稿已更新/)
})

test('hiding the page cancels an active microphone operation', async () => {
  const fixture = createVoiceInput()
  fixture.callbacks[0]()
  fixture.voice.available.value = true
  fixture.voice.begin(fixture.event(1)); fixture.runNextTimer(); await flush()
  fixture.tracks[0].request.resolve(fixture.tracks[0].request.stream); await flush()
  fixture.document.visibilityState = 'hidden'
  fixture.documentListeners.get('visibilitychange')()
  assert.equal(fixture.tracks[0].track.stopped, true)
  assert.equal(fixture.voice.state.value, 'idle')
})

test('switching the conversation target cancels the active microphone operation', async () => {
  let contextId = 31
  const fixture = createVoiceInput({ contextId: () => contextId })
  fixture.voice.available.value = true
  fixture.voice.begin(fixture.event(1)); fixture.runNextTimer(); await flush()
  fixture.tracks[0].request.resolve(fixture.tracks[0].request.stream); await flush()
  contextId = 99
  fixture.watches[0].callback(fixture.watches[0].source())
  assert.equal(fixture.tracks[0].track.stopped, true)
  assert.equal(fixture.voice.state.value, 'idle')
})

test('transcription timeout restores text input and ignores the late result', async () => {
  const fixture = createVoiceInput()
  fixture.voice.available.value = true
  fixture.voice.begin(fixture.event(1)); fixture.runNextTimer(); await flush()
  fixture.tracks[0].request.resolve(fixture.tracks[0].request.stream); await flush()
  fixture.voice.finish(fixture.event(1)); await flush()
  fixture.runNextTimer()
  assert.equal(fixture.voice.state.value, 'idle')
  assert.deepEqual(fixture.errors, ['语音识别超时，请重试。'])
  fixture.requests[0].resolve({ data: { text: '迟到的结果' } }); await flush()
  assert.deepEqual(fixture.transcripts, [])
  assert.deepEqual(fixture.errors, ['语音识别超时，请重试。'])
  fixture.voice.begin(fixture.event(2)); fixture.runNextTimer(); await flush()
  assert.equal(fixture.tracks.length, 2)
})
