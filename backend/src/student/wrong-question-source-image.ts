import { BadRequestException } from '@nestjs/common'
import { createHash } from 'node:crypto'
import sharp = require('sharp')

export const MAX_SOURCE_IMAGE_BYTES = 10 * 1024 * 1024
export const MAX_SOURCE_IMAGE_PIXELS = 80_000_000

export function sourceImageData(mimeType: string, data: Buffer) {
  const png = data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  const jpeg = data[0] === 255 && data[1] === 216 && data[2] === 255
  const webp = data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP'
  if (!data.length || data.length > MAX_SOURCE_IMAGE_BYTES || !((mimeType === 'image/png' && png) || (mimeType === 'image/jpeg' && jpeg) || (mimeType === 'image/webp' && webp))) {
    throw new BadRequestException('请上传不超过 10MB 的真实 JPEG、PNG 或 WebP 图片')
  }
  return { mimeType, data, sha256: createHash('sha256').update(data).digest('hex') }
}

/** Validate actual pixels before accepting untrusted bytes or invoking a model.
 * Return the original bytes/hash: validation must not change retry identity. */
export async function validatedSourceImageData(mimeType: string, data: Buffer) {
  const source = sourceImageData(mimeType, data)
  try {
    const image = sharp(data, { limitInputPixels: MAX_SOURCE_IMAGE_PIXELS, failOn: 'warning' })
    const metadata = await image.metadata()
    const expectedFormat = mimeType === 'image/jpeg' ? 'jpeg' : mimeType === 'image/png' ? 'png' : 'webp'
    if (metadata.format !== expectedFormat || !metadata.width || !metadata.height || metadata.width > 20000 || metadata.height > 20000 || (metadata.pages || 1) !== 1) throw new Error('invalid dimensions')
    // metadata() alone accepts truncated pixel streams. Decode every pixel while
    // discarding the result, rather than storing a second copy of the source.
    await image.stats()
    return source
  } catch { throw new BadRequestException('图片无法完整读取或尺寸过大，请裁剪、重新拍摄或分图上传') }
}
