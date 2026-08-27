const fs = require('node:fs')
const path = require('node:path')

const IMAGE_EXTENSIONS = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
])

function prepareUploadedImagePage(filePath, mimeType, outputDirectory) {
  const extension = IMAGE_EXTENSIONS.get(mimeType)
  if (!extension) return null
  const imagePath = path.join(outputDirectory, `page_1.${extension}`)
  fs.copyFileSync(filePath, imagePath)
  return [imagePath]
}

function hasExpectedOcrFileSignature(bytes, mimeType) {
  if (mimeType === 'application/pdf') return bytes.subarray(0, 5).toString('ascii') === '%PDF-'
  if (mimeType === 'image/jpeg') return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
  if (mimeType === 'image/png') return bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  if (mimeType === 'image/webp') return bytes.subarray(0, 4).toString('ascii') === 'RIFF'
    && bytes.subarray(8, 12).toString('ascii') === 'WEBP'
  return false
}

function physicalPageNumber(imagePath) {
  const match = path.basename(imagePath).match(/(?:^|[-_])(\d+)(?=\.[^.]+$)/)
  return match ? Number(match[1]) : null
}

function orderPageImages(pageImages) {
  return [...pageImages].sort((left, right) => {
    const leftPage = physicalPageNumber(left)
    const rightPage = physicalPageNumber(right)
    if (leftPage === null || rightPage === null) return left.localeCompare(right)
    return leftPage - rightPage
  })
}

function validateRenderedPages(pageImages, expectedPageCount) {
  const orderedImages = orderPageImages(pageImages)
  const actualPages = orderedImages.map(physicalPageNumber)
  const complete = actualPages.length === expectedPageCount
    && actualPages.every((pageNumber, index) => pageNumber === index + 1)
  if (!complete) {
    throw new Error(
      `RENDERED_PAGE_SET_INVALID:expected=${expectedPageCount}:actual=${actualPages.join(',')}`,
    )
  }
  return orderedImages
}

function hasSufficientTextLayer({ textPages, pageCount, totalText }) {
  if (!Number.isInteger(pageCount) || pageCount < 1) return false
  return textPages >= Math.ceil(pageCount * 0.95)
    && totalText >= pageCount * 100
}

function normalizeAppleVisionPages(pageImages, visionOutput) {
  const outputByPath = new Map(
    visionOutput.map(page => [path.resolve(page.imagePath), page]),
  )
  return orderPageImages(pageImages).map((imagePath, index) => {
    const output = outputByPath.get(path.resolve(imagePath))
    if (!output) throw new Error(`APPLE_VISION_PAGE_MISSING:${imagePath}`)
    return {
      pageNumber: physicalPageNumber(imagePath) || index + 1,
      text: String(output.text || '').replace(/\n{4,}/g, '\n\n').trim(),
    }
  })
}

function aggregatePhysicalPages(pages) {
  return [...pages]
    .sort((left, right) => left.pageNumber - right.pageNumber)
    .map(page => `--- 第 ${page.pageNumber} 页 ---\n${page.text || ''}`.trimEnd())
    .join('\n\n')
}

async function recognizeAppleVisionBatches(pageImages, options) {
  const { runBatch, batchSize = 8 } = options
  const orderedImages = orderPageImages(pageImages)
  const output = []
  for (let index = 0; index < orderedImages.length; index += batchSize) {
    const batch = orderedImages.slice(index, index + batchSize)
    const batchOutput = await runBatch(batch)
    if (!Array.isArray(batchOutput)) throw new Error('APPLE_VISION_INVALID_OUTPUT')
    output.push(...batchOutput)
  }
  return normalizeAppleVisionPages(orderedImages, output)
}

async function recognizeWithPlatformFallback(pageImages, options) {
  const {
    platform,
    recognizeAppleVision,
    recognizeTesseract,
    onFallback,
  } = options
  const orderedImages = orderPageImages(pageImages)
  let fallbackReason

  if (platform === 'darwin') {
    try {
      return {
        source: 'apple-vision',
        pages: await recognizeAppleVision(orderedImages),
      }
    } catch (error) {
      fallbackReason = error instanceof Error ? error.message : String(error)
      if (onFallback) await onFallback(error)
    }
  }

  const texts = await recognizeTesseract(orderedImages)
  return {
    source: 'tesseract',
    ...(fallbackReason ? { fallbackReason } : {}),
    pages: texts.map((text, index) => ({
      pageNumber: physicalPageNumber(orderedImages[index]) || index + 1,
      text: String(text || '').replace(/\n{4,}/g, '\n\n').trim(),
    })),
  }
}

async function recognizePageImages(pageImages, options) {
  const { createWorker, timeoutMs = 60000, onPage } = options
  const worker = await createWorker('chi_sim+eng')
  const texts = []
  const failedPageNumbers = []
  try {
    for (let index = 0; index < pageImages.length; index++) {
      let text = ''
      let error = null
      try {
        const result = await withTimeout(worker.recognize(pageImages[index]), timeoutMs)
        text = (result?.data?.text || '').replace(/\n{4,}/g, '\n\n').trim()
      } catch (caught) {
        error = caught
        failedPageNumbers.push(index + 1)
      }
      texts.push(text)
      if (onPage) await onPage({ index, pageNumber: index + 1, text, error })
    }
  } finally {
    await worker.terminate()
  }
  if (failedPageNumbers.length > 0) {
    throw new Error(`TESSERACT_PAGES_FAILED:${failedPageNumbers.join(',')}`)
  }
  return texts
}

function withTimeout(promise, timeoutMs) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('TIMEOUT')), timeoutMs)
    promise.then(
      value => {
        clearTimeout(timer)
        resolve(value)
      },
      error => {
        clearTimeout(timer)
        reject(error)
      },
    )
  })
}

module.exports = {
  aggregatePhysicalPages,
  hasExpectedOcrFileSignature,
  hasSufficientTextLayer,
  normalizeAppleVisionPages,
  orderPageImages,
  prepareUploadedImagePage,
  recognizeAppleVisionBatches,
  recognizePageImages,
  recognizeWithPlatformFallback,
  validateRenderedPages,
}
