import { verifyReaderFile } from '../common/verify-reader-file'
import { createHash, randomUUID } from 'node:crypto'
import { createReadStream, promises as fs } from 'node:fs'
import type { Readable } from 'node:stream'
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path'
import type { DocumentVersionSourceStorage } from './document-versioning.ports'

const DEFAULT_MAX_BYTES = 256 * 1024 * 1024
const HASH = /^[a-f0-9]{64}$/

/**
 * Private filesystem adapter for the versioned import path.  It deliberately
 * knows nothing about document references: DocumentVersioning authorizes a
 * cleanup before this adapter receives it.
 */
export class LocalDocumentVersionSourceStorage implements DocumentVersionSourceStorage {
  private readonly configuredLegacySourceRoot?: string
  private readonly configuredIncomingRoot?: string
  private readonly configuredStagingRoot?: string
  private readonly configuredSourceRoot?: string
  private readonly maxBytes: number
  private readonly cleanupCapabilities = new Map<string, string>()
  private readonly stagingCleanupCapabilities = new Map<string, string>()

  constructor(options: { legacySourceRoot?: string; incomingRoot?: string; stagingRoot?: string; sourceRoot?: string; maxBytes?: number } = {}) {
    this.configuredLegacySourceRoot = options.legacySourceRoot
    this.configuredIncomingRoot = options.incomingRoot
    this.configuredStagingRoot = options.stagingRoot
    this.configuredSourceRoot = options.sourceRoot
    this.maxBytes = options.maxBytes ?? this.readMaxBytes()
  }

  async copyLegacyToStaging(input: { legacyPath: string; receiptScope: string; sha256: string; sizeBytes: number }) {
    if (typeof input.legacyPath !== 'string' || !input.legacyPath || !/^[a-z0-9_:-]{1,120}$/.test(input.receiptScope)) {
      throw new Error('DOCUMENT_VERSION_BACKFILL_SOURCE_INVALID')
    }
    if (!HASH.test(input.sha256) || !Number.isSafeInteger(input.sizeBytes) || input.sizeBytes < 0 || input.sizeBytes > this.maxBytes) {
      throw new Error('DOCUMENT_VERSION_SOURCE_INVALID_METADATA')
    }
    const legacyRoot = await this.realRoot(this.legacySourceRoot(), 'DOCUMENT_VERSION_BACKFILL_SOURCE_ROOT_REQUIRED')
    const stagingRoot = await this.realRoot(this.stagingRoot(), 'DOCUMENT_VERSION_SOURCE_STAGING_ROOT_REQUIRED')
    const legacy = await this.resolveLegacyFile(legacyRoot, input.legacyPath)
    const source = await fs.readFile(legacy)
    if (source.length !== input.sizeBytes || createHash('sha256').update(source).digest('hex') !== input.sha256) {
      throw new Error('DOCUMENT_VERSION_SOURCE_CONTENT_MISMATCH')
    }
    const stagingRef = `staging/${input.receiptScope}/${randomUUID()}`
    const target = await this.resolveInside(stagingRoot, stagingRef.slice('staging/'.length))
    await fs.mkdir(dirname(target), { recursive: true, mode: 0o700 })
    const temporary = `${target}.tmp-${randomUUID()}`
    try {
      await fs.writeFile(temporary, source, { flag: 'wx', mode: 0o600 })
      await fs.rename(temporary, target)
      return { storageObjectRef: stagingRef, sha256: input.sha256, sizeBytes: input.sizeBytes }
    } catch (error) {
      await fs.unlink(temporary).catch(() => undefined)
      throw error
    }
  }

