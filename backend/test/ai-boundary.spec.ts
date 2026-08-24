import * as assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { relative, resolve } from 'node:path'
import { test } from 'node:test'

const projectRoot = resolve(__dirname, '../..')
const sourceRoot = resolve(projectRoot, 'backend/src')
const policyPath = resolve(__dirname, 'fixtures/ai-provider-boundary-policy.json')

type SignalCounts = Record<string, Record<string, number>>

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = resolve(directory, entry.name)
    if (entry.isDirectory()) return sourceFiles(path)
    return entry.name.endsWith('.ts') && !entry.name.endsWith('.stable') ? [path] : []
  })
}

function count(text: string, pattern: RegExp): number {
  return [...text.matchAll(pattern)].length
}

function collectAiBoundarySignals(): SignalCounts {
  const signals: SignalCounts = {}
  for (const file of sourceFiles(sourceRoot)) {
    const text = readFileSync(file, 'utf8')
    const counts = {
      providerCredentialEnv: count(text, /process\.env\.(?:DEEPSEEK|DASHSCOPE|OPENAI)_API_KEY\b/g),
      encryptedCredentialDecrypt: count(text, /decrypt\([^)]*encryptedApiKey[^)]*\)/g),
      providerEndpointLiteral: count(text, /https:\/\/[^'"\s]+(?:chat\/completions|embeddings)[^'"\s]*/g),
      dynamicProviderFetch: count(text, /fetch\((?:model|aiModel|request)\.(?:apiEndpoint|url)|fetch\((?:endpoint|ep),/g),
    }
    if (Object.values(counts).some(value => value > 0)) {
      signals[relative(projectRoot, file)] = counts
    }
  }
  return Object.fromEntries(Object.entries(signals).sort(([left], [right]) => left.localeCompare(right)))
}

test('TEST-AI-BOUNDARY-001: domestic business code cannot add unapproved provider credential or direct-call paths', () => {
  assert.equal(existsSync(policyPath), true, 'AI 调用边界策略文件缺失')
  const expected = JSON.parse(readFileSync(policyPath, 'utf8'))
  const actual = collectAiBoundarySignals()
  assert.deepEqual(actual, expected)
})
