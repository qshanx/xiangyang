import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import * as fs from 'node:fs'
import * as path from 'node:path'
import { AiRouterService } from '../src/ai/ai-router.service'
import { LlmService } from '../src/rag/llm.service'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { encrypt } from '../src/common/crypto.util'
const png = Buffer.from([137,80,78,71,13,10,26,10,1,2,3])
function fixture() {
  const rows: any[][] = [], calls: any[] = []
  const model = { id: 19, provider: 'zhipu', modelCode: 'glm-5.3-flash', connectionStatus: 1, encryptedApiKey: '' }
  const prisma: any = { aiModel: { findFirst: async () => model }, $executeRaw: async (_: any, ...row: any[]) => rows.push(row) }
  const port: any = { complete: async (request: any) => { calls.push(request); return { content: '图片1：1/2+1/3=2/5' } } }
  const service = new LlmService(prisma, {} as any, port, new ChatGatewayRouting(true, { 'zhipu:glm-5.3-flash': 'glm-vision' }))
  return { rows, calls, service, prisma, model, port }
}
test('GLM 按顺序接收全部原图，只识别不解题', async () => {
  const { service, calls, rows } = fixture(); const signal = new AbortController().signal
  await service.recognizeChatImages([{ mimeType: 'image/png', data: png }, { mimeType: 'image/png', data: png }], signal)
  assert.equal(calls.length, 1); assert.equal(calls[0].modelAlias, 'glm-vision'); assert.equal(calls[0].signal, signal)
  assert.equal(calls[0].messages[1].content[0].image_url.url, `data:image/png;base64,${png.toString('base64')}`)
  assert.equal(calls[0].messages[1].content.length, 2); assert.match(calls[0].messages[0].content, /不解题、不纠错、不生成变式/)
  assert.equal(rows[0][0], 'coach_recognition'); assert.doesNotMatch(JSON.stringify(rows), /base64|2\/5/)
})
test('直连识图沿用适配器及独立 60 秒总超时', async () => {
  process.env.ENCRYPTION_KEY ||= 'synthetic-coach-recognition-test-key'
  const { prisma, model } = fixture(); model.encryptedApiKey = encrypt('synthetic-only-key-123')
  const service = new LlmService(prisma, {} as any, {} as any); let args: any[] = []
  ;(service as any).callAdapterChat = async (...input: any[]) => { args = input; return '识别文本' }
  await service.recognizeChatImages([{ mimeType: 'image/png', data: png }])
  assert.equal(args[2].timeoutMs, 60000); assert.equal(args[2].modelCode, 'glm-5.3-flash')
  assert.match(args[8][1].content[0].image_url.url, /^data:image\/png;base64,/)
})
test('识图失败安全提示，取消独立统计', async () => {
  const { service, port, rows } = fixture(); port.complete = async () => { throw new Error('SECRET') }
  await assert.rejects(service.recognizeChatImages([{ mimeType: 'image/png', data: png }]), /图片识别未完成/)
  assert.equal(rows[0][5], 'failed'); const controller = new AbortController()
  port.complete = async () => { controller.abort(); controller.signal.throwIfAborted() }
  await assert.rejects(service.recognizeChatImages([{ mimeType: 'image/png', data: png }], controller.signal), { name: 'AbortError' })
  assert.equal(rows[1][5], 'cancelled'); assert.doesNotMatch(JSON.stringify(rows), /SECRET/)
})
test('只读取 chat 原图，拒绝路径穿越、伪图和软链接', async () => {
  const uploads = path.resolve(__dirname, '../uploads/chat'); fs.mkdirSync(uploads, { recursive: true })
  const name = `${Date.now()}-987654321.png`, url = `/uploads/chat/${name}`, file = path.join(uploads, name)
  fs.writeFileSync(file, png); let calls = 0
  const router = new AiRouterService({ recognizeChatImages: async (images: any[]) => { calls++; assert.deepEqual(images[0].data, png); return '图片1 原文' } } as any)
  const att = { type: 'image' as const, url, fileName: name, mimeType: 'image/png' }
  try {
    const result = await router.parseAttachments([att, att]); assert.equal(calls, 1); assert.match(result.textSections[0], /【图片识别结果】/)
    await assert.rejects(router.parseAttachments([{ ...att, url: '/uploads/chat/../../.env' }]), /重新上传/)
    fs.writeFileSync(file, 'not-image'); await assert.rejects(router.parseAttachments([att]), /图片格式无效/)
    fs.unlinkSync(file); fs.symlinkSync(__filename, file); await assert.rejects(router.parseAttachments([att]), /图片不存在/)
    assert.equal(calls, 1)
  } finally { fs.unlinkSync(file) }
})
test('识图异常向上传递，已停止请求不再发起识图', async () => {
  const router = new AiRouterService({ recognizeChatImages: async () => { throw new Error('recognition failed') } } as any)
  ;(router as any).readChatImage = () => ({ mimeType: 'image/png', data: png })
  const att: any = { type: 'image', url: '/uploads/chat/1-2.png' }
  await assert.rejects(router.parseAttachments([att]), /recognition failed/)
  const controller = new AbortController(); controller.abort()
  await assert.rejects(router.parseAttachments([att], controller.signal), { name: 'AbortError' })
})
