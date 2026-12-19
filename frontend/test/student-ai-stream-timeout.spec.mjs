import assert from 'node:assert/strict'
import test from 'node:test'
import { sendChatTurn, ChatTurnTimeoutError } from '../src/modules/chat-turn.ts'
import { invalidateSessionEpoch } from '../src/modules/auth-session.ts'

const encode = text => new TextEncoder().encode(text)
function stream(...frames) {
  return new Response(new ReadableStream({
    start(controller) {
      for (const frame of frames) controller.enqueue(encode(frame))
      controller.close()
    },
  }))
}
function fixture(response) {
  const controller = new AbortController()
  const calls = [], texts = []
  const input = {
    signal: controller.signal,
    stream: async request => { calls.push(['stream', request]); return response },
    fallback: async request => { calls.push(['fallback', request]); return { content: '已保存的完整回答' } },
    onText: text => texts.push(text),
    onFallback: () => calls.push(['recover']),
  }
  return { controller, calls, texts, input }
}

test('split CRLF frames complete only on done and preserve answer metadata', async () => {
  const f = fixture(stream(': keepalive\r\n\r\ndata: {"t":"回答"}\r', '\n\r\nevent: done\r\ndata: {"answerRef":"answer:1","sources":[]}\r\n\r\n'))
  assert.deepEqual(await sendChatTurn(f.input), { content: '回答', answerRef: 'answer:1', sources: [] })
  assert.deepEqual(f.texts, ['回答'])
  assert.deepEqual(f.calls.map(c => c[0]), ['stream'])
})

test('done 正文覆盖已展示的草稿，保留流式首段与引用', async () => {
  const f = fixture(stream(
    'data: {"t":"已读到定理。"}\n\ndata: {"t":"见 PDF 第 33 页。"}\n\n',
    'event: done\ndata: {"content":"已读到定理。请点开教材原页。","sources":[{"pageStart":10}]}\n\n',
  ))
  assert.deepEqual(await sendChatTurn(f.input), { content: '已读到定理。请点开教材原页。', sources: [{ pageStart: 10 }] })
  assert.deepEqual(f.texts, ['已读到定理。', '已读到定理。见 PDF 第 33 页。'])
  assert.deepEqual(f.calls.map(call => call[0]), ['stream'])
})

for (const text of ['', 'data: {"t":"半截回答"}\n\n']) {
  test(`EOF without done recovers using the original identity (${text ? 'partial' : 'empty'})`, async () => {
    const f = fixture(stream(text))
    assert.equal((await sendChatTurn(f.input)).content, '已保存的完整回答')
    assert.deepEqual(f.calls.map(c => c[0]), ['stream', 'recover', 'fallback'])
    assert.equal(f.calls[0][1].headers['Idempotency-Key'], f.calls[2][1].headers['Idempotency-Key'])
    assert.ok(f.calls[0][1].headers['Idempotency-Key'])
  })
}

test('distinct user turns have distinct identities', async () => {
  const f = fixture(stream())
  await sendChatTurn(f.input)
  f.input.stream = async request => { f.calls.push(['stream', request]); return stream() }
  await sendChatTurn(f.input)
  const ids = f.calls.filter(c => c[0] === 'stream').map(c => c[1].headers['Idempotency-Key'])
  assert.notEqual(ids[0], ids[1])
})

test('a supplied journey identity is reused by stream and fallback', async () => {
  const f = fixture(stream())
  f.input.requestId = 'd5286f7b-caa1-4b9e-9f50-550ceec3a113'
  await sendChatTurn(f.input)
  assert.equal(f.calls[0][1].headers['X-Request-Id'], f.input.requestId)
  assert.equal(f.calls[2][1].headers['Idempotency-Key'], f.input.requestId)
})

test('ordinary chat without a recovery Adapter rejects incomplete streams without resending', async () => {
  const f = fixture(stream('data: {"t":"部分回答"}\n\n'))
  delete f.input.fallback
  await assert.rejects(sendChatTurn(f.input), /未确认保存完成/)
  assert.deepEqual(f.texts, ['部分回答'])
  assert.deepEqual(f.calls.map(c => c[0]), ['stream'])
})

