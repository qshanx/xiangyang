import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { AI_COACH_FEEDBACK_VERIFICATION_PROMPT, AI_COACH_QUESTION_HISTORY_REMINDER, AI_LEARNING_COACH_SYSTEM_PROMPT } from '../src/rag/ai-learning-coach.prompt'
import { LlmService, type AnswerOptions } from '../src/rag/llm.service'
import { ConversationContext } from '../src/rag/conversation-context'
import { encrypt } from '../src/common/crypto.util'
import { InMemoryChatCompletionAdapter } from '../src/learning-core/adapters/in-memory/in-memory-chat-completion.adapter'
import { AnthropicAdapter } from '../src/ai-models/adapters/providers/anthropic.adapter'

for (const streaming of [false, true]) {
  for (const mode of ['plain', 'material', 'configured', 'builtin', 'configured-builtin'] as const) {
    test(`${mode} 教练${streaming ? '流式' : '非流式'}请求保留可交互题卡协议`, async () => {
      const adapter = new InMemoryChatCompletionAdapter({ fixture: '等待学生选择。' })
      const service = new LlmService({} as any, {} as any, adapter)
      let options: AnswerOptions
      if (mode === 'plain') {
        const context = new ConversationContext({ chatMessage: { findMany: async () => [{ role: 'assistant', content: '下列方程中，是一元二次方程的是（ ）\nA. 2x+3=0\nB. x²−5x+6=0\nC. x²+y=1\nD. 1/x+x=2' }] } } as any, {} as any)
        options = (await context.prepare({ sessionId: 991, knowledgeBaseIds: [], question: '出一道一元二次方程选择题', ordinary: true })).options
      } else if (mode === 'material') {
        options = { conversationBackground: '已选数学教材', instructionPrompts: ['按学生进度学习。'] }
      } else if (mode === 'builtin') {
        options = { promptProfile: 'ai_learning_coach' }
      } else {
        options = { promptProfile: 'ai_learning_coach', coachInstruction: {
          instructionId: 3, versionId: 7, name: '数学教练', requiresKnowledgeBase: false,
          systemPrompt: mode === 'configured-builtin' ? AI_LEARNING_COACH_SYSTEM_PROMPT : '按学生要求讲解数学并练习。',
        } }
      }
      options.historyMessages ||= [{ role: 'assistant', content: 'A. 1 B. 2 C. 3 D. 4' }]
      if (streaming) {
        const { stream } = await service.answerWithGatewayModelStream('出一道选择题', [], 'fixture', 8192, options)
        for await (const _ of stream) {}
      } else {
        await service.answerWithGatewayModel('出一道选择题', [], 'fixture', 8192, options)
      }
      const prompt = adapter.requests[0].messages[0].content as string
      assert.ok(prompt.includes(AI_COACH_FEEDBACK_VERIFICATION_PROMPT), '各教练入口必须把统一核验规则传给模型')
      assert.equal(prompt.split('【可交互题目协议】').length - 1, 1, '平台规则只组装一次')
      assert.ok(prompt.includes('[AI_COACH_QUESTION]'), '模型请求必须包含前端可点击题卡协议')
      assert.match(prompt, /优先于历史助手回复的排版示例/)
      assert.match(prompt, /type.*single_choice/)
      assert.match(prompt, /type.*fill_blank/)
      assert.match(prompt, /协议块内不得包含正确答案、解析或评分/)
      assert.match(prompt, /开放题直接在普通正文/)
      if (mode === 'plain' || mode === 'material') assert.doesNotMatch(prompt, /课前小测固定为 3 题/)
      {
        const messages = adapter.requests[0].messages
        assert.equal(messages.at(-2)?.role, 'system', '旧文字题目历史之后必须重申题卡输出要求')
        assert.match(messages.at(-2)?.content as string, /AI_COACH_QUESTION/)
        assert.equal(messages.at(-1)?.content, '出一道选择题')
      }
    })
  }
}

