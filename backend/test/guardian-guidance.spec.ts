import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { InMemoryChatCompletionAdapter } from '../src/learning-core/adapters/in-memory/in-memory-chat-completion.adapter'
import { GuardianGuidanceHandler } from '../src/guardian-guidance/implementation/guardian-guidance-handler'
import type { GuardianGuidanceCache, GuardianGuidanceCacheEntry } from '../src/guardian-guidance/implementation/guardian-guidance-cache'

class InMemoryGuardianGuidanceCache implements GuardianGuidanceCache {
  readonly entries = new Map<string, GuardianGuidanceCacheEntry>()
  calls = 0

  async find(query: Pick<GuardianGuidanceCacheEntry, 'guardianId' | 'learnerId' | 'inputVersion'>) {
    this.calls += 1
    return this.entries.get(this.key(query)) || null
  }

  async save(entry: GuardianGuidanceCacheEntry) {
    this.calls += 1
    this.entries.set(this.key(entry), { ...entry })
    return { ...entry }
  }

  private key(entry: Pick<GuardianGuidanceCacheEntry, 'guardianId' | 'learnerId' | 'inputVersion'>) {
    return `${entry.guardianId}:${entry.learnerId}:${entry.inputVersion}`
  }
}

test('GuardianGuidance caches one safe authorized summary and stays inert while disabled', async () => {
  const cache = new InMemoryGuardianGuidanceCache()
  const chat = new InMemoryChatCompletionAdapter({
    'guardian-primary': JSON.stringify({
      focus: '先陪孩子梳理薄弱知识点。',
      supportAction: '今晚用十分钟一起回顾一个知识点。',
      communicationScript: '我们一起找出最需要支持的一点。',
    }),
  })
  const input = {
    pendingTasks: 2,
    completedTasks: 4,
    initialMasteryCount: 1,
    weakKnowledgePointNames: ['一元一次方程', '函数图像'],
  }
  const enabled = new GuardianGuidanceHandler(cache, chat, { enabled: true, modelAlias: 'guardian-primary' })

  const first = await enabled.read({ guardianId: 3, learnerId: 8, safeInput: input })
  const second = await enabled.read({ guardianId: 3, learnerId: 8, safeInput: input })

  assert.equal(first.status, 'ready')
  assert.deepEqual(second, first)
  assert.equal(chat.requests.length, 1)
  const prompt = chat.requests[0].messages[1].content
  assert.ok(typeof prompt === 'string')
  assert.deepEqual(JSON.parse(prompt), input)
  assert.doesNotMatch(prompt, /latestScore|attempts|displayName/i)

  const disabledCache = new InMemoryGuardianGuidanceCache()
  const disabledChat = new InMemoryChatCompletionAdapter({ 'guardian-primary': '{}' })
  const disabled = new GuardianGuidanceHandler(disabledCache, disabledChat, { enabled: false, modelAlias: 'guardian-primary' })
  assert.deepEqual(await disabled.read({ guardianId: 3, learnerId: 8, safeInput: input }), { status: 'unavailable' })
  assert.equal(disabledCache.calls, 0)
  assert.equal(disabledChat.requests.length, 0)
})
