import { createHash } from 'node:crypto'
import {
  sanitizeTutorQualityFeedbackSnapshot,
  type TutorQualityFeedbackSnapshot,
  type TutorQualityFeedbackSnapshotInput,
} from './tutor-quality-feedback-snapshot-sanitizer'

/**
 * Private persistence boundary for the future canonical feedback aggregate.
 * Current V2 compatibility storage lacks the schema/version and nullable
 * fields needed to carry this payload, so it must not be wired there.
 */
export type TutorQualityFeedbackSanitizedPayload = {
  snapshot: TutorQualityFeedbackSnapshot
  snapshotHash: string
}

export function createTutorQualityFeedbackSanitizedPayload(
  input: TutorQualityFeedbackSnapshotInput,
): TutorQualityFeedbackSanitizedPayload {
  const snapshot = sanitizeTutorQualityFeedbackSnapshot(input)
  return {
    snapshot,
    snapshotHash: createHash('sha256').update(JSON.stringify(snapshot)).digest('hex'),
  }
}
