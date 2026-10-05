import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { ConversationContext, buildConversationPrompt, getCoachImageRecognition } from '../src/rag/conversation-context'

const input = { sessionId: 1, knowledgeBaseIds: [11, 11, 12], question: '这一步呢？', ordinary: true }

test('项目指令作为受限系统配置传入，不伪装成学生历史消息', async () => {
  const module = new ConversationContext({
    chatMessage: { findMany: async ({ where }: any) => {
      assert.equal(where.sessionId, 1)
      if (where.sources) return []
      return [{ role: 'user', content: '原有问题' }]
    } },
    knowledgeBaseInstruction: { findMany: async () => [] },
  } as any, { readConversationContext: async () => ({ background: '', chunks: [] }) } as any)
  for (const ordinary of [true, false]) {
    for (const knowledgeBaseIds of [[], [11]]) {
      const result = await module.prepare({ ...input, ordinary, knowledgeBaseIds, learningRequirements: '先给提示' })
      assert.equal(result.options.projectInstruction, '先给提示')
      assert.equal(result.options.historyMessages?.[0].content, '原有问题')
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
  const module = new ConversationContext({ chatMessage: { findMany: async ({ where, orderBy, take }: any) => {
    if (where.sources) return []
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

test('识图选择按同会话及当前轮次边界读取，全文有独立预算，过长时不伪装完整题面', async () => {
  let text = '图形标注；'.repeat(1600) + '最后条件：6V并联、R1=3Ω、R2=6Ω。'
  const queries: any[] = []
  const module = new ConversationContext({ chatMessage: { findMany: async (query: any) => {
    if (!query.where.sources) return [{ role: 'user', content: '最近聊天' }]
    queries.push(query)
    return [{ role: 'user', attachments: [{ type: 'image' }], sources: { coachImageRecognition: { version: 1, text } } }]
  } } } as any, {} as any)
  const options = { ...input, knowledgeBaseIds: [], excludeMessageId: 30, beforeSequence: 15 }
  const first = await module.prepare({ ...options, question: '请再看最初上传的题图' })
  const history = first.options.historyMessages!
  assert.ok(history[0].content.includes(text))
  assert.equal(history[0].contextKind, 'coach-image')
  assert.match(history[0].content, /最后条件/)
  assert.ok(history.reduce((sum, m) => sum + m.content.length, 0) <= 18000)
  assert.deepEqual(queries[0].where, { sessionId: 1, role: 'user', id: { not: 30 }, sequence: { lt: 15 }, sources: { path: ['coachImageRecognition', 'version'], equals: 1 } })
  assert.deepEqual(queries[0].orderBy, { sequence: 'asc' })
  text = '过长图面；'.repeat(3000) + '不能误用的末尾条件'
  const overflow = await module.prepare(options)
  assert.match(overflow.options.historyMessages![0].content, /超过本轮完整题面预算/)
  assert.doesNotMatch(overflow.options.historyMessages![0].content, /过长图面|不能误用的末尾条件/)
  assert.deepEqual(queries[1].orderBy, { sequence: 'desc' })
})

test('只接受服务端用户消息 sources 的完整识别快照，附件字段与未完成结果不构成识图证据', () => {
  const source = { coachImageRecognition: { version: 1 as const, text: '原图条件' } }
  const row = { role: 'user', attachments: [{ type: 'image' }], sources: source }
  assert.equal(getCoachImageRecognition(row)?.text, '原图条件')
  for (const candidate of [
    { ...row, role: 'assistant' }, { ...row, attachments: [{ type: 'txt' }] },
    { ...row, sources: undefined, attachments: [{ type: 'image', coachImageRecognition: source.coachImageRecognition }] },
    { ...row, sources: { coachImageRecognition: { version: 1, text: null } } },
  ]) assert.equal(getCoachImageRecognition(candidate), undefined)
})

test('明确首图指向才查询最初图，从最开始讲新题只使用当前图片', async () => {
  const queries: any[] = []
  const module = new ConversationContext({ chatMessage: { findMany: async (query: any) => {
    if (!query.where.sources) return []
    queries.push(query)
    return [{ role: 'user', attachments: [{ type: 'image' }], sources: { coachImageRecognition: { version: 1, text: '原首图条件' } } }]
  } } } as any, {} as any)
  for (const question of ['最初上传的题图', '第一次上传的图片', '最开始上传的那张图', '第一张题图', '最初的那张图片']) {
    const result = await module.prepare({ ...input, knowledgeBaseIds: [], hasCurrentImages: true, question })
    assert.deepEqual(queries.at(-1).orderBy, { sequence: 'asc' })
    assert.match(result.options.historyMessages![0].content, /最初上传图片的识别快照/)
  }
  const queryCount = queries.length
  for (const question of ['从最开始一步讲这张新题', '从最开始讲这张新图片', '最初我的计算是减去2，讲这张题']) {
    const result = await module.prepare({ ...input, knowledgeBaseIds: [], hasCurrentImages: true, question })
    assert.equal(queries.length, queryCount)
    assert.equal(result.options.historyMessages, undefined)
  }
})