  async acceptStaging(input: { incomingPath: string; receiptScope: string }) {
    if (typeof input.incomingPath !== 'string' || !input.incomingPath || !/^[a-z0-9_:-]{1,120}$/.test(input.receiptScope)) {
      throw new Error('DOCUMENT_VERSION_SOURCE_INCOMING_INVALID')
    }
    const incomingRoot = await this.realRoot(this.incomingRoot(), 'DOCUMENT_VERSION_SOURCE_INCOMING_ROOT_REQUIRED')
    const stagingRoot = await this.realRoot(this.stagingRoot(), 'DOCUMENT_VERSION_SOURCE_STAGING_ROOT_REQUIRED')
    const incoming = await this.resolveIncomingFile(incomingRoot, input.incomingPath)
    const stagingRef = `staging/${input.receiptScope}/${randomUUID()}`
    const target = await this.resolveInside(stagingRoot, stagingRef.slice('staging/'.length))
    await fs.mkdir(dirname(target), { recursive: true, mode: 0o700 })
    const temporary = `${target}.tmp-${randomUUID()}`
    let sourceHandle: any
    let targetHandle: any
    try {
      sourceHandle = await fs.open(incoming, 'r')
      targetHandle = await fs.open(temporary, 'wx', 0o600)
      const digest = createHash('sha256')
      const buffer = Buffer.allocUnsafe(64 * 1024)
      let readOffset = 0
      let sizeBytes = 0
      for (;;) {
        const { bytesRead } = await sourceHandle.read(buffer, 0, buffer.length, readOffset)
        if (bytesRead === 0) break
        sizeBytes += bytesRead
        if (sizeBytes > this.maxBytes) throw new Error('DOCUMENT_VERSION_SOURCE_TOO_LARGE')
        digest.update(buffer.subarray(0, bytesRead))
        let written = 0
        while (written < bytesRead) {
          const result = await targetHandle.write(buffer, written, bytesRead - written, null)
          written += result.bytesWritten
        }
        readOffset += bytesRead
      }
      await targetHandle.sync()
      await targetHandle.close(); targetHandle = undefined
      await sourceHandle.close(); sourceHandle = undefined
      await fs.rename(temporary, target)
      await fs.unlink(incoming).catch(() => undefined)
      return { storageObjectRef: stagingRef, sha256: digest.digest('hex'), sizeBytes }
    } catch (error) {
      await targetHandle?.close().catch(() => undefined)
      await sourceHandle?.close().catch(() => undefined)
      await fs.unlink(temporary).catch(() => undefined)
      throw error
    }
  }

  async acceptBackfillSource(input: { legacyPath: string; receiptScope: string }) {
    if (typeof input.legacyPath !== 'string' || !input.legacyPath || !/^[a-z0-9_:-]{1,120}$/.test(input.receiptScope)) {
      throw new Error('DOCUMENT_VERSION_BACKFILL_SOURCE_INVALID')
    }
    const legacyRoot = await this.realRoot(process.env.DOCUMENT_VERSION_LEGACY_UPLOAD_ROOT || '', 'DOCUMENT_VERSION_LEGACY_UPLOAD_ROOT_REQUIRED')
    const stagingRoot = await this.realRoot(this.stagingRoot(), 'DOCUMENT_VERSION_SOURCE_STAGING_ROOT_REQUIRED')
    const source = await this.resolveIncomingFile(legacyRoot, input.legacyPath)
    const stagingRef = `staging/${input.receiptScope}/${randomUUID()}`
    const target = await this.resolveInside(stagingRoot, stagingRef.slice('staging/'.length))
    await fs.mkdir(dirname(target), { recursive: true, mode: 0o700 })
    const temporary = `${target}.tmp-${randomUUID()}`
    let sourceHandle: any
    let targetHandle: any
    try {
      sourceHandle = await fs.open(source, 'r')
      targetHandle = await fs.open(temporary, 'wx', 0o600)
      const digest = createHash('sha256')
      const buffer = Buffer.allocUnsafe(64 * 1024)
      let offset = 0
      let sizeBytes = 0
      for (;;) {
        const { bytesRead } = await sourceHandle.read(buffer, 0, buffer.length, offset)
        if (bytesRead === 0) break
        sizeBytes += bytesRead
        if (sizeBytes > this.maxBytes) throw new Error('DOCUMENT_VERSION_SOURCE_TOO_LARGE')
        digest.update(buffer.subarray(0, bytesRead))
        let written = 0
        while (written < bytesRead) {
          const result = await targetHandle.write(buffer, written, bytesRead - written, null)
          written += result.bytesWritten
        }
        offset += bytesRead
      }
      await targetHandle.sync()
      await targetHandle.close(); targetHandle = undefined
      await sourceHandle.close(); sourceHandle = undefined
      await fs.rename(temporary, target)
      return { storageObjectRef: stagingRef, sha256: digest.digest('hex'), sizeBytes }
    } catch (error) {
      await targetHandle?.close().catch(() => undefined)
      await sourceHandle?.close().catch(() => undefined)
      await fs.unlink(temporary).catch(() => undefined)
      throw error
    }
  }