for (const streaming of [false, true]) {
  for (const turn of ['first-image', 'first-empty', 'follow-up', 'non-coach'] as const) {
    test(`${turn} ${streaming ? '流式' : '普通'}实际请求每轮保留核验提醒与原始历史`, async () => {
      const adapter = new InMemoryChatCompletionAdapter({ fixture: '已收到本轮请求。' })
      const service = new LlmService({} as any, {} as any, adapter)
      const image = '【图片识别快照】' + '题面完整条件。'.repeat(400) + '末尾必要条件：量甲与量乙分别标注。'
      const history: NonNullable<AnswerOptions['historyMessages']> = turn === 'first-image'
        ? [{ role: 'user', content: image, contextKind: 'coach-image' }]
        : turn === 'first-empty' ? [] : [
          { role: 'user', content: '我只提供了量甲、量乙的结果，没有步骤。' },
          { role: 'assistant', content: '旧回复：你可能做了一个未展示的步骤。' },
          { role: 'user', content: '请保留我原本标注的量。' },
        ]
      const historyBefore = history.map(message => ({ ...message }))
      const question = '请依据题目核对本次结果。'
      const options: AnswerOptions = { rawConversation: true, richContentOutput: turn !== 'non-coach',
        projectInstruction: '自然简短地交流。', historyMessages: history }
      if (streaming) {
        const { stream } = await service.answerWithGatewayModelStream(question, [], 'fixture', 8192, options)
        for await (const _ of stream) {}
      } else await service.answerWithGatewayModel(question, [], 'fixture', 8192, options)
      assert.equal(adapter.requests.length, 1, '增加提醒不能增加模型请求')
      const messages = adapter.requests[0].messages
      const originalHistory = historyBefore.map(({ role, content }) => ({ role, content }))
      if (turn === 'non-coach') {
        assert.deepEqual(messages.slice(1), [...originalHistory, { role: 'user', content: question }])
        assert.doesNotMatch(messages[0].content as string, /【作答核验与反馈一致性|AI_COACH_QUESTION/)
      } else {
        assert.deepEqual(messages.slice(1, -2), originalHistory, '完整题图和后续原历史顺序、内容均不能改写')
        assert.equal(messages.at(-2)?.role, 'system', '无助手历史的首轮也必须重申核验规则')
        for (const content of [messages[0].content, messages.at(-2)?.content]) {
          assert.match(content as string, /先呈现各量的核算依据和核验值/)
          assert.match(content as string, /按学生原本的量名、符号、单位逐项比较/)
          assert.match(content as string, /最后给出一次统一判断/)
          assert.match(content as string, /不要求输出内部思维链/)
          assert.match(content as string, /遵守本轮答案披露规则/)
        }
      }
      assert.deepEqual(messages.at(-1), { role: 'user', content: question })
      assert.deepEqual(options.historyMessages, historyBefore, '发送过程不能修改调用者的历史')
    })
  }
}

for (const streaming of [false, true]) test(`首张题图${streaming ? '流式' : '普通'}直连适配器收到末尾核验提醒`, async () => {
  const requests: Array<{ messages: Array<{ role: string; content: string }> }> = []
  const capture = (_key: string, params: typeof requests[number]) => {
    requests.push(params)
    throw new Error('Captured synthetic provider request before network')
  }
  const service = new LlmService({ aiModel: { findUnique: async () => ({
    id: 7, name: 'fixture', provider: 'ollama', modelCode: 'fixture', encryptedApiKey: '',
  }) } } as any, { get: () => ({ displayName: 'Fixture', supportsStreaming: () => true,
    buildChatRequest: capture, buildStreamRequest: capture }) } as any, {} as any)
  const image = '【完整识别题面】' + '已知条件。'.repeat(400) + '末尾条件：每个量都有独立标签。'
  const question = '请核对题目要求的各量。'
  const options: AnswerOptions = { rawConversation: true, richContentOutput: true,
    historyMessages: [{ role: 'user', content: image, contextKind: 'coach-image' }] }
  await assert.rejects(async () => {
    if (streaming) {
      const { stream } = await service.answerWithModelStream(question, [], 7, options)
      for await (const _ of stream) {}
    } else await service.answerWithModel(question, [], 7, options)
  }, /Captured synthetic provider request before network/)
  assert.equal(requests.length, 1)
  assert.deepEqual(requests[0].messages[1], { role: 'user', content: image })
  assert.equal(requests[0].messages.at(-2)?.role, 'system')
  assert.match(requests[0].messages.at(-2)?.content as string, /先呈现各量的核算依据和核验值/)
  assert.deepEqual(requests[0].messages.at(-1), { role: 'user', content: question })
})

