export { STUDENT_V1_SSE_CHAT_GATEWAY_ROUTING } from '../../public/v1/chat-model-route'

export type ChatModelIdentity = {
  provider: string
  modelCode: string
}

type GatewayRoutingEnvironment = Record<string, string | undefined>

export const COURSES_ADMIN_CHAT_GATEWAY_ROUTING = Symbol('COURSES_ADMIN_CHAT_GATEWAY_ROUTING')
export const STUDENT_WRONG_QUESTION_AI_GATEWAY_ROUTING = Symbol('STUDENT_WRONG_QUESTION_AI_GATEWAY_ROUTING')
export const TEACHBACK_CHAT_GATEWAY_ROUTING = Symbol('TEACHBACK_CHAT_GATEWAY_ROUTING')
export const STUDENT_CHAT_IMAGE_GATEWAY_ROUTING = Symbol('STUDENT_CHAT_IMAGE_GATEWAY_ROUTING')

export class ChatGatewayRouting {
  private readonly aliases = new Map<string, string>()

  constructor(
    readonly enabled: boolean,
    aliases: Readonly<Record<string, string>>,
  ) {
    for (const [identity, alias] of Object.entries(aliases)) {
      const normalizedIdentity = this.normalizeConfiguredIdentity(identity)
      const normalizedAlias = String(alias || '').trim()
      if (!normalizedIdentity || !normalizedAlias) {
        throw new Error('AI_GATEWAY_MODEL_ALIASES must map provider:modelCode to a non-empty alias')
      }
      this.aliases.set(normalizedIdentity, normalizedAlias)
    }
    if (enabled && this.aliases.size === 0) {
      throw new Error('AI_GATEWAY_MODEL_ALIASES is required when Chat Gateway routing is enabled')
    }
  }

  static disabled(): ChatGatewayRouting {
    return new ChatGatewayRouting(false, {})
  }

  static fromEnv(
    env: GatewayRoutingEnvironment,
    enabledVariable: string = 'STUDENT_V2_AI_GATEWAY_ENABLED',
  ): ChatGatewayRouting {
    const enabled = String(env[enabledVariable] || '').trim().toLowerCase() === 'true'
    if (!enabled) return ChatGatewayRouting.disabled()

    let parsed: unknown
    try {
      parsed = JSON.parse(env.AI_GATEWAY_MODEL_ALIASES || '')
    } catch {
      throw new Error('AI_GATEWAY_MODEL_ALIASES must be valid JSON')
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('AI_GATEWAY_MODEL_ALIASES must be an object')
    }
    return new ChatGatewayRouting(true, parsed as Record<string, string>)
  }

  resolve(model: ChatModelIdentity): string | null {
    if (!this.enabled) return null
    return this.aliases.get(this.identityKey(model.provider, model.modelCode)) || null
  }

  private normalizeConfiguredIdentity(value: string): string | null {
    const separator = value.indexOf(':')
    if (separator <= 0 || separator === value.length - 1) return null
    return this.identityKey(value.slice(0, separator), value.slice(separator + 1))
  }

  private identityKey(provider: string, modelCode: string): string {
    return `${String(provider || '').trim().toLowerCase()}:${String(modelCode || '').trim()}`
  }
}

/**
 * Wrong-question coaching belongs to the same student coaching journey. Unless
 * it is explicitly disabled, it follows the already-enabled V1 stream route.
 */
export function wrongQuestionGatewayRoutingFromEnv(env: GatewayRoutingEnvironment): ChatGatewayRouting {
  return ChatGatewayRouting.fromEnv({
    ...env,
    STUDENT_WRONG_QUESTION_AI_GATEWAY_ENABLED:
      env.STUDENT_WRONG_QUESTION_AI_GATEWAY_ENABLED ?? env.STUDENT_V1_SSE_AI_GATEWAY_ENABLED,
  }, 'STUDENT_WRONG_QUESTION_AI_GATEWAY_ENABLED')
}

/** Image recognition can retain its existing route during a text-only rollout. */
export function chatImageGatewayRoutingFromEnv(env: GatewayRoutingEnvironment): ChatGatewayRouting {
  return ChatGatewayRouting.fromEnv({
    ...env,
    STUDENT_CHAT_IMAGE_AI_GATEWAY_ENABLED:
      env.STUDENT_CHAT_IMAGE_AI_GATEWAY_ENABLED ?? env.STUDENT_V1_SSE_AI_GATEWAY_ENABLED,
  }, 'STUDENT_CHAT_IMAGE_AI_GATEWAY_ENABLED')
}
