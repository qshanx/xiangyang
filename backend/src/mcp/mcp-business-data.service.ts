import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import { Prisma, PrismaClient } from '@prisma/client'
import { randomBytes, randomUUID, createHash } from 'node:crypto'
import * as bcrypt from 'bcryptjs'
import type { Request, Response } from 'express'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { mcpAuthRouter, getOAuthProtectedResourceMetadataUrl } from '@modelcontextprotocol/sdk/server/auth/router.js'
import { requireBearerAuth } from '@modelcontextprotocol/sdk/server/auth/middleware/bearerAuth.js'
import { AccessDeniedError, InvalidGrantError, InvalidRequestError, InvalidScopeError, InvalidTargetError } from '@modelcontextprotocol/sdk/server/auth/errors.js'
import type { OAuthClientInformationFull, OAuthTokens } from '@modelcontextprotocol/sdk/shared/auth.js'
import type { AuthorizationParams, OAuthServerProvider } from '@modelcontextprotocol/sdk/server/auth/provider.js'
import type { AuthInfo } from '@modelcontextprotocol/sdk/server/auth/types.js'
import { z } from 'zod'

const MCP_SCOPE = 'business_metrics:read'
const ACCESS_TOKEN_SECONDS = 60 * 60
const REFRESH_TOKEN_SECONDS = 7 * 24 * 60 * 60
const AUTHORIZATION_SECONDS = 5 * 60
const TOOL_CALL_WINDOW_MS = 60 * 1000

type McpTokenPayload = {
  sub: number
  clientId: string
  scope: string[]
  resource: string
  tokenType: 'mcp_access' | 'mcp_refresh'
  tokenVersion: number
  jti: string
  iat?: number
  exp?: number
}

type CallWindow = { startedAt: number; count: number }

@Injectable()
export class McpBusinessDataService implements OnModuleInit, OAuthServerProvider {
  private readonly logger = new Logger(McpBusinessDataService.name)
  private readonly calls = new Map<number, CallWindow>()
  private enabled = false
  private origin!: URL
  private resourceUrl!: URL
  private jwt!: JwtService
  private allowedOperatorIds = new Set<number>()
  private maxCallsPerMinute = 20

  constructor(@Inject('PRISMA') private readonly prisma: PrismaClient) {}

  async onModuleInit() {
    const configuration = this.readConfiguration()
    if (!configuration) {
      this.logger.warn('MCP_DISABLED: 缺少 MCP_PUBLIC_ORIGIN、MCP_OAUTH_SIGNING_SECRET 或 MCP_ALLOWED_OPERATOR_IDS，私有数据 MCP 保持关闭。')
      return
    }

    this.origin = configuration.origin
    this.resourceUrl = new URL('/mcp', this.origin)
    this.jwt = new JwtService({ secret: configuration.signingSecret })
    this.allowedOperatorIds = configuration.allowedOperatorIds
    this.maxCallsPerMinute = configuration.maxCallsPerMinute
    this.enabled = true
  }

  get clientsStore() {
    return {
      getClient: async (clientId: string): Promise<OAuthClientInformationFull | undefined> => {
        if (!this.enabled) return undefined
        const row = await this.prisma.mcpOAuthClient.findUnique({ where: { clientId } })
        if (!row || !Array.isArray(row.redirectUris)) return undefined
        return {
          client_id: row.clientId,
          redirect_uris: row.redirectUris.filter((uri): uri is string => typeof uri === 'string'),
          client_name: row.clientName || undefined,
          scope: row.scope || undefined,
          token_endpoint_auth_method: 'none',
        }
      },
      registerClient: async (client: OAuthClientInformationFull): Promise<OAuthClientInformationFull> => {
        if (!this.enabled) throw new InvalidRequestError('MCP is not configured')
        if (client.client_id.length > 200 || client.redirect_uris.length === 0 || client.redirect_uris.length > 5 || client.redirect_uris.some(uri => uri.length > 2000)) {
          throw new InvalidRequestError('OAuth client metadata exceeds MCP limits')
        }
        if (client.token_endpoint_auth_method && client.token_endpoint_auth_method !== 'none') {
          throw new InvalidRequestError('Only public PKCE OAuth clients are accepted')
        }
        if (!client.redirect_uris.every(uri => this.isChatGptRedirect(uri))) {
          throw new InvalidRequestError('Only ChatGPT redirect URIs are accepted')
        }
        const safe = {
          client_id: client.client_id,
          redirect_uris: client.redirect_uris,
          client_name: typeof client.client_name === 'string' ? client.client_name.slice(0, 200) : undefined,
          scope: typeof client.scope === 'string' ? client.scope.slice(0, 200) : undefined,
          token_endpoint_auth_method: 'none',
        } satisfies OAuthClientInformationFull
        await this.prisma.mcpOAuthClient.upsert({
          where: { clientId: safe.client_id },
          create: { clientId: safe.client_id, redirectUris: safe.redirect_uris, clientName: safe.client_name, scope: safe.scope },
          update: { redirectUris: safe.redirect_uris, clientName: safe.client_name, scope: safe.scope },
        })
        return safe
      },
    }
  }

