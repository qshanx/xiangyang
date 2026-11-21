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

/** In one aligned column, unlettered figures belong to the question above them. */
export function mobileQuestionBands(questions: Region[][], page: { width: number; height: number }, verifiedBands: readonly boolean[] = []): Region[][] {
  if (questions.length < 2) return questions
  const stems = questions.map((regions, index) => ({ index, region: regions[regions.length - 1] }))
    .sort((a, b) => a.region.rect.y - b.region.rect.y)
  const left = stems[0].region.rect.x
  const ocrPadding = Math.max(1, Math.round(page.height * 0.001))
  for (const [i, { index, region }] of stems.entries()) {
    const rect = region.rect, previous = stems[i - 1]
    if (Math.abs(rect.x - left) > page.width * 0.1) return questions
    if (!previous) continue
    const previousBottom = previous.region.rect.y + previous.region.rect.height
    const overlap = previousBottom - rect.y
    if (overlap <= 0) continue
    // The next OCR box can include a guard pixel already covered by a verified band.
    if (!verifiedBands[previous.index] || verifiedBands[index] || overlap > ocrPadding || overlap >= rect.height) return questions
    stems[i] = { index, region: { ...region, rect: { ...rect, y: previousBottom, height: rect.height - overlap } } }
  }
  const result = [...questions]
  const edgeTolerance = Math.max(1, Math.round(page.height * 0.012))
  for (const [i, { index, region }] of stems.entries()) {
    const y = region.rect.y
    const bottom = stems[i + 1]?.region.rect.y ?? page.height
    // A detection box can extend slightly into adjacent whitespace. Preserve
    // truly separate/shared materials, without duplicating diagrams within a band.
    if (questions[index].slice(0, -1).some(({ rect }) => rect.y < y - edgeTolerance || rect.y + rect.height > bottom + edgeTolerance)) return questions
    if (verifiedBands[index]) continue
    result[index] = [{ ...region, rect: { x: 0, y, width: page.width, height: bottom - y } }]
  }
  return result
}

export function mergeOverlappingPreviewRegions(regions: Region[]): Region[] {
  const groups = regions.map(region => [region])
  for (let index = 0; index < groups.length; index++) {
    const group = groups[index]
    const otherIndex = groups.findIndex((other, next) => next > index && group.some(a => other.some(b =>
      a.pageId === b.pageId && a.role !== 'answer' && b.role !== 'answer' &&
      a.rect.x < b.rect.x + b.rect.width && b.rect.x < a.rect.x + a.rect.width &&
      a.rect.y < b.rect.y + b.rect.height && b.rect.y < a.rect.y + a.rect.height)))
    if (otherIndex < 0) continue
    group.push(...groups[otherIndex])
    groups.splice(otherIndex, 1)
    index = -1
  }
  return groups.map(group => group.reduce((region, other) => {
    const a = region.rect, b = other.rect
    const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y)
    return { ...region, rect: {
      x, y,
      width: Math.max(a.x + a.width, b.x + b.width) - x,
      height: Math.max(a.y + a.height, b.y + b.height) - y,
    } }
  }))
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
  return preparePhotoModelImage({ mimeType: 'image/jpeg', data })
}


/** Model-only copy. Official limits: https://api-docs.deepseek.com/guides/vision/ . */
export async function preparePhotoModelImage(image: { mimeType: string; data: Buffer }, signal?: AbortSignal): Promise<{ mimeType: 'image/jpeg'; data: Buffer }> {
  signal?.throwIfAborted()
  try {
    const metadata = await sharp(image.data, { limitInputPixels: 100_000_000, failOn: 'warning' }).metadata()
    if (!['jpeg', 'png', 'webp'].includes(metadata.format || '') || !metadata.width || !metadata.height
      || metadata.width > 20000 || metadata.height > 20000 || (metadata.pages || 1) !== 1) throw new Error('unsupported image')
    signal?.throwIfAborted()
    if (metadata.format === 'jpeg' && (!metadata.orientation || metadata.orientation === 1)
      && metadata.width <= 8192 && metadata.height <= 8192 && image.data.length <= 10 * 1024 * 1024) return { mimeType: 'image/jpeg', data: image.data }
    // Bounded passes retain the most detailed copy that fits. Never enlarge or stretch a narrow question.
    for (const [side, quality] of [[8192, 88], [4096, 80], [2048, 80]]) {
      const data = await sharp(image.data, { limitInputPixels: 100_000_000, failOn: 'warning' }).rotate().flatten({ background: '#ffffff' })
        .resize({ width: side, height: side, fit: 'inside', withoutEnlargement: true }).jpeg({ quality }).toBuffer()
      signal?.throwIfAborted()
      if (data.length <= 10 * 1024 * 1024) return { mimeType: 'image/jpeg', data }
    }
  } catch (error) { signal?.throwIfAborted(); throw new BadRequestException('题图无法读取，请换一张清晰的 JPEG、PNG 或 WebP 图片') }
  throw new BadRequestException('题图处理后仍过大，请分题拍摄')
}
