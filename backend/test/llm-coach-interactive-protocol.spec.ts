import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { AI_COACH_FEEDBACK_VERIFICATION_PROMPT, AI_LEARNING_COACH_SYSTEM_PROMPT } from '../src/rag/ai-learning-coach.prompt'
import { LlmService, type AnswerOptions } from '../src/rag/llm.service'
import { ConversationContext } from '../src/rag/conversation-context'
import { encrypt } from '../src/common/crypto.util'
import { InMemoryChatCompletionAdapter } from '../src/learning-core/adapters/in-memory/in-memory-chat-completion.adapter'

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
