import { execFile } from 'node:child_process'
import { isAbsolute } from 'node:path'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)
const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

export async function renderPdfPagePng(trustedPath: string, page: number): Promise<Buffer> {
  if (!isAbsolute(trustedPath) || !Number.isSafeInteger(page) || page < 1) {
    throw new RangeError('Invalid single-page PDF input')
  }
  const pageArgument = String(page)
  const { stdout } = await execFileAsync('pdftoppm', [
    '-f', pageArgument, '-l', pageArgument, '-scale-to', '1800', '-singlefile', '-png', trustedPath,
  ], { encoding: 'buffer', timeout: 10_000, maxBuffer: 12 * 1024 * 1024, killSignal: 'SIGKILL' })
  if (!stdout.subarray(0, pngSignature.length).equals(pngSignature)) throw new Error('INVALID_PAGE_IMAGE')
  return stdout
}