  async stageImmutable(input: { storageObjectRef: string; sha256: string; sizeBytes: number; bytes?: Buffer }) {
    if (!HASH.test(input.sha256) || !Number.isSafeInteger(input.sizeBytes) || input.sizeBytes < 0 || input.sizeBytes > this.maxBytes) {
      throw new Error('DOCUMENT_VERSION_SOURCE_INVALID_METADATA')
    }
    if (input.bytes !== undefined) throw new Error('DOCUMENT_VERSION_SOURCE_STAGING_FILE_REQUIRED')

    const inspected = await this.inspectStaging(input)
    const sourceRoot = await this.realRoot(this.sourceRoot(), 'DOCUMENT_VERSION_SOURCE_ROOT_REQUIRED')
    const source = await fs.readFile(inspected.trustedPath)
    if (source.length !== input.sizeBytes || source.length > this.maxBytes || createHash('sha256').update(source).digest('hex') !== input.sha256) {
      throw new Error('DOCUMENT_VERSION_SOURCE_CONTENT_MISMATCH')
    }

    const storageObjectRef = inspected.expectedStorageObjectRef
    const target = await this.resolveObjectPath(sourceRoot, storageObjectRef, true)
    try {
      await this.verifyImmutableTarget(target, input)
    } catch (error: any) {
      if (error?.code !== 'ENOENT') throw error
      const temporary = `${target}.tmp-${randomUUID()}`
      try {
        await fs.writeFile(temporary, source, { flag: 'wx', mode: 0o600 })
        await fs.rename(temporary, target)
      } catch (writeError: any) {
        await fs.unlink(temporary).catch(() => undefined)
        if (writeError?.code === 'EEXIST') await this.verifyImmutableTarget(target, input)
        else throw writeError
      }
      await this.verifyImmutableTarget(target, input)
    }
    return { storageObjectRef, sha256: input.sha256, sizeBytes: input.sizeBytes }
  }

  async inspectStaging(input: { storageObjectRef: string; sha256: string; sizeBytes: number }) {
    if (!HASH.test(input.sha256) || !Number.isSafeInteger(input.sizeBytes) || input.sizeBytes < 0 || input.sizeBytes > this.maxBytes) throw new Error('DOCUMENT_VERSION_SOURCE_INVALID_METADATA')
    const stagingRoot = await this.realRoot(this.stagingRoot(), 'DOCUMENT_VERSION_SOURCE_STAGING_ROOT_REQUIRED')
    const trustedPath = await this.resolveStagingFile(stagingRoot, input.storageObjectRef)
    const source = await fs.readFile(trustedPath)
    if (source.length !== input.sizeBytes || source.length > this.maxBytes || createHash('sha256').update(source).digest('hex') !== input.sha256) throw new Error('DOCUMENT_VERSION_SOURCE_CONTENT_MISMATCH')
    return { trustedPath, expectedStorageObjectRef: `sha256/${input.sha256.slice(0, 2)}/${input.sha256}`, sha256: input.sha256, sizeBytes: input.sizeBytes }
  }

  async authorizeStagingCleanup(storageObjectRef: string) {
    const stagingRoot = await this.realRoot(this.stagingRoot(), 'DOCUMENT_VERSION_SOURCE_STAGING_ROOT_REQUIRED')
    await this.resolveStagingFile(stagingRoot, storageObjectRef)
    const authorizationRef = `document-staging-cleanup:${randomUUID()}`
    this.stagingCleanupCapabilities.set(authorizationRef, storageObjectRef)
    return Object.freeze({ storageObjectRef, authorizationRef })
  }

