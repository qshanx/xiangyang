const BREAK_GLASS_MAXIMUM_MS = 30 * 60_000

export type TrustedTutorFeedbackReviewAccessFacts = {
  userRef: string
  userStatus: 'active' | 'inactive' | 'suspended'
  roles: readonly string[]
  permission: string | null
  auditPersisted: boolean
  now: string
  breakGlassGrant?: {
    ownerRef: string
    issuedAt: string
    expiresAt: string
    revoked: boolean
    current: boolean
  }
}

export type TutorFeedbackReviewAccess =
  | { decision: 'allow'; read: true; review: true; mode: 'routine' }
  | { decision: 'allow'; read: true; review: false; mode: 'break_glass' }
  | { decision: 'deny'; read: false; review: false; reason: 'access_denied' }

/**
 * Private, side-effect-free #56 policy. Callers supply only already-verified
 * current authorization facts; this policy never reads feedback content.
 */
export class TutorFeedbackReviewAccessPolicy {
  decide(facts: TrustedTutorFeedbackReviewAccessFacts): TutorFeedbackReviewAccess {
    if (!this.isFacts(facts) || facts.userStatus !== 'active' || !facts.auditPersisted) return denied()

    if (this.isExact(facts.roles, 'admin_quality_reviewer') && facts.permission === 'tutor_feedback:review') {
      return { decision: 'allow', read: true, review: true, mode: 'routine' }
    }

    if (this.isExact(facts.roles, 'admin_super') && (facts.permission === null || facts.permission === 'tutor_feedback:review') && this.isActiveOwnBreakGlass(facts)) {
      return { decision: 'allow', read: true, review: false, mode: 'break_glass' }
    }

    return denied()
  }

  private isFacts(value: unknown): value is TrustedTutorFeedbackReviewAccessFacts {
    if (!this.isRecord(value)) return false
    const hasBreakGlassGrant = Object.prototype.hasOwnProperty.call(value, 'breakGlassGrant')
    if (!this.hasOnly(value, hasBreakGlassGrant
      ? ['userRef', 'userStatus', 'roles', 'permission', 'auditPersisted', 'now', 'breakGlassGrant']
      : ['userRef', 'userStatus', 'roles', 'permission', 'auditPersisted', 'now'])) return false
    return this.isUserRef(value.userRef)
      && ['active', 'inactive', 'suspended'].includes(String(value.userStatus))
      && Array.isArray(value.roles) && value.roles.length > 0 && value.roles.length <= 4
      && value.roles.every(role => typeof role === 'string') && new Set(value.roles).size === value.roles.length
      && (value.permission === null || typeof value.permission === 'string')
      && typeof value.auditPersisted === 'boolean'
      && this.isUtc(value.now)
      && (!hasBreakGlassGrant || this.isGrantShape(value.breakGlassGrant))
  }

  private isActiveOwnBreakGlass(facts: TrustedTutorFeedbackReviewAccessFacts): boolean {
    const grant = facts.breakGlassGrant
    if (!grant || !grant.current || grant.revoked || grant.ownerRef !== facts.userRef) return false
    const issuedAt = Date.parse(grant.issuedAt)
    const expiresAt = Date.parse(grant.expiresAt)
    const now = Date.parse(facts.now)
    return Number.isFinite(issuedAt) && Number.isFinite(expiresAt) && Number.isFinite(now)
      && issuedAt <= now && now < expiresAt && expiresAt - issuedAt > 0 && expiresAt - issuedAt <= BREAK_GLASS_MAXIMUM_MS
  }

  private isGrantShape(value: unknown): value is NonNullable<TrustedTutorFeedbackReviewAccessFacts['breakGlassGrant']> {
    return this.isRecord(value) && this.hasOnly(value, ['ownerRef', 'issuedAt', 'expiresAt', 'revoked', 'current'])
      && this.isUserRef(value.ownerRef) && this.isUtc(value.issuedAt) && this.isUtc(value.expiresAt)
      && typeof value.revoked === 'boolean' && typeof value.current === 'boolean'
  }

  private isExact(roles: readonly string[], role: string): boolean {
    return roles.length === 1 && roles[0] === role
  }

  private isUserRef(value: unknown): value is string {
    if (typeof value !== 'string' || !/^user:[1-9]\d*$/.test(value)) return false
    const id = Number(value.slice('user:'.length))
    return Number.isSafeInteger(id) && id > 0
  }

  private isUtc(value: unknown): value is string {
    if (typeof value !== 'string') return false
    const instant = new Date(value)
    return Number.isFinite(instant.getTime()) && instant.toISOString() === value
  }

  private hasOnly(value: Record<string, unknown>, keys: string[]): boolean {
    const actual = Object.keys(value)
    return actual.length === keys.length && actual.every(key => keys.includes(key))
  }

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
  }
}

function denied(): TutorFeedbackReviewAccess {
  return { decision: 'deny', read: false, review: false, reason: 'access_denied' }
}
