import { execFile } from 'node:child_process'
import { isAbsolute } from 'node:path'
import { promisify } from 'node:util'
import sharp = require('sharp')

const execFileAsync = promisify(execFile)
const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

async function rasterize(trustedPath: string, page: number, png: boolean) {
  if (!isAbsolute(trustedPath) || !Number.isSafeInteger(page) || page < 1) {
    throw new RangeError('Invalid single-page PDF input')
  }
  const pageArgument = String(page)
  const { stdout } = await execFileAsync('pdftoppm', [
    '-f', pageArgument, '-l', pageArgument, '-scale-to', '1800', '-singlefile', ...(png ? ['-png'] : []), trustedPath,
  ], { encoding: 'buffer', timeout: 10_000, maxBuffer: 12 * 1024 * 1024, killSignal: 'SIGKILL' })
  return stdout
}

export async function renderPdfPagePng(trustedPath: string, page: number): Promise<Buffer> {
  const stdout = await rasterize(trustedPath, page, true)
  if (!stdout.subarray(0, pngSignature.length).equals(pngSignature)) throw new Error('INVALID_PAGE_IMAGE')
  return stdout
}

// Poppler's P6 output is the same RGB surface it uses for PNG. Feed both
// encoders directly so the reader need not decode its own lossless preview.
export async function renderPdfPageRgb(trustedPath: string, page: number) {
  const stdout = await rasterize(trustedPath, page, false)
  const header = /^P6\n(\d{1,4}) (\d{1,4})\n255\n/u.exec(stdout.toString('ascii', 0, 32))
  const width = Number(header?.[1]), height = Number(header?.[2])
  if (!header || !width || !height || width > 1800 || height > 1800 || stdout.length !== header[0].length + width * height * 3) {
    throw new Error('INVALID_PAGE_IMAGE')
  }
  return sharp(stdout.subarray(header[0].length), { raw: { width, height, channels: 3 } })
}

// A scanned flyleaf may have one pale trim line at the very edge. Never infer
// blankness from a low ink percentage or an empty OCR result: even one faint
// mark inside the page may be a symbol that matters to the exercise.
export async function isBlankPdfPage(png: Buffer) {
  const { data, info: { width, height } } = await sharp(png).removeAlpha().toColourspace('srgb')
    .raw().toBuffer({ resolveWithObject: true })
  let count = 0, left = width, top = height, right = -1, bottom = -1
  for (let i = 0; i < data.length; i += 3) {
    const value = Math.min(data[i], data[i + 1], data[i + 2])
    if (value === 255) continue
    const x = i / 3 % width, y = Math.floor(i / 3 / width)
    if (value < 200 || (x >= 2 && x < width - 2 && y >= 2 && y < height - 2)) return false
    count++
    left = Math.min(left, x)
    top = Math.min(top, y)
    right = Math.max(right, x)
    bottom = Math.max(bottom, y)
  }
  return !count || (left === right && count >= height / 2 && count === bottom - top + 1)
    || (top === bottom && count >= width / 2 && count === right - left + 1)
}
