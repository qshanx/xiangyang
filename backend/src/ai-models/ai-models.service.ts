import { Injectable, Inject, Optional, NotFoundException, BadRequestException, Logger } from '@nestjs/common'
import { Prisma, PrismaClient } from '@prisma/client'
import { CreateAiModelDto, UpdateAiModelDto } from './dto/create-ai-model.dto'
import { encrypt, decrypt, maskApiKey } from '../common/crypto.util'
import { proxyFetch } from '../common/proxy-fetch'
import { AdapterRegistry } from './adapters/adapter-registry'
import { isOpenAiGpt62Model } from './adapters/base/openai-compatible.adapter'
import { CHAT_COMPLETION_PORT, type ChatCompletionPort } from '../learning-core/ports/chat-completion.port'
import { STUDENT_V1_SSE_CHAT_GATEWAY_ROUTING, type ChatModelRoute } from '../learning-core/public/v1/chat-model-route'
import { modelAgentFingerprint, readVerifiedCoachAgentCapability, readVerifiedPhotoAgentCapability } from '../learning-core/coach-agent/coach-agent-capability'
import { probeCoachAgentCapability } from './coach-agent-capability-probe'
import { PHOTO_OFFICIAL_AGENT_FETCHER, PhotoOfficialChatCompletionPort, photoOfficialRoute, type PhotoOfficialFetcher } from './adapters/photo-official-chat-completion.adapter'

@Injectable()
export class AiModelsService {
  private readonly logger = new Logger(AiModelsService.name)

  constructor(
    @Inject('PRISMA') private readonly prisma: PrismaClient,
    private readonly adapterRegistry: AdapterRegistry,
    @Optional() @Inject(CHAT_COMPLETION_PORT) private readonly agentPort?: ChatCompletionPort,
    @Optional() @Inject(STUDENT_V1_SSE_CHAT_GATEWAY_ROUTING) private readonly agentRouting: ChatModelRoute = { resolve: () => null },
    @Optional() @Inject(PHOTO_OFFICIAL_AGENT_FETCHER) private readonly photoAgentFetcher: PhotoOfficialFetcher = proxyFetch,
  ) {}

  async findAll(query: { page?: number; pageSize?: number; keyword?: string; status?: string }) {
    const page = query.page || 1
    const pageSize = query.pageSize || 20
    const where: any = {}
    if (query.keyword) {
      where.OR = [
        { name: { contains: query.keyword } },
        { displayName: { contains: query.keyword } },
        { provider: { contains: query.keyword } },
      ]
    }
    if (query.status === 'active') where.isActive = 1
    else if (query.status === 'inactive') where.isActive = 0

    const [models, total] = await Promise.all([
      this.prisma.aiModel.findMany({
        where,
        orderBy: { sortOrder: 'asc' },
        include: {
          fallbackModel: { select: { id: true, name: true, displayName: true, provider: true } },
        },
      }),
      this.prisma.aiModel.count({ where }),
    ])
    const list = [...models].sort((left, right) => {
      const leftPriority = left.connectionStatus === 1 ? 0 : 1
      const rightPriority = right.connectionStatus === 1 ? 0 : 1
      return leftPriority - rightPriority || left.sortOrder - right.sortOrder
    })
    const pageStart = (page - 1) * pageSize
    return {
      list: list.slice(pageStart, pageStart + pageSize).map((m) => this.formatModel(m)),
      total, page, pageSize,
    }
  }

  async findOne(id: number) {
    const m = await this.prisma.aiModel.findUnique({
      where: { id },
      include: {
        fallbackModel: { select: { id: true, name: true, displayName: true, provider: true } },
      },
    })
    if (!m) throw new NotFoundException('AI模型不存在')
    return this.formatModel(m)
  }

  /** 获取所有启用的模型列表（供下拉选择用） */
  async getActiveModels() {
    const list = await this.prisma.aiModel.findMany({
      where: { isActive: 1, capability: 'chat' },
      orderBy: { sortOrder: 'asc' },
      select: { id: true, name: true, displayName: true, provider: true, modelCode: true },
    })
    return list.map(m => ({
      ...m,
      displayLabel: m.displayName || m.name,
    }))
  }

