import { readReportDocxImage } from './report-docx-images'
import { constants } from 'node:fs'
import { mkdir, realpath, open, link, unlink, readdir, lstat } from 'node:fs/promises'
import { createHash, randomUUID } from 'node:crypto'
import { isAbsolute, join, sep } from 'node:path'

const uuid = '[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}'
const keyPattern = new RegExp(`^(${uuid})\\.(${uuid})\\.(docx|asset|tmp)$`, 'i')
const isJob = new RegExp(`^${uuid}$`, 'i')
const forbidden = (path: string) => path.split(sep).some(part => ['uploads', 'public', 'static'].includes(part.toLowerCase()))

/** Internal file access only. HTTP callers must authorize the immutable report version first. */
export class PrivateReportFiles {
  constructor(private readonly configuredDirectory: string | undefined) {}

  private async directory(): Promise<string> {
    const path = this.configuredDirectory
    if (!path || !isAbsolute(path) || forbidden(path)) throw new Error('report_directory_invalid')
    await mkdir(path, { recursive: true, mode: 0o700 })
    const resolved = await realpath(path)
    if (forbidden(resolved)) throw new Error('report_directory_invalid')
    return resolved
  }

  async writeReportFile(jobId: string, bytes: Buffer): Promise<{ fileKey: string; sha256: string }> {
    return this.writePrivateFile(jobId, bytes, 'docx')
  }
  async writeAssetFile(jobId: string, bytes: Buffer): Promise<{ fileKey: string; sha256: string }> {
    return this.writePrivateFile(jobId, bytes, 'asset')
  }
  private async writePrivateFile(jobId: string, bytes: Buffer, extension: 'docx' | 'asset'): Promise<{ fileKey: string; sha256: string }> {
    if (!isJob.test(jobId) || !bytes.length) throw new Error('report_file_invalid')
    const directory = await this.directory()
    const stem = `${jobId}.${randomUUID()}`; const fileKey = `${stem}.${extension}`; const temporary = join(directory, `${stem}.tmp`)
    const file = await open(temporary, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600)
    try { await file.writeFile(bytes); await file.sync() } finally { await file.close() }
    try {
      // Hard-link installation is atomic and exclusive, so a published name is never overwritten.
      await link(temporary, join(directory, fileKey))
      const sha256 = createHash('sha256').update(await this.readPrivateFile(fileKey)).digest('hex')
      return { fileKey, sha256 }
    } finally { await unlink(temporary) }
  }

  async readReportFile(fileKey: string): Promise<Buffer> {
    if (!fileKey.endsWith('.docx')) throw new Error('report_file_invalid')
    return this.readPrivateFile(fileKey)
  }
  async readAssetFile(fileKey: string): Promise<Buffer> {
    if (!fileKey.endsWith('.asset')) throw new Error('report_file_invalid')
    return this.readPrivateFile(fileKey)
  }
  private async readPrivateFile(fileKey: string): Promise<Buffer> {
    if (!keyPattern.test(fileKey) || fileKey.endsWith('.tmp')) throw new Error('report_file_invalid')
    const file = await open(join(await this.directory(), fileKey), constants.O_RDONLY | constants.O_NOFOLLOW)
    try { if (!(await file.stat()).isFile()) throw new Error('report_file_invalid'); return await file.readFile() } finally { await file.close() }
  }

  async readReportImage(fileKey: string, contentHash: string, assetId: string): Promise<{ bytes: Buffer; mimeType: string }> {
    const bytes = await this.readReportFile(fileKey)
    if (createHash('sha256').update(bytes).digest('hex') !== contentHash) throw new Error('report_file_integrity_failed')
    return readReportDocxImage(bytes, assetId)
  }

  /** Retention must query ALL published versions plus active jobs; errors fail closed. */
  async cleanup(isReferenced: (fileKey: string, jobId: string) => Promise<boolean>, now = Date.now()): Promise<number> {
    const directory = await this.directory(); let removed = 0
    for (const fileKey of await readdir(directory)) {
      const match = keyPattern.exec(fileKey)
      if (!match) continue
      const path = join(directory, fileKey); const info = await lstat(path)
      if (!info.isFile() || info.mtimeMs >= now - 24 * 3600000 || await isReferenced(fileKey, match[1])) continue
      await unlink(path); removed++
    }
    return removed
  }
}
