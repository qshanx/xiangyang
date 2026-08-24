import type { LearningOutcome } from '../../public/v1'

const LEGACY_V1_RESPONSE = Symbol('LEGACY_V1_RESPONSE')

export type LegacyV1CompatibilityResponse = {
  content: string
  sources?: unknown[]
  [key: string]: unknown
}

export function attachLegacyV1Response(
  outcome: LearningOutcome,
  response: LegacyV1CompatibilityResponse,
): void {
  Object.defineProperty(outcome, LEGACY_V1_RESPONSE, { value: response })
}

export function readLegacyV1Response(
  outcome: LearningOutcome,
): LegacyV1CompatibilityResponse | undefined {
  return (outcome as LearningOutcome & {
    [LEGACY_V1_RESPONSE]?: LegacyV1CompatibilityResponse
  })[LEGACY_V1_RESPONSE]
}
