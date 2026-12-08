import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common'
import { createHash } from 'node:crypto'
import { constants } from 'node:fs'
import { mkdir, open, rm } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { Prisma, PrismaClient } from '@prisma/client'
import { saveChatImage } from './chat-attachment-upload'
import { MAX_SOURCE_IMAGE_BYTES } from './wrong-question-source-image'

const imageName = /^\d{13}-\d{1,12}\.png$/
const requestIdFormat = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const generationUnavailable = '生图服务暂时不可用，请稍后再试'

@Injectable()
export class StudentCoachImageService {
  private readonly activeStudents = new Set<number>()

  constructor(@Inject('PRISMA') private readonly prisma: PrismaClient) {}

  availability() {
    return { enabled: !!this.configuration() }
  }

  async generate(userId: number, sessionId: number, rawPrompt: unknown, requestId: string | undefined) {
    const prompt = typeof rawPrompt === 'string' ? rawPrompt.trim() : ''
    if (!prompt || prompt.length > 1000 || !requestId || !requestIdFormat.test(requestId)) {
      throw new BadRequestException('请输入 1–1000 字的图片描述并重新提交')
    }
    const config = this.configuration()
    if (!config) throw new ServiceUnavailableException(generationUnavailable)
    await this.assertSession(userId, sessionId)

    const requestKey = `coach-image:${requestId}`
    const requestHash = createHash('sha256').update(prompt).digest('hex')
    const previous = await this.replay(sessionId, requestKey, requestHash)
    if (previous) return previous
    if (this.activeStudents.has(userId)) throw new ConflictException('已有图片正在生成，请稍后再试')

    this.activeStudents.add(userId)
    let filename: string | undefined
    try {
      await mkdir(config.directory, { recursive: true, mode: 0o700 })
      const png = await this.fetchImage(config.endpoint, config.secret, prompt)
      let image
      try {
        image = await saveChatImage(config.directory, 'image/png', png)
      } catch {
        throw new ServiceUnavailableException(generationUnavailable)
      }
      filename = image.filename
      const imageId = image.filename
      const attachment = { type: 'generated_image', imageId, sessionId, fileName: '向阳生成图片.png', mimeType: image.mimeType, size: image.size }
      await this.prisma.$transaction(async tx => {
        // The session update serializes image commits before calculating the next sequence.
        const owner = await tx.chatSession.updateMany({ where: { id: sessionId, userId, status: 1 }, data: { updatedAt: new Date() } })
        if (owner.count !== 1) throw new NotFoundException('对话不存在')
        const last = await tx.chatMessage.findFirst({ where: { sessionId }, orderBy: { sequence: 'desc' }, select: { sequence: true } })
        const sequence = (last?.sequence ?? 0) + 1
        await tx.chatMessage.createMany({ data: [
          { sessionId, role: 'user', content: prompt, sequence, requestKey, requestHash },
          { sessionId, role: 'assistant', content: '已生成图片', sequence: sequence + 1, contentType: 'generated_image', requestKey: `coach-image-file:${imageId}`, attachments: [attachment] },
        ] })
        await tx.chatSession.update({ where: { id: sessionId }, data: { totalMessages: sequence + 1 } })
      })
      filename = undefined
      return { imageId }
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const concurrent = await this.replay(sessionId, requestKey, requestHash)
        if (concurrent) return concurrent
        throw new ConflictException('对话正有其他消息保存，请重试')
      }
      throw error
    } finally {
      this.activeStudents.delete(userId)
      if (filename) await rm(join(config.directory, filename), { force: true }).catch(() => {})
    }
  }

  async read(userId: number, sessionId: number, imageId: string) {
    const directory = this.directory()
    if (!directory || !imageName.test(imageId)) throw new NotFoundException('图片不存在')
    const message = await this.prisma.chatMessage.findFirst({
      where: { sessionId, role: 'assistant', contentType: 'generated_image', requestKey: `coach-image-file:${imageId}`,
        session: { userId, status: 1 } },
      select: { id: true },
    })
    if (!message) throw new NotFoundException('图片不存在')
    try {
      const file = await open(join(directory, imageId), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
      try {
        const stat = await file.stat()
        if (!stat.isFile() || stat.size > MAX_SOURCE_IMAGE_BYTES) throw new Error('Invalid stored image')
        return await file.readFile()
      } finally {
        await file.close()
      }
    } catch {
      throw new NotFoundException('图片不存在')
    }
  }

  private directory() {
    const path = process.env.COACH_IMAGE_STORAGE_DIR?.trim()
    return path && isAbsolute(path) ? path : undefined
  }

  private configuration() {
    const base = process.env.COACH_IMAGE_GATEWAY_URL
    const secret = process.env.COACH_IMAGE_GATEWAY_SECRET
    const directory = this.directory()
    if (!base || !secret || !directory) return
    try {
      const endpoint = new URL(base)
      const local = endpoint.protocol === 'http:' && ['127.0.0.1', '[::1]'].includes(endpoint.hostname)
      if (!local || endpoint.username || endpoint.password
        || endpoint.pathname !== '/' || endpoint.search || endpoint.hash) return
      endpoint.pathname = '/v1/images/generations'
      return { endpoint, secret, directory }
    } catch { return }
  }

  private async assertSession(userId: number, sessionId: number) {
    const session = await this.prisma.chatSession.findFirst({ where: { id: sessionId, userId, status: 1 }, select: { id: true } })
    if (!session) throw new NotFoundException('对话不存在')
  }

  private async replay(sessionId: number, requestKey: string, requestHash: string) {
    const user = await this.prisma.chatMessage.findUnique({ where: { sessionId_requestKey: { sessionId, requestKey } }, select: { sequence: true, requestHash: true } })
    if (!user) return null
    if (user.requestHash !== requestHash) throw new ConflictException('本次请求的图片描述已变化，请重新提交')
    const reply = await this.prisma.chatMessage.findFirst({ where: { sessionId, sequence: user.sequence + 1, contentType: 'generated_image', role: 'assistant' }, select: { requestKey: true } })
    const imageId = reply?.requestKey?.slice('coach-image-file:'.length)
    if (!imageId || !imageName.test(imageId)) throw new ConflictException('图片记录尚未同步，请刷新后重试')
    return { imageId }
  }

  private async fetchImage(endpoint: URL, secret: string, prompt: string) {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 115_000)
    try {
      const request = new Request(endpoint, {
        method: 'POST', redirect: 'error', signal: controller.signal,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${secret}` },
        body: JSON.stringify({ prompt }),
      })
      const result = await fetch(request)
      if (result.status === 503) throw new ServiceUnavailableException('生图模型未配置或未获授权，请联系管理员')
      if (!result.ok || result.headers.get('content-type') !== 'image/png' || !result.body) throw new Error('Invalid gateway response')
      const chunks: Uint8Array[] = []
      let length = 0
      const reader = result.body.getReader()
      try {
        for (;;) {
          const { value, done } = await reader.read()
          if (done) break
          length += value.length
          if (length > MAX_SOURCE_IMAGE_BYTES) throw new Error('Image exceeds size limit')
          chunks.push(value)
        }
      } finally {
        reader.releaseLock()
      }
      const bytes = Buffer.concat(chunks, length)
      if (length < 24 || bytes.readUInt32BE(16) !== 1024 || bytes.readUInt32BE(20) !== 1024) throw Error('Invalid generated image dimensions')
      return bytes
    } catch (error) {
      if (error instanceof ServiceUnavailableException) throw error
      throw new ServiceUnavailableException(generationUnavailable)
    } finally {
      controller.abort()
      clearTimeout(timeout)
    }
  }
}
