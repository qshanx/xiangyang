import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { AI_LEARNING_COACH_SYSTEM_PROMPT } from '../src/rag/ai-learning-coach.prompt'
import { buildConversationPrompt } from '../src/rag/conversation-context'
import { LlmService } from '../src/rag/llm.service'
import { InMemoryChatCompletionAdapter } from '../src/learning-core/adapters/in-memory/in-memory-chat-completion.adapter'

test('AI 学习教练通过独立系统提示词驱动选择题和填空题', async () => {
  assert.match(AI_LEARNING_COACH_SYSTEM_PROMPT, /以下“苏格拉底单轮规则”和“四步闭环状态规则”优先于“讲解顺序”/)
  assert.match(AI_LEARNING_COACH_SYSTEM_PROMPT, /课前小测固定为 3 题/)

  const adapter = new InMemoryChatCompletionAdapter({ 'student-coach': '我们先从教材内容开始做一道练习题。' })
  const service = new LlmService({} as any, {} as any, adapter)
  await service.answerWithGatewayModel(
    '开始学习',
    [{ knowledgeBaseId: 1, documentId: 1, chunkId: 1, fileName: '鲁教版七年级上册.pdf', content: '有理数。', score: 1 }],
    'student-coach',
    8192,
    { subject: '数学', grade: '七年级', promptProfile: 'ai_learning_coach', projectInstruction: '先让我写出思路，再给提示。' },
  )
  const systemPrompt = adapter.requests[0].messages[0].content
  assert.ok(typeof systemPrompt === 'string')
  assert.match(systemPrompt, /你是我的"AI 学习教练"，基于我指定的教材/)
  assert.match(systemPrompt, /所有题目参考我上传的习题/)
  assert.match(systemPrompt, /题目紧扣山东初中学生七年级考点/)
  assert.doesNotMatch(systemPrompt, /山东高考/)
  assert.match(systemPrompt, /每节课遵循"课前小测 → 引导学习 → 题型归纳 → 课后小测"的四步流程/)
  assert.match(systemPrompt, /每节前自动问："是否要进行昨日内容小测\?"/)
  assert.match(systemPrompt, /行动复盘/)
  assert.match(systemPrompt, /上传习题/)
  assert.doesNotMatch(systemPrompt, /默认按“课前小测/)
  assert.match(systemPrompt, /single_choice/)
  assert.match(systemPrompt, /fill_blank/)
  assert.match(systemPrompt, /\[AI_COACH_QUESTION\]/)
  assert.match(systemPrompt, /每次回复最多只出一道可作答题目/)
  assert.match(systemPrompt, /知识点首次进入时，先只问学生是否进行昨日内容小测/)
  assert.match(systemPrompt, /协议块必须位于回复末尾/)
  assert.match(systemPrompt, /学生作答前，回复只能包含一个可回答的问题/)
  assert.match(systemPrompt, /不得先讲定义、方法、公式、例题、结论或完整解析/)
  assert.match(systemPrompt, /学生以“可以”“好”“要”等肯定回答昨日小测时，下一条必须直接给出第 1 题；只输出一个完整的题目协议块/)
  assert.match(systemPrompt, /课前小测固定为 3 题；未完成第 3 次作答前，不得进入引导学习、题型归纳或课后小测/)
  assert.match(systemPrompt, /每道课前或课后小测题都必须输出一个完整题目协议块，不得用普通聊天题代替题卡/)
  assert.match(systemPrompt, /确认恰好只有一个选项正确/)
  assert.match(systemPrompt, /存在零个或多个正确选项，必须改写题干或选项/)
  assert.match(systemPrompt, /无法保证唯一正确时，改用 fill_blank/)
  assert.match(systemPrompt, /学生说“不知道”“不会”或“不明白”时，只能提出一个更小的提示性问题/)
  assert.match(systemPrompt, /学生回答正确时，不得替学生重述完整定义、规则、公式或结论/)
  assert.match(systemPrompt, /确认语最多一句，只指出学生抓住的线索，再提出下一个单一问题/)
  assert.match(systemPrompt, /学生连续正确表达当前知识点的两个关键关系后，才可进入题型归纳/)
  assert.match(systemPrompt, /归纳结束后只能询问“是否开始课后小测？”，然后等待学生答复/)
  assert.match(systemPrompt, /题型归纳结束后明确说“开始课后小测”“可以测验”“要小测”等肯定意思时/)
  assert.match(systemPrompt, /没有专用持久化能力时，不得声称已写入独立错题本/)
  assert.match(systemPrompt, /【项目 AI 教练指令】/)
  assert.match(systemPrompt, /先让我写出思路，再给提示。/)
  assert.match(systemPrompt, /不得改变教材范围、事实边界、学习轮次、答题规则/)
})

