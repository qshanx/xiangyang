#!/usr/bin/env node

const crypto = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const { PrismaClient } = require(require.resolve('@prisma/client', { paths: [process.cwd()] }))

const [envPath, recipientPublicKeyPath, outputPath] = process.argv.slice(2)

if (!envPath || !recipientPublicKeyPath || !outputPath) {
  throw new Error('usage: export-germany-relay-credential.cjs <env-path> <recipient-public-key> <output-path>')
}

function readEnvironment(filePath) {
  const values = {}
  for (const line of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/)
    if (match) values[match[1]] = match[2]
  }
  return values
}

function decryptApiKey(encrypted, encryptionKey) {
  const [ivHex, tagHex, ciphertext] = String(encrypted || '').split(':')
  if (!ivHex || !tagHex || !ciphertext || !encryptionKey) return ''
  try {
    const key = crypto.scryptSync(encryptionKey, 'salt', 32)
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'))
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'))
    return decipher.update(ciphertext, 'hex', 'utf8') + decipher.final('utf8')
  } catch {
    return ''
  }
}

function createEnvelope(payload, recipientPublicKey) {
  const dataKey = crypto.randomBytes(32)
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', dataKey, iv)
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(payload), 'utf8'), cipher.final()])
  return {
    version: 1,
    algorithm: 'RSA-OAEP-SHA256+A256GCM',
    encryptedKey: crypto.publicEncrypt({ key: recipientPublicKey, oaepHash: 'sha256' }, dataKey).toString('base64'),
    iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
    ciphertext: ciphertext.toString('base64'),
  }
}

async function main() {
  const environment = readEnvironment(envPath)
  if (!environment.DATABASE_URL || !environment.ENCRYPTION_KEY) {
    throw new Error('国内运行配置缺少 DATABASE_URL 或 ENCRYPTION_KEY')
  }
  const prisma = new PrismaClient({ datasources: { db: { url: environment.DATABASE_URL } } })
  try {
    const relayModel = await prisma.aiModel.findFirst({
      where: { isActive: 1, connectionStatus: 1, modelCode: 'gpt-5.6-sol' },
      orderBy: [{ isDefault: 'desc' }, { sortOrder: 'asc' }, { id: 'asc' }],
      select: { provider: true, modelCode: true, encryptedApiKey: true, apiEndpoint: true },
    })
    if (!relayModel) throw new Error('没有找到已测试通过的 GPT 5.6 中转模型')
    const endpoint = String(relayModel.apiEndpoint || '')
    if (new URL(endpoint).host !== 'zz.erdogai.com') {
      throw new Error('当前 GPT 5.6 模型未使用预期的中转地址')
    }
    const apiKey = decryptApiKey(relayModel.encryptedApiKey, environment.ENCRYPTION_KEY)
    if (!apiKey) throw new Error('无法解密现有中转模型凭据')

    const envelope = createEnvelope({ endpoint, model: relayModel.modelCode, apiKey }, fs.readFileSync(recipientPublicKeyPath, 'utf8'))
    const directory = path.dirname(outputPath)
    const temporaryPath = path.join(directory, `.${path.basename(outputPath)}.${process.pid}.tmp`)
    fs.writeFileSync(temporaryPath, `${JSON.stringify(envelope)}\n`, { mode: 0o600, flag: 'wx' })
    const owner = fs.statSync(directory)
    fs.chownSync(temporaryPath, owner.uid, owner.gid)
    fs.renameSync(temporaryPath, outputPath)
    console.log('已生成仅德国服务器可解密的中转凭据包。')
  } finally {
    await prisma.$disconnect()
  }
}

main().catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
