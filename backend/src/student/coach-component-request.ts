import { COACH_COMPONENT_VERSION, type CoachComponentAccess } from '../learning-core/public/v1/coach-agent-ui'
import { coachComponentFlag, verifiedComponentRoutes } from '../rag/coach-component.prompt'

function pilotExpiry(userId: number, now: number) {
  if (!Number.isSafeInteger(userId) || userId <= 0 || process.env.COACH_COMPONENTS_V1_PILOT_USER_ID !== String(userId)) return 0
  const until = process.env.COACH_COMPONENTS_V1_PILOT_UNTIL
  if (!until || !/^[1-9]\d{9}$/.test(until)) return 0
  const expiresAt = Number(until) * 1000
  return expiresAt > now ? expiresAt : 0
}

// The page learns only its rendering scope. Each attempt still checks the actual route.
export function coachComponentAccess(userId: number): CoachComponentAccess {
  const serverTime = Date.now()
  const expiresAt = pilotExpiry(userId, serverTime)
  const learning = process.env.STUDENT_COACH_PRESENTATION_V1_ENABLED === 'true' && coachComponentFlag('learning')
  const wrong = process.env.WRONG_COACH_PRESENTATION_V1_ENABLED === 'true' && coachComponentFlag('wrong')
  if (!expiresAt || !(learning || wrong) || !verifiedComponentRoutes().size) return { learning: false, wrong: false }
  return { version: COACH_COMPONENT_VERSION, learning, wrong, serverTime, expiresAt }
}

// A client header declares support, never access. Recheck on every request including retries.
export function coachComponentRequest(userId: number, header: unknown): { componentVersion?: typeof COACH_COMPONENT_VERSION } {
  if (header !== COACH_COMPONENT_VERSION || !pilotExpiry(userId, Date.now())) return {}
  return { componentVersion: COACH_COMPONENT_VERSION }
}