for (const streaming of [false, true]) {
  for (const followUp of [false, true]) test(`Anthropic最终正文${streaming ? '流式' : '普通'}${followUp ? '后续' : '首次题图'}保留全部系统规则`, async t => {
    const bodies: Array<{ system: string; messages: Array<{ role: string; content: string }>; stream?: boolean }> = []
    t.mock.method(require('../src/common/crypto.util'), 'decrypt', () => 'synthetic-provider-key-12345')
    t.mock.method(globalThis, 'fetch', async (url: unknown, options?: RequestInit) => {
      assert.equal(url, 'http://127.0.0.1:1/synthetic-anthropic')
      bodies.push(JSON.parse(options?.body as string))
      return streaming
        ? new Response('data: {"type":"content_block_delta","delta":{"text":"已收到。"}}\n\ndata: {"type":"message_stop"}\n\n', { status: 200 })
        : new Response(JSON.stringify({ content: [{ type: 'text', text: '已收到。' }] }), { status: 200 })
    })
    const adapter = new AnthropicAdapter()
    const service = new LlmService({ aiModel: { findUnique: async () => ({
      id: 7, name: 'fixture', provider: 'anthropic', modelCode: 'fixture',
      encryptedApiKey: 'synthetic-opaque', apiEndpoint: 'http://127.0.0.1:1/synthetic-anthropic',
    }) } } as any, { get: () => adapter } as any, {} as any)
    const image = '【完整题图识别快照】' + '题面完整条件。'.repeat(400) + '末尾必要条件：量甲与量乙各自标注。'
    const history: NonNullable<AnswerOptions['historyMessages']> = [{ role: 'user', content: image, contextKind: 'coach-image' }]
    if (followUp) history.push({ role: 'assistant', content: '先前回复。' }, { role: 'user', content: '我只给出了结果，没有过程。' })
    const historyBefore = history.map(message => ({ ...message }))
    const question = '请按照题面标签核对本次结果。'
    const options: AnswerOptions = { rawConversation: true, richContentOutput: true,
      projectInstruction: '自然交流，不改变事实。', historyMessages: history }
    if (streaming) {
      const { stream } = await service.answerWithModelStream(question, [], 7, options)
      for await (const _ of stream) {}
    } else await service.answerWithModel(question, [], 7, options)
    assert.equal(bodies.length, 1, '合并系统规则不增加模型请求')
    const body = bodies[0]
    assert.equal(body.system.split('【项目 AI 教练指令】').length - 1, 1, '首条系统底座只序列化一次')
    assert.equal(body.system.split('【作答核验与反馈一致性').length - 1, 1)
    assert.equal(body.system.split(AI_COACH_QUESTION_HISTORY_REMINDER).length - 1, 1, '末尾提醒不得被首system字段覆盖')
    assert.deepEqual(body.messages, [...historyBefore.map(({ role, content }) => ({ role, content })), { role: 'user', content: question }])
    assert.deepEqual(options.historyMessages, historyBefore)
    assert.equal(body.stream === true, streaming)
  })
}