test('学生端直连流式模型实际收到完整 AI 学习教练提示词', async () => {
  let requestParams: any
  const service = new LlmService(
    {
      aiModel: {
        findUnique: async () => ({
          id: 7,
          provider: 'ollama',
          modelCode: 'test-model',
          maxTokensLimit: 256,
          encryptedApiKey: '',
        }),
      },
    } as any,
    {
      get: () => ({
        displayName: 'Test provider',
        supportsStreaming: () => true,
        buildStreamRequest: (_apiKey: string, params: any) => {
          requestParams = params
          return { url: 'http://127.0.0.1:11434/api/chat', method: 'POST', headers: {}, body: {} }
        },
        parseStreamLine: (line: string) => line === 'done' ? { done: true } : { content: line },
      }),
    } as any,
    {} as any,
  )
  const originalFetch = globalThis.fetch
  globalThis.fetch = async () => new Response('开始\ndone\n', { status: 200 })
  try {
    const result = await service.answerWithModelStream(
      '我想学习知识点「因式分解」',
      [{ knowledgeBaseId: 1, documentId: 1, chunkId: 1, fileName: '鲁教版数学.pdf', content: '因式分解资料。', score: 1 }],
      7,
      { subject: '数学', grade: '八年级', promptProfile: 'ai_learning_coach' },
    )
    for await (const _chunk of result.stream) {}
  } finally {
    globalThis.fetch = originalFetch
  }

  assert.match(requestParams.system, /每节前自动问："是否要进行昨日内容小测\?"/)
  assert.match(requestParams.system, /基于我指定的教材/)
  assert.match(requestParams.system, /所有题目参考我上传的习题/)
  assert.match(requestParams.system, /行动复盘/)
  assert.match(requestParams.system, /每次回复最多只出一道可作答题目/)
  assert.match(requestParams.system, /课前小测固定为 3 题/)
  assert.match(requestParams.system, /归纳结束后只能询问“是否开始课后小测？”，然后等待学生答复/)
  assert.match(requestParams.system, /确认恰好只有一个选项正确/)
  assert.match(requestParams.system, /所有数学公式都用 \$\.\.\.\$ 表示行内 KaTeX/)
  assert.equal(requestParams.messages[0].role, 'system')
  assert.equal(requestParams.messages[0].content, requestParams.system)
})

test('普通对话的网关流式请求不附加系统提示词', async () => {
  const adapter = new InMemoryChatCompletionAdapter({ 'plain-chat': '普通回答' })
  const service = new LlmService({} as any, {} as any, adapter)
  const result = await service.answerWithGatewayModelStream('谓语动词是什么？', [], 'plain-chat', 256, {
    rawConversation: true,
    historyMessages: [{ role: 'assistant', content: '请继续提问。' }],
  })
  for await (const _chunk of result.stream) {}
  assert.deepEqual(adapter.requests[0].messages, [
    { role: 'assistant', content: '请继续提问。' },
    { role: 'user', content: '谓语动词是什么？' },
  ])
})

