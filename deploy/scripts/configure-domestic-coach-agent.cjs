#!/usr/bin/env node
// One-time #1082 rollout authorized by the operator. Never returns credentials.
const fs = require('node:fs')
const path = require('node:path')
const { createRequire } = require('node:module')
const marker = 'COACH_AGENT_DEEPSEEK_V1_PROVISIONED'

function render(source, updates) {
  const lines = source.split(/\r?\n/).filter(line => !updates.has(line.split('=', 1)[0]))
  return lines.join('\n').trimEnd() + '\n' + [...updates].map(([key, value]) => `${key}=${value}`).join('\n') + '\n'
}

function configuration(model, apiKey, backend) {
  if (!model || model.name !== 'deepseek-direct' || model.provider !== 'deepseek'
      || model.modelCode !== 'deepseek-flash' || model.isDefault !== 1 || model.isActive !== 1
      || model.capability !== 'chat' || model.fallbackModelId != null) throw new Error('model_changed')
  const endpoint = model.apiEndpoint || 'https://api.deepseek.com/v1/chat/completions'
  if (!['https://api.deepseek.com/v1/chat/completions', 'https://api.deepseek.com/chat/completions'].includes(endpoint)) throw new Error('endpoint_changed')
  if (typeof apiKey !== 'string' || !/^[A-Za-z0-9._-]{16,512}$/.test(apiKey)) throw new Error('credential_invalid')
  const aliases = JSON.parse(backend.AI_GATEWAY_MODEL_ALIASES || '{}')
  if (!aliases || Array.isArray(aliases) || typeof aliases !== 'object') throw new Error('invalid_aliases')
  if (aliases['deepseek:deepseek-flash'] && aliases['deepseek:deepseek-flash'] !== 'coach-deepseek') throw new Error('route_conflict')
  aliases['deepseek:deepseek-flash'] = 'coach-deepseek'
  return {
    backend: new Map([
      ['AI_GATEWAY_MODEL_ALIASES', JSON.stringify(aliases)],
      ['STUDENT_V1_SSE_AI_GATEWAY_ENABLED', 'true'],
      ['STUDENT_WRONG_QUESTION_AI_GATEWAY_ENABLED', 'true'],
      ['STUDENT_CHAT_IMAGE_AI_GATEWAY_ENABLED', 'false'],
      [marker, 'true'],
    ]),
    gateway: new Map([
      ['COACH_DEEPSEEK_ENDPOINT', endpoint],
      ['COACH_DEEPSEEK_API_KEY', apiKey],
    ]),
  }
}

function write(file, source, updates) {
  const temporary = `${file}.coach-agent-${process.pid}`
  try {
    fs.writeFileSync(temporary, render(source, updates), { mode: 0o600, flag: 'wx' })
    const stat = fs.statSync(file)
    fs.chownSync(temporary, stat.uid, stat.gid)
    fs.renameSync(temporary, file)
  } finally { fs.rmSync(temporary, { force: true }) }
}

async function main() {
  const [gatewayPath, backendDirectory] = process.argv.slice(2)
  if (![gatewayPath, backendDirectory].every(value => value && path.isAbsolute(value))) throw new Error('absolute_paths_required')
  const backendPath = path.join(backendDirectory, '.env')
  const backendRequire = createRequire(path.join(backendDirectory, 'package.json'))
  const { parse } = backendRequire('dotenv')
  const backendSource = fs.readFileSync(backendPath, 'utf8')
  const backend = parse(backendSource)
  if (backend[marker] === 'true') return
  // Load only inside the business host process; the Gateway never gets DB access.
  process.env.DATABASE_URL = backend.DATABASE_URL
  process.env.ENCRYPTION_KEY = backend.ENCRYPTION_KEY
  const { PrismaClient } = backendRequire('@prisma/client')
  const { decrypt } = backendRequire('./dist/common/crypto.util.js')
  const prisma = new PrismaClient({ log: [] })
  try {
    const models = await prisma.aiModel.findMany({
      where: { name: 'deepseek-direct', provider: 'deepseek', modelCode: 'deepseek-flash', fallbackModelId: null,
        isDefault: 1, isActive: 1, capability: 'chat' },
      select: { id: true, name: true, provider: true, modelCode: true, isDefault: true, isActive: true,
        capability: true, fallbackModelId: true, apiEndpoint: true, encryptedApiKey: true },
    })
    if (models.length !== 1) throw new Error('default_model_changed')
    const gatewaySource = fs.readFileSync(gatewayPath, 'utf8')
    const updates = configuration(models[0], decrypt(models[0].encryptedApiKey), backend)
    // Validate everything before writing either file. Release owns both backups.
    write(gatewayPath, gatewaySource, updates.gateway)
    write(backendPath, backendSource, updates.backend)
    console.log(`国内教练网关接线已配置（modelId=${models[0].id}）；仍需正式 Agent 能力核验。`)
  } finally { await prisma.$disconnect() }
}

module.exports = { configuration, render }
if (require.main === module) main().catch(() => {
  // Prisma and crypto errors may contain configuration; never print them.
  console.error('国内教练网关配置失败：默认模型、路由或凭据不符合已批准的 DeepSeek 配置；未启用 Agent。')
  process.exitCode = 1
})
