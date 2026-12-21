import type { CoachIllustrationPolicy, Prisma, PrismaClient } from '@prisma/client'
import { join } from 'node:path'
import { verifiedComponentRoutes } from '../rag/coach-component.prompt'
import { coachComponentAccess } from './coach-component-request'
import { coachImageTransport } from './coach-image-transport'

const perStudent = 2
const perSite = 64
const policyId = 1
const agentRoute = (revision: string) => 'agent:coach-deepseek:deepseek-flash:' + revision
const beijingDay = () => new Date(new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10))

// Never infer spending permission from a rendering flag, a trial or the
// manual image button. A separately enabled policy pins both routes.
function channel() {
  if (process.env.COACH_COMPONENTS_V1_AUDIENCE !== 'all'
    || process.env.COACH_ILLUSTRATION_GRANT !== undefined || process.env.COACH_IMAGE_VERIFIED_ROUTE !== undefined) return
  return coachImageTransport()
}

export function dailyChannel(userId: number, revision: string) {
  const access = coachComponentAccess(userId)
  if (access.learning && access.wrong && verifiedComponentRoutes().has(agentRoute(revision))) return channel()
}

export async function dailyPolicyRevision(db: PrismaClient) {
  const row = await db.coachIllustrationPolicy.findUnique({ where: { id: policyId }, select: { revision: true } })
  return row?.revision ?? null
}

export async function setDailyPolicy(db: PrismaClient, updatedBy: number, binding?: {
  expectedRevision: number | null; modelId: number; routeRevision: string; imageOrigin: string
}) {
  const data = { updatedBy, updatedAt: new Date(Date.now()), enabled: !!binding, modelId: binding?.modelId ?? null,
    routeRevision: binding?.routeRevision ?? null, imageOrigin: binding?.imageOrigin ?? null }
  const update = { ...data, revision: { increment: 1 } }
  if (!binding) {
    await db.coachIllustrationPolicy.upsert({ where: { id: policyId }, create: { id: policyId, ...data }, update })
    return true
  }
  // A stop during a remote preflight wins, including before the very first
  // activation. Do not hold a database lock while waiting for the gateway.
  const result = binding.expectedRevision === null
    ? await db.coachIllustrationPolicy.createMany({ data: [{ id: policyId, ...data }], skipDuplicates: true })
    : await db.coachIllustrationPolicy.updateMany({ where: { id: policyId, revision: binding.expectedRevision }, data: update })
  return result.count === 1
}

function usable(policy: CoachIllustrationPolicy | null) {
  if (!policy?.enabled || !policy.modelId || !policy.routeRevision) return
  const gateway = channel()
  const route = agentRoute(policy.routeRevision)
  if (gateway && policy.imageOrigin === gateway.origin && verifiedComponentRoutes().has(route)) {
    return { gateway, route, modelId: policy.modelId }
  }
}

async function slots(db: Prisma.TransactionClient, userId: number, usageDate: Date) {
  // At most 64 small rows per day. Both slot ranges also have database
  // constraints so even a racing or restarted worker cannot exceed the caps.
  const rows = await db.coachIllustrationRequest.findMany({ where: { usageDate }, select: { userId: true } })
  const student = rows.filter(row => row.userId === userId).length
  if (student < perStudent && rows.length < perSite) return { userSlot: student + 1, siteSlot: rows.length + 1 }
}

export async function dailyStatus(db: PrismaClient, userId: number) {
  const policy = await db.coachIllustrationPolicy.findUnique({ where: { id: policyId } })
  const ready = !!usable(policy)
  const access = coachComponentAccess(userId)
  return { enabled: !!policy?.enabled, learning: ready && access.learning, wrong: ready && access.wrong,
    perStudent, perSite, available: ready && !!(access.learning || access.wrong) && !!await slots(db, userId, beijingDay()) }
}

async function owns(db: PrismaClient, userId: number, coach: 'learning' | 'wrong', id: number) {
  const student = await db.user.findFirst({ where: { id: userId, status: 1, roles: { some: { role: { name: 'student' } } } }, select: { id: true } })
  if (!student) return false
  if (coach === 'learning') {
    return !!await db.chatSession.findFirst({ where: { id, userId, status: 1 }, select: { id: true } })
  }
  return !!await db.wrongQuestion.findFirst({ where: { id, userId, photoSupersededAt: null, OR: [
    { photoStudyCandidate: null },
    { photoStudyCandidate: { status: 'collected', session: null, batch: { userId } } },
  ] }, select: { id: true } })
}

export async function dailyGrant(db: PrismaClient, userId: number, coach: 'learning' | 'wrong', target: number, reading: boolean) {
  if (!channel()) return
  const policy = await db.coachIllustrationPolicy.findUnique({ where: { id: policyId } })
  if (!policy?.enabled) return
  const binding = usable(policy)
  if (!binding || !coachComponentAccess(userId)[coach] || !await owns(db, userId, coach, target)) return null
  const { gateway } = binding
  const allowed = () => gateway.current() && !!usable(policy) && coachComponentAccess(userId)[coach]
  const usageDate = beijingDay()
  const sameDay = () => beijingDay().getTime() === usageDate.getTime()
  const scope = async () => allowed() && !!await db.coachIllustrationPolicy.findFirst({
    where: { id: policyId, revision: policy.revision, enabled: true }, select: { id: true },
  }) && await owns(db, userId, coach, target)
  const claim = async (reference: string) => {
    if (!await scope() || !sameDay()) return false
    return db.$transaction(async tx => {
      // Serialize only the reservation, never hold a DB lock over image I/O.
      const [locked] = await tx.$queryRaw<Array<{ revision: number }>>`
        SELECT revision FROM coach_illustration_policies WHERE id = ${policyId} AND enabled FOR UPDATE`
      if (locked?.revision !== policy.revision || !allowed() || !sameDay()) return false
      const slot = await slots(tx, userId, usageDate)
      if (!slot || !sameDay()) return false
      const saved = await tx.coachIllustrationRequest.createMany({ skipDuplicates: true,
        data: [{ reference, userId, usageDate, ...slot, claimedAt: new Date(Date.now()) }] })
      return saved.count === 1
    })
  }
  const current = async (reference: string, pending = false, completedAt?: number) => {
    if (!await scope()) return false
    const row = await db.coachIllustrationRequest.findUnique({ where: { reference } })
    if (row) return row.userId === userId && (!pending || Date.now() - row.claimedAt.getTime() < 120_000)
    // The first read can precede reservation. Only a newly completed reply
    // under this policy may wait, irrespective of how long the answer took.
    const now = Date.now()
    return pending && completedAt !== undefined && Number.isSafeInteger(completedAt)
      && completedAt >= policy.updatedAt.getTime() && completedAt <= now && now - completedAt < 120_000
  }
  return { ...binding, id: 'daily', directory: join(gateway.directory, 'illustrations', 'daily'),
    claimed: !reading && !await slots(db, userId, usageDate), allowed, claim, current, sameDay }
}
