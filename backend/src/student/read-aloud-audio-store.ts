import { createHash, randomUUID } from 'node:crypto'
import { constants } from 'node:fs'
import { lstat, mkdir, open, readdir, realpath, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

type Audio = { audio: Uint8Array; contentType: string }
const TTL_MS = 7 * 24 * 60 * 60_000
const MAX_BYTES = 20 * 1024 * 1024

/** Private, rebuildable speech cache. Message authorization remains in the service. */
export class ReadAloudAudioStore {
  private nextCleanup = 0
  constructor(private readonly prisma: any, private readonly root = process.env.LEARNING_ASSET_STORAGE_ROOT) {}
  private get enabled() { return Boolean(this.root && this.prisma.readAloudAudio) }
  private async directory() {
    const parent = await realpath(this.root!)
    const directory = join(parent, '.read-aloud')
    await mkdir(directory, { recursive: true, mode: 0o700 })
    if (await realpath(directory) !== directory) throw new Error('read_aloud_storage_invalid')
    return directory
  }
  private validKey(key: string) { return /^[a-f0-9]{64}$/.test(key) }
  async get(cacheKey: string, ownerId: number): Promise<Audio | undefined> {
    if (!this.enabled || !this.validKey(cacheKey)) return
    await this.cleanup()
    const row = await this.prisma.readAloudAudio.findUnique({ where: { cacheKey } })
    if (!row || row.ownerId !== ownerId || row.status !== 'ready' || row.expiresAt.getTime() <= Date.now()
      || !/^[a-f0-9-]{36}\.audio$/.test(row.objectKey) || row.sizeBytes <= 0 || row.sizeBytes > MAX_BYTES) return
    try {
      const file = await open(join(await this.directory(), row.objectKey), constants.O_RDONLY | constants.O_NOFOLLOW)
      try {
        const stat = await file.stat()
        if (!stat.isFile() || stat.size !== row.sizeBytes) return
        const audio = await file.readFile()
        if (audio.length !== row.sizeBytes || createHash('sha256').update(audio).digest('hex') !== row.sha256) return
        return { audio: new Uint8Array(audio), contentType: row.contentType }
      } finally { await file.close() }
    } catch (error: any) {
      if (['ENOENT', 'ELOOP'].includes(error?.code)) return
      throw error
    }
  }
  async put(cacheKey: string, ownerId: number, value: Audio) {
    if (!this.enabled || !this.validKey(cacheKey) || !value.audio.length || value.audio.length > MAX_BYTES) return
    const directory = await this.directory()
    const objectKey = `${randomUUID()}.audio`
    const temporary = join(directory, `${objectKey}.tmp`)
    const target = join(directory, objectKey)
    try {
      await writeFile(temporary, value.audio, { mode: 0o600, flag: 'wx' })
      await rename(temporary, target)
      const row = {
        cacheKey, ownerId, objectKey, status: 'ready', contentType: value.contentType,
        sizeBytes: value.audio.length, sha256: createHash('sha256').update(value.audio).digest('hex'),
        expiresAt: new Date(Date.now() + TTL_MS),
      }
      const previous = await this.prisma.readAloudAudio.findUnique({ where: { cacheKey } })
      await this.prisma.readAloudAudio.upsert({ where: { cacheKey }, create: row, update: row })
      if (previous && previous.objectKey !== objectKey && /^[a-f0-9-]{36}\.audio$/.test(previous.objectKey)) {
        await rm(join(directory, previous.objectKey), { force: true }).catch(() => {})
      }
    } catch (error) {
      await rm(target, { force: true })
      throw error
    } finally { await rm(temporary, { force: true }) }
  }
  private async cleanup() {
    if (this.nextCleanup > Date.now()) return
    this.nextCleanup = Date.now() + 60 * 60_000
    const expired = await this.prisma.readAloudAudio.findMany({ where: { expiresAt: { lt: new Date() } }, take: 100 })
    const directory = await this.directory()
    for (const row of expired) {
      // Conditional deletion cannot remove a concurrent refreshed entry.
      const result = await this.prisma.readAloudAudio.deleteMany({ where: { cacheKey: row.cacheKey, objectKey: row.objectKey, expiresAt: row.expiresAt } })
      if (result.count && /^[a-f0-9-]{36}\.audio$/.test(row.objectKey)) await rm(join(directory, row.objectKey), { force: true })
    }
    // Remove old unreferenced objects left by crashes, replacement races or user deletion.
    for (const key of await readdir(directory)) {
      if (!/^[a-f0-9-]{36}\.audio(?:\.tmp)?$/.test(key)) continue
      const path = join(directory, key)
      const stat = await lstat(path).catch(() => undefined)
      if (!stat?.isFile() || stat.mtimeMs > Date.now() - TTL_MS) continue
      const referenced = await this.prisma.readAloudAudio.findMany({ where: { objectKey: key }, take: 1 })
      if (!referenced.length) await rm(path, { force: true })
    }
  }
}
