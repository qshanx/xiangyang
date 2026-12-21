import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common'
import { createHash } from 'node:crypto'
import { constants } from 'node:fs'
import { mkdir, open, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { Prisma, PrismaClient } from '@prisma/client'
import { saveChatImage } from './chat-attachment-upload'
import { coachImageDirectory, coachImageTransport, generationUnavailable } from './coach-image-transport'
import { readIllustration } from './coach-illustration'
import { MAX_SOURCE_IMAGE_BYTES } from './wrong-question-source-image'

const imageName = /^\d{13}-\d{1,12}\.png$/
const requestIdFormat = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

@Injectable()
export class StudentCoachImageService {
  private readonly activeStudents = new Set<number>()

  constructor(@Inject('PRISMA') private readonly prisma: PrismaClient) {}

  availability() {
    return { enabled: !!coachImageTransport() }
  }

  illustration(userId: number, reference: string) {
    return readIllustration(this.prisma, userId, reference)
  }

  async generate(userId: number, sessionId: number, rawPrompt: unknown, requestId: string | undefined) {
    const prompt = typeof rawPrompt === 'string' ? rawPrompt.trim() : ''
    if (!prompt || prompt.length > 1000 || !requestId || !requestIdFormat.test(requestId)) {
      throw new BadRequestException('请输入 1–1000 字的图片描述并重新提交')
    }
    const config = coachImageTransport()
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
      const png = await config.generate(prompt)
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
    const directory = coachImageDirectory()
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
}