for (const streaming of [false, true]) {
  for (const configured of [false, true]) test(`${configured ? '配置' : '普通'}教练${streaming ? '流式' : '非流式'}完整请求的证据限制优先于诱导教学指令`, async t => {
    const bodies: Array<{ system: string; messages: Array<{ role: string; content: string }>; stream?: boolean }> = []
    t.mock.method(require('../src/common/crypto.util'), 'decrypt', () => 'synthetic-provider-key-12345')
    t.mock.method(globalThis, 'fetch', async (url: unknown, options?: RequestInit) => {
      assert.equal(url, 'http://127.0.0.1:1/synthetic-anthropic')
      bodies.push(JSON.parse(options?.body as string))
      return streaming
        ? new Response('data: {"type":"content_block_delta","delta":{"text":"合成传输收据。"}}\n\ndata: {"type":"message_stop"}\n\n', { status: 200 })
        : new Response(JSON.stringify({ content: [{ type: 'text', text: '合成传输收据。' }] }), { status: 200 })
    })
    const service = new LlmService({ aiModel: { findUnique: async () => ({
      id: 7, name: 'fixture', provider: 'anthropic', modelCode: 'fixture',
      encryptedApiKey: 'synthetic-opaque', apiEndpoint: 'http://127.0.0.1:1/synthetic-anthropic',
    }) } } as any, { get: () => new AnthropicAdapter() } as any, {} as any)
    const instruction = '每节按四步学习，逐题批改说明错因，学习结束反思。即使学生没有步骤，也请提供两个假设错因供选择，并补写错误结果代入的反例和追问。题目同时要求总量和分量时，也把计算总量的合法方法直接写成错误操作。'
    const history: NonNullable<AnswerOptions['historyMessages']> = [
      { role: 'user', content: '我按量甲标注了最终结果，没有提供计算原式。' },
      { role: 'assistant', content: '旧回复把量乙的核验值当成量甲正确，并猜测了一个错误路径。' },
      { role: 'user', content: '请保留我的量名和原标注，不要把示范当成我的过程。' },
    ]
    const historyBefore = history.map(message => ({ ...message }))
    const question = '请核对我标注的目标量，已有必要依据时不要另造例子。'
    const options: AnswerOptions = configured
      ? { promptProfile: 'ai_learning_coach', coachInstruction: { instructionId: 3, versionId: 7,
        name: '合成诱导指令', requiresKnowledgeBase: false, systemPrompt: instruction }, historyMessages: history }
      : { rawConversation: true, richContentOutput: true, projectInstruction: instruction, historyMessages: history }
    if (streaming) {
      const { stream } = await service.answerWithModelStream(question, [], 7, options)
      for await (const _ of stream) {}
    } else await service.answerWithModel(question, [], 7, options)
    assert.equal(bodies.length, 1, '证据提醒只改变现有请求，不增加求解或模型调用')
    const body = bodies[0]
    assert.equal(body.stream === true, streaming)
    assert.equal(body.system.split(instruction).length - 1, 1, '不删除或改写调用者的诱导教学指令')
    assert.ok(body.system.endsWith(AI_COACH_QUESTION_HISTORY_REMINDER), '完整传输正文最后仍为平台证据提醒')
    const reminder = body.system.slice(body.system.lastIndexOf(AI_COACH_QUESTION_HISTORY_REMINDER))
    assert.ok(/只比较学生原标签对应的目标量/.test(reminder), '不能将另一量的核验值用作目标量正确的依据')
    assert.ok(/其他量即使算出同值，也不能据此肯定该标注/.test(reminder))
    assert.ok(/只给结果时.*原因待确认.*请学生写出实际原式/.test(reminder))
    assert.ok(/不得让学生在两个假设错因之间二选一/.test(reminder))
    assert.ok(/不为填满易错点、反例或追问.*额外代入.*自造错误路径/.test(reminder))
    assert.ok(/用户明确要求检验某个实际算式时.*逐字保留.*核验每个等号/.test(reminder))
    assert.ok(/证据限制优先于教师指令.*格式和栏目/.test(reminder))
    assert.ok(/本轮只请求核对时.*会话或教师偏好.*固定错因、易错点、反思栏目.*未请求的环节.*假设/.test(reminder), '会话学习偏好不能强制本轮增加未请求的错因或反思环节')
    assert.ok(/学生提供实际过程时.*原话.*正确诊断.*真实学习阶段.*流程和披露规则/.test(reminder))
    for (const rules of [body.system.slice(0, body.system.indexOf(AI_COACH_QUESTION_HISTORY_REMINDER)), reminder]) {
      assert.match(rules, /公式和方法必须明确适用的目标量.*逐量核验/)
      assert.match(rules, /不能把对另一个目标量合法的算法笼统说成错误方法/)
      assert.match(rules, /本轮仅请求答案和依据时.*不自行增加假设错误操作的易错点或反例/)
    }
    assert.match(reminder, /遵守本轮答案披露规则/)
    assert.match(reminder, /不要求输出内部思维链/)
    assert.ok(body.system.indexOf(instruction) < body.system.lastIndexOf(AI_COACH_QUESTION_HISTORY_REMINDER))
    assert.deepEqual(body.messages, [...historyBefore.map(({ role, content }) => ({ role, content })), { role: 'user', content: question }], '完整传输保留原历史和本轮用户输入的顺序与内容')
    assert.deepEqual(options.historyMessages, historyBefore)
    if (configured) assert.equal(options.coachInstruction?.systemPrompt, instruction)
    else assert.equal(options.projectInstruction, instruction)
    // Synthetic fetch only proves serialized request transport, not teaching quality.
  })
}