  /**
   * 格式化模型输出 — 安全脱敏，不返回完整 API Key
   */
  private formatModel(m: any) {
    const encryptedRaw = m.encryptedApiKey || ''
    const decrypted = decrypt(encryptedRaw)
    const isRealAes = encryptedRaw.split(':').length === 3
    const isPlaceholder = !decrypted || decrypted.includes('placeholder') || decrypted.length < 5
    const hasKey = isRealAes && !isPlaceholder
    const fingerprint = hasKey ? maskApiKey(decrypted) : '-'
    const displayLabel = m.displayName || m.name

    // 处理 fallbackModel 信息
    let fallbackInfo: any = null
    if (m.fallbackModel) {
      fallbackInfo = {
        id: m.fallbackModel.id,
        name: m.fallbackModel.name,
        displayName: m.fallbackModel.displayName,
        provider: m.fallbackModel.provider,
      }
    }

    return {
      id: m.id,
      name: m.name,
      displayName: m.displayName,
      provider: m.provider,
      modelCode: m.modelCode,
      encryptedApiKey: fingerprint,
      keyFingerprint: fingerprint,
      hasKey,
      canTest: hasKey || m.provider === 'ollama',
      displayLabel,
      apiEndpoint: m.apiEndpoint,
      maxTokensLimit: m.maxTokensLimit,
      tokenPriceInput: m.tokenPriceInput,
      tokenPriceOutput: m.tokenPriceOutput,
      isActive: m.isActive,
      sortOrder: m.sortOrder,
      connectionStatus: m.connectionStatus ?? 0,
      lastTestedAt: m.lastTestedAt ? m.lastTestedAt.toISOString() : null,
      createdAt: m.createdAt,
      updatedAt: m.updatedAt,
      usageTag: m.usageTag,
      capability: m.capability || 'chat',
      temperature: m.temperature ? Number(m.temperature) : 0.3,
      topP: m.topP ? Number(m.topP) : 1.0,
      timeoutMs: m.timeoutMs ?? 15000,
      allowStudentSelect: m.allowStudentSelect ?? 0,
      isDefault: m.isDefault ?? 0,
      fallbackModelId: m.fallbackModelId,
      systemPrompt: m.systemPrompt,
      fallbackModel: fallbackInfo,
      agentCapability: readVerifiedCoachAgentCapability(m, this.agentRouting.resolve(m) || ''),
      photoAgentCapability: this.photoCapability(m),
    } as any
  }

  private photoCapability(model: any) {
    try {
      const route = photoOfficialRoute(model)
      return readVerifiedPhotoAgentCapability(model, route.modelAlias, route.routeRevision)
    } catch { return null }
  }

  async create(dto: CreateAiModelDto, operatorId: number, ip: string) {
    const capability = dto.capability || 'chat'
    // 如果设为默认，先清除其他默认标志
    if (dto.isDefault === 1) {
      await this.clearOtherDefaults(capability, null)
    }

    const data: any = {
      name: dto.name,
      provider: dto.provider,
      modelCode: dto.modelCode,
      encryptedApiKey: encrypt(dto.apiKey || 'placeholder-do-not-use-in-production'),
      apiEndpoint: dto.apiBaseUrl || null,
      maxTokensLimit: dto.maxTokens || 4096,
      sortOrder: dto.sortOrder || 0,
      isActive: dto.isActive ?? 1,
      connectionStatus: 0,
      lastTestedAt: null,
      // 高级配置
      displayName: dto.displayName || null,
      usageTag: dto.usageTag || null,
      capability,
      temperature: dto.temperature ?? 0.3,
      topP: dto.topP ?? 1.0,
      timeoutMs: dto.timeoutMs ?? 15000,
      allowStudentSelect: capability === 'transcription' ? 0 : (dto.allowStudentSelect ?? 0),
      isDefault: dto.isDefault ?? 0,
      fallbackModelId: dto.fallbackModelId ?? null,
      systemPrompt: dto.systemPrompt || null,
    }

    // 验证自引用
    this.validateSelfReference(null, dto.fallbackModelId)

    const model = await this.prisma.aiModel.create({ data })
    await this.audit(operatorId, 'create', model.id, `创建AI模型 ${model.name}`, ip)
    return this.findOne(model.id)
  }