test('ordinary reconnect retries a pre-header network failure with the original key', async () => {
  const f = fixture(stream())
  delete f.input.fallback
  f.input.reconnect = true
  f.input.stream = async request => {
    f.calls.push(['stream', request])
    if (f.calls.length === 1) throw new TypeError('Failed to fetch')
    return stream('data: {"t":"完整回答"}\n\nevent: done\ndata: {"id":42}\n\n')
  }
  assert.deepEqual(await sendChatTurn(f.input), { id: 42, content: '完整回答' })
  assert.deepEqual(f.calls.map(c => c[0]), ['stream', 'recover', 'stream'])
  assert.equal(f.calls[0][1].headers['Idempotency-Key'], f.calls[2][1].headers['Idempotency-Key'])
})

for (const [readingMaterial, limit] of [['textbook', 90_000], ['pdf', 240_000]]) {
  test('教材准备时间单独计算，首字出现前仍能随时停止 ' + readingMaterial, async t => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const f = fixture(null)
    f.input.readingMaterial = readingMaterial
    f.input.reconnect = true
    delete f.input.fallback
    f.input.stream = request => { f.calls.push(['stream', request]); return new Promise(() => {}) }
    const stopped = assert.rejects(sendChatTurn(f.input), { name: 'AbortError' })
    t.mock.timers.tick(limit - 1)
    assert.equal(f.calls.length, 1)
    assert.equal(f.calls[0][1].signal.aborted, false)
    f.controller.abort()
    await stopped
    assert.ok(f.calls[0][1].signal.aborted)
    assert.equal(f.calls.length, 1)
  })
}

test('普通回复首字网络超时只断开旧连接，同键恢复一次，迟到的首个响应失效', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const f = fixture(null)
  const attempts = []
  let release
  delete f.input.fallback
  f.input.reconnect = true
  f.input.stream = async request => {
    attempts.push({ key: request.headers['Idempotency-Key'], signal: request.signal })
    if (attempts.length === 1) return new Promise(resolve => { release = resolve })
    return stream('data: {"t":"本轮恢复的回答"}\n\nevent: done\ndata: {"id":42}\n\n')
  }
  const pending = sendChatTurn(f.input)
  t.mock.timers.tick(30_000)
  assert.deepEqual(await pending, { id: 42, content: '本轮恢复的回答' })
  assert.equal(attempts.length, 2)
  assert.ok(attempts[0].signal.aborted)
  assert.equal(attempts[1].key, attempts[0].key)
  release(stream('data: {"t":"迟到的回答"}\n\n'))
  await Promise.resolve()
  assert.deepEqual(f.texts, ['本轮恢复的回答'])
})

test('ordinary reconnect never resends a turn after a definite business error', async () => {
  const f = fixture(stream('event: error\ndata: {"errorCode":"forbidden"}\n\n'))
  delete f.input.fallback
  f.input.reconnect = true
  await assert.rejects(sendChatTurn(f.input), /回答流失败/)
  assert.deepEqual(f.calls.map(c => c[0]), ['stream'])
})

test('普通回复正文停滞后重连仍超时，保留原文并取消两次请求', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const f = fixture(null), attempts = []
  let received, reconnected
  const first = new Promise(resolve => { received = resolve })
  const second = new Promise(resolve => { reconnected = resolve })
  f.input.reconnect = true
  delete f.input.fallback
  f.input.onText = text => { f.texts.push(text); received() }
  f.input.stream = request => {
    attempts.push(request)
    if (attempts.length === 1) return Promise.resolve(new Response(new ReadableStream({
      start(c) { c.enqueue(encode('data: {"t":"第一段"}\n\n')) },
    })))
    reconnected()
    return new Promise(() => {})
  }
  const rejected = assert.rejects(sendChatTurn(f.input), ChatTurnTimeoutError)
  await first
  t.mock.timers.tick(45_000)
  await second
  t.mock.timers.tick(30_000)
  await rejected
  assert.deepEqual(f.texts, ['第一段'])
  assert.equal(attempts.length, 2)
  assert.equal(attempts[0].headers, attempts[1].headers)
  assert.ok(attempts.every(request => request.signal.aborted))
})

