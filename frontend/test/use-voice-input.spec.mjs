import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import ts from 'typescript'
import axios from 'axios'
import { createServer } from 'node:http'

const flush = async () => { for (let index = 0; index < 8; index++) await Promise.resolve() }
const deferred = () => { let resolve, reject; const promise = new Promise((done, fail) => { resolve = done; reject = fail }); return { promise, resolve, reject } }

function createVoiceInput({ surface = 'ai_coach', contextId = () => 31, ensureContext, draft, draftRevision = () => 0, transport, mediaAvailable = true, recorderAvailable = true, secure = true, recorderFailure } = {}) {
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
    isSecureContext: secure,
    setTimeout: callback => { const id = ++nextTimer; timers.set(id, callback); return id },
    clearTimeout: id => timers.delete(id),
  }
  const navigator = { mediaDevices: { getUserMedia: () => {
    const request = deferred()
    const track = { stopped: false, stop() { this.stopped = true } }
    const stream = { getTracks: () => [track] }
    request.stream = stream
    tracks.push({ track, request, previousTracksStopped: tracks.every(item => item.track.stopped) })
    return request.promise
  } } }
  class MediaRecorder {
    static isTypeSupported() { return true }
    constructor(stream) { if (recorderFailure === 'create') throw Object.assign(new Error('device failed'), { name: 'NotReadableError' }); this.stream = stream; this.state = 'inactive'; recorders.push(this) }
    start() { if (recorderFailure === 'start') throw Object.assign(new Error('device failed'), { name: 'NotReadableError' }); this.state = 'recording' }
    stop() {
      if (this.state !== 'recording') return
      this.state = 'inactive'
      this.ondataavailable?.({ data: new Blob(['voice']) })
      this.onstop?.()
    }
  }
  if (!mediaAvailable) navigator.mediaDevices = undefined
  const request = transport || {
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
  const useVoiceInput = factory(callback => callbacks.push(callback), callback => callbacks.push(callback), ref, (source, callback) => watches.push({ source, callback }), request, window, navigator, recorderAvailable ? MediaRecorder : undefined, FormData, Blob, document)
  const transcripts = [], errors = []
  const createAnotherVoice = () => useVoiceInput({ surface, contextId, ensureContext, draft, draftRevision, onTranscript: text => transcripts.push(text), onError: error => errors.push(error) })
  const voice = createAnotherVoice()
  const event = pointerId => ({ pointerId, currentTarget: { setPointerCapture() {}, releasePointerCapture() {} } })
  const runNextTimer = () => { const [id, callback] = timers.entries().next().value; timers.delete(id); callback() }
  return { voice, createAnotherVoice, event, runNextTimer, tracks, recorders, requests, transcripts, errors, callbacks, watches, document, documentListeners }
}

