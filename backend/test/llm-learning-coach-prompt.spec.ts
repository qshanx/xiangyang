import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { AI_LEARNING_COACH_SYSTEM_PROMPT } from '../src/rag/ai-learning-coach.prompt'
import { LlmService } from '../src/rag/llm.service'
import { InMemoryChatCompletionAdapter } from '../src/learning-core/adapters/in-memory/in-memory-chat-completion.adapter'

test('AI 学习教练通过独立系统提示词驱动选择题和填空题', async () => {
  assert.match(AI_LEARNING_COACH_SYSTEM_PROMPT, /课前小测固定为 3 题/)

  const adapter = new InMemoryChatCompletionAdapter({ 'student-coach': '我们先从教材内容开始做一道练习题。' })
  const service = new LlmService({} as any, {} as any, adapter)
  await service.answerWithGatewayModel(
    '开始学习',
    [{ knowledgeBaseId: 1, documentId: 1, chunkId: 1, fileName: '鲁教版七年级上册.pdf', content: '有理数。', score: 1 }],
    'student-coach',
    8192,
    { subject: '数学', grade: '七年级', promptProfile: 'ai_learning_coach' },
  )
  const systemPrompt = adapter.requests[0].messages[0].content
  assert.equal(typeof systemPrompt, 'string')
  if (typeof systemPrompt !== 'string') throw new Error('Expected text system prompt')
  assert.match(systemPrompt, /你是我的"AI 学习教练"，基于当前选择的教材和地区考情/)
  assert.match(systemPrompt, /所有题目参考我上传的习题/)
  assert.doesNotMatch(systemPrompt, /山东高考/)
  assert.match(systemPrompt, /新概念先用年级适配的语言解释含义/)
  assert.match(systemPrompt, /学习地图/)
  assert.match(systemPrompt, /知识点一、知识点二、知识点三/)
  assert.match(systemPrompt, /当前学习：知识点一/)
  assert.match(systemPrompt, /不重复整张地图/)
  assert.match(systemPrompt, /不把该展示伪装为服务端掌握或完成状态/)
  assert.match(systemPrompt, /不得把机械连续答对两次作为统一通过门槛/)
  assert.match(systemPrompt, /计算失误只指出出错位置/)
  assert.match(systemPrompt, /连续仍不会则分步讲解/)
  assert.match(systemPrompt, /不把一道题或一个知识点完成当作整章完成/)
  assert.doesNotMatch(systemPrompt, /不得先讲定义|只能提出一个更小的提示性问题/)
  assert.match(systemPrompt, /每节课遵循"课前小测 → 引导学习 → 题型归纳 → 课后小测"的四步流程/)
  assert.match(systemPrompt, /行动复盘/)
  assert.match(systemPrompt, /上传习题/)
  assert.doesNotMatch(systemPrompt, /默认按“课前小测/)
  assert.match(systemPrompt, /single_choice/)
  assert.match(systemPrompt, /fill_blank/)
  assert.match(systemPrompt, /\[AI_COACH_QUESTION\]/)
  assert.match(systemPrompt, /每次回复最多只出一道可作答题目/)
  assert.match(systemPrompt, /协议块必须位于回复末尾/)
  assert.match(systemPrompt, /先在普通引导文字中输出一张完整的 `geometry` 或 `math-diagram` 代码块图示/)
  assert.match(systemPrompt, /图示代码不能放进协议 JSON/)
  assert.match(systemPrompt, /每道课前或课后小测题都必须输出一个完整题目协议块，不得用普通聊天题代替题卡/)
  assert.match(systemPrompt, /确认恰好只有一个选项正确/)
  assert.match(systemPrompt, /存在零个或多个正确选项，必须改写题干或选项/)
  assert.match(systemPrompt, /无法保证唯一正确时，改用 fill_blank/)
  assert.match(systemPrompt, /归纳结束后只能询问“是否开始课后小测？”，然后等待学生答复/)
  assert.match(systemPrompt, /题型归纳结束后明确说“开始课后小测”“可以测验”“要小测”等肯定意思时/)
  assert.match(systemPrompt, /没有专用持久化能力时，不得声称已写入独立错题本/)
})