test('后台普通回复按会话独立，主动停止或身份变化后不再重连', async () => {
  const { pendingOrdinaryReply, startOrdinaryReply } = await import('../src/modules/chat-turn.ts')
  const first = startOrdinaryReply(31), second = startOrdinaryReply(32)
  const send = signal => sendChatTurn({ signal, reconnect: true,
    stream: async () => new Response(new ReadableStream({})),
    onText: assert.fail, onFallback: () => assert.fail('取消不能重连') })
  const stopped = assert.rejects(send(first.signal), { name: 'AbortError' })
  const switched = assert.rejects(send(second.signal), { name: 'AbortError' })
  const live = pendingOrdinaryReply(31)
  live.stop()
  await Promise.all([stopped, live.finished])
  assert.equal(pendingOrdinaryReply(31), undefined)
  assert.equal(second.signal.aborted, false)
  const next = startOrdinaryReply(31)
  first.release()
  assert.ok(pendingOrdinaryReply(31), '旧回复的清理不能移除新一轮')
  invalidateSessionEpoch()
  await switched
  assert.equal(next.signal.aborted, true)
  assert.equal(pendingOrdinaryReply(31), undefined)
  assert.equal(pendingOrdinaryReply(32), undefined)
})

test('a gateway timeout preserves partial text and is terminal without automatic reconnect', async () => {
  const f = fixture(stream('data: {"t":"已收到正文"}\n\n', 'event: error\ndata: {"errorCode":"dependency_unavailable","reason":"upstream_timeout"}\n\n'))
  delete f.input.fallback
  f.input.reconnect = true
  await assert.rejects(sendChatTurn(f.input), ChatTurnTimeoutError)
  assert.deepEqual(f.texts, ['已收到正文'])
  assert.deepEqual(f.calls.map(call => call[0]), ['stream'])
})

test('a generic dependency failure remains a failure', async () => {
  const f = fixture(stream('event: error\ndata: {"errorCode":"dependency_unavailable"}\n\n'))
  delete f.input.fallback
  await assert.rejects(sendChatTurn(f.input), error => error instanceof Error && !(error instanceof ChatTurnTimeoutError))
  assert.deepEqual(f.calls.map(call => call[0]), ['stream'])
})

test('ordinary reconnect refuses a different or incomplete prefix and preserves the shown text', async () => {
  for (const replay of ['另一段正文', '已显示']) {
    const f = fixture(null)
    delete f.input.fallback
    f.input.reconnect = true
    f.input.stream = async request => {
      f.calls.push(['stream', request])
      return f.calls.length === 1
        ? stream('data: {"t":"已显示的原文"}\n\n')
        : stream('data: ' + JSON.stringify({ t: replay }) + '\n\nevent: done\ndata: {}\n\n')
    }
    await assert.rejects(sendChatTurn(f.input), /恢复的回答与已显示的内容不一致/)
    assert.deepEqual(f.texts, ['已显示的原文'])
    assert.deepEqual(f.calls.map(call => call[0]), ['stream', 'recover', 'stream'])
    assert.equal(f.calls[0][1].headers, f.calls[2][1].headers)
  }
})

const firstStreamText = '三角形有三条边。'
const reconnectText = firstStreamText + '三角形也有三个角。'
for (const [name, content, accepts] of [
  ['extending the latest visible text', reconnectText + '内角和为180度。', true],
  ['rewriting the newly visible text', firstStreamText + '三角形有四个角。', false],
  ['truncating the newly visible text', firstStreamText + '三角形也有', false],
]) {
  test('ordinary reconnect completion checks for ' + name, async () => {
    const f = fixture(null)
    delete f.input.fallback
    f.input.reconnect = true
    const message = text => 'data: ' + JSON.stringify({ t: text }) + '\n\n'
    const done = 'event: done\ndata: ' + JSON.stringify({ id: 42, content }) + '\n\n'
    f.input.stream = async request => {
      f.calls.push(['stream', request])
      return f.calls.length === 1 ? stream(message(firstStreamText))
        : stream(message(firstStreamText), message(reconnectText.slice(firstStreamText.length)), done)
    }
    const pending = sendChatTurn(f.input)
    if (accepts) assert.deepEqual(await pending, { id: 42, content })
    else await assert.rejects(pending, /恢复的回答与已显示的内容不一致/)
    assert.deepEqual(f.texts, [firstStreamText, reconnectText])
    assert.deepEqual(f.calls.map(call => call[0]), ['stream', 'recover', 'stream'])
    assert.equal(f.calls[0][1], f.calls[2][1])
  })
}

