import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { McpBusinessDataService } from '../src/mcp/mcp-business-data.service'

const originalEnvironment = {
  APP_ENV: process.env.APP_ENV,
  MCP_PUBLIC_ORIGIN: process.env.MCP_PUBLIC_ORIGIN,
  MCP_OAUTH_SIGNING_SECRET: process.env.MCP_OAUTH_SIGNING_SECRET,
  MCP_ALLOWED_OPERATOR_IDS: process.env.MCP_ALLOWED_OPERATOR_IDS,
  MCP_MAX_TOOL_CALLS_PER_MINUTE: process.env.MCP_MAX_TOOL_CALLS_PER_MINUTE,
}

function configureMcpEnvironment(maxCalls = 20) {
  process.env.APP_ENV = 'test'
  process.env.MCP_PUBLIC_ORIGIN = 'https://mcp.example.com'
  process.env.MCP_OAUTH_SIGNING_SECRET = 'mcp-test-signing-secret-at-least-thirty-two-characters'
  process.env.MCP_ALLOWED_OPERATOR_IDS = '42'
  process.env.MCP_MAX_TOOL_CALLS_PER_MINUTE = String(maxCalls)
}

function restoreEnvironment() {
  for (const [name, value] of Object.entries(originalEnvironment)) {
    if (value === undefined) delete process.env[name]
    else process.env[name] = value
  }
}

function aggregatePrisma() {
  const auditWrites: any[] = []
  return {
    auditWrites,
    prisma: {
      auditLog: { create: async ({ data }: any) => { auditWrites.push(data) } },
      user: {
        count: async ({ where }: any = {}) => where?.status === 1 ? 8 : where?.createdAt ? 3 : 12,
      },
      studentProfile: { count: async () => 7 },
      teacherProfile: { count: async () => 2 },
      project: { groupBy: async () => [{ status: 1, _count: { _all: 4 } }] },
      chatSession: { count: async () => 5 },
      chatSessionV2: { count: async () => 6 },
      studentLearningProject: { count: async () => 9 },
      tokenUsage: {
        groupBy: async () => [{ modelId: 3, _count: { _all: 2 }, _sum: { inputTokens: 10, outputTokens: 20, totalTokens: 30, cost: { toString: () => '0.120000' } } }],
      },
      $queryRaw: async () => [{ operation: 'student_chat', modelCode: 'model-a', provider: 'gateway', route: 'gateway', streaming: true, calls: 2, succeeded: 2, failed: 0, cancelled: 0, averageMs: 300, p95Ms: 400 }],
      aiModel: { findMany: async () => [{ id: 3, name: 'Model A', displayName: 'Model A', provider: 'gateway', modelCode: 'model-a' }] },
    },
  }
}

test('private MCP is fail-closed without its dedicated production configuration', async () => {
  delete process.env.MCP_PUBLIC_ORIGIN
  delete process.env.MCP_OAUTH_SIGNING_SECRET
  delete process.env.MCP_ALLOWED_OPERATOR_IDS
  const service = new McpBusinessDataService({} as any)
  await service.onModuleInit()
  await assert.rejects(() => service.verifyAccessToken('not-a-token'))
  restoreEnvironment()
})

test('platform overview exposes aggregate counts and writes a bounded audit event', async () => {
  configureMcpEnvironment()
  const { prisma, auditWrites } = aggregatePrisma()
  const service = new McpBusinessDataService(prisma as any)
  await service.onModuleInit()
  const result = await service.platformOverview(7, { clientId: 'chatgpt-client', extra: { userId: 42 } } as any, 'request-1')

  assert.deepEqual(result.users, { total: 12, active: 8, newInPeriod: 3, students: 7, teachers: 2 })
  assert.deepEqual(result.activity, { chatSessionsV1Updated: 5, chatSessionsV2Updated: 6, learningProjectsUpdated: 9 })
  assert.deepEqual(auditWrites, [{ userId: 42, auditType: 'mcp_business_data', targetType: 'mcp_tool', targetId: 0, action: 'platform_overview', afterValue: { clientId: 'chatgpt-client', requestId: 'request-1', parameters: { days: 7 } }, isSuspicious: 0 }])
  restoreEnvironment()
})

test('AI summary returns cost and reliability aggregates without provider credentials', async () => {
  configureMcpEnvironment()
  const { prisma } = aggregatePrisma()
  const service = new McpBusinessDataService(prisma as any)
  await service.onModuleInit()
  const result = await service.aiUsageAndReliability(30, { clientId: 'chatgpt-client', extra: { userId: 42 } } as any, 'request-2')

  assert.deepEqual(result.tokenUsageByModel, [{ model: { name: 'Model A', provider: 'gateway', modelCode: 'model-a' }, calls: 2, inputTokens: 10, outputTokens: 20, totalTokens: 30, recordedCost: 0.12 }])
  assert.equal((result.reliabilityByOperation as any[])[0].operation, 'student_chat')
  assert.match(String(result.limits), /API keys/)
  restoreEnvironment()
})

test('OAuth client registration only accepts ChatGPT public PKCE redirects', async () => {
  configureMcpEnvironment()
  const upserts: any[] = []
  const service = new McpBusinessDataService({ mcpOAuthClient: { upsert: async (value: any) => upserts.push(value) } } as any)
  await service.onModuleInit()
  const clients = service.clientsStore
  await assert.rejects(() => clients.registerClient!({ client_id: 'bad-client', redirect_uris: ['https://attacker.example/callback'], token_endpoint_auth_method: 'none' } as any))
  await clients.registerClient!({ client_id: 'chatgpt-client', redirect_uris: ['https://chatgpt.com/connector_platform_oauth_redirect'], token_endpoint_auth_method: 'none' } as any)
  assert.equal(upserts.length, 1)
  restoreEnvironment()
})

test('OAuth code exchange keeps the fixed MCP audience when a client omits resource', async () => {
  configureMcpEnvironment()
  const authorization = {
    id: 'authorization-1', clientId: 'chatgpt-client', status: 'approved', consumedAt: null,
    expiresAt: new Date(Date.now() + 60_000), userId: 42,
    scopes: ['business_metrics:read'], resource: 'https://mcp.example.com/mcp', codeChallenge: 'challenge',
    redirectUri: 'https://chatgpt.com/connector/oauth/callback',
  }
  const prisma = {
    mcpOAuthAuthorization: {
      findUnique: async () => authorization,
      updateMany: async () => ({ count: 1 }),
    },
    user: { findUnique: async () => ({ id: 42, status: 1, tokenVersion: 0 }) },
    mcpOAuthRefreshToken: { create: async () => undefined },
  }
  const service = new McpBusinessDataService(prisma as any)
  await service.onModuleInit()

  const tokens = await service.exchangeAuthorizationCode(
    { client_id: 'chatgpt-client', redirect_uris: ['https://chatgpt.com/connector/oauth/callback'] } as any,
    'authorization-code',
    undefined,
    'https://chatgpt.com/connector/oauth/callback',
  )

  assert.equal(tokens.token_type, 'Bearer')
  assert.ok(tokens.access_token)
  restoreEnvironment()
})

test('tool calls are limited per authorized operator', async () => {
  configureMcpEnvironment(1)
  const { prisma } = aggregatePrisma()
  const service = new McpBusinessDataService(prisma as any)
  await service.onModuleInit()
  await service.platformOverview(1, { clientId: 'chatgpt-client', extra: { userId: 42 } } as any, 'request-3')
  await assert.rejects(() => service.platformOverview(1, { clientId: 'chatgpt-client', extra: { userId: 42 } } as any, 'request-4'), /rate limit/)
  restoreEnvironment()
})
