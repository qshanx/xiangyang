/**
 * Provider Adapter Interface
 *
 * 所有 LLM Provider 必须实现此接口。
 * 业务代码通过 AdapterRegistry 获取 adapter，永远不直接写 provider 特定逻辑。
 */

/** 统一的 HTTP 请求结构 */
export interface AdapterRequest {
  url: string
  method: 'POST' | 'GET'
  headers: Record<string, string>
  body?: unknown
  timeout?: number
}

/** 聊天补全参数 */
export interface ChatParams {
  model: string
  messages: Array<{ role: string; content: string }>
  system?: string
  maxTokens: number
  temperature: number
  topP: number
  stream?: boolean
}

/** 流式响应片段 */
export interface StreamChunk {
  content?: string
  done: boolean
}

/** 模型列表条目（供前端展示） */
export interface ModelListItem {
  value: string
  label: string
  tags?: string[]
  group?: string
}

/**
 * Provider Adapter 核心接口
 *
 * 每个 Provider 一个实现，覆盖：
 * - 测试连接
 * - 获取模型列表
 * - 聊天补全（非流式 + 流式）
 */
export interface ProviderAdapter {
  /** 数据库存储值（如 'openai' 'anthropic' 'alibaba'） */
  readonly providerName: string

  /** 管理界面显示名称（如 'OpenAI / ChatGPT'） */
  readonly displayName: string

  /** 默认聊天补全地址（如 'https://api.openai.com/v1/chat/completions'） */
  readonly defaultEndpoint: string

  // ── 测试连接 ──

  /** 构造测试连接请求 */
  buildTestConnectionRequest(apiKey: string, modelCode: string): AdapterRequest

  /** 从测试连接响应中提取回复文本 */
  parseTestConnectionResponse(data: any): string

  // ── 获取模型列表 ──

  /** 是否支持远程拉取模型列表 */
  supportsModelListFetch(): boolean

  /** 模型列表接口地址（同步用） */
  getModelListEndpoint(): string | null

  /** 构造获取模型列表请求 */
  buildModelListRequest(apiKey: string): AdapterRequest

  /** 解析模型列表响应 */
  parseModelListResponse(data: any): ModelListItem[]

  // ── 聊天补全（非流式） ──

  /** 构造聊天补全请求 */
  buildChatRequest(apiKey: string, params: ChatParams): AdapterRequest

  /** 从聊天补全响应中提取回复文本 */
  parseChatResponse(data: any): string

  // ── 流式聊天 ──

  /** 是否支持流式输出 */
  supportsStreaming(): boolean

  /** 构造流式聊天请求 */
  buildStreamRequest(apiKey: string, params: ChatParams): AdapterRequest

  /**
   * 解析单条 SSE 行
   * - 返回 null：跳过该行
   * - 返回 { content: "...", done: false }：内容片段
   * - 返回 { content: undefined, done: true }：流结束
   */
  parseStreamLine(line: string): StreamChunk | null
}
