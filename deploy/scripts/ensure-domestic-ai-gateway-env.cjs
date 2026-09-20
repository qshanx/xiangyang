#!/usr/bin/env node

const crypto = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')

const [envPath] = process.argv.slice(2)
if (!envPath || !path.isAbsolute(envPath)) {
  throw new Error('usage: ensure-domestic-ai-gateway-env.cjs <absolute-shared-env-path>')
}

const values = new Map()
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^([A-Z][A-Z0-9_]*)=(.*)$/)
    if (match) values.set(match[1], match[2])
  }
}

if (!values.get('DASHSCOPE_API_KEY')) {
  throw new Error('国内 AI 网关缺少 DASHSCOPE_API_KEY；请只在受限网关环境文件中配置')
}

values.set('GATEWAY_SECRET', values.get('GATEWAY_SECRET') || crypto.randomBytes(32).toString('hex'))
values.set('DASHSCOPE_OPENAI_CHAT_ENDPOINT', values.get('DASHSCOPE_OPENAI_CHAT_ENDPOINT') || 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions')
values.set('DASHSCOPE_TTS_ENDPOINT', values.get('DASHSCOPE_TTS_ENDPOINT') || 'https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation')

fs.mkdirSync(path.dirname(envPath), { recursive: true, mode: 0o700 })
const rendered = [...values].map(([key, value]) => `${key}=${value}`).join('\n') + '\n'
fs.writeFileSync(envPath, rendered, { mode: 0o600 })
fs.chmodSync(envPath, 0o600)
console.log('国内 AI 网关受限环境已校验。')
