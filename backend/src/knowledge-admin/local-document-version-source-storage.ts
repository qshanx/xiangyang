import { createHash, randomUUID } from 'node:crypto'
import { promises as fs } from 'node:fs'
import { dirname, relative, resolve, sep } from 'node:path'
import type { DocumentVersionSourceStorage } from './document-versioning.ports'

const DEFAULT_MAX_BYTES = 128 * 1024 * 1024
const HASH = /^[a-f0-9]{64}$/

/**
 * Private filesystem adapter for the versioned import path.  It deliberately
 * knows nothing about document references: DocumentVersioning authorizes a
 * cleanup before this adapter receives it.
 */
export class LocalDocumentVersionSourceStorage implements DocumentVersionSourceStorage {
  private readonly stagingRoot: string
  private readonly sourceRoot: string
  private readonly maxBytes: number
  private readonly cleanupCapabilities = new Map<string, string>()

  constructor(options: { stagingRoot?: string; sourceRoot?: string; maxBytes?: number } = {}) {
    this.stagingRoot = options.stagingRoot ?? process.env.DOCUMENT_VERSION_SOURCE_STAGING_ROOT ?? ''
    this.sourceRoot = options.sourceRoot ?? process.env.DOCUMENT_VERSION_SOURCE_ROOT ?? ''
    this.maxBytes = options.maxBytes ?? this.readMaxBytes()
  }

  async stageImmutable(input: { storageObjectRef: string; sha256: string; sizeBytes: number; bytes?: Buffer }) {
    if (!HASH.test(input.sha256) || !Number.isSafeInteger(input.sizeBytes) || input.sizeBytes < 0 || input.sizeBytes > this.maxBytes) {
      throw new Error('DOCUMENT_VERSION_SOURCE_INVALID_METADATA')
    }
    if (input.bytes !== undefined) throw new Error('DOCUMENT_VERSION_SOURCE_STAGING_FILE_REQUIRED')

    const inspected = await this.inspectStaging(input)
    const sourceRoot = await this.realRoot(this.sourceRoot, 'DOCUMENT_VERSION_SOURCE_ROOT_REQUIRED')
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
    const stagingRoot = await this.realRoot(this.stagingRoot, 'DOCUMENT_VERSION_SOURCE_STAGING_ROOT_REQUIRED')
    const trustedPath = await this.resolveStagingFile(stagingRoot, input.storageObjectRef)
    const source = await fs.readFile(trustedPath)
    if (source.length !== input.sizeBytes || source.length > this.maxBytes || createHash('sha256').update(source).digest('hex') !== input.sha256) throw new Error('DOCUMENT_VERSION_SOURCE_CONTENT_MISMATCH')
    return { trustedPath, expectedStorageObjectRef: `sha256/${input.sha256.slice(0, 2)}/${input.sha256}`, sha256: input.sha256, sizeBytes: input.sizeBytes }
  }

  async authorizeCleanup(storageObjectRef: string) {
    const sourceRoot = await this.realRoot(this.sourceRoot, 'DOCUMENT_VERSION_SOURCE_ROOT_REQUIRED')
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
    const sourceRoot = await this.realRoot(this.sourceRoot, 'DOCUMENT_VERSION_SOURCE_ROOT_REQUIRED')
    const target = await this.resolveObjectPath(sourceRoot, input.storageObjectRef, false)
    try {
      const stat = await fs.lstat(target)
      if (!stat.isFile() || stat.isSymbolicLink()) throw new Error('DOCUMENT_VERSION_SOURCE_OBJECT_INVALID')
      await fs.unlink(target)
    } catch (error: any) {
      if (error?.code !== 'ENOENT') throw error
    }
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
    if (!storageObjectRef.startsWith('staging/')) throw new Error('DOCUMENT_VERSION_SOURCE_STAGING_REF_INVALID')
    const target = await this.resolveInside(root, storageObjectRef.slice('staging/'.length))
    const stat = await fs.lstat(target)
    if (!stat.isFile() || stat.isSymbolicLink()) throw new Error('DOCUMENT_VERSION_SOURCE_STAGING_FILE_INVALID')
    const actual = await fs.realpath(target)
    if (!this.isInside(root, actual)) throw new Error('DOCUMENT_VERSION_SOURCE_STAGING_ESCAPE')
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
    const bytes = await fs.readFile(target)
    if (createHash('sha256').update(bytes).digest('hex') !== input.sha256) throw new Error('DOCUMENT_VERSION_SOURCE_OBJECT_MISMATCH')
  }
}
