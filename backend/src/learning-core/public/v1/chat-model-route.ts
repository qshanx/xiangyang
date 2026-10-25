/** Read-only alias resolution; the gateway adapter owns route configuration. */
export interface ChatModelRoute {
  resolve(model: { provider: string; modelCode: string }): string | null
}
export const STUDENT_V1_SSE_CHAT_GATEWAY_ROUTING = Symbol('STUDENT_V1_SSE_CHAT_GATEWAY_ROUTING')