  async cleanupStaging(input: { storageObjectRef: string; authorization: { storageObjectRef: string; authorizationRef: string } }): Promise<void> {
    if (input.authorization?.storageObjectRef !== input.storageObjectRef || this.stagingCleanupCapabilities.get(input.authorization?.authorizationRef) !== input.storageObjectRef) {
      throw new Error('DOCUMENT_VERSION_SOURCE_STAGING_CLEANUP_UNAUTHORIZED')
    }
    this.stagingCleanupCapabilities.delete(input.authorization.authorizationRef)
    const stagingRoot = await this.realRoot(this.stagingRoot(), 'DOCUMENT_VERSION_SOURCE_STAGING_ROOT_REQUIRED')
    const target = await this.resolveStagingPath(stagingRoot, input.storageObjectRef)
    await fs.unlink(target).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'ENOENT') throw error
    })
  }

  async authorizeCleanup(storageObjectRef: string) {
    const sourceRoot = await this.realRoot(this.sourceRoot(), 'DOCUMENT_VERSION_SOURCE_ROOT_REQUIRED')
    await this.resolveObjectPath(sourceRoot, storageObjectRef, false)
    const authorizationRef = `document-source-cleanup:${randomUUID()}`
    this.cleanupCapabilities.set(authorizationRef, storageObjectRef)
    return Object.freeze({ storageObjectRef, authorizationRef })
  }

  async cleanupUnbound(input: { storageObjectRef: string; authorization: { storageObjectRef: string; authorizationRef: string } }): Promise<void> {
    if (input.authorization?.storageObjectRef !== input.storageObjectRef || this.cleanupCapabilities.get(input.authorization?.authorizationRef) !== input.storageObjectRef) {
      throw new Error('DOCUMENT_VERSION_SOURCE_CLEANUP_UNAUTHORIZED')
    }
    this.cleanupCapabilities.delete(input.authorization.authorizationRef)
    const sourceRoot = await this.realRoot(this.sourceRoot(), 'DOCUMENT_VERSION_SOURCE_ROOT_REQUIRED')
    const target = await this.resolveObjectPath(sourceRoot, input.storageObjectRef, false)
    try {
      const stat = await fs.lstat(target)
      if (!stat.isFile() || stat.isSymbolicLink()) throw new Error('DOCUMENT_VERSION_SOURCE_OBJECT_INVALID')
      await fs.unlink(target)
    } catch (error: any) {
      if (error?.code !== 'ENOENT') throw error
    }
  }

  async resolveImmutablePath(storageObjectRef: string, readerScope?: string): Promise<{ trustedPath: string; sizeBytes: number }> {
    const sourceRoot = await this.realRoot(this.sourceRoot(), 'DOCUMENT_VERSION_SOURCE_ROOT_REQUIRED')
    const target = await this.resolveObjectPath(sourceRoot, storageObjectRef, false)
    const stat = await fs.lstat(target)
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size > this.maxBytes) throw new Error('DOCUMENT_VERSION_SOURCE_OBJECT_INVALID')
    const actual = await fs.realpath(target)
    if (!this.isInside(sourceRoot, actual)) throw new Error('DOCUMENT_VERSION_SOURCE_OBJECT_ESCAPE')
    const sourceHash = storageObjectRef.split('/')[2]
    if (readerScope) await verifyReaderFile(actual, stat.size, sourceHash, readerScope)
    else await this.verifyImmutableTarget(actual, { sha256: sourceHash, sizeBytes: stat.size })
    return { trustedPath: actual, sizeBytes: stat.size }
  }

  async openImmutableRead(storageObjectRef: string): Promise<{ stream: Readable; sizeBytes: number }> {
    const { trustedPath, sizeBytes } = await this.resolveImmutablePath(storageObjectRef)
    return { stream: createReadStream(trustedPath, { autoClose: true }), sizeBytes }
  }

  private legacySourceRoot() {
    return this.configuredLegacySourceRoot ?? process.env.DOCUMENT_VERSION_BACKFILL_SOURCE_ROOT ?? ''
  }

  private incomingRoot() {
    return this.configuredIncomingRoot ?? process.env.DOCUMENT_VERSION_SOURCE_INCOMING_ROOT ?? ''
  }

  private stagingRoot() {
    return this.configuredStagingRoot ?? process.env.DOCUMENT_VERSION_SOURCE_STAGING_ROOT ?? ''
  }

  private sourceRoot() {
    return this.configuredSourceRoot ?? process.env.DOCUMENT_VERSION_SOURCE_ROOT ?? ''
  }

  private readMaxBytes() {
    const configured = process.env.DOCUMENT_VERSION_SOURCE_MAX_BYTES
    if (!configured) return DEFAULT_MAX_BYTES
    const value = Number(configured)
    if (!Number.isSafeInteger(value) || value < 1) throw new Error('DOCUMENT_VERSION_SOURCE_MAX_BYTES_INVALID')
    return value
  }

  private async realRoot(value: string, missingCode: string) {
    if (!value) throw new Error(missingCode)
    const root = await fs.realpath(value).catch(() => { throw new Error(missingCode) })
    const stat = await fs.lstat(root)
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('DOCUMENT_VERSION_SOURCE_ROOT_INVALID')
    return root
  }

  private async resolveStagingFile(root: string, storageObjectRef: string) {
    const target = await this.resolveStagingPath(root, storageObjectRef)
    const stat = await fs.lstat(target)
    if (!stat.isFile() || stat.isSymbolicLink()) throw new Error('DOCUMENT_VERSION_SOURCE_STAGING_FILE_INVALID')
    const actual = await fs.realpath(target)
    if (!this.isInside(root, actual)) throw new Error('DOCUMENT_VERSION_SOURCE_STAGING_ESCAPE')
    return actual
  }

  private async resolveStagingPath(root: string, storageObjectRef: string) {
    if (!storageObjectRef.startsWith('staging/')) throw new Error('DOCUMENT_VERSION_SOURCE_STAGING_REF_INVALID')
    return this.resolveInside(root, storageObjectRef.slice('staging/'.length))
  }

  private async resolveIncomingFile(root: string, incomingPath: string) {
    const resolved = resolve(incomingPath)
    const stat = await fs.lstat(resolved)
    if (!stat.isFile() || stat.isSymbolicLink()) throw new Error('DOCUMENT_VERSION_SOURCE_INCOMING_FILE_INVALID')
    const actual = await fs.realpath(resolved)
    // macOS exposes temporary files through both /var and /private/var.
    // Compare canonical paths so an in-root upload is not rejected merely
    // because the configured root was realpathed before the incoming file.
    if (!this.isInside(root, actual)) throw new Error('DOCUMENT_VERSION_SOURCE_INCOMING_ESCAPE')
    return actual
  }

  private async resolveLegacyFile(root: string, legacyPath: string) {
    const parts = legacyPath.split('/')
    if (legacyPath.includes('\\') || parts.some((part, index) => (!part && !(isAbsolute(legacyPath) && index === 0)) || part === '.' || part === '..')) {
      throw new Error('DOCUMENT_VERSION_BACKFILL_SOURCE_PATH_INVALID')
    }
    const resolved = resolve(root, legacyPath)
    const stat = await fs.lstat(resolved)
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size > this.maxBytes) throw new Error('DOCUMENT_VERSION_BACKFILL_SOURCE_FILE_INVALID')
    const actual = await fs.realpath(resolved)
    if (!this.isInside(root, actual)) throw new Error('DOCUMENT_VERSION_BACKFILL_SOURCE_ESCAPE')
    return actual
  }

  private async resolveObjectPath(root: string, storageObjectRef: string, createParent: boolean) {
    const parts = storageObjectRef.split('/')
    if (parts.length !== 3 || parts[0] !== 'sha256' || parts[1].length !== 2 || !HASH.test(parts[2]) || parts[1] !== parts[2].slice(0, 2)) {
      throw new Error('DOCUMENT_VERSION_SOURCE_OBJECT_REF_INVALID')
    }
    const parent = await this.resolveInside(root, `${parts[0]}/${parts[1]}`)
    if (createParent) await fs.mkdir(parent, { recursive: true, mode: 0o700 })
    const resolvedParent = await fs.realpath(parent).catch(() => { throw new Error('DOCUMENT_VERSION_SOURCE_OBJECT_PARENT_INVALID') })
    if (!this.isInside(root, resolvedParent)) throw new Error('DOCUMENT_VERSION_SOURCE_OBJECT_ESCAPE')
    const parentStat = await fs.lstat(resolvedParent)
    if (!parentStat.isDirectory() || parentStat.isSymbolicLink()) throw new Error('DOCUMENT_VERSION_SOURCE_OBJECT_PARENT_INVALID')
    return this.resolveInside(resolvedParent, parts[2])
  }

  private async resolveInside(root: string, path: string) {
    if (!path || path.includes('\\') || path.split('/').some(part => !part || part === '.' || part === '..')) throw new Error('DOCUMENT_VERSION_SOURCE_PATH_INVALID')
    const target = resolve(root, path)
    if (!this.isInside(root, target)) throw new Error('DOCUMENT_VERSION_SOURCE_PATH_ESCAPE')
    return target
  }

  private isInside(root: string, target: string) {
    const result = relative(root, target)
    return result === '' || (!result.startsWith(`..${sep}`) && result !== '..' && !result.startsWith(sep))
  }

  private async verifyImmutableTarget(target: string, input: { sha256: string; sizeBytes: number }) {
    const stat = await fs.lstat(target)
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size !== input.sizeBytes || stat.size > this.maxBytes) throw new Error('DOCUMENT_VERSION_SOURCE_OBJECT_MISMATCH')
    const digest = createHash('sha256')
    for await (const chunk of createReadStream(target)) digest.update(chunk)
    if (digest.digest('hex') !== input.sha256) throw new Error('DOCUMENT_VERSION_SOURCE_OBJECT_MISMATCH')
  }
}
