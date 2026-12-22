import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { lstat } from 'node:fs/promises'

// Share only the integrity check between immutable storage and the reader.
// Callers still resolve the object and authorize each request independently.
// One reading break, aligned with the scoped page and recognition caches.
export const readerReuseMs = 15 * 60_000
const checks = new Map<string, { ready: Promise<void>; until: number }>()

export async function verifyReaderFile(path: string, size: number, hash: string, scope: string) {
  const identity = async () => {
    const stat = await lstat(path, { bigint: true })
    if (!stat.isFile() || stat.size !== BigInt(size)) throw new Error('DOCUMENT_VERSION_SOURCE_OBJECT_MISMATCH')
    return JSON.stringify([scope, path, hash, size, ...[stat.dev, stat.ino, stat.mtimeNs, stat.ctimeNs].map(String)])
  }
  const key = await identity()
  const cached = checks.get(key)
  if (cached && cached.until > Date.now()) return cached.ready
  const ready = (async () => {
    const digest = createHash('sha256')
    // Large books otherwise need thousands of small filesystem callbacks.
    for await (const chunk of createReadStream(path, { highWaterMark: 1024 * 1024 })) digest.update(chunk)
    if (digest.digest('hex') !== hash.toLowerCase() || key !== await identity()) {
      throw new Error('DOCUMENT_VERSION_SOURCE_OBJECT_MISMATCH')
    }
  })()
  if (checks.size >= 64) checks.delete(checks.keys().next().value!)
  const entry = { ready, until: Date.now() + readerReuseMs }
  checks.set(key, entry)
  try { await ready } catch (error) {
    if (checks.get(key) === entry) checks.delete(key)
    throw error
  }
}