  async authorize(client: OAuthClientInformationFull, params: AuthorizationParams, res: Response): Promise<void> {
    this.assertEnabled()
    if (params.codeChallenge.length > 200 || params.redirectUri.length > 2000 || (params.state?.length || 0) > 2000) {
      throw new InvalidRequestError('OAuth authorization request exceeds MCP limits')
    }
    const scopes = this.validateScopes(params.scopes || [])
    this.assertResource(params.resource)
    const authorization = await this.prisma.mcpOAuthAuthorization.create({
      data: {
        id: randomUUID(),
        clientId: client.client_id,
        redirectUri: params.redirectUri,
        resource: this.resourceUrl.href,
        scopes,
        codeChallenge: params.codeChallenge,
        state: params.state || null,
        expiresAt: new Date(Date.now() + AUTHORIZATION_SECONDS * 1000),
      },
    })
    this.renderLoginForm(res, authorization.id)
  }

  async challengeForAuthorizationCode(client: OAuthClientInformationFull, authorizationCode: string): Promise<string> {
    const row = await this.findApprovedAuthorization(client.client_id, authorizationCode)
    return row.codeChallenge
  }

  async exchangeAuthorizationCode(client: OAuthClientInformationFull, authorizationCode: string, _codeVerifier?: string, redirectUri?: string, resource?: URL): Promise<OAuthTokens> {
    // RFC 8707 permits clients to omit resource on the token exchange when it
    // was already bound during authorization. Keep the same fixed audience.
    this.assertResource(resource ?? this.resourceUrl)
    const row = await this.findApprovedAuthorization(client.client_id, authorizationCode)
    if (redirectUri !== row.redirectUri) throw new InvalidGrantError('redirect_uri does not match the authorization request')
    const consumed = await this.prisma.mcpOAuthAuthorization.updateMany({
      where: { id: row.id, status: 'approved', consumedAt: null, expiresAt: { gte: new Date() } },
      data: { status: 'consumed', consumedAt: new Date() },
    })
    if (consumed.count !== 1 || !row.userId) throw new InvalidGrantError('authorization code is expired or already used')
    return this.issueTokens(row.userId, client.client_id, this.scopesFromJson(row.scopes), row.resource)
  }

  async exchangeRefreshToken(client: OAuthClientInformationFull, refreshToken: string, scopes?: string[], resource?: URL): Promise<OAuthTokens> {
    this.assertResource(resource ?? this.resourceUrl)
    const payload = await this.verifyJwt(refreshToken, 'mcp_refresh')
    if (payload.clientId !== client.client_id || payload.resource !== this.resourceUrl.href) throw new InvalidGrantError('refresh token was not issued for this client')
    const requestedScopes = scopes?.length ? this.validateScopes(scopes) : payload.scope
    if (!requestedScopes.every(scope => payload.scope.includes(scope))) throw new InvalidScopeError('refresh cannot expand scopes')
    const tokenHash = this.hashOpaqueToken(refreshToken)
    const consumed = await this.prisma.mcpOAuthRefreshToken.updateMany({
      where: { tokenHash, clientId: client.client_id, userId: payload.sub, revokedAt: null, expiresAt: { gte: new Date() } },
      data: { revokedAt: new Date() },
    })
    if (consumed.count !== 1) throw new InvalidGrantError('refresh token is expired or already used')
    return this.issueTokens(payload.sub, client.client_id, requestedScopes, this.resourceUrl.href)
  }