  async update(id: number, dto: UpdateAiModelDto, operatorId: number, ip: string) {
    const existing = await this.prisma.aiModel.findUnique({ where: { id } })
    if (!existing) throw new NotFoundException('AI模型不存在')

    // 验证自引用
    this.validateSelfReference(id, dto.fallbackModelId)

    const capability = dto.capability || existing.capability || 'chat'

    // 默认模型在各用途内唯一，语音转写默认不会覆盖文字教练默认。
    if (dto.isDefault === 1 || (dto.capability !== undefined && existing.isDefault === 1)) {
      await this.clearOtherDefaults(capability, id)
    }

    const data: any = {}
    if (dto.name !== undefined) data.name = dto.name
    if (dto.provider !== undefined) data.provider = dto.provider
    if (dto.modelCode !== undefined) data.modelCode = dto.modelCode
    if (dto.apiKey !== undefined && dto.apiKey !== null && dto.apiKey !== '') {
      data.encryptedApiKey = encrypt(dto.apiKey)
      // Key 变更后重置连通状态
      data.connectionStatus = 0
      data.lastTestedAt = null
    }
    if (dto.apiBaseUrl !== undefined) data.apiEndpoint = dto.apiBaseUrl
    if (dto.maxTokens !== undefined) data.maxTokensLimit = dto.maxTokens
    if (dto.sortOrder !== undefined) data.sortOrder = dto.sortOrder
    if (dto.isActive !== undefined) data.isActive = dto.isActive

    // 高级配置
    if (dto.displayName !== undefined) data.displayName = dto.displayName || null
    if (dto.usageTag !== undefined) data.usageTag = dto.usageTag || null
    if (dto.capability !== undefined) data.capability = capability
    if (dto.temperature !== undefined) data.temperature = dto.temperature
    if (dto.topP !== undefined) data.topP = dto.topP
    if (dto.timeoutMs !== undefined) data.timeoutMs = dto.timeoutMs
    if (capability === 'transcription') data.allowStudentSelect = 0
    else if (dto.allowStudentSelect !== undefined) data.allowStudentSelect = dto.allowStudentSelect
    if (dto.isDefault !== undefined) data.isDefault = dto.isDefault
    if (dto.fallbackModelId !== undefined) data.fallbackModelId = dto.fallbackModelId ?? null
    if (dto.systemPrompt !== undefined) data.systemPrompt = dto.systemPrompt || null

    if ((dto.provider !== undefined && dto.provider !== existing.provider)
      || (dto.modelCode !== undefined && dto.modelCode !== existing.modelCode)
      || (dto.apiBaseUrl !== undefined && dto.apiBaseUrl !== existing.apiEndpoint)
      || !!dto.apiKey) {
      data.connectionStatus = 0
      data.lastTestedAt = null
    }

    if (modelAgentFingerprint({ ...existing, ...data }) !== modelAgentFingerprint(existing)) {
      data.agentCapability = Prisma.JsonNull
      data.photoAgentCapability = Prisma.JsonNull
    }
    if (data.isActive !== undefined && data.isActive !== existing.isActive) data.photoAgentCapability = Prisma.JsonNull

    const updated = await this.prisma.aiModel.update({
      where: { id },
      data,
    })
    await this.audit(operatorId, 'update', id, `修改AI模型 ${updated.name}`, ip)
    return this.findOne(id)
  }

  async remove(id: number, operatorId: number, ip: string) {
    const m = await this.prisma.aiModel.findUnique({ where: { id } })
    if (!m) throw new NotFoundException('AI模型不存在')
    if (m.isActive === 0) throw new BadRequestException('该AI模型已禁用')
    await this.prisma.aiModel.update({ where: { id }, data: { isActive: 0 } })
    await this.audit(operatorId, 'disable', id, `禁用AI模型 ${m.name}`, ip)
    return { message: '已禁用' }
  }

