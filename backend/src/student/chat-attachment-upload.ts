import { BadRequestException, NotFoundException, ServiceUnavailableException } from '@nestjs/common'
import { randomBytes, randomInt } from 'node:crypto'
import { constants } from 'node:fs'
import { mkdir, open, realpath, rm } from 'node:fs/promises'
import { isAbsolute, join, relative, sep } from 'node:path'
import { crc32 } from 'node:zlib'
import { diskStorage, MulterError, type StorageEngine } from 'multer'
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
  const pdfStorage = diskStorage({
    destination(req, _file, done) {
      void privateChatDirectory((req.user as { id?: number })?.id, true, 'coach-pdfs')
        .then(directory => done(null, directory), error => done(error, ''))
    },
    filename(_req, _file, done) { done(null, randomBytes(16).toString('hex') + '.pdf') },
  })
  return {
    _handleFile(req, file, done) {
      if (file.mimetype === 'application/pdf') return pdfStorage._handleFile(req, file, done)
      if (!isChatImageMimeType(file.mimetype)) return documentStorage._handleFile(req, file, done)
      void bufferImage(file).then(info => done(null, info), done)
    },
    _removeFile(req, file, done) {
      if (file.mimetype === 'application/pdf') return pdfStorage._removeFile(req, file, done)
      if (!isChatImageMimeType(file.mimetype)) return documentStorage._removeFile(req, file, done)
      file.buffer = Buffer.alloc(0)
      done(null)
    },
  }
}

// sourceImageData 已检查签名。即使能解码出像素，原文件也可能缺少完整的数据块或结束块。
function hasIntactPngChunks(raw: Buffer) {
  let offset = 8
  let hasData = false
  while (offset + 12 <= raw.length) {
    const length = raw.readUInt32BE(offset)
    const crcOffset = offset + 8 + length
    if (crcOffset + 4 > raw.length) return false
    if (crc32(raw.subarray(offset + 4, crcOffset)) !== raw.readUInt32BE(crcOffset)) return false
    const type = raw.toString('latin1', offset + 4, offset + 8)
    if (offset === 8 && (type !== 'IHDR' || length !== 13)) return false
    if (type === 'IDAT') hasData = true
    if (type === 'IEND') return hasData && length === 0 && crcOffset + 4 === raw.length
    offset = crcOffset + 4
  }
  return false
}

export async function saveChatImage(directory: string, mimeType: ChatImageMimeType, raw: Buffer) {
  sourceImageData(mimeType, raw)
  const format = imageFormats[mimeType]
  let bytes: Buffer
  try {
    if (format === 'png' && !hasIntactPngChunks(raw)) throw Error('incomplete PNG')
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
  const output = await open(path, 'wx', 0o600)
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

const privateImagePrefix = '/student/chat-images/'
const privateImageName = /^\d{13}-\d{1,12}\.(png|jpeg|webp)$/
const unavailableImage = () => new NotFoundException('附件不可用，请重新上传。')

export async function privateChatDirectory(ownerId: unknown, create: boolean, kind: 'coach-images' | 'coach-pdfs') {
  if (typeof ownerId !== 'number' || !Number.isSafeInteger(ownerId) || ownerId < 1) throw unavailableImage()
  const configuredRoot = process.env.LEARNING_ASSET_STORAGE_ROOT
  if (!configuredRoot || !isAbsolute(configuredRoot)) throw new ServiceUnavailableException('附件存储未就绪')
  const root = await realpath(configuredRoot)
  const publicRoots = [join(__dirname, '../../uploads'), join(__dirname, '../../../frontend/dist')]
  for (const publicRoot of publicRoots) {
    const exposed = await realpath(publicRoot).catch(() => publicRoot)
    const fromPublic = relative(exposed, root)
    if (!fromPublic || (!isAbsolute(fromPublic) && fromPublic !== '..' && !fromPublic.startsWith('..' + sep))) {
      throw new ServiceUnavailableException('附件存储未就绪')
    }
  }
  const namespace = join(root, kind)
  if (create) await mkdir(namespace, { recursive: true, mode: 0o700 })
  if (await realpath(namespace) !== namespace) throw unavailableImage()
  const directory = join(namespace, String(ownerId))
  if (create) await mkdir(directory, { recursive: true, mode: 0o700 })
  if (await realpath(directory) !== directory) throw unavailableImage()
  return directory
}

export function isPrivateChatImageUrl(url: string) { return url.startsWith(privateImagePrefix) }

export async function savePrivateChatImage(ownerId: number, mimeType: ChatImageMimeType, raw: Buffer) {
  const image = await saveChatImage(await privateChatDirectory(ownerId, true, 'coach-images'), mimeType, raw)
  return { url: privateImagePrefix + image.filename, mimeType: image.mimeType, size: image.size }
}

export async function readPrivateChatImage(ownerId: unknown, url: string) {
  const name = isPrivateChatImageUrl(url) ? url.slice(privateImagePrefix.length) : ''
  if (!privateImageName.test(name)) throw unavailableImage()
  try {
    const path = join(await privateChatDirectory(ownerId, false, 'coach-images'), name)
    const handle = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW)
    try {
      const stat = await handle.stat()
      if (!stat.isFile() || stat.size === 0 || stat.size > MAX_SOURCE_IMAGE_BYTES) throw unavailableImage()
      const data = await handle.readFile()
      if (data.length !== stat.size) throw unavailableImage()
      return { mimeType: 'image/' + name.split('.').at(-1), data }
    } finally { await handle.close() }
  } catch (error) {
    if (error instanceof ServiceUnavailableException) throw error
    throw unavailableImage()
  }
}
