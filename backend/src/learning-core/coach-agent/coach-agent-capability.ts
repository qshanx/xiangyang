import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'

export const COACH_AGENT_PROTOCOL_VERSION = 1 as const
export const COACH_AGENT_PROBE_VERSION = 'stream-tool-roundtrip-v2' as const
export const COACH_AGENT_SAMPLE_VERSION = 'nonce-echo-red-square-v1' as const
export type CoachAgentEvidence = {
  version: 2; id: string; probeVersion: typeof COACH_AGENT_PROBE_VERSION; sampleVersion: typeof COACH_AGENT_SAMPLE_VERSION
  environment: 'configured-gateway' | 'configured-photo-official' | 'local-synthetic-http-only'
  configuredModel: string
  modelVersion: { source: 'response.model'; assurance: 'reported-identifier-only'; value: string }
}
export type CoachAgentCapability = {
  protocolVersion: 1; alias: string; routeRevision: string; configFingerprint: string; verifiedAt: string
  tools: true; streaming: true; vision: boolean; actualModel: string; evidence: CoachAgentEvidence
  backup?: { modelId: number; alias: string; evidenceId: string; configFingerprint: string }
}
type Model = { capability?: unknown; id?: number; isActive?: number; provider?: unknown; modelCode?: unknown; apiEndpoint?: unknown; encryptedApiKey?: unknown; fallbackModelId?: unknown; maxTokensLimit?: unknown; temperature?: unknown; topP?: unknown; timeoutMs?: unknown; agentCapability?: unknown; photoAgentCapability?: unknown }
export type CoachAgentBinding = { version: 1; primary: { modelId: number; capability: CoachAgentCapability }; backup: { modelId: number; capability: CoachAgentCapability } | null }
export function modelAgentFingerprint(model: Model): string {
  return createHash('sha256').update(JSON.stringify([model.provider, model.modelCode, model.apiEndpoint, model.encryptedApiKey, model.fallbackModelId,
    model.maxTokensLimit, String(model.temperature ?? ''), String(model.topP ?? ''), model.timeoutMs, model.capability ?? 'chat'])).digest('hex')
}
export function readVerifiedCoachAgentCapability(model: Model, alias: string, needsVision = false): CoachAgentCapability | null {
  return readCapability(model, model.agentCapability, alias, needsVision, 'configured-gateway')
}
/** Photo intake uses its independently probed official transport, never the coach gateway proof. */
export function readVerifiedPhotoAgentCapability(model: Model, alias: string, routeRevision: string): CoachAgentCapability | null {
  const proof = readCapability(model, model.photoAgentCapability, alias, true, 'configured-photo-official')
  return model.isActive === 1 && proof?.routeRevision === routeRevision && !proof.backup ? proof : null
}
function readCapability(model: Model, raw: unknown, alias: string, needsVision: boolean, environment: CoachAgentEvidence['environment']): CoachAgentCapability | null {
  const value = raw as CoachAgentCapability | undefined
  const evidence = value?.evidence
  return (model.capability ?? 'chat') === 'chat' && value?.protocolVersion === COACH_AGENT_PROTOCOL_VERSION && value.alias === alias && value.configFingerprint === modelAgentFingerprint(model)
    && /^[a-f0-9]{64}$/.test(value.routeRevision) && Number.isFinite(Date.parse(value.verifiedAt))
    && value.tools === true && value.streaming === true && (!needsVision || value.vision === true) && typeof value.actualModel === 'string' && !!value.actualModel
    && evidence?.version === 2 && /^[0-9a-f-]{36}$/.test(evidence.id) && evidence.probeVersion === COACH_AGENT_PROBE_VERSION
    && typeof evidence.configuredModel === 'string' && !!evidence.configuredModel
    && evidence.sampleVersion === COACH_AGENT_SAMPLE_VERSION && evidence.environment === environment && evidence.configuredModel === model.modelCode
    && evidence.modelVersion?.source === 'response.model' && evidence.modelVersion.assurance === 'reported-identifier-only' && evidence.modelVersion.value === value.actualModel
    ? value : null
}
/** Validate both independent proofs against the current model rows, never infer backup support from primary success. */
export function readVerifiedCoachAgentBinding(model: Model, alias: string, backup?: Model | null, backupAlias?: string | null, needsVision = false): CoachAgentBinding | null {
  const primary = readVerifiedCoachAgentCapability(model, alias, needsVision)
  if (!primary || !Number.isSafeInteger(model.id) || model.isActive === 0) return null
  let fallback: CoachAgentBinding['backup'] = null
  if (model.fallbackModelId != null) {
    const capability = backup && backupAlias && readVerifiedCoachAgentCapability(backup, backupAlias, needsVision)
    if (!capability || !backup || backup.id !== model.fallbackModelId || backup.id === model.id || backup.isActive === 0 || backupAlias === alias
      || primary.backup?.modelId !== backup.id || primary.backup.alias !== backupAlias
      || primary.backup.evidenceId !== capability.evidence.id || primary.backup.configFingerprint !== capability.configFingerprint) return null
    fallback = { modelId: backup.id!, capability }
  } else if (primary.backup) return null
  return structuredClone({ version: 1, primary: { modelId: model.id!, capability: primary }, backup: fallback })
}
/** JSONB key ordering is irrelevant; missing legacy bindings deliberately cannot resume. */
export function sameCoachAgentBinding(previous: unknown, current: CoachAgentBinding): boolean {
  return isDeepStrictEqual(previous, current)
}