  async hardDelete(id: number, operatorId: number, ip: string) {
    const m = await this.prisma.aiModel.findUnique({ where: { id } })
    if (!m) throw new NotFoundException('AI模型不存在')

    // 检查是否有其他模型以本模型为降级模型
    const referencingModels = await this.prisma.aiModel.count({
      where: { fallbackModelId: id, id: { not: id } },
    })
    if (referencingModels > 0) {
      throw new BadRequestException(
        `有 ${referencingModels} 个模型以此模型作为降级目标，请先修改它们的降级配置`,
      )
    }

    // 如果是默认模型，先清除默认标志
    if (m.isDefault === 1) {
      await this.clearOtherDefaults(m.capability || 'chat', null)
    }

    // 物理删除
    await this.prisma.aiModel.delete({ where: { id } })
    await this.audit(operatorId, 'delete', id, `删除AI模型 ${m.name}`, ip)
    return { message: '已删除' }
  }

  // ═════════════════════════════════════════════════════════════════
  // 批量拖拽排序
  // ═════════════════════════════════════════════════════════════════

  async batchSort(items: { id: number; sortOrder: number }[]) {
    if (!items || items.length === 0) {
      throw new BadRequestException('排序数据不能为空')
    }

    // 手动 Number 转换，确保类型正确
    const normalized = items.map(item => ({
      id: Number(item.id),
      sortOrder: Number(item.sortOrder),
    }))

    this.logger.log(`排序参数：${normalized.length} 个模型`)

    // 校验 sortOrder 从 1 开始连续
    const orders = normalized.map(i => i.sortOrder).sort((a, b) => a - b)
    for (let i = 0; i < orders.length; i++) {
      if (orders[i] !== i + 1) {
        throw new BadRequestException(`sortOrder 不连续：期望 ${i + 1}，实际 ${orders[i]}`)
      }
    }

    // 校验所有 id 存在
    const ids = normalized.map(i => i.id)
    const existing = await this.prisma.aiModel.findMany({
      where: { id: { in: ids } },
      select: { id: true },
    })
    const existingIds = new Set(existing.map(e => e.id))
    const missingIds = ids.filter(id => !existingIds.has(id))
    if (missingIds.length > 0) {
      throw new BadRequestException(`以下模型 ID 不存在: ${missingIds.join(', ')}`)
    }

    // 事务批量更新
    await this.prisma.$transaction(
      normalized.map(item =>
        this.prisma.aiModel.update({
          where: { id: item.id },
          data: { sortOrder: item.sortOrder },
        }),
      ),
    )

    this.logger.log(`排序已保存：${normalized.length} 个模型`)
    return { message: '排序已保存' }
  }

  // ═════════════════════════════════════════════════════════════════
  // 默认模型唯一性
  // ═════════════════════════════════════════════════════════════════

  private async clearOtherDefaults(capability: string, excludeId: number | null) {
    const filter: any = { isDefault: 1, capability }
    if (excludeId !== null) filter.id = { not: excludeId }
    await this.prisma.aiModel.updateMany({
      where: filter,
      data: { isDefault: 0 },
    })
  }

  private validateSelfReference(id: number | null, fallbackModelId: number | undefined | null) {
    if (fallbackModelId !== undefined && fallbackModelId !== null && id !== null && fallbackModelId === id) {
      throw new BadRequestException('降级模型不能指向自己')
    }
  }

  // ═════════════════════════════════════════════════════════════════
  // 测试连接
  // ═════════════════════════════════════════════════════════════════

  async revokeAgentCapability(id: number, operatorId: number, ip: string, scope: 'coach' | 'photo' = 'coach') {
    await this.prisma.$transaction(async tx => {
      const saved = await tx.aiModel.updateMany({ where: { id }, data: scope === 'photo' ? { photoAgentCapability: Prisma.JsonNull } : { agentCapability: Prisma.JsonNull } })
      if (saved.count !== 1) throw new NotFoundException('AI模型不存在')
      await this.audit(operatorId, scope === 'photo' ? 'revoke_photo_agent' : 'revoke_agent', id, scope === 'photo' ? '撤销拍题官方图像工具能力证明' : '撤销 Agent 能力证明', ip, tx)
    })
    return { success: true, message: scope === 'photo' ? '已关闭该模型的整页拍题工具能力，可继续人工框选。' : '已关闭该模型的 Agent 能力，后续请求使用原有聊天方式。', capability: null }
  }

