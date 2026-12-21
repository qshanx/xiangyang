import { createHash } from 'node:crypto'
import { constants } from 'node:fs'
import { mkdir, open, rename, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { PrismaClient } from '@prisma/client'
import sharp = require('sharp')
import { coachComponentAccess } from './coach-component-request'
import { verifiedComponentRoutes, agentComponentRoutes } from '../rag/coach-component.prompt'
import { readCoachAgentState } from './coach-agent-state'
import { illustrationPrompt, type IllustrationChoice } from '../learning-core/coach-agent/coach-illustration-tool'
import { coachImageTransport } from './coach-image-transport'
import { trialGrant } from './coach-illustration-trial'
import { dailyGrant } from './coach-illustration-daily'
import { MAX_SOURCE_IMAGE_BYTES } from './wrong-question-source-image'

type Coach = 'learning' | 'wrong'
type Owner = { userId: number; coach: Coach; target: number; turn: number | string; routes: string[]; modelId?: number; photoStudyOrigin?: boolean }

// An existing image transport is not permission to spend. Require a distinct,
// finite, operator-verified grant. All instances must share the private volume.
function grant(userId: number, coach: Coach) {
  try {
    const raw = process.env.COACH_ILLUSTRATION_GRANT
    const verifiedRoute = process.env.COACH_IMAGE_VERIFIED_ROUTE
    const gateway = coachImageTransport()
    if (!raw || !verifiedRoute || !gateway || !coachComponentAccess(userId)[coach]) return
    const g = JSON.parse(raw)
    if (typeof g.verifiedRevision !== 'string' || !/^[a-f0-9]{64}$/.test(g.verifiedRevision) ||
        typeof g.provider !== 'string' || !/^[a-z][a-z0-9-]{0,63}$/.test(g.provider) ||
        typeof g.id !== 'string' || !/^[a-zA-Z0-9_-]{1,48}$/.test(g.id) ||
        !Number.isSafeInteger(g.expiresAt) || !/^[1-9]\d{9}$/.test(String(g.expiresAt)) || g.expiresAt <= Math.floor(Date.now() / 1000) ||
        !Number.isSafeInteger(g.maxImages) || g.maxImages < 1 || g.maxImages > 64 ||
        !Array.isArray(g.userIds) || !g.userIds.includes(userId) || !g.userIds.every((id: unknown) => typeof id === 'number' && Number.isSafeInteger(id) && id > 0)) return
    // The manual endpoint does not provide a proof of funding or of its
    // upstream. Check the operator's independent, short-lived route record.
    const route = JSON.parse(verifiedRoute)
    if (route.protocol !== 'xiangyang-sol-image-v1' || route.origin !== gateway.origin ||
        route.billing !== true || route.n !== 1 || route.retries !== 0 ||
        typeof g.verifiedModel !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/.test(g.verifiedModel) ||
        route.provider !== g.provider || route.model !== g.verifiedModel || route.revision !== g.verifiedRevision ||
        !Number.isSafeInteger(route.expiresAt) || !/^[1-9]\d{9}$/.test(String(route.expiresAt)) ||
        route.expiresAt <= Math.floor(Date.now() / 1000)) return
    return { id: g.id as string, raw, verifiedRoute, count: g.maxImages as number, directory: join(gateway.directory, 'illustrations'), gateway,
      allowed: (): boolean => {
        const next = grant(userId, coach)
        return next?.raw === raw && next.verifiedRoute === verifiedRoute && gateway.current()
      } }
  } catch { return }
}

async function unclaimed(path: string) {
  try { await stat(path); return false } catch (e) { return (e as NodeJS.ErrnoException).code === 'ENOENT' }
}
async function reserve(directory: string) {
  try { await mkdir(directory, { mode: 0o700 }); return true }
  catch (e) { if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e; return false }
}

async function scopedGrant(db: PrismaClient, userId: number, coach: Coach, target: number, reading = false) {
  const daily = await dailyGrant(db, userId, coach, target, reading)
  if (daily !== undefined) return daily && { ...daily, mode: 'daily' as const }
  const trial = await trialGrant(db, userId, coach, target)
  return trial && { ...trial, mode: 'trial' as const }
}

async function committed(db: PrismaClient, userId: number, reference: string, scope?: { modelId: number; route: string }) {
  const [coach, target] = reference.split('.')
  const id = Number(target)
  if (!Number.isSafeInteger(id) || id <= 0 || id > 2147483647) return false
  const matches = (value: unknown, completedAt?: number) => {
    try {
      const state = readCoachAgentState(value)
      if (state?.status !== 'completed' || state.ui.illustration !== reference || !state.binding) return false
      const verified = verifiedComponentRoutes()
      const routes = agentComponentRoutes(state.binding)
      if (!routes.every(key => verified.has(key))) return false
      if (scope && (state.binding.primary.modelId !== scope.modelId || routes.length !== 1 || routes[0] !== scope.route)) return false
      return { completedAt: completedAt ?? state.illustrationRequestedAt }
    } catch { return false } // Historical or malformed bindings must not authorize an image.
  }
  if (coach === 'learning') {
    const message = await db.chatMessage.findFirst({ where: { sessionId: id, role: 'assistant', contentType: null,
      session: { userId, status: 1 }, agentState: { path: ['ui', 'illustration'], equals: reference } }, select: { agentState: true } })
    return matches(message?.agentState)
  }
  const row = await db.wrongQuestion.findFirst({ where: { id, userId, ...(scope ? {} : { photoStudyCandidate: null }) },
    select: { coachingState: true } })
  const conversation = (row?.coachingState as { conversation?: { messages?: unknown[] } } | null)?.conversation
  if (!Array.isArray(conversation?.messages)) return false
  for (const item of conversation.messages) {
    const message = item as { role?: string; status?: string; updatedAt?: number; agentState?: unknown }
    if (message?.role !== 'assistant' || message.status !== 'complete') continue
    const saved = matches(message.agentState, message.updatedAt)
    if (saved) return saved
  }
  return false
}

async function cleanPng(data: Buffer) {
  if (data.toString('hex', 0, 8) !== '89504e470d0a1a0a') throw Error('format')
  const decoder = sharp(data, { limitInputPixels: 1024 * 1024, failOn: 'warning' })
  const meta = await decoder.metadata()
  if (meta.format !== 'png' || meta.width !== 1024 || meta.height !== 1024 || (meta.pages ?? 1) !== 1) throw Error('dimensions')
  return decoder.png().toBuffer()
}

export async function prepareIllustration(db: PrismaClient, owner: Owner, signal?: AbortSignal) {
  const { userId, coach, target, turn, routes } = owner
  if (!Number.isSafeInteger(target) || target <= 0 || !turn || !routes.length) return
  const regular = owner.photoStudyOrigin ? undefined : grant(userId, coach)
  const g = regular ?? await scopedGrant(db, userId, coach, target).catch(() => undefined)
  if (!g) return
  const scoped = 'claim' in g ? g : undefined
  if (scoped && (scoped.claimed || scoped.modelId !== owner.modelId || routes.length !== 1 || scoped.route !== routes[0])) return
  const allowed = () => g.allowed() && routes.every(key => verifiedComponentRoutes().has(key))
  const digest = createHash('sha256').update(JSON.stringify([userId, coach, target, turn])).digest('hex')
  const reference = [coach, target, digest].join('.')
  const folder = join(g.directory, digest)
  const account = createHash('sha256').update(String(userId)).digest('hex')
  const coachSlot = join(g.directory, 'once-' + g.id + '-' + coach + '-' + account)
  const slot = (i: number) => join(g.directory, 'grant-' + g.id + '-' + i)
  const claim = async () => {
    if ('claim' in g) return g.claim(reference)
    if (!await reserve(coachSlot)) return false
    for (let i = 0; i < g.count; i++) if (await reserve(slot(i))) return true
    return false
  }
  try {
    if (!allowed() || signal?.aborted || !await unclaimed(folder)) return
    if ('count' in g && (!await unclaimed(coachSlot) || !await unclaimed(slot(g.count - 1)))) return
    if (!allowed() || signal?.aborted) return

    // Called only after the owner committed a completed message. A failure,
    // interrupted process or lost response never releases a possibly spent slot.
    const start = async (choice: IllustrationChoice) => {
      const prompt = illustrationPrompt(choice)
      if (!prompt || !allowed() || signal?.aborted || !await committed(db, userId, reference, scoped)) return
      await mkdir(g.directory, { recursive: true, mode: 0o700 })
      if (!await reserve(folder)) return
      try {
        if (!allowed() || signal?.aborted || !await claim()) return
        const stillOwned = async () => await committed(db, userId, reference, scoped)
          && (!scoped || await scoped.current(reference)) && allowed()
        if (!await stillOwned() || signal?.aborted || (scoped?.mode === 'daily' && !scoped.sameDay())) return
        const png = await cleanPng(await g.gateway.generate(prompt))
        if (!await stillOwned()) return
        await writeFile(join(folder, 'clean.tmp'), png, { flag: 'wx', mode: 0o600 })
        await rename(join(folder, 'clean.tmp'), join(folder, 'context.png'))
      } finally {
        await writeFile(join(folder, 'finished'), '', { flag: 'wx', mode: 0o600 })
      }
    }
    return { reference, allowed, start: (choice: IllustrationChoice) => start(choice).catch(() => undefined) }
  } catch { return }
}

// GET is a read only operation, including after a failed generation or restart.
export async function readIllustration(db: PrismaClient, userId: number, reference: string) {
  if (!/^(learning|wrong)\.[1-9]\d{0,9}\.[a-f0-9]{64}$/.test(reference)) return
  const [coach, target, digest] = reference.split('.')
  if (Number(target) > 2147483647) return
  const g = grant(userId, coach as Coach) ?? await scopedGrant(db, userId, coach as Coach, Number(target), true).catch(() => undefined)
  if (!g) return
  const scoped = 'claim' in g ? g : undefined
  const saved = await committed(db, userId, reference, scoped)
  if (!saved || !g.allowed()) return
  const allowed = async (pending = false) => {
    if (scoped?.mode === 'daily') return await scoped.current(reference, pending, saved.completedAt) && g.allowed()
    return (!scoped || await scoped.current(reference, pending)) && g.allowed()
  }
  const folder = join(g.directory, digest)
  try {
    const file = await open(join(folder, 'context.png'), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
    try {
      const info = await file.stat()
      if (info.isFile() && info.size > 0 && info.size <= MAX_SOURCE_IMAGE_BYTES) {
        const data = await file.readFile()
        if (await allowed()) return data
      }
    } finally { await file.close() }
  } catch {
    if (!await unclaimed(join(folder, 'finished')) || !await allowed(true)) return
    return 'pending' as const
  }
}
