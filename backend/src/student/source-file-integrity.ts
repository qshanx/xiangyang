import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'

export interface SourceFileIntegrityInput {
  filePath: string
  fileName: string
  fileSizeBytes: number
  fileHash: string
}

export class SourceFileIntegrityError extends Error {
  constructor() {
    super('source file integrity mismatch')
    this.name = 'SourceFileIntegrityError'
  }
}

export async function sha256File(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256')
    const stream = createReadStream(filePath)
    stream.on('error', reject)
    stream.on('data', chunk => hash.update(chunk))
    stream.on('end', () => resolve(hash.digest('hex')))
  })
}

/**
 * Source links must only expose the immutable bytes recorded at upload time.
 * Parsed text, OCR output and regenerated previews are not valid substitutes.
 */
export async function assertSourceFileIntegrity(file: SourceFileIntegrityInput): Promise<void> {
  try {
    const fileStat = await stat(file.filePath)
    if (!fileStat.isFile() || fileStat.size !== file.fileSizeBytes) {
      throw new SourceFileIntegrityError()
    }

    const actualHash = await sha256File(file.filePath)
    if (actualHash !== file.fileHash.toLowerCase()) {
      throw new SourceFileIntegrityError()
    }
  } catch (error) {
    if (error instanceof SourceFileIntegrityError) throw error
    throw new SourceFileIntegrityError()
  }
}