  async testAgentCapability(id: number, vision: boolean, operatorId: number, ip: string, scope: 'coach' | 'photo' = 'coach') {
    if (scope === 'photo') return this.testPhotoAgentCapability(id, operatorId, ip)
    const model = await this.prisma.aiModel.findUnique({ where: { id } })
    if (!model) throw new NotFoundException('AI模型不存在')
    const backup = model.fallbackModelId == null ? null : await this.prisma.aiModel.findUnique({ where: { id: model.fallbackModelId } })
    const models = [model, ...(backup ? [backup] : [])]
    const aliases = models.map(item => this.agentRouting.resolve(item))
    let failedModel = model
    try {
      if (!this.agentPort || (model.fallbackModelId != null && !backup) || new Set(aliases).size !== models.length
        || models.some((item, index) => !aliases[index] || item.capability !== 'chat') || backup?.id === id) throw new Error('agent_route_unavailable')
      const proofs: Awaited<ReturnType<typeof probeCoachAgentCapability>>[] = []
      const deadline = Date.now() + 90_000
      for (const [index, item] of models.entries()) {
        try {
          proofs.push(await probeCoachAgentCapability(this.agentPort, aliases[index]!, modelAgentFingerprint(item), vision,
            { configuredModel: item.modelCode, environment: 'configured-gateway' }, deadline))
        } catch (error) { failedModel = item; throw error }
      }
      const capability = proofs[0]
      if (backup) capability.backup = { modelId: backup.id, alias: aliases[1]!, evidenceId: proofs[1].evidence.id, configFingerprint: proofs[1].configFingerprint }
      await this.prisma.$transaction(async tx => {
        // All-or-nothing, including the captured relationship; concurrent edits/revocations invalidate the probe.
        for (const item of [...models].sort((a, b) => a.id - b.id)) {
          const saved = await tx.aiModel.updateMany({ where: { id: item.id, updatedAt: item.updatedAt }, data: { agentCapability: proofs[models.indexOf(item)] } })
          if (saved.count !== 1) throw new BadRequestException('模型配置已改变，请重新核验。')
        }
        await this.audit(operatorId, 'test_agent', id, `Agent 独立协议核验通过（模型数：${models.length}，图像：${vision}）`, ip, tx)
      })
      return { success: true, message: '合成工具往返与流式协议已通过。', capability, backupCapability: proofs[1] || null }
    } catch (error) {
      await this.prisma.$transaction(async tx => {
        for (const item of models.filter(item => item.id === id || item.id === failedModel.id).sort((a, b) => a.id - b.id)) {
          await tx.aiModel.updateMany({ where: { id: item.id, updatedAt: item.updatedAt }, data: { agentCapability: Prisma.JsonNull } })
        }
      })
      await this.audit(operatorId, 'test_agent', id, 'Agent 主备独立协议核验未通过', ip)
      return { success: false, message: error instanceof BadRequestException ? error.message
        : 'Agent 协议核验未通过：请检查主备网关路由和模型的工具、流式及图像能力。' }
    }
  }