test('recording reaches HTTP server as an audio file with the real request defaults', { timeout: 5000 }, async t => {
  const received = deferred()
  const server = createServer(async (req, res) => {
    try {
      const chunks = []
      for await (const chunk of req) chunks.push(chunk)
      const body = new Request('http://localhost/upload', { method: 'POST', headers: req.headers, body: Buffer.concat(chunks) })
      const form = await body.formData()
      assert.equal(form.get('surface'), 'ai_coach')
      assert.equal(form.get('contextId'), '31')
      assert.equal(await form.get('audio').text(), 'voice')
      received.resolve()
      res.writeHead(200, { 'Content-Type': 'application/json' }); res.end('{"text":"测试录音"}')
    } catch (error) {
      received.resolve(error)
      res.writeHead(400); res.end('没有收到录音，请重试')
    }
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => { server.closeAllConnections(); server.close() })
  const source = readFileSync(new URL('../src/api/request.ts', import.meta.url), 'utf8')
    .replace(/^import[^\n]+\n/gm, '')
    .replaceAll('import.meta.env.VITE_API_BASE_URL', "''")
    .replace('export default request', 'return request')
    .replace(/export (async )?function/g, '$1function')
  const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
  const request = new Function('axios', 'captureSessionEpoch', 'invalidateSessionEpoch', 'isSessionRequestAllowed', 'localStorage', 'window', js)(axios, () => 0, () => {}, () => true, { getItem: () => null }, {})
  request.defaults.baseURL = `http://127.0.0.1:${server.address().port}`
  request.defaults.proxy = false
  const fixture = createVoiceInput({ transport: request })
  try {
    fixture.voice.available.value = true
    fixture.voice.begin(fixture.event(1)); fixture.runNextTimer(); await flush()
    fixture.tracks[0].request.resolve(fixture.tracks[0].request.stream); await flush()
    fixture.voice.finish(fixture.event(1))
    assert.equal(await received.promise, undefined, '服务端必须收到可解析的 multipart 录音文件')
  } finally {
    fixture.voice.cancel()
    await new Promise(resolve => server.close(resolve))
  }
})

for (const scenario of [
  { name: 'missing microphone API', options: { mediaAvailable: false }, message: /浏览器.*不支持/ },
  { name: 'missing recorder API', options: { recorderAvailable: false }, message: /浏览器.*不支持/ },
  { name: 'insecure page', options: { secure: false }, message: /HTTPS/ },
]) {
  test(`voice capability feedback: ${scenario.name}`, async () => {
    const fixture = createVoiceInput(scenario.options)
    fixture.voice.available.value = true
    fixture.voice.begin(fixture.event(1)); fixture.runNextTimer(); await flush()
    assert.equal(fixture.tracks.length, 0, 'unsupported recording must not acquire microphone')
    assert.match(fixture.errors[0], scenario.message)
    assert.equal(fixture.voice.state.value, 'idle')
  })
}

for (const [name, message] of [['NotAllowedError', /系统设置.*麦克风/], ['NotFoundError', /未检测到麦克风/], ['NotReadableError', /申请麦克风.*NotReadableError/]]) {
  test(`microphone error explains recovery for ${name}`, async () => {
    const fixture = createVoiceInput()
    fixture.voice.available.value = true
    fixture.voice.begin(fixture.event(1)); fixture.runNextTimer(); await flush()
    fixture.tracks[0].request.reject(Object.assign(new Error('device failure'), { name })); await flush()
    assert.match(fixture.errors[0], message)
    assert.equal(fixture.voice.state.value, 'idle')
  })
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
  assert.equal(fixture.tracks.length, 1, 'do not overlap an unfinished microphone request')
  fixture.tracks[0].request.resolve(fixture.tracks[0].request.stream); await flush()
  assert.equal(fixture.tracks[0].track.stopped, true)
  assert.equal(fixture.tracks.length, 2, 'retry only after the obsolete stream is released')
  assert.equal(fixture.tracks[1].previousTracksStopped, true)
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

const spaceEvent = (overrides = {}) => ({ key: ' ', code: 'Space', currentTarget: textTarget(''), defaultPrevented: false, preventDefault() { this.defaultPrevented = true }, ...overrides })

test('holding Space waits for threshold; repeats and pointer release do not interrupt; keyup transcribes once', async () => {
  const f = createVoiceInput(); f.voice.available.value = true
  const down = spaceEvent()
  assert.equal(f.voice.keydown(down), true)
  assert.equal(down.defaultPrevented, false)
  assert.equal(f.tracks.length, 0, 'short Space stays normal text input')
  nativeSpace(down); f.runNextTimer()
  f.voice.keydown(spaceEvent({ repeat: true }))
  assert.equal(f.tracks.length, 1)
  f.tracks[0].request.resolve(f.tracks[0].request.stream); await flush()
  f.voice.finish(f.event(1))
  assert.equal(f.voice.state.value, 'recording')
  f.voice.keyup(spaceEvent()); await flush()
  assert.equal(f.requests.length, 1)
  f.voice.keyup(spaceEvent()); await flush()
  assert.equal(f.requests.length, 1)
  f.requests[0].resolve({ text: '空格录音' }); await flush()
  assert.deepEqual(f.transcripts, ['空格录音'])
  assert.equal(f.tracks[0].track.stopped, true)
})

for (const event of [{ isComposing: true }, { keyCode: 229 }, { ctrlKey: true }, { altKey: true }, { metaKey: true }, { shiftKey: true }, { repeat: true }, { key: 'Enter', code: 'Enter' }]) {
  test(`Space leaves normal typing untouched: ${JSON.stringify(event)}`, () => {
    const f = createVoiceInput(); f.voice.available.value = true
    const e = spaceEvent(event)
    assert.equal(f.voice.keydown(e), false)
    assert.equal(e.defaultPrevented, false)
    assert.equal(f.tracks.length, 0)
  })
}

test('disabled or busy voice does not consume Space', () => {
  const f = createVoiceInput()
  assert.equal(f.voice.keydown(spaceEvent()), false)
  f.voice.available.value = true
  assert.equal(f.voice.keydown(spaceEvent(), false), false)
  assert.equal(f.tracks.length, 0)
})

for (const action of ['release', 'blur']) test(`${action} while permission is pending cannot leave a late microphone running`, async () => {
  const f = createVoiceInput(); f.voice.available.value = true
  holdSpace(f)
  if (action === 'release') f.voice.keyup(spaceEvent()); else f.voice.cancelKeyboard()
  f.tracks[0].request.resolve(f.tracks[0].request.stream); await flush()
  assert.equal(f.voice.state.value, 'idle')
  assert.equal(f.tracks[0].track.stopped, true)
  assert.equal(f.recorders.length, 0)
  assert.equal(f.requests.length, 0)
})

test('keyboard blur cancels a recording without uploading and permits a new hold', async () => {
  const f = createVoiceInput(); f.voice.available.value = true
  holdSpace(f); f.tracks[0].request.resolve(f.tracks[0].request.stream); await flush()
  f.voice.cancelKeyboard()
  assert.equal(f.requests.length, 0)
  assert.equal(f.tracks[0].track.stopped, true)
  assert.equal(f.voice.state.value, 'idle')
  holdSpace(f)
  assert.equal(f.tracks.length, 2)
})


test('Space keyup and keyboard blur do not stop mouse-held recording', async () => {
  const f = createVoiceInput(); f.voice.available.value = true
  f.voice.begin(f.event(1)); f.runNextTimer(); await flush()
  f.tracks[0].request.resolve(f.tracks[0].request.stream); await flush()
  assert.equal(f.voice.keydown(spaceEvent()), false)
  f.voice.keyup(spaceEvent()); f.voice.cancelKeyboard()
  assert.equal(f.voice.state.value, 'recording')
  assert.equal(f.requests.length, 0)
  f.voice.finish(f.event(1)); await flush()
  assert.equal(f.requests.length, 1)
})

test('releasing Space while a new conversation is being created must not ask for the microphone later', async () => {
  const created = deferred()
  const f = createVoiceInput({ contextId: () => null, ensureContext: () => created.promise })
  f.voice.available.value = true
  holdSpace(f); f.voice.keyup(spaceEvent())
  created.resolve(44); await flush()
  assert.equal(f.tracks.length, 0)
  assert.equal(f.voice.state.value, 'idle')
})


function textTarget(value, selectionStart = value.length, selectionEnd = selectionStart) {
  return { value, selectionStart, selectionEnd,
    setSelectionRange(start, end) { this.selectionStart = start; this.selectionEnd = end },
    dispatchEvent() {},
  }
}
function nativeSpace(event) {
  if (event.defaultPrevented) return
  const target = event.currentTarget, start = target.selectionStart
  target.value = target.value.slice(0, start) + ' ' + target.value.slice(target.selectionEnd)
  target.setSelectionRange(start + 1, start + 1)
}
function holdSpace(f, target = textTarget('')) {
  const event = spaceEvent({ currentTarget: target })
  f.voice.keydown(event); nativeSpace(event); f.runNextTimer()
}

for (const text of ['第一段文字', '   ']) test(`nonempty draft can start another voice hold: ${JSON.stringify(text)}`, () => {
  const f = createVoiceInput(); f.voice.available.value = true
  const target = textTarget(text)
  holdSpace(f, target)
  assert.equal(f.tracks.length, 1)
  assert.equal(target.value, text, 'long hold must not leave trigger spaces')
})

test('short Space is native text input, and a different key cancels the pending hold', () => {
  const f = createVoiceInput(); f.voice.available.value = true
  const target = textTarget('ab', 1), event = spaceEvent({ currentTarget: target })
  f.voice.keydown(event); nativeSpace(event); f.voice.keyup(spaceEvent())
  assert.equal(target.value, 'a b'); assert.equal(f.tracks.length, 0)
  const next = spaceEvent({ currentTarget: target })
  f.voice.keydown(next); nativeSpace(next)
  f.voice.keydown(spaceEvent({ key: 'c', code: 'KeyC' }))
  assert.equal(f.voice.keyboardHeld.value, false)
  assert.equal(f.tracks.length, 0)
})

test('transcript inserts at the original caret without replacing the original selection', async () => {
  const f = createVoiceInput({ draft: () => '前后' }); f.voice.available.value = true
  const target = textTarget('前后', 1, 2)
  holdSpace(f, target)
  f.tracks[0].request.resolve(f.tracks[0].request.stream); await flush()
  f.voice.keyup(spaceEvent()); f.requests[0].resolve({ text: '中间' }); await flush()
  assert.deepEqual(f.transcripts, ['前中间后'])
  assert.equal(target.value, '前后')
})

for (const outcome of ['resolve', 'reject']) test(`cancel while waiting for an old microphone ${outcome} must not acquire again`, async () => {
  const fixture = createVoiceInput()
  fixture.voice.available.value = true
  fixture.voice.begin(fixture.event(1)); fixture.runNextTimer(); await flush()
  fixture.voice.cancel(fixture.event(1))
  fixture.voice.begin(fixture.event(2)); fixture.runNextTimer(); await flush()
  assert.equal(fixture.tracks.length, 1)
  fixture.voice.cancel(fixture.event(2))
  if (outcome === 'resolve') fixture.tracks[0].request.resolve(fixture.tracks[0].request.stream)
  else fixture.tracks[0].request.reject(Object.assign(new Error('denied'), { name: 'NotAllowedError' }))
  await flush()
  assert.equal(fixture.tracks.length, 1)
  assert.equal(fixture.voice.state.value, 'idle')
  assert.deepEqual(fixture.errors, [])
  fixture.voice.begin(fixture.event(3)); fixture.runNextTimer(); await flush()
  assert.equal(fixture.tracks.length, 2, 'cancelled waiter must not lock future attempts')
  fixture.tracks[1].request.resolve(fixture.tracks[1].request.stream); await flush()
  assert.equal(fixture.voice.state.value, 'recording')
  fixture.voice.cancel()
})

test('old microphone rejection allows the currently held retry to start', async () => {
  const fixture = createVoiceInput()
  fixture.voice.available.value = true
  fixture.voice.begin(fixture.event(1)); fixture.runNextTimer(); await flush()
  fixture.voice.cancel(fixture.event(1))
  fixture.voice.begin(fixture.event(2)); fixture.runNextTimer(); await flush()
  assert.equal(fixture.tracks.length, 1)
  fixture.tracks[0].request.reject(Object.assign(new Error('old failure'), { name: 'NotReadableError' }))
  await flush()
  assert.equal(fixture.tracks.length, 2)
  assert.deepEqual(fixture.errors, [], 'old failures must not masquerade as the new attempt')
  fixture.tracks[1].request.resolve(fixture.tracks[1].request.stream); await flush()
  assert.equal(fixture.voice.state.value, 'recording')
  fixture.voice.cancel()
})

for (const [recorderFailure, stage] of [['create', '创建录音器'], ['start', '启动录音器']]) test(`recording failure identifies ${stage} and releases microphone`, async () => {
  const fixture = createVoiceInput({ recorderFailure })
  fixture.voice.available.value = true
  fixture.voice.begin(fixture.event(1)); fixture.runNextTimer(); await flush()
  fixture.tracks[0].request.resolve(fixture.tracks[0].request.stream); await flush()
  assert.match(fixture.errors[0], new RegExp(stage + '.*NotReadableError'))
  assert.doesNotMatch(fixture.errors[0], /关闭其他|被占用/)
  assert.equal(fixture.tracks[0].track.stopped, true)
  assert.equal(fixture.voice.state.value, 'idle')
})

test('a remounted coach waits for the unmounted coach microphone request', async () => {
  const fixture = createVoiceInput()
  fixture.voice.available.value = true
  fixture.voice.begin(fixture.event(1)); fixture.runNextTimer(); await flush()
  fixture.callbacks[1]() // unmount the old coach while native permission is pending
  const next = fixture.createAnotherVoice()
  next.available.value = true
  next.begin(fixture.event(2)); fixture.runNextTimer(); await flush()
  assert.equal(fixture.tracks.length, 1)
  fixture.tracks[0].request.resolve(fixture.tracks[0].request.stream); await flush()
  assert.equal(fixture.tracks.length, 2)
  assert.equal(fixture.tracks[1].previousTracksStopped, true)
  fixture.tracks[1].request.resolve(fixture.tracks[1].request.stream); await flush()
  assert.equal(next.state.value, 'recording')
  next.cancel()
})

test('context failure reports its own stage without exposing raw exception details', async () => {
  const fixture = createVoiceInput({ contextId: () => null, ensureContext: async () => { throw new Error('private internal detail') } })
  fixture.voice.available.value = true
  fixture.voice.begin(fixture.event(1)); fixture.runNextTimer(); await flush()
  assert.equal(fixture.tracks.length, 0)
  assert.match(fixture.errors[0], /准备对话.*UnknownError/)
  assert.doesNotMatch(fixture.errors[0], /private|麦克风.*占用/)
})

test('active microphone AbortError is shown rather than silently ignored', async () => {
  const fixture = createVoiceInput()
  fixture.voice.available.value = true
  fixture.voice.begin(fixture.event(1)); fixture.runNextTimer(); await flush()
  fixture.tracks[0].request.reject(Object.assign(new Error('native failure'), { name: 'AbortError' })); await flush()
  assert.match(fixture.errors[0], /申请麦克风.*AbortError/)
  assert.equal(fixture.voice.state.value, 'idle')
})

test('availability distinguishes a temporary connection failure, retry and configured disablement', async () => {
 let fail=true,enabled=true
 const {voice}=createVoiceInput({transport:{get:async()=>{if(fail)throw new Error('offline');return {data:{enabled}}}}})
 await voice.refreshAvailability();assert.equal(voice.availabilityStatus.value,'error');assert.equal(voice.available.value,false)
 fail=false;await voice.refreshAvailability();assert.equal(voice.availabilityStatus.value,'ready');assert.equal(voice.available.value,true)
 enabled=false;await voice.refreshAvailability();assert.equal(voice.availabilityStatus.value,'disabled');assert.equal(voice.available.value,false)
})
test('an older availability response cannot hide a recovered connection', async () => {
 const old=deferred();let calls=0
 const {voice}=createVoiceInput({transport:{get:()=>++calls===1?old.promise:Promise.resolve({enabled:true})}})
 const first=voice.refreshAvailability();await voice.refreshAvailability();old.resolve({enabled:false});await first
 assert.equal(voice.available.value,true);assert.equal(voice.availabilityStatus.value,'ready')
})


test('a configured gateway outage exposes retry instead of a disabled feature', async () => {
 let healthy=false
 const {voice}=createVoiceInput({transport:{get:async()=>healthy?{enabled:true}:{enabled:false,reason:'temporarily_unavailable'}}})
 await voice.refreshAvailability();assert.equal(voice.availabilityStatus.value,'error')
 healthy=true;await voice.refreshAvailability();assert.equal(voice.availabilityStatus.value,'ready')
})

test('uncollected photo session passes its UUID context to transcription',async()=>{
 const id='b1e1bcdb-5db1-4e0e-8fa0-40a8dfe21a67'
 let submitted
 const fixture=createVoiceInput({surface:'photo_session',contextId:()=>id,transport:{get:async()=>({enabled:true}),post:async(_url,form)=>{submitted=form;return {text:'我的讲解'}}}})
 fixture.voice.available.value=true
 fixture.voice.begin(fixture.event(1));fixture.runNextTimer();await flush()
 fixture.tracks[0].request.resolve(fixture.tracks[0].request.stream);await flush()
 fixture.voice.finish(fixture.event(1));await flush()
 assert.equal(submitted.get('surface'),'photo_session');assert.equal(submitted.get('contextId'),id)
 assert.deepEqual(fixture.transcripts,['我的讲解']);assert.deepEqual(fixture.errors,[])
 fixture.voice.cancel()
})
