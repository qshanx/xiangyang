import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import * as fs from 'node:fs'
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import sharp = require('sharp')
import * as path from 'node:path'
import { readPrivateChatImage, saveChatImage, savePrivateChatImage } from '../src/student/chat-attachment-upload'
import { AiRouterService } from '../src/ai/ai-router.service'
import { LlmService } from '../src/rag/llm.service'
import { ChatGatewayRouting, chatImageGatewayRoutingFromEnv } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { RagModule } from '../src/rag/rag.module'
import { STUDENT_CHAT_IMAGE_GATEWAY_ROUTING } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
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
test('text-only Agent rollout keeps the actual GLM recognition path independent and Nest injects its dedicated route', async () => {
  process.env.ENCRYPTION_KEY ||= 'synthetic-coach-recognition-test-key'
  const providers = Reflect.getMetadata('providers', RagModule)
  assert.ok(providers.some((provider: any) => provider.provide === STUDENT_CHAT_IMAGE_GATEWAY_ROUTING))
  const injected = Reflect.getMetadata('self:paramtypes', LlmService)
  assert.ok(injected.some((parameter: any) => parameter.index === 3 && parameter.param === STUDENT_CHAT_IMAGE_GATEWAY_ROUTING))
  const routing = chatImageGatewayRoutingFromEnv({ STUDENT_V1_SSE_AI_GATEWAY_ENABLED: 'true',
    STUDENT_CHAT_IMAGE_AI_GATEWAY_ENABLED: 'false', AI_GATEWAY_MODEL_ALIASES: '{"deepseek:deepseek-flash":"coach-deepseek"}' })
  assert.equal(routing.enabled, false)
  const { prisma, model } = fixture(); model.encryptedApiKey = encrypt('synthetic-only-key-123')
  const service = new LlmService(prisma, {} as any, { complete: () => { throw new Error('text gateway must not receive images') } } as any, routing)
  let recognized = false
  ;(service as any).callAdapterChat = async () => { recognized = true; return '图片1：2x+3=11' }
  assert.equal(await service.recognizeChatImages([{ mimeType: 'image/png', data: png }]), '图片1：2x+3=11')
  assert.equal(recognized, true)
})
test('explicit image gateway requires its own alias and never falls back after configuration or provider failure', async () => {
  const { prisma } = fixture()
  const env = { STUDENT_V1_SSE_AI_GATEWAY_ENABLED: 'true', AI_GATEWAY_MODEL_ALIASES: '{"deepseek:deepseek-flash":"coach-deepseek"}' }
  const service = new LlmService(prisma, {} as any, {} as any, chatImageGatewayRoutingFromEnv(env))
  ;(service as any).callAdapterChat = () => { throw Error('must not fall back') }
  await assert.rejects(service.recognizeChatImages([{ mimeType: 'image/png', data: png }]), /识图路由尚未配置/)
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

test('新的普通教练图片只保存解码后的栅格文件，旧图片地址格式仍可解析', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'coach-image-upload-test-'))
  try {
    const files = [
      { mime: 'image/png', format: 'png' },
      { mime: 'image/jpeg', format: 'jpeg' },
      { mime: 'image/webp', format: 'webp' },
    ] as const
    for (const { mime, format } of files) {
      const original = await sharp({ create: { width: 64, height: 36, channels: 3, background: '#1f5f93' } })
        .withMetadata({ orientation: 1 }).toFormat(format).toBuffer()
      const saved = await saveChatImage(directory, mime, original)
      assert.match(saved.filename, new RegExp(`^\\d+-\\d+\\.${format}$`))
      assert.equal(saved.mimeType, mime)
      const bytes = await readFile(path.join(directory, saved.filename))
      assert.equal(bytes.length, saved.size)
      const decoded = await sharp(bytes).metadata()
      assert.deepEqual([decoded.format, decoded.width, decoded.height, decoded.exif], [format, 64, 36, undefined])
      assert.notDeepEqual(bytes, original)
    }
    const before = (await readdir(directory)).sort()
    const png = await sharp({ create: { width: 72, height: 58, channels: 3, background: '#476c49' } }).png().toBuffer()
    await assert.rejects(saveChatImage(directory, 'image/png', png.subarray(0, Math.floor(png.length / 2))), /图片无法完整读取/)
    await assert.rejects(saveChatImage(directory, 'image/jpeg', png), /真实 JPEG、PNG 或 WebP/)
    const tooWide = await sharp({ create: { width: 20_001, height: 1, channels: 3, background: '#476c49' } }).png().toBuffer()
    await assert.rejects(saveChatImage(directory, 'image/png', tooWide), /尺寸过大/)
    assert.deepEqual((await readdir(directory)).sort(), before)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})


test('普通教练拒绝 PNG 缺尾、截断后拼回结束块及校验损坏，均不写文件', async t => {
  const directory = await mkdtemp(path.join(tmpdir(), 'coach-image-incomplete-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const image = await sharp({ create: { width: 72, height: 58, channels: 3, background: '#476c49' } }).png().toBuffer()
  const end = image.subarray(-12)
  const badCrc = Buffer.from(image)
  badCrc[badCrc.length - 13] ^= 1 // IEND 前一个块的校验值
  for (const bytes of [
    image.subarray(0, -1),
    Buffer.concat([image.subarray(0, Math.floor(image.length / 2)), end]),
    badCrc,
  ]) {
    await assert.rejects(saveChatImage(directory, 'image/png', bytes), /图片无法完整读取/)
  }
  assert.deepEqual(await readdir(directory), [])
})

test('新教练图片按上传学生保存在私有目录，授权读取和模型收到同一张图', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'coach-private-image-'))
  const oldRoot = process.env.LEARNING_ASSET_STORAGE_ROOT
  process.env.LEARNING_ASSET_STORAGE_ROOT = directory
  try {
    const image = await sharp({ create: { width: 16, height: 12, channels: 3, background: '#125c33' } }).png().toBuffer()
    const staged = await savePrivateChatImage(71, 'image/png', image)
    const saved = await readPrivateChatImage(71, staged.url)
    assert.equal(saved.mimeType, 'image/png')
    assert.equal(saved.data.length, staged.size)
    assert.match(staged.url, /^\/student\/chat-images\//)
    assert.deepEqual(await readdir(path.join(directory, 'coach-images')), ['71'])
    await assert.rejects(readPrivateChatImage(undefined, staged.url), { status: 404 })
    await assert.rejects(readPrivateChatImage(72, staged.url), { status: 404 })
    let calls = 0
    const router = new AiRouterService({ recognizeChatImages: async (images: any[]) => {
      calls++
      assert.deepEqual(images, [saved])
      return '图片1 原文'
    } } as any)
    const attachment = { ...staged, type: 'image' as const, fileName: 'test.png' }
    const result = await router.parseAttachments([attachment], undefined, 71)
    assert.match(result.textSections[0], /图片1 原文/)
    await assert.rejects(router.parseAttachments([attachment], undefined, 72), { status: 404 })
    assert.equal(calls, 1)
  } finally {
    if (oldRoot === undefined) delete process.env.LEARNING_ASSET_STORAGE_ROOT
    else process.env.LEARNING_ASSET_STORAGE_ROOT = oldRoot
    await rm(directory, { recursive: true, force: true })
  }
})