  private async testPhotoAgentCapability(id: number, operatorId: number, ip: string) {
    const model = await this.prisma.aiModel.findUnique({ where: { id } })
    if (!model) throw new NotFoundException('AI模型不存在')
    try {
      const port = new PhotoOfficialChatCompletionPort(model, this.adapterRegistry, this.photoAgentFetcher)
      const capability = await probeCoachAgentCapability(port, port.route.modelAlias, modelAgentFingerprint(model), true,
        { configuredModel: model.modelCode, environment: 'configured-photo-official' })
      if (!readVerifiedPhotoAgentCapability({ ...model, photoAgentCapability: capability }, port.route.modelAlias, port.route.routeRevision)) throw new Error('photo_probe_binding_invalid')
      await this.prisma.$transaction(async tx => {
        const saved = await tx.aiModel.updateMany({ where: { id, updatedAt: model.updatedAt }, data: { photoAgentCapability: capability } })
        if (saved.count !== 1) throw new BadRequestException('模型配置已改变，请重新核验。')
        await this.audit(operatorId, 'test_photo_agent', id, '拍题官方通道图像、工具往返与流式协议核验通过', ip, tx)
      })
      return { success: true, message: '拍题官方通道的合成图片、工具往返与流式协议已通过；试卷识别效果仍需专项验收。', capability }
    } catch (error) {
      await this.prisma.aiModel.updateMany({ where: { id, updatedAt: model.updatedAt }, data: { photoAgentCapability: Prisma.JsonNull } })
      await this.audit(operatorId, 'test_photo_agent', id, '拍题官方通道图像工具核验未通过', ip)
      return { success: false, message: error instanceof BadRequestException ? error.message : '拍题工具核验未通过：请检查当前 DeepSeek/智谱官方模型的图片、工具和流式能力；可继续人工框选。' }
    }
  }

  async testConnection(id: number) {
    const model = await this.prisma.aiModel.findUnique({ where: { id } })
    if (!model) throw new NotFoundException('AI模型不存在')
    if (model.capability === 'transcription') {
      throw new BadRequestException('语音转写模型由统一网关连接，不支持在此直接测试')
    }

    const apiKey = decrypt(model.encryptedApiKey)
    const isRealKey = model.provider === 'ollama' || (
      apiKey && apiKey.length > 5 && !apiKey.includes('placeholder') && !apiKey.startsWith('encrypted:')
    )
    if (!isRealKey) {
      throw new BadRequestException('请先配置 API Key')
    }

    const result = await this.callTestApi(model, apiKey)

    // 更新连通状态和最后测试时间
    const updateData: any = {
      connectionStatus: result.success ? 1 : 2,
      lastTestedAt: new Date(),
    }
    await this.prisma.aiModel.update({ where: { id }, data: updateData })

    return result
  }

  private async callTestApi(model: any, apiKey: string) {
    const provider = model.provider
    const modelCode = model.modelCode
    const adapter = this.adapterRegistry.get(provider)

    // 构造请求
    const adapterReq = adapter.buildTestConnectionRequest(apiKey, modelCode)
    const finalRequestUrl = this.buildApiUrl(model.apiEndpoint, provider) || adapterReq.url

    const startTime = Date.now()

    try {
      const res = await proxyFetch(finalRequestUrl, {
        method: adapterReq.method,
        timeout: model.timeoutMs || adapterReq.timeout || 15000,
        headers: adapterReq.headers,
        body: adapterReq.body ? JSON.stringify(adapterReq.body) : undefined,
      })

      const latencyMs = Date.now() - startTime
      const baseResponse = { provider, modelCode, finalRequestUrl, latencyMs }

      if (!res.ok) {
        const responseBody = await res.text().catch(() => '(无法读取响应体)')
        this.logger.warn(`[testConnection] ${provider}/${modelCode} 返回 ${res.status}`)

        return {
          success: false,
          ...baseResponse,
          statusCode: res.status,
          error: responseBody.substring(0, 300) || res.statusText || '未知错误',
          responseBody: responseBody.substring(0, 300),
        }
      }

      const data = await res.json() as any
      const reply = adapter.parseTestConnectionResponse(data)
      if (provider === 'openai' && isOpenAiGpt62Model(modelCode)) {
        const expectedModel = modelCode.replace('gpt-6-2-', 'gpt-6.2-')
        const reportedModel = typeof data?.model === 'string' ? data.model.replace(/-\d{4}-\d{2}-\d{2}$/, '') : ''
        if (reportedModel !== expectedModel || typeof reply !== 'string' || !reply.trim()) {
          return { success: false, ...baseResponse, statusCode: res.status, error: '网关未返回指定 GPT‑6.2 模型的正文' }
        }
      }

      if (reply.includes('连接成功') || reply.includes('success')) {
        return { success: true, ...baseResponse, message: '连接成功' }
      }

      return { success: true, ...baseResponse, message: `连接成功（返回: ${reply.substring(0, 50)}）` }

    } catch (e: any) {
      const latencyMs = Date.now() - startTime
      const baseResponse = { provider, modelCode, finalRequestUrl, latencyMs }

      if (e.name === 'AbortError') {
        return { success: false, ...baseResponse, statusCode: 0, error: '连接超时，请检查服务器网络或代理配置' }
      }
      if (e.message && (e.message.includes('ENOTFOUND') || e.message.includes('getaddrinfo'))) {
        return { success: false, ...baseResponse, statusCode: 0, error: 'DNS 解析失败，无法解析 API 域名' }
      }
      if (e.message && e.message.includes('ECONNREFUSED')) {
        return { success: false, ...baseResponse, statusCode: 0, error: '连接被拒绝，请检查 API 地址和端口是否正确' }
      }
      if (e.message && e.message.includes('ECONNRESET')) {
        return { success: false, ...baseResponse, statusCode: 0, error: '连接被重置，请检查网络防火墙或代理配置' }
      }
      if (e.message && (e.message.includes('fetch failed') || e.message.includes('ENETUNREACH') || e.message.includes('EHOSTUNREACH'))) {
        return { success: false, ...baseResponse, statusCode: 0, error: '服务器无法连接到 ' + provider + ' API，请检查服务器网络、代理或 API 地址配置' }
      }
      return { success: false, ...baseResponse, statusCode: 0, error: e.message || '连接失败' }
    }
  }

