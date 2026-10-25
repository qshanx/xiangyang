import { randomUUID } from 'node:crypto'
import { deflateSync } from 'node:zlib'
import type { ChatCompletionMessage, ChatCompletionPort, ChatCompletionRequest } from '../learning-core/ports/chat-completion.port'
import { CoachToolCallCollector } from '../learning-core/coach-agent/coach-agent-runner'
import { COACH_AGENT_PROBE_VERSION, COACH_AGENT_SAMPLE_VERSION, type CoachAgentEvidence, type CoachAgentCapability } from '../learning-core/coach-agent/coach-agent-capability'

/** Only synthetic data. The returned evidence is persisted by the existing model owner. */
export async function probeCoachAgentCapability(port: ChatCompletionPort, alias: string, configFingerprint: string, vision: boolean, source: Pick<CoachAgentEvidence, 'configuredModel' | 'environment'>, deadline = Date.now() + 90_000): Promise<CoachAgentCapability> {
  if (Date.now() >= deadline) throw new Error('probe_deadline_exceeded')
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), Math.max(1, deadline - Date.now()))
  try {
    const nonce = randomUUID(), proof = randomUUID()
    const prompt = `Call agent_probe_echo exactly once with value ${nonce}.${vision ? ' Set color to the dominant color of the attached square: RED, GREEN or BLUE.' : ''} After receiving the tool result, output only its proof verbatim.`
    const messages: ChatCompletionMessage[] = [{ role: 'user', content: vision
      ? [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: `data:image/png;base64,${redSquarePng().toString('base64')}` } }]
      : prompt }]
    const request: ChatCompletionRequest = { modelAlias: alias, messages, maxTokens: 512, temperature: 0, signal: controller.signal,
      tools: [{ type: 'function', function: { name: 'agent_probe_echo', description: 'Synthetic protocol verification only.', parameters: { type: 'object',
        properties: { value: { type: 'string', enum: [nonce] }, ...(vision ? { color: { type: 'string', enum: ['RED', 'GREEN', 'BLUE'] } } : {}) },
        required: vision ? ['value', 'color'] : ['value'], additionalProperties: false } } }], toolChoice: 'required' }
    const collector = new CoachToolCallCollector()
    let routeRevision = '', actualModel = '', finishReason: string | undefined, content = ''
    for await (const event of port.stream(request)) {
      controller.signal.throwIfAborted()
      if (event.routeRevision) routeRevision = event.routeRevision
      if (event.model) { if (actualModel && actualModel !== event.model) throw new Error('model_changed'); actualModel = event.model }
      if (event.toolCallDeltas) collector.add(event.toolCallDeltas)
      if (event.finishReason) finishReason = event.finishReason
      content += event.content
      if (content.length > 4000) throw new Error('probe_reply_too_long')
    }
    const calls = collector.finish(finishReason)
    if (!/^[a-f0-9]{64}$/.test(routeRevision) || !actualModel || calls.length !== 1 || calls[0].function.name !== 'agent_probe_echo') throw new Error('probe_tool_failed')
    const args = JSON.parse(calls[0].function.arguments)
    if (!args || Object.keys(args).length !== (vision ? 2 : 1) || args.value !== nonce || (vision && args.color !== 'RED')) throw new Error('probe_arguments_failed')
    messages.push({ role: 'assistant', content, tool_calls: calls }, { role: 'tool', tool_call_id: calls[0].id, content: JSON.stringify({ proof }) })
    let reply = '', ended = false, replyModelVerified = false
    for await (const event of port.stream({ ...request, messages, toolChoice: 'none', expectedRouteRevision: routeRevision })) {
      controller.signal.throwIfAborted()
      if (event.model) { if (event.model !== actualModel) throw new Error('model_changed'); replyModelVerified = true }
      if (event.toolCallDeltas?.length) throw new Error('probe_unexpected_tool')
      if (event.finishReason) { if (event.finishReason !== 'stop') throw new Error('probe_incomplete'); ended = true }
      reply += event.content
      if (reply.length > 4000) throw new Error('probe_reply_too_long')
    }
    if (!ended || !replyModelVerified || reply.trim() !== proof) throw new Error('probe_roundtrip_failed')
    return { protocolVersion: 1, alias, routeRevision, configFingerprint, verifiedAt: new Date().toISOString(), tools: true, streaming: true, vision, actualModel, evidence: { version: 2, id: randomUUID(), probeVersion: COACH_AGENT_PROBE_VERSION, sampleVersion: COACH_AGENT_SAMPLE_VERSION, ...source, modelVersion: { source: 'response.model', assurance: 'reported-identifier-only', value: actualModel } } }
  } finally { clearTimeout(timer); controller.abort() }
}

function redSquarePng(): Buffer {
  const chunk = (name: string, data: Buffer) => {
    const type = Buffer.from(name), body = Buffer.concat([type, data]); let crc = 0xffffffff
    for (const byte of body) { crc ^= byte; for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0) }
    const size = Buffer.alloc(4), checksum = Buffer.alloc(4); size.writeUInt32BE(data.length); checksum.writeUInt32BE((crc ^ 0xffffffff) >>> 0)
    return Buffer.concat([size, body, checksum])
  }
  const header = Buffer.alloc(13); header.writeUInt32BE(32, 0); header.writeUInt32BE(32, 4); header[8] = 8; header[9] = 2
  const pixels = Buffer.alloc(32 * 97)
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) pixels[y * 97 + 1 + x * 3] = 255
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', deflateSync(pixels)), chunk('IEND', Buffer.alloc(0))])
}
