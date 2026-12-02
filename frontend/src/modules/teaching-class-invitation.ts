export const teachingClassJoinPath = '/student/join-class'

const pendingInviteKey = 'xy-pending-teaching-class-invitation'
const inviteLifetimeMs = 15 * 60 * 1000

export function normalizeTeachingClassInvite(value: string): string | null {
  const code = value.replace(/[\s-]/g, '').toUpperCase()
  return /^[0-9A-F]{20}$/.test(code) ? code : null
}

export function readTeachingClassInviteHash(hash: string): string | null {
  const match = /^#invite=([0-9a-f]{20})$/i.exec(hash)
  return match ? match[1].toUpperCase() : null
}

export function teachingClassLoginReturn(path: string, hash: string, fullPath: string): string {
  if (path.toLowerCase().replace(/\/$/, '') !== teachingClassJoinPath) return fullPath
  const code = readTeachingClassInviteHash(hash)
  if (code) {
    try {
      sessionStorage.setItem(pendingInviteKey, JSON.stringify({
        code,
        expiresAt: Date.now() + inviteLifetimeMs,
      }))
    } catch {
      // Login still works when the browser blocks session storage.
    }
  }
  return teachingClassJoinPath
}

export function takePendingTeachingClassInvite(): string | null {
  try {
    const saved = sessionStorage.getItem(pendingInviteKey)
    sessionStorage.removeItem(pendingInviteKey)
    if (!saved) return null
    const { code, expiresAt } = JSON.parse(saved)
    if (typeof code === 'string' && typeof expiresAt === 'number' && expiresAt > Date.now()) {
      return normalizeTeachingClassInvite(code)
    }
  } catch {
    // A missing or invalid saved invite falls back to manual entry.
  }
  return null
}