  private buildApiUrl(endpoint: string | null, provider: string): string {
    const adapter = this.adapterRegistry.get(provider)
    // 用户未输入自定义地址 → 使用系统默认
    if (!endpoint) return adapter.defaultEndpoint
    // 用户已输入自定义地址 → 完全信任用户输入，不追加任何路径
    return endpoint.replace(/\/+$/, '')
  }

  // ═════════════════════════════════════════════════════════════════
  // 提供商 & 模型列表（通过 AdapterRegistry 统一管理）
  // ═════════════════════════════════════════════════════════════════

  getProviders() {
    return this.adapterRegistry.getProviderList()
  }

  /** 返回前端需要的端点地图 */
  getProviderEndpoints(): Record<string, string> {
    // 测试和聊天均按完整地址发送请求，不能把提供商路径截成 Base URL。
    return Object.fromEntries(this.adapterRegistry.getAll()
      .filter(adapter => adapter.defaultEndpoint)
      .map(adapter => [adapter.providerName, adapter.defaultEndpoint]))
  }

  async getProviderModels(provider: string, aiModelId?: number) {
    if (provider === 'custom') {
      return { provider, source: 'custom', models: [], syncedAt: null }
    }

    const adapter = this.adapterRegistry.get(provider)

    let apiKey: string | null = null
    if (aiModelId) {
      const model = await this.prisma.aiModel.findUnique({ where: { id: aiModelId } })
      if (model) {
        apiKey = decrypt(model.encryptedApiKey)
        const isRealKey = apiKey && apiKey.length > 5 && !apiKey.includes('placeholder')
        if (!isRealKey) apiKey = null
      }
    }
    if (!apiKey) {
      const candidates = await this.prisma.aiModel.findMany({
        where: { provider, isActive: 1 },
        orderBy: { sortOrder: 'asc' },
        take: 1,
      })
      if (candidates.length > 0) {
        const key = decrypt(candidates[0].encryptedApiKey)
        if (key && key.length > 5 && !key.includes('placeholder')) apiKey = key
      }
    }

    if (apiKey && adapter.supportsModelListFetch()) {
      try {
        const request = adapter.buildModelListRequest(apiKey)
        const response = await proxyFetch(request.url, {
          method: request.method,
          timeout: 15000,
          headers: request.headers,
        })
        if (response.ok) {
          const data = await response.json()
          const models = adapter.parseModelListResponse(data)
          if (models && models.length > 0) {
            return { provider, source: 'official', models, syncedAt: new Date().toISOString() }
          }
        }
      } catch (e) {
        this.logger.warn(`[ProviderModels] 从 ${provider} 远程拉取失败: ${e}`)
      }
    }

    return { provider, source: 'registry', models: [], syncedAt: null }
  }