  async verifyAccessToken(token: string): Promise<AuthInfo> {
    const payload = await this.verifyJwt(token, 'mcp_access')
    if (payload.resource !== this.resourceUrl.href || !payload.scope.includes(MCP_SCOPE)) throw new Error('invalid MCP token audience or scope')
    if (!this.allowedOperatorIds.has(payload.sub)) throw new Error('MCP operator is no longer allowed')
    const user = await this.prisma.user.findUnique({ where: { id: payload.sub }, select: { status: true, tokenVersion: true } })
    if (!user || user.status !== 1 || user.tokenVersion !== payload.tokenVersion) throw new Error('MCP operator session is no longer valid')
    return {
      token,
      clientId: payload.clientId,
      scopes: payload.scope,
      expiresAt: payload.exp,
      resource: this.resourceUrl,
      extra: { userId: payload.sub },
    }
  }

  async handleLogin(request: Request, response: Response): Promise<void> {
    if (!this.enabled) return void response.status(503).send('MCP is not configured')
    const authorizationId = typeof request.body?.authorizationId === 'string' ? request.body.authorizationId : ''
    const username = typeof request.body?.username === 'string' ? request.body.username.trim() : ''
    const password = typeof request.body?.password === 'string' ? request.body.password : ''
    const authorization = await this.prisma.mcpOAuthAuthorization.findFirst({
      where: { id: authorizationId, status: 'pending', expiresAt: { gte: new Date() } },
    })
    if (!authorization || !username || !password) return void this.renderLoginForm(response, authorizationId, '登录已过期或账号信息无效')

    const user = await this.prisma.user.findUnique({
      where: { username },
      include: { roles: { include: { role: { select: { name: true } } } } },
    })
    const isAllowedAdministrator = Boolean(
      user
      && user.status === 1
      && this.allowedOperatorIds.has(user.id)
      && user.roles.some(entry => entry.role.name.startsWith('admin_'))
      && bcrypt.compareSync(password, user.password),
    )
    if (!user || !isAllowedAdministrator) return void this.renderLoginForm(response, authorizationId, '此账号没有访问生产数据 MCP 的权限')

    const code = randomBytes(32).toString('base64url')
    const approval = await this.prisma.mcpOAuthAuthorization.updateMany({
      where: { id: authorization.id, status: 'pending', expiresAt: { gte: new Date() } },
      data: { codeHash: this.hashOpaqueToken(code), status: 'approved', userId: user.id, approvedAt: new Date() },
    })
    if (approval.count !== 1) return void this.renderLoginForm(response, authorizationId, '登录已过期，请返回 ChatGPT 重新连接')
    await this.writeAudit(user.id, 'oauth_authorized', { clientId: authorization.clientId })
    const redirect = new URL(authorization.redirectUri)
    redirect.searchParams.set('code', code)
    if (authorization.state) redirect.searchParams.set('state', authorization.state)
    response.redirect(302, redirect.href)
  }

