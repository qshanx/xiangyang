const path = require('node:path')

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
  hasSufficientTextLayer,
  normalizeAppleVisionPages,
  orderPageImages,
  recognizeAppleVisionBatches,
  recognizePageImages,
  recognizeWithPlatformFallback,
  validateRenderedPages,
}
