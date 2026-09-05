import { BadRequestException } from '@nestjs/common'
import { createHash } from 'node:crypto'

export function sourceImageData(mimeType: string, data: Buffer) {
  const png = data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  const jpeg = data[0] === 255 && data[1] === 216 && data[2] === 255
  const webp = data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP'
  if (!data.length || data.length > 10 * 1024 * 1024 || !((mimeType === 'image/png' && png) || (mimeType === 'image/jpeg' && jpeg) || (mimeType === 'image/webp' && webp))) {
    throw new BadRequestException('请上传不超过 10MB 的真实 JPEG、PNG 或 WebP 图片')
  }
  return { mimeType, data, sha256: createHash('sha256').update(data).digest('hex') }
}