  async handleMcpRequest(request: Request, response: Response): Promise<void> {
    try {
      const server = this.createServer()
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined })
      await server.connect(transport)
      await transport.handleRequest(request, response, request.body)
      response.on('close', () => {
        void transport.close()
        void server.close()
      })
    } catch (error) {
      this.logger.error(`MCP_REQUEST_FAILED ${error instanceof Error ? error.message : 'unknown'}`)
      if (!response.headersSent) response.status(500).json({ jsonrpc: '2.0', error: { code: -32603, message: 'Internal server error' }, id: null })
    }
  }

  async handleUnsupportedMcpMethod(_request: Request, response: Response): Promise<void> {
    response.status(405).json({ jsonrpc: '2.0', error: { code: -32000, message: 'Method not allowed' }, id: null })
  }

  async platformOverview(days: 1 | 7 | 30, auth: AuthInfo, requestId: string | number): Promise<Record<string, unknown>> {
    const context = this.accessContext(auth, requestId)
    await this.recordToolAccess(context, 'platform_overview', { days })
    const asOf = new Date()
    const since = new Date(asOf.getTime() - days * 86400000)
    const [users, newUsers, activeUsers, students, teachers, projects, chatsV1, chatsV2, learningProjects] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { createdAt: { gte: since, lte: asOf } } }),
      this.prisma.user.count({ where: { status: 1 } }),
      this.prisma.studentProfile.count(),
      this.prisma.teacherProfile.count(),
      this.prisma.project.groupBy({ by: ['status'], _count: { _all: true } }),
      this.prisma.chatSession.count({ where: { updatedAt: { gte: since, lte: asOf } } }),
      this.prisma.chatSessionV2.count({ where: { updatedAt: { gte: since, lte: asOf } } }),
      this.prisma.studentLearningProject.count({ where: { updatedAt: { gte: since, lte: asOf } } }),
    ])
    return {
      period: { days, since: since.toISOString(), asOf: asOf.toISOString() },
      users: { total: users, active: activeUsers, newInPeriod: newUsers, students, teachers },
      projectsByStatus: projects.map(item => ({ status: item.status, count: item._count._all })),
      activity: { chatSessionsV1Updated: chatsV1, chatSessionsV2Updated: chatsV2, learningProjectsUpdated: learningProjects },
      privacy: 'Only aggregate counts. No names, contact details, learner records, chat content, files, or credentials are returned.',
    }
  }

  async aiUsageAndReliability(days: 1 | 7 | 30, auth: AuthInfo, requestId: string | number): Promise<Record<string, unknown>> {
    const context = this.accessContext(auth, requestId)
    await this.recordToolAccess(context, 'ai_usage_and_reliability', { days })
    const asOf = new Date()
    const since = new Date(asOf.getTime() - days * 86400000)
    const [usage, calls] = await Promise.all([
      this.prisma.tokenUsage.groupBy({
        by: ['modelId'],
        where: { usageDate: { gte: since, lte: asOf } },
        _sum: { inputTokens: true, outputTokens: true, totalTokens: true, cost: true },
        _count: { _all: true },
        orderBy: { _count: { modelId: 'desc' } },
        take: 50,
      }),
      this.prisma.$queryRaw<Array<{ operation: string; modelCode: string; provider: string; route: string; streaming: boolean; calls: number; succeeded: number; failed: number; cancelled: number; averageMs: number | null; p95Ms: number | null }>>(Prisma.sql`
        SELECT operation, model_code AS "modelCode", provider, route, streaming,
          count(*)::int AS calls,
          count(*) FILTER (WHERE outcome = 'success')::int AS succeeded,
          count(*) FILTER (WHERE outcome = 'failed')::int AS failed,
          count(*) FILTER (WHERE outcome = 'cancelled')::int AS cancelled,
          round(avg(elapsed_ms))::int AS "averageMs",
          percentile_disc(0.95) WITHIN GROUP (ORDER BY elapsed_ms)::int AS "p95Ms"
        FROM ai_call_metrics
        WHERE created_at >= ${since} AND created_at <= ${asOf}
        GROUP BY operation, model_code, provider, route, streaming
        ORDER BY calls DESC
        LIMIT 50
      `),
    ])
    const modelIds = usage.flatMap(item => item.modelId === null ? [] : [item.modelId])
    const models = modelIds.length
      ? await this.prisma.aiModel.findMany({ where: { id: { in: modelIds } }, select: { id: true, name: true, displayName: true, provider: true, modelCode: true } })
      : []
    const modelById = new Map(models.map(model => [model.id, model]))
    return {
      period: { days, since: since.toISOString(), asOf: asOf.toISOString() },
      tokenUsageByModel: usage.map(item => {
        const model = item.modelId === null ? undefined : modelById.get(item.modelId)
        return {
          model: model ? { name: model.displayName || model.name, provider: model.provider, modelCode: model.modelCode } : { name: 'unlinked' },
          calls: item._count._all,
          inputTokens: item._sum.inputTokens || 0,
          outputTokens: item._sum.outputTokens || 0,
          totalTokens: item._sum.totalTokens || 0,
          recordedCost: item._sum.cost ? Number(item._sum.cost) : null,
        }
      }),
      reliabilityByOperation: calls,
      limits: 'AI call metrics do not include prompts, responses, API keys, endpoints, learner identities, or IP addresses.',
    }
  }

  private createServer() {
    const server = new McpServer(
      { name: 'xiangyang-private-business-data', version: '1.0.0' },
      { instructions: 'This server provides aggregate, privacy-safe operational metrics for 向阳学力. It never returns learner records, messages, uploaded files, secrets, API endpoints, IP addresses, or arbitrary database results. Use it only for authorized product, reliability, and cost analysis.' },
    )
    const days = z.union([z.literal(1), z.literal(7), z.literal(30)]).default(7)
    server.registerTool('get_platform_overview', {
      title: 'Get platform overview',
      description: 'Returns aggregate users, projects, and activity counts for 1, 7, or 30 days. It does not return any individual or learner content.',
      inputSchema: { days },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    }, async ({ days: requestedDays }, extra) => {
      const result = await this.platformOverview(requestedDays, this.requiredAuth(extra.authInfo), extra.requestId)
      return { structuredContent: result, content: [{ type: 'text', text: `Returned aggregate platform metrics for the last ${requestedDays} days.` }] }
    })
    server.registerTool('get_ai_usage_and_reliability', {
      title: 'Get AI usage and reliability',
      description: 'Returns aggregate token usage, recorded cost, latency, and success/failure counts for 1, 7, or 30 days. It excludes prompts, responses, credentials, and learner identity.',
      inputSchema: { days },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    }, async ({ days: requestedDays }, extra) => {
      const result = await this.aiUsageAndReliability(requestedDays, this.requiredAuth(extra.authInfo), extra.requestId)
      return { structuredContent: result, content: [{ type: 'text', text: `Returned aggregate AI usage and reliability metrics for the last ${requestedDays} days.` }] }
    })
    return server
  }

  private async findApprovedAuthorization(clientId: string, code: string) {
    const row = await this.prisma.mcpOAuthAuthorization.findUnique({ where: { codeHash: this.hashOpaqueToken(code) } })
    if (!row || row.clientId !== clientId || row.status !== 'approved' || row.consumedAt || row.expiresAt < new Date()) {
      throw new InvalidGrantError('authorization code is invalid, expired, or already used')
    }
    return row
  }

  private async issueTokens(userId: number, clientId: string, scopes: string[], resource: string): Promise<OAuthTokens> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true, status: true, tokenVersion: true } })
    if (!user || user.status !== 1 || !this.allowedOperatorIds.has(user.id)) throw new AccessDeniedError('MCP operator is not allowed')
    const base: Omit<McpTokenPayload, 'tokenType' | 'jti'> = { sub: user.id, clientId, scope: scopes, resource, tokenVersion: user.tokenVersion }
    const accessToken = await this.jwt.signAsync({ ...base, tokenType: 'mcp_access', jti: randomUUID() }, { expiresIn: ACCESS_TOKEN_SECONDS, audience: resource })
    const refreshToken = await this.jwt.signAsync({ ...base, tokenType: 'mcp_refresh', jti: randomUUID() }, { expiresIn: REFRESH_TOKEN_SECONDS, audience: resource })
    await this.prisma.mcpOAuthRefreshToken.create({
      data: { tokenHash: this.hashOpaqueToken(refreshToken), clientId, userId: user.id, resource, scopes, expiresAt: new Date(Date.now() + REFRESH_TOKEN_SECONDS * 1000) },
    })
    return { access_token: accessToken, token_type: 'Bearer', expires_in: ACCESS_TOKEN_SECONDS, refresh_token: refreshToken, scope: scopes.join(' ') }
  }

  private async verifyJwt(token: string, tokenType: McpTokenPayload['tokenType']): Promise<McpTokenPayload> {
    this.assertEnabled()
    try {
      const payload = await this.jwt.verifyAsync<McpTokenPayload>(token, { audience: this.resourceUrl.href })
      if (payload.tokenType !== tokenType || !Number.isSafeInteger(payload.sub) || payload.sub < 1 || !Array.isArray(payload.scope) || typeof payload.clientId !== 'string' || typeof payload.resource !== 'string' || !Number.isSafeInteger(payload.tokenVersion)) throw new Error('invalid claims')
      return payload
    } catch {
      throw new Error('invalid or expired token')
    }
  }

  private async recordToolAccess(context: { userId: number; clientId: string; requestId: string }, tool: string, parameters: object): Promise<void> {
    this.enforceToolRateLimit(context.userId)
    await this.writeAudit(context.userId, tool, { clientId: context.clientId, requestId: context.requestId, parameters })
  }

  private async writeAudit(userId: number, action: string, afterValue: object): Promise<void> {
    try {
      await this.prisma.auditLog.create({ data: { userId, auditType: 'mcp_business_data', targetType: 'mcp_tool', targetId: 0, action, afterValue, isSuspicious: 0 } })
    } catch {
      throw new Error('MCP audit logging is unavailable')
    }
  }

  private accessContext(auth: AuthInfo, requestId: string | number) {
    const userId = auth.extra?.userId
    if (typeof userId !== 'number' || !Number.isSafeInteger(userId) || typeof auth.clientId !== 'string') throw new Error('missing MCP authorization context')
    return { userId, clientId: auth.clientId, requestId: String(requestId).slice(0, 120) }
  }

  private requiredAuth(auth: AuthInfo | undefined): AuthInfo {
    if (!auth) throw new Error('missing MCP authorization')
    return auth
  }

  private enforceToolRateLimit(userId: number) {
    const now = Date.now()
    const current = this.calls.get(userId)
    if (!current || now - current.startedAt >= TOOL_CALL_WINDOW_MS) {
      this.calls.set(userId, { startedAt: now, count: 1 })
      return
    }
    if (current.count >= this.maxCallsPerMinute) throw new Error('MCP tool rate limit reached; retry in one minute')
    current.count += 1
  }

  private validateScopes(requested: string[]) {
    if (requested.some(scope => scope !== MCP_SCOPE)) throw new InvalidScopeError('Only business_metrics:read is available')
    return [MCP_SCOPE]
  }

  private assertResource(resource: URL | undefined) {
    if (!resource || resource.href !== this.resourceUrl.href) throw new InvalidTargetError('MCP token must be issued for this resource')
  }

  private isChatGptRedirect(uri: string) {
    try {
      const url = new URL(uri)
      return url.protocol === 'https:' && url.hostname === 'chatgpt.com' && url.pathname.startsWith('/connector')
    } catch {
      return false
    }
  }

  private scopesFromJson(value: Prisma.JsonValue): string[] {
    return Array.isArray(value) && value.every(item => typeof item === 'string') ? value : [MCP_SCOPE]
  }

  private hashOpaqueToken(value: string) {
    return createHash('sha256').update(value).digest('hex')
  }

  private renderLoginForm(response: Response, authorizationId: string, error?: string) {
    response.setHeader('Cache-Control', 'no-store')
    response.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'")
    response.type('html').status(error ? 403 : 200).send(`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>向阳学力 MCP 授权</title><style>body{font:16px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;max-width:420px;margin:10vh auto;padding:24px;color:#172033}label{display:block;margin:16px 0 6px}input{box-sizing:border-box;width:100%;padding:10px;font-size:16px}button{margin-top:20px;padding:10px 16px;font-size:16px}.error{color:#b42318}</style><h1>向阳学力 MCP 授权</h1><p>仅限已配置的系统管理员访问聚合运营数据。</p>${error ? '<p class="error">' + error + '</p>' : ''}<form method="post" action="/mcp-login"><input type="hidden" name="authorizationId" value="${authorizationId}"><label for="username">账号</label><input id="username" name="username" autocomplete="username" required><label for="password">密码</label><input id="password" name="password" type="password" autocomplete="current-password" required><button type="submit">授权 ChatGPT 访问</button></form></html>`)
  }

  private readConfiguration(): { origin: URL; signingSecret: string; allowedOperatorIds: Set<number>; maxCallsPerMinute: number } | null {
    const value = process.env.MCP_PUBLIC_ORIGIN?.trim()
    const signingSecret = process.env.MCP_OAUTH_SIGNING_SECRET || ''
    const allowedOperatorIds = new Set((process.env.MCP_ALLOWED_OPERATOR_IDS || '').split(',').map(value => Number(value.trim())).filter(value => Number.isSafeInteger(value) && value > 0))
    const maxCallsPerMinute = Number(process.env.MCP_MAX_TOOL_CALLS_PER_MINUTE || 20)
    if (!value || signingSecret.length < 32 || allowedOperatorIds.size === 0 || !Number.isInteger(maxCallsPerMinute) || maxCallsPerMinute < 1 || maxCallsPerMinute > 120) return null
    try {
      const origin = new URL(value)
      if (origin.pathname !== '/' || origin.search || origin.hash || (origin.protocol !== 'https:' && process.env.APP_ENV === 'production')) return null
      return { origin, signingSecret, allowedOperatorIds, maxCallsPerMinute }
    } catch {
      return null
    }
  }

  private assertEnabled() {
    if (!this.enabled) throw new Error('MCP is not configured')
  }
}
