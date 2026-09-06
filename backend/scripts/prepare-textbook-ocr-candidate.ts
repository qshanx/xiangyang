import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'

type OcrResponse = {
  success?: boolean
  pages?: number
  text?: string
  confidence?: string
  source?: string
  warning?: string
}

function argument(name: string): string {
  const index = process.argv.indexOf(name)
  const value = index >= 0 ? process.argv[index + 1] : undefined
  if (!value || value.startsWith('--')) throw new Error(`缺少参数 ${name}`)
  return value
}

function sha256(value: Buffer | string): string {
  return createHash('sha256').update(value).digest('hex')
}

async function main() {
  const input = argument('--input')
  const source = argument('--source')
  const output = argument('--output')
  const raw = JSON.parse(await readFile(input, 'utf8')) as OcrResponse
  if (!raw.success || raw.pages === undefined || !Number.isInteger(raw.pages) || raw.pages <= 0 || !raw.text?.trim()) {
    throw new Error('OCR 未成功返回完整文本')
  }
  const pages = raw.pages

  const markers = [...raw.text.matchAll(/^--- 第 (\d+) 页 ---$/gm)].map((match) => Number(match[1]))
  if (markers.length !== pages || markers.some((page, index) => page !== index + 1)) {
    throw new Error(`OCR 物理页标记不连续：声明 ${pages} 页，实际 ${markers.length} 个连续标记`)
  }

  const sourceBuffer = await readFile(source)
  const candidate = {
    source: { sha256: sha256(sourceBuffer) },
    ocr: { pages, text: raw.text },
    verification: {
      markerPages: markers.length,
      ocrTextSha256: sha256(raw.text),
      confidence: raw.confidence || 'unknown',
      source: raw.source || 'unknown',
      warning: raw.warning || null,
    },
  }
  await writeFile(output, JSON.stringify(candidate))
  console.log(JSON.stringify({ pages, sourceSha256: candidate.source.sha256, ocrTextSha256: candidate.verification.ocrTextSha256, confidence: candidate.verification.confidence, engine: candidate.verification.source, hasWarning: Boolean(candidate.verification.warning) }))
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
})
