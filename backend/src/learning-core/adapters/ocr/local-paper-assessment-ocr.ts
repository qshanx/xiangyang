import { lstat, readFile, realpath } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import type { PaperAssessmentOcrPort } from '../../implementation/ports'
import type { PaperIntakeAssetOwner } from '../../learning-asset/paper-intake-asset-owner'

export const LOCAL_PAPER_ASSESSMENT_OCR_URL = 'http://localhost:3090/ocr'

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024
const MAX_RESPONSE_BYTES = 5 * 1024 * 1024
const MIME_EXTENSIONS: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}

type Options = {
  uploadDirectory?: string
  timeoutMs?: number
  fetchImpl?: typeof fetch
}

/** Sends a verified private upload to the one approved, loopback-only OCR endpoint. */
export class LocalPaperAssessmentOcr implements PaperAssessmentOcrPort {
  private readonly uploadDirectory: string
  private readonly timeoutMs: number
  private readonly fetchImpl: typeof fetch

  constructor(options: Options = {}, private readonly paperIntakeAssets?: PaperIntakeAssetOwner) {
    this.uploadDirectory = options.uploadDirectory ?? join(process.cwd(), '.private/paper-assessments')
    this.timeoutMs = options.timeoutMs ?? 60_000
    this.fetchImpl = options.fetchImpl ?? fetch
  }

  async recognize(request: Parameters<PaperAssessmentOcrPort['recognize']>[0]) {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs)
    let completed = false
    try {
      const input = request.kind === 'paper_intake_asset'
        ? await this.readPaperIntake(request)
        : { mimeType: request.mimeType, bytes: await this.readPrivateUpload(request.storageKey) }
      const extension = MIME_EXTENSIONS[input.mimeType]
      if (!extension) return { status: 'failed' as const }
      const bytes = input.bytes
      if (bytes.length === 0 || bytes.length > MAX_UPLOAD_BYTES) return { status: 'failed' as const }

      const form = new FormData()
      form.set('file', new Blob([new Uint8Array(bytes)], { type: input.mimeType }), `paper.${extension}`)
      const response = await this.fetchImpl(LOCAL_PAPER_ASSESSMENT_OCR_URL, {
        method: 'POST',
        body: form,
        headers: { 'x-xiangyang-paper-assessment': '1' },
        redirect: 'error',
        signal: controller.signal,
      })
      if (!response.ok) return { status: 'failed' as const }

      const declaredLength = Number(response.headers.get('content-length'))
      if (Number.isFinite(declaredLength) && declaredLength > MAX_RESPONSE_BYTES) {
        return { status: 'failed' as const }
      }
      const responseBytes = new Uint8Array(await response.arrayBuffer())
      if (responseBytes.length > MAX_RESPONSE_BYTES) return { status: 'failed' as const }

      const payload = JSON.parse(new TextDecoder().decode(responseBytes)) as { success?: unknown; text?: unknown }
      if (payload.success !== true || typeof payload.text !== 'string') return { status: 'failed' as const }
      const candidates = candidatesFromText(payload.text)
      if (!candidates.length) return { status: 'failed' as const }
      completed = true
      return { status: 'completed' as const, candidates }
    } catch {
      return { status: 'failed' as const }
    } finally {
      clearTimeout(timeout)
      if (request.kind === 'paper_intake_asset' && this.paperIntakeAssets) {
        await this.paperIntakeAssets.revokePaperIntake({
          actor: { actorId: request.learnerRef, role: 'student' },
          attemptRef: request.attemptRef,
          reason: completed ? 'paper_ocr_completed' : 'paper_ocr_failed',
        }).catch(() => undefined)
      }
    }
  }

  private async readPaperIntake(request: Extract<Parameters<PaperAssessmentOcrPort['recognize']>[0], { kind: 'paper_intake_asset' }>) {
    if (!this.paperIntakeAssets) throw new Error('paper_intake_asset_owner_unavailable')
    const capability = await this.paperIntakeAssets.claimPaperIntakeForOcr({
      actor: { actorId: request.learnerRef, role: 'student' }, assetRef: request.assetRef, attemptRef: request.attemptRef,
    })
    return this.paperIntakeAssets.readPaperIntakeOnce({ capability })
  }

  private async readPrivateUpload(storageKey: string): Promise<Buffer> {
    if (basename(storageKey) !== storageKey) throw new Error('Invalid storage key')
    const root = await realpath(this.uploadDirectory)
    const candidate = join(root, storageKey)
    const stat = await lstat(candidate)
    if (!stat.isFile() || stat.isSymbolicLink()) throw new Error('Invalid upload')
    const resolved = await realpath(candidate)
    if (dirname(resolved) !== root) throw new Error('Upload escaped private directory')
    return readFile(resolved)
  }
}

export function isLocalPaperAssessmentOcrEnabled(serviceUrl: string | undefined): boolean {
  return serviceUrl === LOCAL_PAPER_ASSESSMENT_OCR_URL
}

function candidatesFromText(text: string) {
  const normalized = text.trim()
  if (!normalized) return []

  const candidates: Array<{ candidateRef: string; text: string; page?: number }> = []
  const marker = /^--- 第 (\d+) 页 ---\s*$/gm
  const matches = [...normalized.matchAll(marker)]
  if (matches.length === 0) {
    return [{ candidateRef: 'ocr-candidate:1', text: normalized }]
  }
  for (let index = 0; index < matches.length; index += 1) {
    const current = matches[index]
    const contentStart = (current.index ?? 0) + current[0].length
    const contentEnd = matches[index + 1]?.index ?? normalized.length
    const candidateText = normalized.slice(contentStart, contentEnd).trim()
    if (!candidateText) continue
    candidates.push({
      candidateRef: `ocr-candidate:${candidates.length + 1}`,
      text: candidateText,
      page: Number(current[1]),
    })
  }
  return candidates
}
