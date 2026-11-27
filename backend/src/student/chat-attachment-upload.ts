import { BadRequestException } from '@nestjs/common'
import { randomInt } from 'node:crypto'
import { open, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { MulterError, type StorageEngine } from 'multer'
import sharp = require('sharp')
import { MAX_SOURCE_IMAGE_BYTES, MAX_SOURCE_IMAGE_PIXELS, sourceImageData } from './wrong-question-source-image'

const imageFormats = {
  'image/png': 'png',
  'image/jpeg': 'jpeg',
  'image/webp': 'webp',
} as const
type ChatImageMimeType = keyof typeof imageFormats

export function isChatImageMimeType(value: string): value is ChatImageMimeType {
  return Object.prototype.hasOwnProperty.call(imageFormats, value)
}

async function bufferImage(file: Express.Multer.File): Promise<Partial<Express.Multer.File>> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of file.stream) {
    size += chunk.length
    if (size <= MAX_SOURCE_IMAGE_BYTES) chunks.push(chunk)
  }
  if (size > MAX_SOURCE_IMAGE_BYTES) throw new MulterError('LIMIT_FILE_SIZE', file.fieldname)
  return { buffer: Buffer.concat(chunks, size), size }
}

export function chatAttachmentStorage(documentStorage: StorageEngine): StorageEngine {
  return {
    _handleFile(req, file, done) {
      if (!isChatImageMimeType(file.mimetype)) return documentStorage._handleFile(req, file, done)
      void bufferImage(file).then(info => done(null, info), done)
    },
    _removeFile(req, file, done) {
      if (!isChatImageMimeType(file.mimetype)) return documentStorage._removeFile(req, file, done)
      file.buffer = Buffer.alloc(0)
      done(null)
    },
  }
}

export async function saveChatImage(directory: string, mimeType: ChatImageMimeType, raw: Buffer) {
  sourceImageData(mimeType, raw)
  const format = imageFormats[mimeType]
  let bytes: Buffer
  try {
    const image = sharp(raw, { limitInputPixels: MAX_SOURCE_IMAGE_PIXELS, failOn: 'warning' })
    const metadata = await image.metadata()
    if (metadata.format !== format || !metadata.width || !metadata.height
      || metadata.width > 20_000 || metadata.height > 20_000 || (metadata.pages || 1) !== 1) throw Error('invalid image dimensions')
    image.rotate()
    if (format === 'jpeg') image.jpeg({ quality: 92, chromaSubsampling: '4:4:4' })
    else if (format === 'webp') image.webp({ lossless: true })
    else image.png()
    bytes = await image.toBuffer()
  } catch {
    throw new BadRequestException('图片无法完整读取或尺寸过大，请裁剪、重新拍摄或分图上传')
  }
  if (bytes.length > MAX_SOURCE_IMAGE_BYTES) throw new BadRequestException('处理后的图片超过 10MB，请裁剪或分图上传')

  const filename = `${Date.now()}-${randomInt(1_000_000_000_000)}.${format}`
  const path = join(directory, filename)
  const output = await open(path, 'wx')
  try {
    await output.writeFile(bytes)
    await output.close()
  } catch (error) {
    await output.close().catch(() => {})
    await rm(path, { force: true }).catch(() => {})
    throw error
  }
  return { filename, mimeType, size: bytes.length }
}
