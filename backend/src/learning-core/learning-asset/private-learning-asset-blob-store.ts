import { createHash, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { access, lstat, open, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises'
import { basename, isAbsolute, join, relative, resolve } from 'node:path'

export type PrivateLearningAssetIngressRef = { readonly receipt: string }
export const LEARNING_ASSET_MAX_BYTES = 10 * 1024 * 1024
const inside = (root: string, target: string) => { const part = relative(root, target); return part !== '' && !part.startsWith('..') && !isAbsolute(part) }
const safeKey = (key: string) => basename(key) === key && key.length <= 200 && /^[a-z0-9-]+(?:\.json)?$/.test(key)
const detected = (first: Buffer, declared: string) => {
  if (first.subarray(0, 5).toString() === '%PDF-') return { type: 'pdf', mime: 'application/pdf' }
  if (first.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { type: 'image', mime: 'image/png' }
  if (first.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return { type: 'image', mime: 'image/jpeg' }
  if (first.subarray(0, 4).toString() === 'RIFF' && first.subarray(8, 12).toString() === 'WEBP') return { type: 'image', mime: 'image/webp' }
  if (declared === 'text/plain') return { type: 'text', mime: 'text/plain' }
  throw new Error('learning_asset_unsupported_content')
}

/** The only path-aware ingress. Its durable receipt lives in the private owner root, never in caller memory. */
export class PrivateLearningAssetIngress {
  constructor(private readonly ingressRoot: string, private readonly storageRoot: string) {}
  async initialize() { return PrivateLearningAssetBlobStore.assertRoots(this.ingressRoot, this.storageRoot) }
  async receive(candidatePath: string): Promise<PrivateLearningAssetIngressRef> {
    const { ingress, storage } = await this.initialize(); const candidate = resolve(candidatePath)
    const stat = await lstat(candidate); if (!stat.isFile() || stat.isSymbolicLink()) throw new Error('learning_asset_ingress_invalid')
    const resolved = await realpath(candidate); if (!inside(ingress, resolved)) throw new Error('learning_asset_ingress_forbidden')
    const key = `ingress-${randomUUID()}`; await rename(resolved, join(storage, key))
    const receipt = `ingress-receipt-${randomUUID()}.json`
    await writeFile(join(storage, receipt), JSON.stringify({ key }), { mode: 0o600, flag: 'wx' })
    return { receipt }
  }
  /** Removes an unclaimed multipart candidate after staging fails; path validation matches receive. */
  async discard(candidatePath: string) {
    const { ingress } = await this.initialize(); const candidate = resolve(candidatePath)
    try {
      const stat = await lstat(candidate); if (!stat.isFile() || stat.isSymbolicLink()) return
      const resolved = await realpath(candidate); if (!inside(ingress, resolved)) throw new Error('learning_asset_ingress_forbidden')
      await rm(resolved, { force: true })
    } catch (error: any) {
      if (error?.code !== 'ENOENT') throw error
    }
  }
  async keyFor(ref: PrivateLearningAssetIngressRef) {
    if (!safeKey(ref?.receipt || '') || !ref.receipt.startsWith('ingress-receipt-')) throw new Error('learning_asset_ingress_unknown')
    const { storage } = await this.initialize(); const row = JSON.parse(await readFile(join(storage, ref.receipt), 'utf8'))
    if (!row || typeof row.key !== 'string' || !safeKey(row.key) || !row.key.startsWith('ingress-')) throw new Error('learning_asset_ingress_unknown')
    return row.key as string
  }
  /** Disposes a newly received duplicate before it can become an unreferenced private blob. */
  async discardReceipt(ref: PrivateLearningAssetIngressRef) {
    const key = await this.keyFor(ref); const { storage } = await this.initialize()
    await rm(join(storage, key), { force: true })
    await this.acknowledge(ref)
  }
  /** Legacy internal test helper; unlike the former Map it reads the durable private receipt. */
  take(ref: PrivateLearningAssetIngressRef) {
    if (!safeKey(ref?.receipt || '') || !ref.receipt.startsWith('ingress-receipt-')) throw new Error('learning_asset_ingress_unknown')
    const row = JSON.parse(readFileSync(join(this.storageRoot, ref.receipt), 'utf8'))
    if (!row || typeof row.key !== 'string' || !safeKey(row.key)) throw new Error('learning_asset_ingress_unknown')
    return row.key as string
  }
  async acknowledge(ref: PrivateLearningAssetIngressRef) { const { storage } = await this.initialize(); await rm(join(storage, ref.receipt), { force: true }) }
}

export class PrivateLearningAssetBlobStore {
  constructor(private readonly root: string) {}
  static async assertRoots(ingressRoot: string, storageRoot: string) {
    const [ingress, storage] = await Promise.all([realpath(ingressRoot), realpath(storageRoot)])
    if (ingress === storage || inside(ingress, storage) || inside(storage, ingress)) throw new Error('learning_asset_storage_roots_overlap')
    const code = await realpath(process.cwd())
    for (const root of [ingress, storage]) {
      await access(root, 6); const mode = (await lstat(root)).mode & 0o777
      if ((mode & 0o022) !== 0) throw new Error('learning_asset_storage_permissions_invalid')
      if (root === code || inside(code, root)) throw new Error('learning_asset_storage_code_overlap')
      const publicUploads = process.env.UPLOAD_DIR ? await realpath(process.env.UPLOAD_DIR).catch(() => '') : ''
      if (publicUploads && (root === publicUploads || inside(root, publicUploads) || inside(publicUploads, root))) throw new Error('learning_asset_storage_public_overlap')
    }
    for (const value of [process.env.DOCUMENT_VERSION_SOURCE_ROOT, process.env.DOCUMENT_VERSION_SOURCE_STAGING_ROOT]) if (value) {
      const documentRoot = await realpath(value)
      for (const root of [ingress, storage]) if (root === documentRoot || inside(root, documentRoot) || inside(documentRoot, root)) throw new Error('learning_asset_storage_document_overlap')
    }
    return { ingress, storage }
  }
  async initialize() { const root = await realpath(this.root); await access(root, 6); return root }
  private async pathFor(key: string) { if (!safeKey(key)) throw new Error('learning_asset_blob_key_invalid'); return join(await this.initialize(), key) }
  async inspect(key: string, declaredMimeType = 'text/plain') {
    const path = await this.pathFor(key); const stat = await lstat(path)
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size <= 0 || stat.size > LEARNING_ASSET_MAX_BYTES) throw new Error('learning_asset_blob_invalid')
    const handle = await open(path, 'r'); try {
      const digest = createHash('sha256'); const first = Buffer.allocUnsafe(16); const { bytesRead } = await handle.read(first, 0, first.length, 0)
      const buffer = Buffer.allocUnsafe(64 * 1024); let position = 0; let sizeBytes = 0
      for (;;) { const result = await handle.read(buffer, 0, buffer.length, position); if (!result.bytesRead) break; position += result.bytesRead; sizeBytes += result.bytesRead; if (sizeBytes > LEARNING_ASSET_MAX_BYTES) throw new Error('learning_asset_too_large'); digest.update(buffer.subarray(0, result.bytesRead)) }
      return { sizeBytes, sha256: digest.digest('hex'), ...detected(first.subarray(0, bytesRead), declaredMimeType) }
    } finally { await handle.close() }
  }
  finalKeyFor(stagingKey: string) {
    if (!safeKey(stagingKey) || !stagingKey.startsWith('ingress-')) throw new Error('learning_asset_blob_key_invalid')
    return `asset-${createHash('sha256').update(stagingKey).digest('hex').slice(0, 48)}`
  }
  async promote(stagingKey: string) { const finalKey = this.finalKeyFor(stagingKey); await rename(await this.pathFor(stagingKey), await this.pathFor(finalKey)); return finalKey }
  async exists(key: string) { try { const stat = await lstat(await this.pathFor(key)); return stat.isFile() && !stat.isSymbolicLink() } catch { return false } }
  /** Private byte read for a holder of an owner-issued capability; it never exposes a path or object key. */
  async read(key: string) {
    const path = await this.pathFor(key); const stat = await lstat(path)
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size <= 0 || stat.size > LEARNING_ASSET_MAX_BYTES) throw new Error('learning_asset_blob_invalid')
    const bytes = await readFile(path)
    if (bytes.length !== stat.size) throw new Error('learning_asset_blob_invalid')
    return bytes
  }
  async remove(key: string) { await rm(await this.pathFor(key), { force: true }) }
  async quarantine(key: string) { const quarantineKey = `quarantine-${randomUUID()}`; await rename(await this.pathFor(key), await this.pathFor(quarantineKey)); return quarantineKey }
  async listPrivateKeys() { const { readdir } = await import('node:fs/promises'); return (await readdir(await this.initialize())).filter(key => safeKey(key) && !key.endsWith('.json')) }
}