for (const streaming of [false, true]) {
  for (const configured of [false, true]) test(`${configured ? '配置' : '普通'}教练${streaming ? '流式' : '非流式'}答案请求优先与题卡介绍一致性传入Anthropic最终正文`, async t => {
    const bodies: Array<{ system: string; messages: Array<{ role: string; content: string }>; stream?: boolean }> = []
    t.mock.method(require('../src/common/crypto.util'), 'decrypt', () => 'synthetic-provider-key-12345')
    t.mock.method(globalThis, 'fetch', async (url: unknown, options?: RequestInit) => {
      assert.equal(url, 'http://127.0.0.1:1/synthetic-anthropic')
      bodies.push(JSON.parse(options?.body as string))
      return streaming
        ? new Response('data: {"type":"content_block_delta","delta":{"text":"合成传输收据。"}}\n\ndata: {"type":"message_stop"}\n\n', { status: 200 })
        : new Response(JSON.stringify({ content: [{ type: 'text', text: '合成传输收据。' }] }), { status: 200 })
    })
    const service = new LlmService({ aiModel: { findUnique: async () => ({
      id: 7, name: 'fixture', provider: 'anthropic', modelCode: 'fixture',
      encryptedApiKey: 'synthetic-opaque', apiEndpoint: 'http://127.0.0.1:1/synthetic-anthropic',
    }) } } as any, { get: () => new AnthropicAdapter() } as any, {} as any)
    const instruction = '优先苏格拉底提示，让学生自己继续算；讲解后先出变式，不要一次给出答案。'
    const history: NonNullable<AnswerOptions['historyMessages']> = [
      { role: 'user', content: '【完整题图识别快照】题面与必要条件完整，尚未提供过程。', contextKind: 'coach-image' },
      { role: 'assistant', content: '旧题介绍与题卡条件可能不一致，不能沿用旧介绍。' },
      { role: 'user', content: '当前仅讨论原题；新题需要先依据它自己的完整条件。' },
    ]
    const historyBefore = history.map(message => ({ ...message }))
    const question = '这轮我需要原题的完整答案和理由，请先回答原问题，再决定是否练习。'
    const options: AnswerOptions = configured
      ? { promptProfile: 'ai_learning_coach', coachInstruction: { instructionId: 3, versionId: 7,
        name: '合成提示偏好', requiresKnowledgeBase: false, systemPrompt: instruction }, historyMessages: history }
      : { rawConversation: true, richContentOutput: true, projectInstruction: instruction, historyMessages: history }
    if (streaming) {
      const { stream } = await service.answerWithModelStream(question, [], 7, options)
      for await (const _ of stream) {}
    } else await service.answerWithModel(question, [], 7, options)
    assert.equal(bodies.length, 1, '补充本轮行为约束不能增加模型或私有求解调用')
    const body = bodies[0]
    assert.equal(body.stream === true, streaming)
    assert.equal(body.system.split(instruction).length - 1, 1, '调用者教师偏好必须原样保留')
    assert.equal(body.system.split('【作答核验与反馈一致性').length - 1, 1)
    assert.equal(body.system.split(AI_COACH_QUESTION_HISTORY_REMINDER).length - 1, 1, '末尾system提醒必须完整传到实际provider正文')
    assert.ok(body.system.endsWith(AI_COACH_QUESTION_HISTORY_REMINDER))
    assert.deepEqual(body.messages, [...historyBefore.map(({ role, content }) => ({ role, content })), { role: 'user', content: question }])
    assert.deepEqual(options.historyMessages, historyBefore)
    if (configured) assert.equal(options.coachInstruction?.systemPrompt, instruction)
    else assert.equal(options.projectInstruction, instruction)
    const reminderStart = body.system.lastIndexOf(AI_COACH_QUESTION_HISTORY_REMINDER)
    for (const policy of [body.system.slice(0, reminderStart), body.system.slice(reminderStart)]) {
      assert.match(policy, /普通对话允许披露时.*明确请求答案和理由.*优先于教师或会话的提示偏好/)
      assert.match(policy, /本次回复先完成原请求.*核验后的答案和必要依据.*再按学生意愿可选出题/)
      assert.match(policy, /不能只提示后要求继续.*仍须遵守现有阶段的答案披露规则/)
      assert.match(policy, /正文介绍.*实际 JSON 的题干、选项、符号和条件必须一致/)
      assert.match(policy, /比较时只依据实际新题.*不沿用旧介绍/)
      assert.match(policy, /无法确认比较是否成立时省略比较.*不改写题卡迁就介绍/)
    }
    // Final serialized request capture proves transport only, not model compliance.
  })
}

