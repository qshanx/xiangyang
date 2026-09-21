type GatewayRuntimeEnvironment = Record<string, string | undefined>

export type GatewayRuntimeConfig = {
  baseUrl?: string
  accessSecret?: string
  timeoutMs: number
  ttsTimeoutMs: number
}

// The business service crosses one stable seam. Deployment geography and
// provider choice are owned by the Gateway, not its callers.
export function gatewayRuntimeConfig(env: GatewayRuntimeEnvironment): GatewayRuntimeConfig {
  return {
    baseUrl: env.AI_GATEWAY_URL || env.FOREIGN_AI_GATEWAY_URL,
    accessSecret: env.AI_GATEWAY_SECRET,
    timeoutMs: Number(env.AI_GATEWAY_REQUEST_TIMEOUT_MS) || 45_000,
    ttsTimeoutMs: Number(env.AI_GATEWAY_TTS_REQUEST_TIMEOUT_MS) || 28_000,
  }
}
