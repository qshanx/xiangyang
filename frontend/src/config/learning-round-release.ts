/**
 * Release surface only. The backend remains the authorization and state authority.
 * Vite exposes only `VITE_*` values to this client bundle; every value other than
 * the literal string `true` keeps the surface hidden.
 */
export function isExplicitLearningRoundSurface(value: unknown): boolean {
  return value === 'true'
}

export const isLearningRoundReleased = isExplicitLearningRoundSurface(
  (import.meta as ImportMeta & { env?: Record<string, unknown> }).env?.VITE_AI_LEARNING_ROUND_SURFACE,
)