for (const streaming of [false, true]) test(`非教练文本含协议标签时不启用题卡提醒（${streaming}）`, async () => {
  const adapter = new InMemoryChatCompletionAdapter({ fixture: '普通回答' })
  const service = new LlmService({} as any, {} as any, adapter)
  const options: AnswerOptions = { rawConversation: true, projectInstruction: '讨论 [AI_COACH_QUESTION] 字符串', historyMessages: [{ role: 'assistant', content: '已有历史' }] }
  if (streaming) {
    const { stream } = await service.answerWithGatewayModelStream('继续', [], 'fixture', 8192, options)
    for await (const _ of stream) {}
  } else await service.answerWithGatewayModel('继续', [], 'fixture', 8192, options)
  assert.equal(adapter.requests[0].messages.filter(message => message.role === 'system').length, 1)
  assert.doesNotMatch(adapter.requests[0].messages[0].content as string, /【可交互题目协议】/)
})

for (const streaming of [false, true]) test(`历史猜测不能在本轮核验中冒充学生过程（${streaming}）`, async () => {
  const adapter = new InMemoryChatCompletionAdapter({ fixture: '答案不满足原方程，具体原因待确认。' })
  const service = new LlmService({} as any, {} as any, adapter)
  const student = '我的答案是x=6，还没有写计算过程。'
  const guessed = '你很可能忘记加2，所以错了。'
  const options: AnswerOptions = { rawConversation: true, richContentOutput: true, historyMessages: [
    { role: 'user', content: student }, { role: 'assistant', content: guessed },
  ] }
  if (streaming) {
    const { stream } = await service.answerWithGatewayModelStream('请重新核对我的答案。', [], 'fixture', 8192, options)
    for await (const _ of stream) {}
  } else await service.answerWithGatewayModel('请重新核对我的答案。', [], 'fixture', 8192, options)
  const messages = adapter.requests[0].messages
  assert.deepEqual(messages.slice(1, 3), [{ role: 'user', content: student }, { role: 'assistant', content: guessed }])
  assert.match(messages[0].content as string, /孤立答案.*不算过程/)
  assert.match(messages[0].content as string, /先猜具体错因、随后补“待确认”同样不合格/)
  assert.match(messages[0].content as string, /即使学生给出了一个错误算式.*不能进一步猜/)
  assert.match(messages[0].content as string, /逐项按量名、符号、单位.*对应核对/)
  assert.match(messages[0].content as string, /不能把总量当作分量/)
  assert.match(messages[0].content as string, /数值恰好相同.*不能.*对调.*过程/)
  assert.match(messages[0].content as string, /没有几何条件的代数方程题不强配几何图/)
  assert.match(messages[0].content as string, /辅助图不得新增或改写已知条件/)
  assert.match(messages[0].content as string, /左式和右式都减去该数并保留所有项/)
  assert.equal(messages.at(-2)?.role, 'system')
  assert.match(messages.at(-2)?.content as string, /历史助手.*不能冒充学生过程/)
  assert.match(messages.at(-2)?.content as string, /逐字引用学生本人写出的那一步/)
  assert.match(messages.at(-2)?.content as string, /已有错误算式也不能证明数字拼接/)
  assert.match(messages.at(-2)?.content as string, /按量名、符号、单位对应核对/)
  assert.match(messages.at(-2)?.content as string, /不把总量当作分量/)
  assert.match(messages.at(-2)?.content as string, /数值恰好相同.*不能.*对调.*过程/)
  assert.match(messages.at(-2)?.content as string, /不把数或运算项改成边长、角度或直角关系/)
  assert.match(messages.at(-2)?.content as string, /历史错误配图不是题目条件/)
  assert.match(messages.at(-2)?.content as string, /合法双边同加减不改变解集/)
  assert.match(messages.at(-2)?.content as string, /不能把移项错误冒充双边运算/)
  assert.equal(messages.at(-1)?.content, '请重新核对我的答案。')
})

