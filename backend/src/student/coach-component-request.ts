import { COACH_COMPONENT_VERSION } from '../learning-core/public/v1/coach-agent-ui'

// The header declares a client capability. Only the authenticated student can
// match the temporary pilot. Recheck on every request, including retries.
export function coachComponentRequest(userId: number, header: unknown): { componentVersion?: typeof COACH_COMPONENT_VERSION } {
  if (header !== COACH_COMPONENT_VERSION || !Number.isSafeInteger(userId) || userId <= 0
    || process.env.COACH_COMPONENTS_V1_PILOT_USER_ID !== String(userId)) return {}
  const until = process.env.COACH_COMPONENTS_V1_PILOT_UNTIL
  if (!until || !/^[1-9]\d{9}$/.test(until) || Number(until) <= Date.now() / 1000) return {}
  return { componentVersion: COACH_COMPONENT_VERSION }
}
