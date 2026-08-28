export type TeacherTaskCapabilities = { readRecovery: boolean; cancel: boolean; reissue: boolean; sendFeedback: boolean; addPrivateNote: boolean }

/** Shared module-private policy: list hints may be conservative, never broader than mutations. */
export function evaluateTeacherTaskCapabilities(input: {
  authorized: boolean
  publisher: boolean
  publicationStatus: 'active' | 'cancelled'
  completeness: 'complete' | 'partial' | 'unavailable'
  pendingTargets: number
  completedWithoutFeedback: number
}): TeacherTaskCapabilities {
  const readable = input.authorized && input.publisher && input.completeness !== 'unavailable'
  const writable = readable && input.publisher && input.publicationStatus === 'active'
  return {
    readRecovery: readable,
    cancel: writable,
    reissue: writable,
    sendFeedback: writable && input.completedWithoutFeedback > 0,
    addPrivateNote: writable,
  }
}