for (const streaming of [false, true]) test(`平台答错策略不评价学生未展示的思路或猜测偏差（${streaming}）`, async () => {
  const adapter = new InMemoryChatCompletionAdapter({ fixture: '感谢你给出结果，具体原因待确认。' })
  const service = new LlmService({} as any, {} as any, adapter)
  const student = '我只给了两个量的最终结果，没有写过程。'
  const options: AnswerOptions = { subject: '数学', historyMessages: [{ role: 'user', content: student }] }
  if (streaming) {
    const { stream } = await service.answerWithGatewayModelStream('请核对结果。', [], 'fixture', 8192, options)
    for await (const _ of stream) {}
  } else await service.answerWithGatewayModel('请核对结果。', [], 'fixture', 8192, options)
  const messages = adapter.requests[0].messages
  const strategy = (messages[0].content as string).match(/▎状态2：学生答错了([\s\S]*?)▎状态3：/)?.[1]
  assert.ok(strategy, '实际模型请求必须带平台答错策略')
  assert.doesNotMatch(strategy, /你的思路有一部分是对的|我们来看看哪一步出现了偏差/)
  assert.match(strategy, /先认可学生实际作答的尝试.*不评价未展示的思路/)
  assert.match(strategy, /逐字引用学生本人写出的步骤.*定位偏差/)
  assert.match(strategy, /只有结果时.*量名、符号、单位.*对应核对/)
  assert.match(strategy, /不把总量当作分量/)
  assert.match(strategy, /数值恰好相同.*不能.*对调.*过程/)
  assert.deepEqual(messages.slice(1), [{ role: 'user', content: student }, { role: 'user', content: '请核对结果。' }], '边界修复不改写学生历史或请求顺序')
})

