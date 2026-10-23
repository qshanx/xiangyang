import { createHash } from 'node:crypto'

export const COACH_AGENT_PROTOCOL_VERSION = 1 as const
export type CoachAgentCapability = { protocolVersion: 1; alias: string; routeRevision: string; configFingerprint: string; verifiedAt: string; tools: true; streaming: true; vision: boolean; actualModel: string }
type Model = { provider?: unknown; modelCode?: unknown; apiEndpoint?: unknown; encryptedApiKey?: unknown; fallbackModelId?: unknown; maxTokensLimit?: unknown; temperature?: unknown; topP?: unknown; timeoutMs?: unknown; agentCapability?: unknown }
export function modelAgentFingerprint(model: Model): string {
  return createHash('sha256').update(JSON.stringify([model.provider, model.modelCode, model.apiEndpoint, model.encryptedApiKey, model.fallbackModelId,
    model.maxTokensLimit, String(model.temperature ?? ''), String(model.topP ?? ''), model.timeoutMs])).digest('hex')
}
export function readVerifiedCoachAgentCapability(model: Model, alias: string, needsVision = false): CoachAgentCapability | null {
  const value = model.agentCapability as CoachAgentCapability | undefined
  return value?.protocolVersion === COACH_AGENT_PROTOCOL_VERSION && value.alias === alias && value.configFingerprint === modelAgentFingerprint(model)
    && /^[a-f0-9]{64}$/.test(value.routeRevision) && Number.isFinite(Date.parse(value.verifiedAt))
    && value.tools === true && value.streaming === true && (!needsVision || value.vision === true) && typeof value.actualModel === 'string' && !!value.actualModel
    ? value : null
}
