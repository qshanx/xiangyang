const contract = require('./photo-layout.schema.json')

function photoLayout(rows) {
  const limit = contract.properties.lines.maxItems
  if (!Array.isArray(rows) || rows.length > limit) throw new Error('PHOTO_LAYOUT_INVALID')
  const lines = rows.filter(row => typeof row?.text === 'string' && row.text.trim()).map((row, index) => {
    const r = row.rect
    if (!r || ![r.x, r.y, r.width, r.height, row.confidence].every(Number.isFinite)
      || r.x < 0 || r.y < 0 || r.width <= 0 || r.height <= 0
      || r.x + r.width > 1.000001 || r.y + r.height > 1.000001
      || row.confidence < 0 || row.confidence > 1 || row.text.length > 1000) throw new Error('PHOTO_LAYOUT_INVALID')
    const x = Math.floor(r.x * 1000 + 1e-7), y = Math.floor(r.y * 1000 + 1e-7)
    const right = Math.min(1000, Math.ceil((r.x + r.width) * 1000 - 1e-7))
    const bottom = Math.min(1000, Math.ceil((r.y + r.height) * 1000 - 1e-7))
    if (right <= x || bottom <= y) throw new Error('PHOTO_LAYOUT_INVALID')
    return { id: index + 1, text: row.text.trim(), confidence: row.confidence, rect: { x, y, width: right - x, height: bottom - y } }
  })
  return { version: 1, coordinateSpace: 'normalized_1000', lines }
}

async function recognizePhotoLayout(imagePath, options) {
  const controller = new AbortController()
  let timer, worker, finished = false
  const work = async () => {
    if (options.platform === 'darwin' && !options.angleChoices && !options.desktopTeachingPage) {
      try {
        const pages = await options.runAppleVisionBatch([imagePath], controller.signal)
        controller.signal.throwIfAborted()
        if (!Array.isArray(pages?.[0]?.layoutLines)) throw new Error('PHOTO_LAYOUT_UNAVAILABLE')
        return photoLayout(pages[0].layoutLines)
      } catch { controller.signal.throwIfAborted() }
    }
    // The production subprocess contains model loading and its WASM worker.
    // Killing it also ends initialization, which createWorker cannot cancel.
    if (!options.createWorker) {
      const args = [__filename, imagePath]
      if (options.angleChoices) args.push('--angle-choices')
      else if (options.desktopTeachingPage) args.push('--desktop-teaching-page')
      const output = JSON.parse(await runPhotoProcess(process.execPath, args, controller.signal))
      return options.angleChoices ? output.map(photoLayout) : photoLayout(output)
    }
    const image = await options.loadImage(imagePath)
    controller.signal.throwIfAborted()
    const ready = await options.createWorker('chi_sim+eng')
    if (finished) { await ready.terminate(); controller.signal.throwIfAborted() }
    worker = ready
    const result = await recognizePage(worker, imagePath, options.desktopTeachingPage, controller.signal)
    controller.signal.throwIfAborted()
    if (!Array.isArray(result?.data?.lines) || !image.width || !image.height) throw new Error('PHOTO_LAYOUT_UNAVAILABLE')
    return photoLayout(tesseractRows(result.data.lines, image))
  }
  try {
    return await Promise.race([
      work(),
      new Promise((_, reject) => { timer = setTimeout(() => {
        const error = new Error('PHOTO_LAYOUT_TIMEOUT')
        controller.abort(error)
        reject(error)
      }, options.timeoutMs ?? 20000) }),
    ])
  } catch (error) { controller.signal.throwIfAborted(); throw error }
  finally { finished = true; clearTimeout(timer); if (worker) await worker.terminate() }
}

async function recognizePage(worker, imagePath, desktopTeachingPage, signal) {
  if (!desktopTeachingPage) return worker.recognize(imagePath)
  await worker.setParameters({ tessedit_pageseg_mode: '3' })
  signal?.throwIfAborted()
  const result = await worker.recognize(imagePath)
  signal?.throwIfAborted()
  if (result?.data?.lines?.length !== 0) return result
  // The automatic layout may miss sparse single-line uploads.
  await worker.setParameters({ tessedit_pageseg_mode: '6' })
  signal?.throwIfAborted()
  return worker.recognize(imagePath)
}

