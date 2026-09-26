import { BadRequestException } from '@nestjs/common'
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
