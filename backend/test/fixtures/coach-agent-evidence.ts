import { randomUUID } from 'node:crypto'
import type { CoachAgentEvidence } from '../../src/learning-core/coach-agent/coach-agent-capability'

/** Test-only admission fixture; not a supplier attestation. */
export function syntheticAgentEvidence(configuredModel: string, actualModel = configuredModel): CoachAgentEvidence {
  return { version: 2, id: randomUUID(), probeVersion: 'stream-tool-roundtrip-v2', sampleVersion: 'nonce-echo-red-square-v1',
    environment: 'configured-gateway', configuredModel, modelVersion: { source: 'response.model', assurance: 'reported-identifier-only', value: actualModel } }
}