test('done terminates a still-open connection without waiting for EOF', async () => {
  let cancelled = false
  const f = fixture(new Response(new ReadableStream({
    start(c) { c.enqueue(encode('data: {"t":"完成"}\n\nevent: done\ndata: {}\n\n')) },
    cancel() { cancelled = true },
  })))
  assert.equal((await sendChatTurn(f.input)).content, '完成')
  assert.equal(cancelled, true)
})

test('abort of a pending read cancels the stream and never starts recovery', async () => {
  let cancelled = false
  const f = fixture(new Response(new ReadableStream({ cancel() { cancelled = true } })))
  const pending = sendChatTurn(f.input)
  await Promise.resolve()
  f.controller.abort()
  await assert.rejects(pending, { name: 'AbortError' })
  assert.equal(cancelled, true)
  assert.deepEqual(f.calls.map(c => c[0]), ['stream'])
})

test('already-aborted turns do not make requests', async () => {
  const f = fixture(stream())
  f.controller.abort()
  await assert.rejects(sendChatTurn(f.input), { name: 'AbortError' })
  assert.deepEqual(f.calls, [])
})

test('first content timeout settles even when transport ignores AbortSignal', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const f = fixture(null)
  f.input.stream = async () => new Promise(() => {})
  const pending = sendChatTurn(f.input)
  const rejected = assert.rejects(pending, ChatTurnTimeoutError)
  t.mock.timers.tick(30000)
  await rejected
  assert.deepEqual(f.calls, [])
})

test('fallback has its own deadline and is attempted only once', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const f = fixture(null)
  let entered
  const started = new Promise(resolve => { entered = resolve })
  f.input.stream = async () => { throw new Error('network') }
  f.input.fallback = async request => { f.calls.push(['fallback', request]); entered(); return new Promise(() => {}) }
  const pending = sendChatTurn(f.input)
  const rejected = assert.rejects(pending, ChatTurnTimeoutError)
  await started
  t.mock.timers.tick(60000)
  await rejected
  assert.deepEqual(f.calls.map(c => c[0]), ['recover', 'fallback'])
})

test('fallback 有独立期限，不受之前首字计时器影响', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let entered, finish, request
  const started = new Promise(resolve => { entered = resolve })
  const gate = new Promise(resolve => { finish = resolve })
  const f = fixture(null)
  f.input.stream = async () => { throw new Error('network') }
  f.input.fallback = async value => { request = value; entered(); return gate }
  const pending = sendChatTurn(f.input)
  const observed = pending.then(value => ({ value }), error => ({ error }))
  await started
  t.mock.timers.tick(30000)
  assert.equal(request.signal.aborted, false, '旧首字计时器不得提前终止恢复')
  finish({ content: '恢复完成' })
  assert.equal((await observed).value?.content, '恢复完成')
})