test('普通对话的直连模型请求不附加系统提示词', async () => {
  let requestParams: any
  const service = new LlmService(
    {
      aiModel: {
        findUnique: async () => ({
          id: 7,
          name: '本地模型',
          provider: 'ollama',
          modelCode: 'test-model',
          maxTokensLimit: 256,
          encryptedApiKey: '',
        }),
      },
    } as any,
    {
      get: () => ({
        displayName: 'Test provider',
        buildChatRequest: (_apiKey: string, params: any) => {
          requestParams = params
          throw new Error('request_captured')
        },
      }),
    } as any,
    {} as any,
  )
  await assert.rejects(
    async () => {
    await service.answerWithModel('谓语动词是什么？', [], 7, {
      rawConversation: true,
      historyMessages: [{ role: 'assistant', content: '请继续提问。' }],
    })
    },
    /request_captured/,
  )
  assert.equal('system' in requestParams, false)
  assert.deepEqual(requestParams.messages, [
    { role: 'assistant', content: '请继续提问。' },
    { role: 'user', content: '谓语动词是什么？' },
  ])
})

test('普通选库对话包含背景和历史，不强制教学', async () => {
  const adapter = new InMemoryChatCompletionAdapter({ 'student-coach': '是的，我会结合刚才的内容，和你接着聊下去。' })
  const service = new LlmService({} as any, {} as any, adapter)
  await service.answerWithGatewayModel('这么快', [], 'student-coach', 8192, {
    conversationBackground: '测试教材背景：等式两边做相同运算。',
    promptProfile: 'ai_learning_coach',
    historyMessages: [{ role: 'user', content: '你好' }, { role: 'assistant', content: '你好，我们来聊聊。' }],
  })
  const messages = adapter.requests[0].messages
  assert.ok(typeof messages[0].content === 'string')
  assert.match(messages[0].content, /测试教材背景：等式/)
  assert.match(messages[0].content, /知识库是背景，不是话题白名单/)
  assert.doesNotMatch(messages[0].content, /每节前自动问|只能使用当前【参考资料】/)
  assert.ok(messages.some(message => message.content === '你好，我们来聊聊。'))
  assert.equal(messages.at(-1)?.content, '这么快')
})

test('项目指令在普通对话中作为受限教学偏好，而不是伪造的学生消息', () => {
  const prompt = buildConversationPrompt('测试资料', { projectInstruction: '每次最多给一个提示。' })
  assert.match(prompt, /【项目 AI 教练指令】/)
  assert.match(prompt, /每次最多给一个提示。/)
  assert.match(prompt, /不得改变教材范围、事实边界、学习轮次、答题规则或平台规则/)
})


for (const content of ['好', '不客气！', '1234567890']) {
  test(`网关保留正常短回复：${content}`, async () => {
    const adapter = new InMemoryChatCompletionAdapter({ coach: content })
    const service = new LlmService({} as any, {} as any, adapter)
    const response = await service.answerWithGatewayModel('谢谢', [], 'coach', 256, { conversationBackground: '测试背景' })
    assert.equal(response.content, content)
    assert.equal(adapter.requests.length, 1)
  })
}
for (const content of ['  ', '（模型返回为空）']) {
  test(`网关仍拒绝空回复：${JSON.stringify(content)}`, async () => {
    const adapter = new InMemoryChatCompletionAdapter({ coach: content })
    const service = new LlmService({} as any, {} as any, adapter)
    await assert.rejects(service.answerWithGatewayModel('你好', [], 'coach', 256), /empty chat response/)
  })
}

test('直连模型保留短回复，不误报空内容', async () => {
  const service = new LlmService({ aiModel: { findUnique: async () => ({
    id: 7, name: '测试模型', provider: 'ollama', modelCode: 'test', maxTokensLimit: 256,
  }) } } as any, {} as any, {} as any)
  ;(service as any).callAdapterChat = async () => '不客气'
  const result = await service.answerWithModel('谢谢', [], 7, { conversationBackground: '测试背景' })
  assert.equal(result.content, '不客气')
})
