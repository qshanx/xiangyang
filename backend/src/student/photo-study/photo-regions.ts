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

/** Converts explicit 0–1000 model coordinates to the normalized image's natural pixels. */
export function normalizedRectToPixels(rect: Rect, width: number, height: number): Rect {
  validateRect(rect, 1000, 1000)
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1) throw new BadRequestException('题图尺寸无效')
  const x = Math.floor(rect.x * width / 1000)
  const y = Math.floor(rect.y * height / 1000)
  const right = Math.ceil((rect.x + rect.width) * width / 1000)
  const bottom = Math.ceil((rect.y + rect.height) * height / 1000)
  return validateRect({ x, y, width: right - x, height: bottom - y }, width, height)
}

export function validateRegions(regions: Region[], pages: Array<{ id: string; width: number; height: number }>): Region[] {
  if (!Array.isArray(regions) || regions.length === 0 || regions.length > 20) throw new BadRequestException('请选择题目区域')
  return regions.map(region => {
    const page = pages.find(page => page.id === region?.pageId)
    if (!page) throw new BadRequestException('题目区域不在本批次题图内')
    if (region.role !== undefined && !['stem', 'material', 'answer'].includes(region.role)) throw new BadRequestException('区域用途无效')
    return { pageId: page.id, rect: validateRect(region.rect, page.width, page.height), ...(region.role ? { role: region.role } : {}) }
  })
}

export function validateLocatedQuestions(value: unknown, page: { id: string; width: number; height: number }): Region[][] {
  if (!Array.isArray(value) || value.length > 50) throw new BadRequestException('AI 返回的题目区域无效，请手动框选')
  return value.map(item => {
    if (!item || typeof item !== 'object' || Array.isArray(item) || !Array.isArray(item.materialRects) || item.materialRects.length > 20) {
      throw new BadRequestException('AI 返回的题目区域无效，请手动框选')
    }
    const question = validateRect(item.rect, page.width, page.height)
    const questionKey = JSON.stringify(question)
    const seen = new Set<string>()
    const materials = item.materialRects.map(rect => ({ pageId: page.id, rect: validateRect(rect, page.width, page.height) })).filter(region => {
      const key = JSON.stringify(region.rect)
      if (key === questionKey || seen.has(key)) return false
      seen.add(key)
      return true
    })
    return [...materials, { pageId: page.id, rect: question }]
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
