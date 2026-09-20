#!/usr/bin/env node

import { readFileSync } from 'node:fs'

function usage() {
  process.stderr.write('usage: read-ai-gateway-env.mjs --file <path> (--value <NAME> | --chat-backend)\n')
  process.exit(2)
}

const args = process.argv.slice(2)
const fileIndex = args.indexOf('--file')
if (fileIndex === -1 || !args[fileIndex + 1]) usage()
const file = args[fileIndex + 1]
const valueIndex = args.indexOf('--value')
const chatBackend = args.includes('--chat-backend')
if (chatBackend === (valueIndex !== -1)) usage()
const name = chatBackend ? 'AI_GATEWAY_CHAT_BACKEND' : args[valueIndex + 1]
if (!/^[A-Z][A-Z0-9_]*$/.test(name || '')) usage()

function parseValue(source, key) {
  let result = ''
  for (const line of source.split(/\r?\n/)) {
    const match = line.match(new RegExp(`^\\s*${key}\\s*=\\s*(.*?)\\s*$`))
    if (!match) continue
    let value = match[1].trim()
    if (value.startsWith('"') || value.startsWith("'")) {
      const quote = value[0]
      const closingQuote = value.indexOf(quote, 1)
      value = closingQuote === -1 ? value : value.slice(1, closingQuote)
    } else {
      value = value.replace(/\s+#.*$/, '').trim()
    }
    result = value
  }
  return result
}

const value = parseValue(readFileSync(file, 'utf8'), name)
if (!chatBackend) {
  process.stdout.write(value)
  process.exit(0)
}

const normalized = (value || 'direct').trim().toLowerCase()
if (normalized !== 'direct' && normalized !== 'litellm') {
  process.stderr.write('AI_GATEWAY_CHAT_BACKEND must be direct or litellm\n')
  process.exit(2)
}
process.stdout.write(normalized)