test('已验证的互动卡是有效内容，会刷新空闲计时器', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let writer, uiReceived
  const seen = new Promise(resolve => { uiReceived = resolve })
  const f = fixture(new Response(new ReadableStream({ start(c) { writer = c } })))
  const stream = f.input.stream; let request
  f.input.stream = async value => { request = value; return stream(value) }
  f.input.onAgentUi = () => uiReceived()
  const pending = sendChatTurn(f.input)
  const observed = pending.then(value => ({ value }), error => ({ error }))
  const card = { version: 1, presentations: [{ id: 'card-1', version: 1, afterTextOffset: 0, status: 'active', layout: 'stack', submissions: [], blocks: [{ id: 'choice-1', type: 'choice', purpose: 'diagnostic', prompt: '哪里不明白？', options: ['条件', '公式', '计算', '图形', '其他'].map((label, i) => ({ id: `option-${i}`, label })), allowNotes: true }] }] }
  t.mock.timers.tick(29000)
  writer.enqueue(encode(`event: agent_ui\ndata: ${JSON.stringify({ agentUi: card })}\n\n`))
  await seen
  t.mock.timers.tick(2000)
  assert.equal(request.signal.aborted, false, '有效互动卡必须结束首字等待')
  writer.enqueue(encode('event: done\ndata: {}\n\n'))
  assert.equal((await observed).value?.agentUi?.presentations.length, 1)
})

test('空互动事件不能代替首条有效内容', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let writer, arrived
  const seen = new Promise(resolve => { arrived = resolve })
  const f = fixture(new Response(new ReadableStream({ start(c) { writer = c } })))
  delete f.input.fallback
  f.input.onAgentUi = () => arrived()
  const pending = sendChatTurn(f.input)
  const rejected = assert.rejects(pending, ChatTurnTimeoutError)
  t.mock.timers.tick(29000)
  writer.enqueue(encode(`event: agent_ui\ndata: ${JSON.stringify({ agentUi: { version: 1, presentations: [] } })}\n\n`))
  await seen
  t.mock.timers.tick(1000)
  await rejected
})

test('partial text removes the total deadline and uses an idle deadline', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let writer, cancelled = false, sawFirstText, sawSecondText
  const firstProgress = new Promise(resolve => { sawFirstText = resolve })
  const secondProgress = new Promise(resolve => { sawSecondText = resolve })
  const f = fixture(new Response(new ReadableStream({
    start(c) { writer = c }, cancel() { cancelled = true },
  })))
  f.input.onText = text => {
    f.texts.push(text)
    if (text === '部分回答') sawFirstText()
    if (text === '部分回答继续') sawSecondText()
  }
  const pending = sendChatTurn(f.input)
  const rejected = assert.rejects(pending, ChatTurnTimeoutError)
  t.mock.timers.tick(29000)
  writer.enqueue(encode('data: {"t":"部分回答"}\n\n'))
  await firstProgress
  t.mock.timers.tick(40000)
  writer.enqueue(encode('data: {"t":"继续"}\n\n'))
  await secondProgress
  t.mock.timers.tick(10000)
  assert.deepEqual(f.texts, ['部分回答', '部分回答继续'])
  assert.equal(cancelled, false)
  t.mock.timers.tick(45000)
  await rejected
  assert.equal(cancelled, true)
  assert.deepEqual(f.calls.map(c => c[0]), ['stream'])
})

test('failed recovery preserves the error and does not retry again', async () => {
  const f = fixture(stream())
  const failure = new Error('unavailable')
  let attempts = 0
  f.input.fallback = async () => { attempts++; throw failure }
  await assert.rejects(sendChatTurn(f.input), error => error === failure)
  assert.equal(attempts, 1)
})

for (const frame of ['event: error\ndata: {"message":"失败"}\n\n', 'data: not-json\n\n', 'event: done\ndata: null\n\n']) {
  test(`error or invalid protocol invokes recovery: ${frame.trim()}`, async () => {
    const f = fixture(stream(frame))
    assert.equal((await sendChatTurn(f.input)).content, '已保存的完整回答')
    assert.deepEqual(f.calls.map(c => c[0]), ['stream', 'recover', 'fallback'])
  })
}

for (const recovery of [false, true]) {
  test(`persisted message identity survives ${recovery ? 'fallback' : 'done'}`, async () => {
    const result = { content: 'Hello.', id: 901, createdAt: '2026-09-21T00:00:00.000Z' }
    const f = fixture(recovery ? stream() : stream('data: {"t":"Hello."}\n\nevent: done\ndata: ' + JSON.stringify(result) + '\n\n'))
    f.input.fallback = async () => result
    assert.deepEqual(await sendChatTurn(f.input), result)
  })
}
