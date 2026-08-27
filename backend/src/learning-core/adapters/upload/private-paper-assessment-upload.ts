import { createHash } from 'node:crypto'
import { lstat, readFile, realpath, unlink } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import type { PaperAssessmentUploadPort } from '../../implementation/ports'

export class PrivatePaperAssessmentUpload implements PaperAssessmentUploadPort {
  constructor(private readonly directory = join(process.cwd(), '.private/paper-assessments')) {}
  async verify({ storageKey, contentHash }: Parameters<PaperAssessmentUploadPort['verify']>[0]) {
    if (basename(storageKey) !== storageKey) return false
    try {
      const root = await realpath(this.directory)
      const candidate = join(root, storageKey)
      const stat = await lstat(candidate)
      if (!stat.isFile() || stat.isSymbolicLink()) return false
      const resolved = await realpath(candidate)
      if (dirname(resolved) !== root) return false
      return createHash('sha256').update(await readFile(resolved)).digest('hex') === contentHash
    } catch {
      return false
    }
  }
  async cleanup({ storageKey }: Parameters<PaperAssessmentUploadPort['cleanup']>[0]) {
    if (basename(storageKey) !== storageKey) return
    try {
      const root = await realpath(this.directory)
      const candidate = join(root, storageKey)
      await lstat(candidate)
      await unlink(candidate)
    } catch {
      return
    }
  }
}
