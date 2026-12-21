import type { CoachPresentationCheck, PrismaClient } from '@prisma/client'
import { join } from 'node:path'
import { verifiedComponentRoutes } from '../rag/coach-component.prompt'
import { coachComponentAccess } from './coach-component-request'
import { coachImageTransport } from './coach-image-transport'

// Single, non-renewable acceptance window. Not an image provider attestation.
export const imageTrialCampaign = 'coach-illustration-20261221'
export const imageTrialCutoff = Date.parse('2026-12-22T04:00:00.000Z')
export const imageTrialDuration = 30 * 60_000
const route = (revision: string) => 'agent:coach-deepseek:deepseek-flash:' + revision
const available = () => Date.now() < imageTrialCutoff && process.env.COACH_ILLUSTRATION_GRANT === undefined
  && process.env.COACH_IMAGE_VERIFIED_ROUTE === undefined

export function trialReady(userId: number, revision: string) {
  const access = coachComponentAccess(userId)
  return available() && access.learning && access.wrong && verifiedComponentRoutes().has(route(revision)) && !!coachImageTransport()
}

export async function trialOwner(db: PrismaClient, userId: number, wrongQuestionId: number) {
  const user = await db.user.findFirst({ where: { id: userId, status: 1,
    AND: ['admin_super', 'student'].map(name => ({ roles: { some: { role: { name } } } })) }, select: { id: true } })
  return !!user && !!await db.wrongQuestion.findFirst({ where: { id: wrongQuestionId, userId,
    photoSupersededAt: null, OR: [
      { photoStudyCandidate: null },
      { photoStudyCandidate: { status: 'collected', session: null, batch: { userId } } },
    ] }, select: { id: true } })
}

export function trialState(row: CoachPresentationCheck | null) {
  if (!row) return { state: 'inactive' }
  if (row.revokedAt) return { state: 'revoked' }
  const until = Math.min(imageTrialCutoff, row.expiresAt.getTime())
  if (Date.now() >= until) return { state: 'expired' }
  return { state: 'active', expiresAt: new Date(until).toISOString(), learningClaimed: !!row.learningAt, wrongClaimed: !!row.wrongAt }
}

// The two slots count application requests, not upstream billing events.
// Re-read role, scope and revocation around the asynchronous image transfer.
export async function trialGrant(db: PrismaClient, userId: number, coach: 'learning' | 'wrong', target: number) {
  if (!available() || !coachComponentAccess(userId)[coach]) return
  const gateway = coachImageTransport()
  if (!gateway) return
  const owner = { campaign: imageTrialCampaign, userId }
  const row = await db.coachPresentationCheck.findFirst({ where: owner })
  if (!row || trialState(row).state !== 'active' || !trialReady(userId, row.routeRevision)) return
  const slot = coach === 'learning' ? 'learningAt' : 'wrongAt'
  const value = coach === 'learning' ? 'learningAnswer' : 'wrongAnswer'
  const allowed = () => Date.now() < row.expiresAt.getTime() && gateway.current() && trialReady(userId, row.routeRevision)
  const scope = async () => {
    if (!allowed() || !await trialOwner(db, userId, row.wrongQuestionId)) return false
    if (coach === 'wrong') return row.wrongQuestionId === target
    return !!await db.chatSession.findFirst({ where: { id: target, userId, status: 1, projectId: null, learningProjectId: null,
      createdAt: { gte: new Date(row.expiresAt.getTime() - imageTrialDuration) } }, select: { id: true } })
  }
  if (!await scope()) return
  const active = () => ({ ...owner, revokedAt: null, modelId: row.modelId, routeRevision: row.routeRevision,
    wrongQuestionId: row.wrongQuestionId, expiresAt: { gt: new Date(Date.now()), equals: row.expiresAt } })
  const current = async (reference: string, pending = false) => {
    if (!await scope()) return false
    const fresh = await db.coachPresentationCheck.findFirst({ where: active() })
    return !!fresh && allowed() && (fresh[slot] ? fresh[value] === reference : pending)
  }
  const claim = async (reference: string) => {
    if (!await scope() || !allowed()) return false
    const result = await db.coachPresentationCheck.updateMany({ where: { ...active(), [slot]: null },
      data: { [slot]: new Date(Date.now()), [value]: reference } })
    return result.count === 1
  }
  return { id: imageTrialCampaign, directory: join(gateway.directory, 'illustrations', imageTrialCampaign), gateway,
    modelId: row.modelId, route: route(row.routeRevision), claimed: !!row[slot], allowed, current, claim }
}
