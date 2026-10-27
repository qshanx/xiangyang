import { encrypt } from '../../src/common/crypto.util'
import type { PhotoOfficialFetcher, PhotoOfficialModel } from '../../src/ai-models/adapters/photo-official-chat-completion.adapter'

export function syntheticPhotoModel(id = 17): PhotoOfficialModel {
  process.env.ENCRYPTION_KEY ||= 'photo-agent-isolated-synthetic-encryption-key'
  return { id, provider: 'deepseek', modelCode: 'deepseek-flash', apiEndpoint: null, encryptedApiKey: encrypt('synthetic-photo-agent-credential'),
    capability: 'chat', isActive: 1, fallbackModelId: null, maxTokensLimit: 8192, temperature: 0.3, topP: 1, timeoutMs: 45000 }
}
export function photoSse(frames: unknown[], done = true): Response {
  const bytes = new TextEncoder().encode(frames.map(frame => `data: ${JSON.stringify(frame)}\r\n\r\n`).join('') + (done ? 'data: [DONE]\n\n' : ''))
  let offset = 0
  return new Response(new ReadableStream<Uint8Array>({ pull(controller) {
    if (offset >= bytes.length) { controller.close(); return }
    controller.enqueue(bytes.slice(offset, offset += 17))
  } }), { headers: { 'content-type': 'text/event-stream' } })
}
export function syntheticPhotoProbeFetcher(onReply?: () => Promise<void>) {
  const requests: Array<{ url: string; options: any; body: any }> = []
  const fetcher: PhotoOfficialFetcher = async (url, options) => {
    const body = JSON.parse(String(options?.body)); requests.push({ url, options, body })
    const model = 'deepseek-flash-reported'
    if (body.tool_choice === 'required') {
      const value = body.tools[0].function.parameters.properties.value.enum[0]
      const args = JSON.stringify({ value, color: 'RED' })
      return photoSse([
        { model, choices: [{ index: 0, delta: { tool_calls: [{ index: 0, id: 'probe-call', type: 'function', function: { name: 'agent_probe_echo', arguments: args.slice(0, 12) } }] } }] },
        { model, choices: [{ index: 0, delta: { tool_calls: [{ index: 0, function: { arguments: args.slice(12) } }] }, finish_reason: 'tool_calls' }] },
      ])
    }
    await onReply?.()
    return photoSse([{ model, choices: [{ index: 0, delta: { content: JSON.parse(body.messages.at(-1).content).proof }, finish_reason: 'stop' }] }])
  }
  return { fetcher, requests }
}
