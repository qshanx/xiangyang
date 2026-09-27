import type { PhotoMode } from './photo-study'

export function photoRouteDecision(current: { batch: string | null; mode: PhotoMode }, next: { batch: string | null; mode: PhotoMode }, hasLocalChanges: boolean, busy: boolean, internal: boolean): 'internal' | 'block' | 'reconcile' | 'same' {
  if (internal) return 'internal'
  if (current.batch === next.batch && current.mode === next.mode) return 'same'
  if (hasLocalChanges || busy) return 'block'
  return 'reconcile'
}