test('已发布的可编辑教练指令会带着当前学科和年级进入模型', async () => {
  const adapter = new InMemoryChatCompletionAdapter({ 'configured-coach': '我们从今天的知识点开始学习。' })
  const service = new LlmService({} as any, {} as any, adapter)

  await service.answerWithGatewayModel(
    '开始学习',
    [{ knowledgeBaseId: 1, documentId: 1, chunkId: 1, fileName: '教材.pdf', content: '教材内容。', score: 1 }],
    'configured-coach',
    8192,
    {
      promptProfile: 'ai_learning_coach', subject: '数学', grade: '初二',
      coachInstruction: {
        instructionId: 3, versionId: 7, name: '数学学习教练（默认）', requiresKnowledgeBase: true,
        systemPrompt: '这是管理员修改后的数学教练指令。',
      },
    },
  )

  const systemPrompt = adapter.requests[0].messages[0].content
  assert.equal(typeof systemPrompt, 'string')
  if (typeof systemPrompt !== 'string') throw new Error('Expected text system prompt')
  assert.match(systemPrompt, /这是管理员修改后的数学教练指令。/)
  assert.ok(systemPrompt.indexOf('一、知识学习闭环') >= 0)
  assert.ok(systemPrompt.indexOf('一、知识学习闭环') < systemPrompt.indexOf('这是管理员修改后的数学教练指令。'))
  assert.match(systemPrompt, /不得改变既有教学流程/)
  assert.match(systemPrompt, /【教学回复排版】/)
  assert.ok(systemPrompt.includes('\\boxed{...}'))
  assert.match(systemPrompt, /只给提示、等待学生作答时，不提前给出或加框答案/)

  assert.match(systemPrompt, /学科：数学/)
  assert.match(systemPrompt, /年级：初二/)
  assert.doesNotMatch(systemPrompt, /基于我指定的教材/)
})

test('带教材的默认对话保留内置教学提示词、历史和教材边界', async () => {
  const adapter = new InMemoryChatCompletionAdapter({ 'student-coach': '受控教材讲解。' })
  const service = new LlmService({} as any, {} as any, adapter)
  const result = await service.answerWithGatewayModelStream(
    '用教材中的例子继续讲解。',
    [{ knowledgeBaseId: 1, documentId: 1, chunkId: 1, fileName: '合成教材.pdf', content: '同版授权片段。', score: 1 }],
    'student-coach', 4000,
    { promptProfile: 'ai_learning_coach', conversationBackground: '本轮教材背景。',
      historyMessages: [{ role: 'user', content: '上次在学同分母分数。' }] },
  )
  for await (const _ of result.stream) { /* consume the actual gateway request */ }
  const [system, history] = adapter.requests[0].messages
  assert.equal(system.role, 'system')
  assert.match(String(system.content), /一、知识学习闭环/)
  assert.match(String(system.content), /未要求练习时不主动出题/)
  assert.match(String(system.content), /同版授权片段/)
  assert.match(String(system.content), /本轮教材背景/)
  assert.match(String(system.content), /【可交互题目协议】/)
  assert.equal(history.content, '上次在学同分母分数。')
})

test('未选择教材的普通对话不携带系统提示词或教材资料', async () => {
  const adapter = new InMemoryChatCompletionAdapter({ 'plain-chat': '谓语动词是句子中表示动作或状态的核心动词。' })
  const service = new LlmService({} as any, {} as any, adapter)

  await service.answerWithGatewayModel(
    '谓语动词是什么？',
    [],
    'plain-chat',
    8192,
    {
      rawConversation: true,
      historyMessages: [
        { role: 'user', content: '我在学英语。' },
        { role: 'assistant', content: '可以直接问我。' },
      ],
    },
  )

  assert.deepEqual(adapter.requests[0].messages, [
    { role: 'user', content: '我在学英语。' },
    { role: 'assistant', content: '可以直接问我。' },
    { role: 'user', content: '谓语动词是什么？' },
  ])
})

test('未选择教材的流式普通对话同样不携带系统提示词', async () => {
  const adapter = new InMemoryChatCompletionAdapter({ 'plain-chat-stream': '普通流式回答。' })
  const service = new LlmService({} as any, {} as any, adapter)
  const result = await service.answerWithGatewayModelStream(
    '英语语法怎么学？',
    [],
    'plain-chat-stream',
    8192,
    { rawConversation: true },
  )

  for await (const _token of result.stream) {}
  assert.deepEqual(adapter.requests[0].messages, [{ role: 'user', content: '英语语法怎么学？' }])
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

  assert.equal(requestParams.messages[0].role, 'system')
  const systemPrompt = requestParams.messages[0].content
  assert.match(systemPrompt, /基于当前选择的教材和地区考情/)
  assert.match(systemPrompt, /所有题目参考我上传的习题/)
  assert.match(systemPrompt, /行动复盘/)
  assert.match(systemPrompt, /每次回复最多只出一道可作答题目/)
  assert.match(systemPrompt, /课前小测固定为 3 题/)
  assert.match(systemPrompt, /归纳结束后只能询问“是否开始课后小测？”，然后等待学生答复/)
  assert.match(systemPrompt, /确认恰好只有一个选项正确/)
  assert.match(systemPrompt, /所有数学公式都用 \$\.\.\.\$ 表示行内 KaTeX/)
  assert.equal(requestParams.system, undefined, '系统规则只由完整 messages 表达')
  const systemMessages = requestParams.messages.filter((message: any) => message.role === 'system')
  assert.equal(systemMessages.length, 2)
  assert.match(systemMessages[1].content, /本轮若出单选、多选、判断或填空题/)
})
