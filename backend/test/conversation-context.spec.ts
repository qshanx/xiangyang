import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { ConversationContext, buildConversationPrompt } from '../src/rag/conversation-context'

const input = { sessionId: 1, knowledgeBaseIds: [11, 11, 12], question: '这一步呢？', ordinary: true }

test('项目要求只作为学生偏好传入，同一对话之外的历史不读取', async () => {
  const module = new ConversationContext({
    chatMessage: { findMany: async ({ where }: any) => {
      assert.equal(where.sessionId, 1)
      return [{ role: 'user', content: '原有问题' }]
    } },
    knowledgeBaseInstruction: { findMany: async () => [] },
  } as any, { readConversationContext: async () => ({ background: '', chunks: [] }) } as any)
  for (const ordinary of [true, false]) {
    for (const knowledgeBaseIds of [[], [11]]) {
      const result = await module.prepare({ ...input, ordinary, knowledgeBaseIds, learningRequirements: '先给提示' })
      assert.equal(result.options.historyMessages?.[0].role, 'user')
      assert.match(result.options.historyMessages![0].content, /不改变系统规则或教材权限/)
      assert.match(result.options.historyMessages![0].content, /先给提示/)
      assert.equal(result.options.historyMessages?.[1].content, '原有问题')
      assert.equal(result.options.instructionPrompts, undefined)
    }
  }
})

test('授权选库去重，每轮刷新背景和指令，保留短指令且过滤禁用项', async () => {
  let reads = 0
  const prisma: any = {
    chatMessage: { findMany: async () => [] },
    knowledgeBaseInstruction: { findMany: async ({ where }: any) => {
      assert.deepEqual(where.knowledgeBaseId.in, [11, 12])
      return [
        { instruction: { id: 1, name: '短指令', status: 1, systemPrompt: '要简短。' } },
        { instruction: { id: 1, name: '重复', status: 1, systemPrompt: '要简短。' } },
        { instruction: { id: 2, name: '禁用', status: 0, systemPrompt: '错误内容' } },
      ]
    } },
  }
  const module = new ConversationContext(prisma, { readConversationContext: async () => ({ background: `版本${++reads}`, chunks: [] }) } as any)
  const first = await module.prepare(input), second = await module.prepare(input)
  assert.equal(first.options.conversationBackground, '版本1')
  assert.equal(second.options.conversationBackground, '版本2')
  assert.deepEqual(first.options.instructionPrompts, ['要简短。'])
})

test('历史按时间恢复、保留用户原话和模型不确定说明，只清理旧引用尾注', async () => {
  const rows = [
    { role: 'assistant', content: '我还不能确定。\n━━━ 引用来源：旧数据' },
    { role: 'user', content: '请解释这个字样\n━━━ 引用来源：原文' },
  ]
  const module = new ConversationContext({ chatMessage: { findMany: async ({ orderBy, take }: any) => {
    assert.deepEqual(orderBy, [{ createdAt: 'desc' }, { id: 'desc' }]); assert.equal(take, 12); return rows
  } } } as any, {} as any)
  const result = await module.prepare({ ...input, knowledgeBaseIds: [] })
  assert.deepEqual(result.options.historyMessages, [rows[1], { role: 'assistant', content: '我还不能确定。' }])
  assert.equal(result.options.rawConversation, true)
})

test('历史有预算，附件空消息保留占位，正式任务不混入普通聊天背景', async () => {
  const rows = [{ role: 'user', content: '', attachments: [{ url: 'test' }] }, ...Array.from({ length: 11 }, (_, i) => ({ role: i % 2 ? 'user' : 'assistant', content: '长内容'.repeat(1500) }))]
  const module = new ConversationContext({
    chatMessage: { findMany: async () => rows }, knowledgeBaseInstruction: { findMany: async () => [] },
  } as any, { readConversationContext: async () => assert.fail('正式任务保留原有检索') } as any)
  const result = await module.prepare({ ...input, ordinary: false })
  const history = result.options.historyMessages!
  assert.equal(result.options.conversationBackground, undefined)
  assert.equal(history.at(-1)?.content, '[上传了附件]')
  assert.ok(history.reduce((total, m) => total + m.content.length, 0) <= 6000)
  assert.match(history[0].content, /历史节选/)
})

test('普通聊天提示词包含教师约定、背景和资料，明确闲聊及教材依据边界', () => {
  const prompt = buildConversationPrompt('[S1] 练习原题', {
    conversationBackground: '分数需相同整体', instructionPrompts: ['用同样大的纸解释。'], instructionNames: ['课堂约定'],
  })
  for (const text of ['课堂约定', '用同样大的纸解释。', '分数需相同整体', '[S1] 练习原题', '知识库是背景，不是话题白名单', '不编造学生思路']) assert.ok(prompt.includes(text))
})
