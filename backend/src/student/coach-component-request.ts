import { COACH_COMPONENT_REFRESH_MS, COACH_COMPONENT_VERSION, COACH_COMPONENTS_WITH_FIGURES, COACH_SCENE_VERSION, type CoachComponentAccess } from '../learning-core/public/v1/coach-agent-ui'
import { coachComponentFlag, verifiedComponentRoutes } from '../rag/coach-component.prompt'

function accessWindow(userId: number, now: number) {
  if (!Number.isSafeInteger(userId) || userId <= 0) return
  const audience = process.env.COACH_COMPONENTS_V1_AUDIENCE
  if (audience === 'all') {
    return { expiresAt: now + 2 * COACH_COMPONENT_REFRESH_MS, refreshAfterMs: COACH_COMPONENT_REFRESH_MS }
  }
  if (audience !== undefined && audience !== 'pilot') return
  if (process.env.COACH_COMPONENTS_V1_PILOT_USER_ID !== String(userId)) return
  const until = process.env.COACH_COMPONENTS_V1_PILOT_UNTIL
  if (!until || !/^[1-9]\d{9}$/.test(until)) return
  const expiresAt = Number(until) * 1000
  if (expiresAt > now) return { expiresAt }
}

// The page learns only its rendering scope. Each attempt still checks the actual route.
export function coachComponentAccess(userId: number): CoachComponentAccess {
  const serverTime = Date.now()
  const access = accessWindow(userId, serverTime)
  const learning = process.env.STUDENT_COACH_PRESENTATION_V1_ENABLED === 'true' && coachComponentFlag('learning')
  const wrong = process.env.WRONG_COACH_PRESENTATION_V1_ENABLED === 'true' && coachComponentFlag('wrong')
  if (!access || !(learning || wrong) || !verifiedComponentRoutes().size) return { learning: false, wrong: false }
  return { version: COACH_COMPONENT_VERSION, learning, wrong, serverTime, ...access }
}

// A client header declares support, never access. Recheck on every request including retries.
export function coachComponentRequest(userId: number, header: unknown, figures?: unknown): { componentVersion?: string } {
  if (header !== COACH_COMPONENT_VERSION || !accessWindow(userId, Date.now())) return {}
  return { componentVersion: figures === COACH_SCENE_VERSION ? COACH_COMPONENTS_WITH_FIGURES : COACH_COMPONENT_VERSION }
}
