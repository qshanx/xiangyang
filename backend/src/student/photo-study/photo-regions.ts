import { BadRequestException } from '@nestjs/common'
import sharp = require('sharp')
import type { Rect, Region } from './photo-study.types'

export function validateRect(r: Rect, width: number, height: number): Rect {
  if (!r || ![r.x, r.y, r.width, r.height, width, height].every(Number.isSafeInteger)
    || r.x < 0 || r.y < 0 || r.width <= 0 || r.height <= 0
    || width <= 0 || height <= 0 || r.x + r.width > width || r.y + r.height > height) {
    throw new BadRequestException('请调整题目范围')
  }
  return { x: r.x, y: r.y, width: r.width, height: r.height }
}

export function validateRegions(regions: Region[], pages: Array<{ id: string; width: number; height: number }>): Region[] {
  if (!Array.isArray(regions) || regions.length === 0 || regions.length > 20) throw new BadRequestException('请选择题目区域')
  return regions.map(region => {
    const page = pages.find(page => page.id === region?.pageId)
    if (!page) throw new BadRequestException('题目区域不在本批次题图内')
    return { pageId: page.id, rect: validateRect(region.rect, page.width, page.height) }
  })
}

export function validateLocatedQuestions(value: unknown, page: { id: string; width: number; height: number }): Region[][] {
  if (!Array.isArray(value) || value.length > 50) throw new BadRequestException('AI 返回的题目区域无效，请手动框选')
  return value.map(item => {
    if (!item || typeof item !== 'object' || Array.isArray(item) || !Array.isArray(item.materialRects) || item.materialRects.length > 20) {
      throw new BadRequestException('AI 返回的题目区域无效，请手动框选')
    }
    return [...item.materialRects, item.rect].map(rect => ({ pageId: page.id, rect: validateRect(rect, page.width, page.height) }))
  })
}

export async function cropRegions(regions: Region[], pages: Array<{ id: string; width: number; height: number; data: Buffer }>): Promise<{ mimeType: 'image/jpeg'; data: Buffer }> {
  const checked = validateRegions(regions, pages)
  const width = Math.max(...checked.map(region => region.rect.width))
  const height = checked.reduce((sum, region) => sum + region.rect.height, 0)
  if (width > 20000 || height > 20000 || width * height > 100_000_000) throw new BadRequestException('题目区域过大，请缩小范围')
  const layers: Array<{ input: Buffer; top: number; left: number }> = []
  let top = 0
  for (const region of checked) {
    const page = pages.find(page => page.id === region.pageId)!
    const { x, y, width: cropWidth, height: cropHeight } = region.rect
    layers.push({ input: await sharp(page.data).extract({ left: x, top: y, width: cropWidth, height: cropHeight }).png().toBuffer(), top, left: 0 })
    top += region.rect.height
  }
  const data = await sharp({ create: { width, height, channels: 3, background: '#ffffff' } }).composite(layers).jpeg({ quality: 88 }).toBuffer()
  if (data.length > 10 * 1024 * 1024) throw new BadRequestException('题目图片过大，请缩小范围')
  return { mimeType: 'image/jpeg', data }
}