function runPhotoProcess(binary, args, signal, maxBuffer = 2 * 1024 * 1024) {
  signal.throwIfAborted()
  return new Promise((resolve, reject) => {
    // execFile's AbortSignal may use SIGTERM even when killSignal is supplied.
    // Own cancellation explicitly so a stuck OCR cannot ignore the deadline.
    const child = require('node:child_process').execFile(binary, args, { maxBuffer, killSignal: 'SIGKILL' }, (error, stdout) => {
      signal.removeEventListener('abort', stop)
      error ? reject(error) : resolve(stdout)
    })
    const stop = () => child.kill('SIGKILL')
    signal.addEventListener('abort', stop, { once: true })
    if (signal.aborted) stop()
  })
}

function tesseractRows(lines, image) {
  return lines.flatMap(line => {
    const words = line.words
    let parts = [line]
    if (Array.isArray(words) && words.length && words.every(word => typeof word.text === 'string' && word.text.trim()
      && word.bbox && [word.bbox.x0, word.bbox.y0, word.bbox.x1, word.bbox.y1].every(Number.isFinite)
      && word.bbox.x1 > word.bbox.x0 && word.bbox.y1 > word.bbox.y0)) {
      const heights = words.map(word => word.bbox.y1 - word.bbox.y0).sort((a, b) => a - b)
      const gap = Math.max(image.width * 0.04, heights[Math.floor(heights.length / 2)] * 2)
      const groups = []
      for (const word of [...words].sort((a, b) => a.bbox.x0 - b.bbox.x0)) {
        const current = groups.at(-1)
        if (!current || word.bbox.x0 - Math.max(...current.map(item => item.bbox.x1)) > gap) groups.push([word])
        else current.push(word)
      }
      // Whitespace only separates OCR fragments, never decides question identity.
      // The model can reunite fragments; it cannot split one ID across columns.
      if (groups.length > 1) parts = groups.map(group => ({ text: group.map(word => word.text).join(' '), confidence: line.confidence,
        bbox: { x0: Math.min(...group.map(word => word.bbox.x0)), y0: Math.min(...group.map(word => word.bbox.y0)),
          x1: Math.max(...group.map(word => word.bbox.x1)), y1: Math.max(...group.map(word => word.bbox.y1)) } }))
    }
    return parts.map(part => ({ text: part.text, confidence: part.confidence / 100, rect: {
      x: part.bbox.x0 / image.width, y: part.bbox.y0 / image.height,
      width: (part.bbox.x1 - part.bbox.x0) / image.width, height: (part.bbox.y1 - part.bbox.y0) / image.height,
    } }))
  })
}

module.exports = { photoLayout, recognizePhotoLayout, runPhotoProcess }

if (require.main === module) {
  const { createWorker } = require('tesseract.js')
  const { createCanvas, loadImage } = require('@napi-rs/canvas')
  const imagePath = process.argv[2]
  const angleChoices = process.argv[3] === '--angle-choices'
  ;(async () => {
    const image = await loadImage(imagePath)
    const tessdata = process.env.OCR_TESSDATA_DIR
    const worker = await createWorker(angleChoices ? 'eng+chi_sim' : 'chi_sim+eng', 1, tessdata ? { langPath: tessdata, gzip: false, cacheMethod: 'none' } : {})
    try {
      if (angleChoices) {
        await worker.setParameters({ tessedit_pageseg_mode: '11' })
        const scale = Math.min(1, 2200 / Math.max(image.width, image.height))
        const width = Math.round(image.width * scale), height = Math.round(image.height * scale)
        const layouts = []
        for (const turn of [0, 270, 90]) {
          const canvas = createCanvas(turn ? height : width, turn ? width : height)
          const context = canvas.getContext('2d')
          context.imageSmoothingQuality = 'high'
          context.translate(canvas.width / 2, canvas.height / 2)
          context.rotate(turn * Math.PI / 180)
          context.drawImage(image, -width / 2, -height / 2, width, height)
          const result = await worker.recognize(canvas.toBuffer('image/png'))
          layouts.push(tesseractRows(result.data.lines, canvas).slice(0, contract.properties.lines.maxItems))
        }
        process.stdout.write(JSON.stringify(layouts))
        return
      }
      const result = await recognizePage(worker, imagePath, process.argv[3] === '--desktop-teaching-page')
      process.stdout.write(JSON.stringify(tesseractRows(result.data.lines, image)))
    } finally { await worker.terminate() }
  })().catch(() => { process.stderr.write('PHOTO_LAYOUT_UNAVAILABLE\n'); process.exitCode = 1 })
}