  async refreshProviderModels(provider: string, userId: number, ip: string) {
    if (provider === 'custom') {
      return { provider, source: 'custom', models: [], message: '自定义类型无需同步模型列表' }
    }

    const adapter = this.adapterRegistry.get(provider)

    let apiKey: string | null = null
    const existingModels = await this.prisma.aiModel.findMany({
      where: { provider, isActive: 1 },
      orderBy: { sortOrder: 'asc' },
    })
    for (const m of existingModels) {
      try {
        const key = decrypt(m.encryptedApiKey)
        if (key && key.length > 5 && !key.includes('placeholder')) {
          apiKey = key
          this.logger.log(`[MODEL_REFRESH_START] provider=${provider} baseUrl=${m.apiEndpoint || '(default)'} hasApiKey=true`)
          break
        }
      } catch { /* continue */ }
    }

    if (!apiKey) {
      this.logger.warn(`[MODEL_REFRESH_FAILED] provider=${provider} reason=API_KEY_MISSING fallback=true`)
      await this.audit(userId, 'refresh_models', 0, `刷新 ${provider} 失败：API Key 缺失`, ip)
      return {
        provider, source: 'registry', models: [],
        syncedAt: new Date().toISOString(),
        message: 'API Key 未配置或无效，无法从远程同步，已使用本地模型配置',
      }
    }

    if (!adapter.supportsModelListFetch()) {
      this.logger.log(`[MODEL_REFRESH_SKIP] provider=${provider} reason=NO_REMOTE_SUPPORT`)
      await this.audit(userId, 'refresh_models', 0, `刷新 ${provider} 失败：不支持远程模型列表`, ip)
      return {
        provider, source: 'registry', models: [],
        syncedAt: new Date().toISOString(),
        message: '该提供商暂不支持远程模型列表，已使用本地模型配置',
      }
    }

    let fetchedModels: any = null
    let remoteError: string | null = null
    try {
      const request = adapter.buildModelListRequest(apiKey)
      const response = await proxyFetch(request.url, {
        method: request.method,
        timeout: 15000,
        headers: request.headers,
      })
      if (response.ok) {
        const data = await response.json()
        fetchedModels = adapter.parseModelListResponse(data)
      } else {
        const errBody = await response.text().catch(() => '')
        remoteError = `API ${response.status}: ${errBody.substring(0, 100)}`
      }

      if (fetchedModels && fetchedModels.length > 0) {
        this.logger.log(`[MODEL_REFRESH_RESULT] provider=${provider} count=${fetchedModels.length} source=remote`)
        await this.audit(userId, 'refresh_models', 0, `刷新 ${provider} 成功：${fetchedModels.length} 个模型`, ip)
        return {
          provider, source: 'official', models: fetchedModels,
          syncedAt: new Date().toISOString(),
          message: `已从官方接口同步 ${fetchedModels.length} 个模型`,
        }
      }
      remoteError = remoteError || '获取模型列表为空'
    } catch (e: any) {
      remoteError = e.message || '未知错误'
      this.logger.warn(`[MODEL_REFRESH_FAILED] provider=${provider} error=${(remoteError || '网络请求失败').substring(0, 150)} fallback=true`)
    }

    const errMsg = remoteError || '网络请求失败'
    await this.audit(userId, 'refresh_models', 0, `刷新 ${provider} 失败(${errMsg})，使用本地配置`, ip)
    return {
      provider, source: 'registry', models: [],
      syncedAt: new Date().toISOString(),
      message: `远程模型列表获取失败（${errMsg}），已使用本地模型配置`,
    }
  }

  private async audit(userId: number, action: string, targetId: number, detail: string, ip: string, store: Pick<PrismaClient, 'auditLog'> = this.prisma) {
    await store.auditLog.create({
      data: {
        userId,
        auditType: 'data_management',
        targetType: 'ai_model',
        targetId,
        action,
        ipAddress: ip || '127.0.0.1',
        isSuspicious: 0,
      },
    })
  }
}