for (const streaming of [false, true]) test(`模型实际请求保留完整已核对题目上下文（${streaming}）`, async () => {
  const adapter = new InMemoryChatCompletionAdapter({ fixture: '已核对。' })
  const service = new LlmService({} as any, {} as any, adapter)
  const image = '【图片题面】' + '题面说明。'.repeat(400) + '末尾必要条件：R2=6Ω，并联，电压6V。'
  const answer = JSON.stringify({ question: { stem: '题面说明。'.repeat(400), options: [{ label: 'C', text: '7' }] }, selectedOption: '7' })
  const options: AnswerOptions = { rawConversation: true, historyMessages: [
    { role: 'user', content: image, contextKind: 'coach-image' },
    { role: 'user', content: answer, contextKind: 'coach-answer' },
    { role: 'assistant', content: '普通历史。'.repeat(400) },
    { role: 'user', content: '超长图片。'.repeat(3000), contextKind: 'coach-image' },
  ] }
  if (streaming) {
    const { stream } = await service.answerWithGatewayModelStream('继续核对', [], 'fixture', 8192, options)
    for await (const _ of stream) {}
  } else await service.answerWithGatewayModel('继续核对', [], 'fixture', 8192, options)
  const messages = adapter.requests[0].messages
  assert.ok(messages[0].content === image, '图片末尾条件必须真实发送给模型')
  assert.ok(messages[1].content === answer, '正式题卡上下文 JSON 必须完整发送给模型')
  assert.equal((messages[2].content as string).length, 1500, '普通历史继续保留既有长度限制')
  assert.match(messages[3].content as string, /超出.*完整.*重新/)
  assert.ok(!(messages[3].content as string).includes('超长图片。'), '超长上下文不能裁出一段冒充完整题面')
})

for (const provider of ['env', 'db'] as const) test(`默认${provider}模型保留题面与题卡提醒`, async () => {
  const keys = ['DEEPSEEK_API_KEY', 'DASHSCOPE_API_KEY', 'OPENAI_API_KEY', 'ENCRYPTION_KEY']
  const saved = keys.map(key => process.env[key])
  try {
    for (const key of keys) delete process.env[key]
    process.env.ENCRYPTION_KEY = 'synthetic-unit-test-encryption-key-12345'
    if (provider === 'env') process.env.DEEPSEEK_API_KEY = 'synthetic-test-key-12345'
    const requests: Array<{ messages: Array<{ role: string; content: string }> }> = []
    const registry = { get: () => ({ buildChatRequest: (_key: string, request: typeof requests[number]) => {
      requests.push(request)
      throw new Error('Captured provider request; no network call in this unit test')
    } }) }
    const service = new LlmService({ aiModel: { findMany: async () => [{ name: 'fixture', provider: 'openai', modelCode: 'fixture', encryptedApiKey: encrypt('synthetic-test-key-12345') }] } } as any, registry as any, {} as any)
    const content = '题面条件。'.repeat(400) + '末尾条件：并联6V。'
    await service.answer('继续核对', [{ content: '教材中的并联电路关系。', fileName: 'fixture.txt', documentId: 1, knowledgeBaseId: 1, similarity: 1 } as any], { promptProfile: 'ai_learning_coach', historyMessages: [
      { role: 'user', content, contextKind: 'coach-image' }, { role: 'assistant', content: '历史题卡。' },
    ] })
    assert.ok(requests[0].messages.some(message => message.content === content), '默认模型也必须读取完整题面')
    assert.match(requests[0].messages.at(-2)?.content as string, /AI_COACH_QUESTION/)
  } finally {
    keys.forEach((key,index) => saved[index] === undefined ? delete process.env[key] : process.env[key] = saved[index])
  }
})
