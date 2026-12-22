import { strict as assert } from 'node:assert'
import { once } from 'node:events'
import { createHash } from 'node:crypto'
import { rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { PrismaClient, User } from '@prisma/client'
import sharp = require('sharp')
import { AdapterRegistry } from '../../src/ai-models/adapters/adapter-registry'
import { ChatGatewayRouting } from '../../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { modelAgentFingerprint } from '../../src/learning-core/coach-agent/coach-agent-capability'
import type { ChatCompletionPort, ChatCompletionRequest } from '../../src/learning-core/ports/chat-completion.port'
import { LlmService } from '../../src/rag/llm.service'
import { StudentService } from '../../src/student/student.service'
import { pdfTarget, privatePdf } from '../../src/student/coach-pdf'
import { PromptAdminService } from '../../src/prompt-admin/prompt-admin.service'
import { syntheticAgentEvidence } from './coach-agent-evidence'
import { startTextbookBrowserFixture } from './coach-textbook-flow-server'

/** Uses the original mounted coach, real HTTP/PG and a deterministic model boundary. No UI or API route is mocked. */
export async function verifyCoachPdf(input: {
  db: PrismaClient; root: string; output: string; vector: (text: string) => number[]
  browser: any; student: User; other: User; kbId: number; book: Buffer
}) {
  const { db, root, output, vector, browser, student, other, kbId, book: platformBook } = input
  const code = 'coach-pdf-test-agent'
  await db.aiModel.updateMany({ data: { isDefault: 0, allowStudentSelect: 0 } })
  const model = await db.aiModel.create({ data: { name: code, displayName: '测试教练', provider: 'ollama', modelCode: code,
    encryptedApiKey: 'unused-in-fixture', maxTokensLimit: 4096, isDefault: 1, allowStudentSelect: 1, connectionStatus: 1 } })
  await db.aiModel.update({ where: { id: model.id }, data: { agentCapability: { protocolVersion: 1, alias: code, routeRevision: 'a'.repeat(64),
    configFingerprint: modelAgentFingerprint(model), verifiedAt: new Date().toISOString(), tools: true, streaming: true, vision: false,
    actualModel: code, evidence: syntheticAgentEvidence(code) } } })
  const routing = new ChatGatewayRouting(true, { ['ollama:' + code]: code })
  const flags = {
    STUDENT_COACH_PRESENTATION_V1_ENABLED: 'true', STUDENT_COACH_COMPONENTS_V1_ENABLED: 'true',
    COACH_COMPONENTS_V1_AUDIENCE: 'pilot', COACH_COMPONENTS_V1_PILOT_USER_ID: String(student.id),
    COACH_COMPONENTS_V1_PILOT_UNTIL: String(Math.floor(Date.now() / 1000) + 600),
    COACH_COMPONENTS_V1_VERIFIED_ROUTES: 'agent:' + code + ':' + code + ':' + 'a'.repeat(64),
  }
  const previousFlags = Object.keys(flags).map(key => [key, process.env[key]] as const)
  const claims: ChatCompletionRequest[] = []
  const wholeRequest = '查整份教材中提到书法的段落'
  const otherRequest = '我问的是 PDF 第 4 页的内容'
  const bareRequest = '4页例3'
  const pageCountProblem = '我每天读20页，三天读多少页？'
  const askRangeExercise = '再给我一道求整数长度的新题，我自己算。'
  const rangeExercise = '两条木棒分别长 9 cm 和 4 cm。第三条取哪些整数长度可以围成三角形？'
  const checkRangeExercise = '我算出 6 到 12，两端拉直都不行。请查一下课本的原题，再核对我刚做的新题。'
  const introduction = '第 4 页的例 6 在研究什么问题？'
  const connection = '翻到这里了，这页和上一题有什么联系？'
  const nextExercise = '例 9 三条细绳长 7 cm、11 cm、15 cm，能围成三角形吗？'
  let readingNextExercise = false
  let interruptGuide = false, retryGuide = false
  let observeGuide: ((text: string, comparing: boolean) => Promise<void>) | undefined
  const explainCases = '这次请完整演算这两种选择，说明差别。'
  const rebuttal = '回到第 4 页例 6。同学说比 13 cm 短就行，我是在反驳他。我该怎么说清楚？'
  const followUp = '我先不算。刚好一样长为什么不行呢？'
  const rangeRequest = '如果固定的是 8 cm 和 5 cm。还有其他限制吗？'
  const firstUnitTitle = '第一单元的英文标题是什么？'
  const bookDiagnostic = '我想再听一遍。'
  const independent = '换一道题让我自己试试。'
  const exercise = '三根木条分别长 4 cm、9 cm、14 cm，能拼成三角形吗？请说明理由。'
  const verdict = '我认为不能，最短两根合起来还是不够。'
  const reportRequest = '把刚才学的内容整理成一份 Word 学习报告。'
  const recognized: number[][] = []
  // Simulate a coach that needs to verify a figure even when the text layer is present.
  let needsPicture = false
  let graded = 0, keptInstruction = 0
  const questionText = (content?: ChatCompletionRequest['messages'][number]['content']) => typeof content === 'string'
    ? content : content?.map(part => part.type === 'text' ? part.text : '').join('\n') ?? ''
  const stopPrompt = '按刚才框内的材料解释第一步，等我补充。'
  let stopSignal: AbortSignal | undefined
  let release = () => {}
  const pause = new Promise<void>(resolve => { release = resolve })
  let finishDiagnostic = () => {}
  const waitForDiagnostic = new Promise<void>(resolve => { finishDiagnostic = resolve })
  const rich = `先比较这两个数。$2 + 3 = 5$

[xy1-twigs]: #xy '{"type":"table","style":"full_border","cols":[1],"align":["left","right"]}'

| 木条 | 长度 |
|---|---|
| 第一根 | 2 |
| 第二根 | 3 |

[xy1-twigs-end]: #xy

`
  const question = { id: 'pdf-sum', type: 'single_choice', stem: '两根木条长 2 和 3，长度之和是多少？',
    options: ['4', '5', '6', '7'].map((text, i) => ({ label: 'ABCD'[i], text })) }
  // The first unit is decoded from JSON's tab escape. The second is correctly escaped.
  const withUnits = { ...question, id: 'pdf-units', stem: '两根木条长 $2 \text{ cm}$ 和 $3 \\text{ cm}$，长度之和是多少厘米？',
    options: question.options.map(({ label, text }, index) => ({
      label, text: index % 2 ? '$' + text + ' \\text{ cm}$' : '$' + text + ' \text{ cm}$',
    })) }
  // The live model omitted the outer brace. The student must not see a blank reply
  // or a new submit target, and the broken payload must not become a history example.
  const brokenCard = '[AI_COACH_QUESTION]' + JSON.stringify({ ...question, id: 'broken-pdf-card' }).slice(0, -1) + '[/AI_COACH_QUESTION]'
  const port: ChatCompletionPort = {
    async complete(request) {
      const task = JSON.parse(String(request.messages.at(-1)!.content))
      if (task.current?.name === '原有通用教练' && Array.isArray(task.candidates)) {
        keptInstruction++
        return { content: '{"action":"keep"}' }
      }
      const expected = graded ? withUnits : question
      assert.deepEqual(task, { stem: expected.stem, options: expected.options })
      graded++
      return { content: '{"answer":"B"}' }
    },
    async *stream(request) {
      if (!retryGuide) assert.ok(request.tools?.some(item => item.function.name === 'present_learning_ui'))
      claims.push(request)
      yield { model: code, content: '' }
      const user = [...request.messages].reverse().find(message => message.role === 'user')
      const last = questionText(user?.content)
      const spoken = last.startsWith('【已选平台教材】') ? last.slice(last.indexOf('学生原话：') + '学生原话：'.length) : last
      if (retryGuide && !request.tools?.some(item => item.function.name === 'guide_problem')) {
        yield { content: '继续观察这道题。', finishReason: 'stop' }
        return
      }
      if (spoken === firstUnitTitle) {
        const end = request.messages.at(-1)!
        if (end.role === 'user') {
          assert.ok(request.tools?.some(item => item.function.name === 'search_learning_material'))
          assert.doesNotMatch(String(request.messages[0].content), /本轮没有匹配片段/)
          assert.match(last, /^【已选平台教材】.+search_learning_material.+\n学生原话：/u)
          assert.doesNotMatch(last, /A Fresh Start/)
          yield { content: '', toolCallDeltas: [{ index: 0, id: 'unit-title', function: {
            name: 'search_learning_material', arguments: JSON.stringify({ query: firstUnitTitle }),
          } }] }
          yield { content: '', finishReason: 'tool_calls' }
          return
        }
        assert.equal(end.role, 'tool')
        assert.equal(JSON.parse(String(end.content)).studentQuestion, firstUnitTitle)
        const hits = JSON.parse(String(end.content)).sources as { snippet: string; citationLabel: string }[]
        const hit = hits.find(item => item.snippet.includes('A Fresh Start'))
        assert.ok(hit, 'the book tool must supply the synthetic English title')
        yield { content: '第一单元的标题是 A Fresh Start。[' + hit.citationLabel + ']' }
        yield { content: '', finishReason: 'stop' }
        return
      }
      if (spoken === independent || last.endsWith('用户问题：' + independent)) {
        const name = 'assign_independent_question'
        const extra = '（提示：先找出较短的两根，再比较。）'
        if (!request.tools?.some(item => item.function.name === name)) {
          yield { content: exercise + '\n\n' + extra }
          yield { content: '', finishReason: 'stop' }
          return
        }
        assert.match(String(request.messages[0].content), /assign_independent_question/)
        // The provider may try to continue after the stem. Neither notes nor
        // subsequent text belong in the stream, stored history or next prompt.
        const args = JSON.stringify({ stem: exercise, hint: extra, solution: '4+9=13' })
        yield { content: '', toolCallDeltas: [{ index: 0, id: 'open-exercise', function: { name, arguments: args.slice(0, 10) } }] }
        yield { content: '', toolCallDeltas: [{ index: 0, function: { arguments: args.slice(10) } }] }
        yield { content: extra, finishReason: 'tool_calls' }
        return
      }
      if (spoken === verdict) {
        yield { content: '两根木条合计 13 cm，确实还差 1 cm。' }
        yield { content: '', finishReason: 'stop' }
        return
      }
      if (spoken === reportRequest) {
        assert.ok(request.tools?.some(item => item.function.name === 'handle_learning_report'))
        yield { content: '', toolCallDeltas: [{ index: 0, id: 'report-1', function: { name: 'handle_learning_report', arguments: '{}' } }] }
        yield { content: '', finishReason: 'tool_calls' }
        return
      }
      if (last.includes(pageCountProblem)) {
        const text = '你打算把每天的页数加几次？'
        if (request.toolChoice === 'required') {
          assert.ok(request.tools?.some(t => t.function.name === 'reply_in_text'))
          yield { content: '', toolCallDeltas: [{ index: 0, id: 'reading-rate', function: {
            name: 'reply_in_text', arguments: JSON.stringify({ text }),
          } }], finishReason: 'tool_calls' }
        } else yield { content: text, finishReason: 'stop' }
        return
      }
      if (last.includes(askRangeExercise)) {
        yield { content: '', toolCallDeltas: [{ index: 0, id: 'range-exercise', function: {
          name: 'assign_independent_question', arguments: JSON.stringify({ stem: rangeExercise }),
        } }], finishReason: 'tool_calls' }
        return
      }
      if (last.includes(checkRangeExercise)) {
        const end = request.messages.at(-1)!
        assert.ok(request.messages.some(msg => msg.role === 'assistant' && msg.content === rangeExercise))
        if (end.role === 'user') {
          yield { content: '', toolCallDeltas: [{ index: 0, id: 'verify-exercise-source', function: {
            name: 'read_attached_pdf', arguments: JSON.stringify({ query: '第 4 页的原题' }),
          } }], finishReason: 'tool_calls' }
          return
        }
        assert.equal(end.role, 'tool')
        const tool = request.tools?.find(item => item.function.name === 'present_verified_result')
        assert.ok(tool)
        assert.match(JSON.stringify(tool.function.parameters), /固定两边 4 cm 和 9 cm/)
        assert.match(JSON.stringify(tool.function.parameters), /固定两边 5 cm 和 8 cm/)
        assert.match(String(end.content), /5 < x < 13/)
        assert.match(String(end.content), /3 < x < 13/)
        yield { content: '', toolCallDeltas: [{ index: 0, id: 'verify-exercise', function: {
          name: 'present_verified_result', arguments: JSON.stringify({ condition: '固定两边 4 cm 和 9 cm', studentIntegers: [6,7,8,9,10,11,12] }),
        } }], finishReason: 'tool_calls' }
        return
      }
      if ([introduction, connection, explainCases].some(value => last.endsWith('用户问题：' + value))) {
        const compare = last.endsWith(explainCases)
        const connecting = last.endsWith(connection)
        if (connecting) {
          assert.match(last, /发送时可见 PDF 第 5 页/)
          assert.ok(request.messages.some(m => m.role === 'assistant' && questionText(m.content).includes('第三根选')))
          const end = request.messages.at(-1)!
          if (end.role === 'user' && !last.includes(nextExercise)) {
            assert.doesNotMatch(last, /第三根选/)
            yield { content: '', toolCallDeltas: [{ index: 0, id: 'read-next', function: {
              name: 'read_attached_pdf', arguments: JSON.stringify({ query: '看一下眼前这道练习的条件' }),
            } }], finishReason: 'tool_calls' }
            return
          }
          assert.equal(end.role, readingNextExercise ? 'tool' : 'user')
          assert.ok(questionText(end.content).includes(nextExercise))
        }
        const tool = compare ? 'compare_triangle_sides' : 'guide_problem'
        const unchecked = compare ? '5 + 8 = 13，小于 13。' : '把两个结果都算给你。2 + 5 = 7 < 8，5 + 8 = 13。'
        if (request.toolChoice !== 'required' || !request.tools?.some(t => t.function.name === tool)) {
          yield { content: unchecked, finishReason: 'stop' }
          return
        }
        if (retryGuide) assert.deepEqual(request.tools.map(t => t.function.name), ['guide_problem'])
        else {
          assert.ok(request.tools.some(t => t.function.name === 'reply_in_text'))
          assert.ok(request.tools.some(t => t.function.name === 'read_attached_pdf'))
        }
        if (!compare) {
          const guide = request.tools.find(item => item.function.name === 'guide_problem')!
          const fields = guide.function.parameters as any
          assert.deepEqual(fields.required, ['source', 'text'])
          assert.equal(fields.properties.link, undefined)
          if (connecting) {
            assert.match(fields.properties.previous.description, /第 4 页例6.*"5".*"8".*"2".*"13"/)
            assert.ok(request.messages.some(m => m.role === 'user' && questionText(m.content).includes(introduction)))
            assert.ok(request.messages.some(m => m.role === 'assistant' && questionText(m.content).includes('两根木棒的长度不变')))
          }
          assert.deepEqual((guide.function.parameters as any).properties.source.enum, [connecting ? '例9' : '例6', '待确认'])
        }
        if (!connecting) assert.match(last, /例 6 两根木棒长 5 cm 和 8 cm/)
        assert.doesNotMatch(String(request.messages[0].content), /第三根选较短|第三根选较长/)
        const input = compare ? { groups: [[8, 2, 5], [13, 5, 8]], reason: unchecked }
          : connecting
            ? { source: '例9', solution: unchecked,
              previous: '上一题固定了 5 cm 和 8 cm 两根木棒，要分别试两种长度的第三根。',
              text: '两题都要判断能不能围成三角形，关键是较短的两段接起来能不能超过最长的一段。',
              detail: '这次三条细绳的长度都已经给定。你会先挑出哪两条短的？' }
            : { source: '例6', text: '两根木棒的长度不变，换一换第三根，分别判断能不能围成三角形。',
              nextStep: '你想先试哪一根？', solution: unchecked }
        // The old optional solution and a bad prospective hint must stay private.
        const args = JSON.stringify((observeGuide || interruptGuide) && connecting && !compare ? { ...input, nextStep: unchecked } : input)
        yield { content: '', toolCallDeltas: [{ index: 0, id: 'action-' + claims.length, function: { name: tool, arguments: args.slice(0, 5) } }] }
        let start = 5
        if ((observeGuide || interruptGuide) && !compare) {
          const boundary = connecting ? '"detail":"' : '"nextStep":"'
          assert.ok(args.includes(boundary))
          start = args.indexOf(boundary) + boundary.length
          yield { content: '', toolCallDeltas: [{ index: 0, function: { arguments: args.slice(5, start) } }] }
          if (interruptGuide) {
            assert.ok(request.signal)
            if (!request.signal.aborted) await once(request.signal, 'abort')
            request.signal.throwIfAborted()
          }
          await observeGuide?.(input.text!, connecting)
        }
        yield { content: unchecked, toolCallDeltas: [{ index: 0, function: { arguments: args.slice(start) } }], finishReason: 'tool_calls' }
        return
      }
      if (last.includes(rebuttal)) {
        assert.equal(request.messages.at(-1)?.role, 'user')
        assert.match(last, /发送时可见 PDF 第 3 页/)
        assert.match(last, /第 4 页.*已识别节选/)
        assert.doesNotMatch(last, /第 3 页原页识别内容/)
        assert.match(String(request.messages[0].content), /x < 13.*排除.*13.*反例/)
        const math = request.tools?.find(item => item.function.name === 'present_verified_result')
        assert.match(JSON.stringify(math?.function.parameters), /固定两边 5 cm 和 8 cm/)
        assert.match(JSON.stringify(math?.function.parameters), /sufficient/)
        yield { content: '', toolCallDeltas: [{ index: 0, id: 'check-claim', function: {
          name: 'present_verified_result', arguments: JSON.stringify({
            condition: '固定两边 5 cm 和 8 cm', claim: { direction: 'sufficient', lt: 13 },
          }),
        } }] }
        yield { content: '把已排除的上界当作反例', finishReason: 'tool_calls' }
        return
      }
      if (last.includes(followUp)) {
        assert.ok(request.messages.some(row => row.role === 'assistant' && /2 < 13/.test(questionText(row.content))))
        assert.ok(request.messages.some(row => row.role === 'user' && questionText(row.content).includes(rebuttal)))
        assert.match(String(request.messages[0].content), /概念.*不代算/)
        const start = '刚好相等时，三根木棒只能排成一条直线。'
        const next = '它们能围出面积吗？'
        if (request.toolChoice === 'required') {
          assert.ok(request.tools?.some(t => t.function.name === 'reply_in_text'))
          yield { content: '', toolCallDeltas: [{ index: 0, id: 'concept', function: { name: 'reply_in_text', arguments: '{"text":"' + start } }] }
          yield { content: '', toolCallDeltas: [{ index: 0, function: { arguments: next + '"}' } }], finishReason: 'tool_calls' }
        } else {
          yield { content: start }
          yield { content: next, finishReason: 'stop' }
        }
        return
      }
      if (last.includes(rangeRequest)) {
        assert.ok(request.tools?.some(item => item.function.name === 'present_verified_result'))
        yield { content: '', toolCallDeltas: [{ index: 0, id: 'math-range', function: {
          name: 'present_verified_result', arguments: JSON.stringify({ condition: '固定两边 5 cm 和 8 cm' }),
        } }] }
        yield { content: '只要小于上限即可', finishReason: 'tool_calls' }
        return
      }
      const beyond = last.includes('PDF 第 99 页讲了什么？')
      if ((needsPicture || last.includes('本次尚未附该区域正文') || beyond || last.includes(wholeRequest) || last.includes(otherRequest) || last.includes(bareRequest)) && request.messages.at(-1)?.role === 'user'
        && !last.includes(stopPrompt) && !last.includes('再解释这个框里的标题')) {
        assert.ok(request.tools?.some(item => item.function.name === 'read_attached_pdf'))
        assert.ok(!request.tools?.some(item => item.function.name === 'search_learning_material'))
        yield { content: '', toolCallDeltas: [{ index: 0, id: 'read-' + claims.length, function: {
          name: 'read_attached_pdf', arguments: JSON.stringify(last.includes(wholeRequest)
            ? { query: 'calligraphy', wholeDocument: true } : { query: beyond ? 'PDF 第 99 页' : last.includes(bareRequest) ? bareRequest : '读取学生指定的区域' }),
        } }] }
        yield { content: '', finishReason: 'tool_calls' }
        return
      }
      if (!stopSignal && last.includes(stopPrompt)) {
        assert.ok(request.signal)
        stopSignal = request.signal
        yield { content: '先看框中第一行。' }
        if (!stopSignal.aborted) await once(stopSignal, 'abort')
        stopSignal.throwIfAborted()
        return
      }
      if (last.includes('边读边问') || spoken === bookDiagnostic) {
        yield { content: '正在一起看这份练习。' }
        await pause
        yield { content: rich }
        yield { content: '', toolCallDeltas: [{ index: 0, id: 'check-pdf', function: { name: 'present_learning_ui',
          arguments: JSON.stringify({ layout: 'stack', blocks: [{ id: 'where', type: 'choice', purpose: 'diagnostic', prompt: '先看哪一步？',
            options: [{ id: 'read', label: '读题' }, { id: 'add', label: '计算' }], allowNotes: true }] }) } }] }
        yield { content: '', finishReason: 'tool_calls' }
        return
      }
      if (last.includes('把我的困惑做成自评')) {
        const reflection = { ...question, id: 'my-needs', stem: '你觉得哪个知识点最需要我详细讲解？',
          options: ['理解题干', '相等的情况', '检查计算'].map((text, i) => ({ label: 'ABC'[i], text })) }
        yield { content: '[AI_COACH_QUESTION]' + JSON.stringify(reflection) }
        await waitForDiagnostic
        yield { content: '[/AI_COACH_QUESTION]' }
      }
      else if (last.includes('给我一张练习卡')) yield { content: brokenCard }
      else if (last.includes('独立试一题') || last.includes('再出一次')) yield { content: '请你试一试。\n[AI_COACH_QUESTION]' + JSON.stringify(last.includes('再出一次') ? withUnits : question) + '[/AI_COACH_QUESTION]' }
      else if (request.toolChoice === 'required') {
        // Match the current coach's required reply selection for an unbound conversation.
        assert.ok(request.tools?.some(item => item.function.name === 'reply_in_text'))
        yield { content: '', toolCallDeltas: [{ index: 0, id: 'text-' + claims.length, function: {
          name: 'reply_in_text', arguments: JSON.stringify({ text: rich + '请告诉我你的想法。' }),
        } }] }
        yield { content: '', finishReason: 'tool_calls' }
        return
      } else yield { content: rich + '请告诉我你的想法。' }
      yield { content: '', finishReason: 'stop' }
    },
  }
  const llm = new LlmService(db, new AdapterRegistry(), port)
  llm.recognizeChatImages = async images => {
    const { width, height } = await sharp(images[0].data).metadata()
    assert.ok(width && height)
    recognized.push([width, height])
    if (readingNextExercise) return nextExercise
    return Math.max(width, height) === 1800 ? '完整原图标记 TWIG-PAGE\n例 6 两根木棒长 5 cm 和 8 cm，第三根选 2 cm 或 13 cm，能围成三角形吗？' : '选区图形标记 TWIG-CROP'
  }
  const { app, token, wireFailures, doneStreams } = await startTextbookBrowserFixture(db, root, llm, vector, db, { routing, port })
  const base = await app.getUrl()
  const context = await browser.createBrowserContext()
  const page = await context.newPage()
  const auth = (actor: User) => ({ authorization: 'Bearer ' + token(actor, 'student') })
  const headers = auth(student)
  const faults: string[] = []
  let checkpoint = 'open'
  try {
    Object.assign(process.env, flags)
    const platform = await fetch(base + '/api/student/knowledge-bases/' + kbId + '/coach-pdfs', { headers })
    assert.equal(platform.status, 200)
    const payload = await platform.json()
    const files = payload.data ?? payload
    assert.equal(files.length, 1)
    assert.match(files[0].url, /^\/student\/coach-pdfs\/book-/)
    // The student catalog is shared. Only a private upload must be isolated from the second student.
    const info = base + '/api' + files[0].url + '/info'
    const hash = createHash('sha256').update(platformBook).digest('hex')
    assert.ok(files[0].url.endsWith('-' + hash))
    const reuse = async (sha256 = hash, size = platformBook.length) => {
      const response = await fetch(base + '/api/student/coach-pdfs/reuse', { method: 'POST',
        headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify({ sha256, size }) })
      assert.equal(response.ok, true)
      const payload = await response.json()
      return (payload.data ?? payload).attachment
    }
    assert.equal(await reuse('0'.repeat(64)), null)
    assert.equal(await reuse(hash, platformBook.length - 1), null)
    assert.equal((await fetch(info, { headers: auth(other) })).status, 200)
    await db.knowledgeBase.update({ where: { id: kbId }, data: { status: 2 } })
    try {
      assert.equal((await fetch(info, { headers })).status, 404)
      assert.equal(await reuse(), null)
    }
    finally { await db.knowledgeBase.update({ where: { id: kbId }, data: { status: 1 } }) }
    const broken = new FormData()
    broken.append('file', new Blob(['%PDF-not-a-file'], { type: 'application/pdf' }), 'bad.pdf')
    assert.equal((await fetch(base + '/api/student/coach-pdfs', { method: 'POST', body: broken, headers })).status, 400)
    await page.setViewport({ width: 1440, height: 900 })
    page.setDefaultTimeout(12_000)
    page.on('pageerror', (e: Error) => faults.push(e.message))
    await page.evaluateOnNewDocument((origin: string, access: string) => {
      if (location.origin === origin) {
        localStorage.setItem('xy-token', access)
        localStorage.setItem('xy-role', 'student')
        localStorage.setItem('xy-student-style-theme', 'smart-blue')
      }
    }, base, token(student, 'student'))
    const at = (selector: string) => page.waitForSelector(selector, { visible: true })
    const shot = (name: string) => page.screenshot({ path: join(output, 'pdf-' + name + '.png') })
    const open = async () => { await page.click('.pdf-toggle'); await at('.pdf-paper.ready img') }
    const close = async () => { await page.click('.pdf-reader [aria-label="收起原页"]'); await page.waitForSelector('.pdf-reader', { hidden: true }) }
    const typeQuestion = async (text: string) => {
      await at('.chat-input')
      await page.focus('.chat-input')
      await page.keyboard.sendCharacter(text)
      await at('.send-btn:not(:disabled)')
      await page.click('.send-btn:not(:disabled)')
    }
    const done = async (count: number) => {
      await page.waitForFunction((count: number) => document.querySelectorAll('.message-row.assistant').length === count &&
        !document.querySelector('.message-row[data-status]') && !document.querySelector('.stop-btn'), {}, count)
      assert.deepEqual(wireFailures, [])
      assert.deepEqual(faults, [])
    }
    const latest = () => {
      const messages = claims.at(-1)!.messages
      const start = messages.map(m => m.role).lastIndexOf('user')
      return messages.slice(start).map(m => String(m.content)).join('\n')
    }
    const move = async (selector: string, a: number, b: number, c: number, d: number) => {
      const r = await (await at(selector)).boundingBox()
      await page.mouse.move(r.x + r.width * a, r.y + r.height * b)
      await page.mouse.down()
      await page.mouse.move(r.x + r.width * c, r.y + r.height * d, { steps: 14 })
      await page.mouse.up()
    }
    await page.goto(base + '/student/ai-teacher', { waitUntil: 'domcontentloaded' })
    await at('.composer-toolbar .add-materials')
    assert.equal((await page.$$('.composer-shell input[type=file]')).length, 1)
    const accepts = await page.$eval('.composer-shell input[type=file]', (el: HTMLInputElement) => el.accept)
    assert.ok(accepts.includes('image/png') && accepts.includes('application/pdf'))
    assert.equal(await page.$('.welcome-message input[type=file], .welcome-message .pdf-upload'), null)
    assert.equal((await page.$$('.pdf-upload')).length, 1)
    assert.equal(await page.$('.pdf-reader'), null)
    await shot('chat')
    checkpoint = 'without file'
    const preference = '请用木条作比喻，每次只讲一个步骤。'
    await page.click('.instruction-settings-button')
    const instruction = await at('#coach-conversation-instruction')
    await instruction.evaluate((el: HTMLTextAreaElement) => el.select())
    await page.keyboard.sendCharacter(preference)
    await page.click('.coach-instruction-dialog .instruction-save')
    await page.waitForSelector('#coach-conversation-instruction', { hidden: true })
    await typeQuestion('先聊一聊加法')
    await done(1)
    await at('.message-row.assistant table.xy-table')
    await at('.message-row.assistant .katex')
    assert.doesNotMatch(latest(), /PDF 学习材料/)
    assert.ok(claims[0].messages.some(m => String(m.content).includes(preference)))
    await page.waitForSelector('.el-message--success', { hidden: true })
    await shot('plain')
    checkpoint = 'one local chooser recognizes a picture before selecting a PDF'
    const picture = join(root, '图片题目.png')
    await sharp({ create: { width: 180, height: 80, channels: 3, background: '#e8f3ff' } }).png().toFile(picture)
    const picturePicker = page.waitForFileChooser()
    const receivedPicture = page.waitForResponse((r: any) => new URL(r.url()).pathname === '/api/student/upload' && r.request().method() === 'POST')
    await page.click('.add-materials')
    await page.click('.pdf-upload')
    await (await picturePicker).accept([picture])
    const body = await (await receivedPicture).json()
    const pictureFile = body.data ?? body
    assert.equal(pictureFile.type, 'image')
    assert.match(pictureFile.url, /^\/student\/chat-images\//)
    await at('.pending-att-img-wrap')
    assert.equal(await page.$('.pdf-context'), null)
    await page.click('.pending-att-remove')
    await page.waitForSelector('.pending-att-img-wrap', { hidden: true })
    assert.equal((await page.$$('.message-row.user')).length, 1)
    checkpoint = 'same file selected from the bottom composer'
    const matches: string[] = []
    const monitor = (request: any) => {
      const route = new URL(request.url()).pathname
      if (request.method() === 'POST' && route.startsWith('/api/student/coach-pdfs')) matches.push(route)
    }
    page.on('request', monitor)
    const path = join(root, '我的练习单.pdf')
    await writeFile(path, platformBook)
    const chooseSameFile = async () => {
      const selection = page.waitForFileChooser()
      const negotiated = page.waitForResponse((r: any) => new URL(r.url()).pathname === '/api/student/coach-pdfs/reuse')
      await page.click('.add-materials')
      await at('.materials-menu .pdf-upload')
      await page.click('.pdf-upload')
      await (await selection).accept([path])
      return negotiated
    }
    const service = app.get(StudentService)
    const lookup = service.reuseCoachPdf.bind(service)
    // Real bytes and authorization. Delay the first successful response past
    // the former 3s client limit without changing the request or its result.
    let delayMs = 0
    service.reuseCoachPdf = async (...args: Parameters<StudentService['reuseCoachPdf']>) => {
      const result = await lookup(...args)
      const start = performance.now()
      await new Promise(resolve => setTimeout(resolve, 3250))
      delayMs = performance.now() - start
      return result
    }
    const waitingForReuse = chooseSameFile()
    await at('.pdf-status')
    assert.match(await page.$eval('.pdf-status', (el: HTMLElement) => el.innerText), /我的练习单.*核对/)
    await page.type('.chat-input', '请先看这里')
    assert.ok(await page.$('.send-btn:disabled'))
    const hit = await (await waitingForReuse).json()
    service.reuseCoachPdf = lookup
    assert.ok(delayMs >= 3000)
    await at('.send-btn:not(:disabled)')
    assert.equal(await page.$eval('.chat-input', (el: HTMLTextAreaElement) => el.value), '请先看这里')
    await page.$eval('.chat-input', (el: HTMLTextAreaElement) => el.select())
    await page.keyboard.press('Backspace')
    const local = (hit.data ?? hit).attachment
    assert.match(local?.url, /^\/student\/coach-pdfs\/[a-f0-9]{32}$/)
    await at('.pdf-context')
    assert.equal(await page.$eval('.pdf-context .pdf-file', (el: HTMLElement) => el.title), '我的练习单.pdf')
    assert.equal(await page.$('.pdf-reader'), null)
    assert.deepEqual(matches.splice(0), ['/api/student/coach-pdfs/reuse'])
    assert.deepEqual(await reuse(), local)
    assert.deepEqual(Buffer.from(await (await fetch(base + '/api' + local.url, { headers })).arrayBuffer()), platformBook)
    assert.equal((await fetch(base + '/api' + local.url + '/info', { headers: auth(other) })).status, 404)
    await shot('matched-upload')
    await page.click('.pdf-context .pdf-remove')
    await page.waitForSelector('.pdf-context', { hidden: true })
    checkpoint = 'a matched copy that cannot be verified must not trigger a second upload'
    const owned = await privatePdf(student.id, pdfTarget(local.url).key)
    const altered = Buffer.from(platformBook)
    altered[altered.lastIndexOf('startxref') - 2] ^= 1
    await writeFile(owned.filePath, altered)
    try {
      assert.equal((await chooseSameFile()).status(), 503)
      await page.waitForFunction(() => document.querySelector('.el-message--error')?.textContent?.includes('未上传原文件'))
      await shot('reuse-error')
      await page.waitForSelector('.el-message--error', { hidden: true })
      assert.equal(await page.$('.pdf-context'), null)
      assert.deepEqual(matches.splice(0), ['/api/student/coach-pdfs/reuse'])
    } finally { await writeFile(owned.filePath, platformBook) }
    const retry = await (await chooseSameFile()).json()
    assert.equal((retry.data ?? retry).attachment.url, local.url)
    await at('.pdf-context')
    assert.deepEqual(matches.splice(0), ['/api/student/coach-pdfs/reuse'])
    await page.click('.pdf-context .pdf-remove')
    await page.waitForSelector('.pdf-context', { hidden: true })
    checkpoint = 'changed content with identical name and size falls back to personal upload'
    const book = Buffer.from(platformBook)
    book[book.lastIndexOf('startxref') - 2] = 65
    await writeFile(path, book)
    const chooser = page.waitForFileChooser()
    const uploaded = page.waitForResponse((r: any) => new URL(r.url()).pathname === '/api/student/coach-pdfs' && r.request().method() === 'POST')
    await page.click('.add-materials')
    await at('.materials-menu .pdf-upload')
    await page.click('.pdf-upload')
    await (await chooser).accept([path])
    const result = await (await uploaded).json()
    const location = (result.data ?? result).url
    assert.notEqual(location, local.url)
    assert.deepEqual(matches, ['/api/student/coach-pdfs/reuse', '/api/student/coach-pdfs'])
    page.off('request', monitor)
    assert.match(location, /^\/student\/coach-pdfs\/[a-f0-9]{32}$/)
    await at('.pdf-context')
    assert.equal(await page.$('.pdf-reader'), null)
    assert.equal((await fetch(base + '/api' + location + '/info', { headers: auth(other) })).status, 404)
    assert.equal((await fetch(base + '/api' + location + '/info?outline=1', { headers: auth(other) })).status, 404)
    const originalPage = await fetch(base + '/api' + location + '/pages/1', { headers })
    assert.equal(originalPage.status, 200)
    assert.match(originalPage.headers.get('cache-control') ?? '', /no-store/)
    assert.equal(originalPage.headers.get('x-coach-pdf-pages'), String((result.data ?? result).pages))
    await originalPage.arrayBuffer()
    assert.equal((await fetch(base + '/api' + location + '/pages/1', { headers: auth(other) })).status, 404)
    assert.equal((await fetch(base + '/api' + location + '/pages/2')).status, 401)
    assert.equal((await fetch(base + '/api' + location + '/pages/0', { headers })).status, 400)
    const own = await fetch(base + '/api' + location, { headers })
    assert.match(own.headers.get('cache-control') || '', /no-store/)
    assert.deepEqual(Buffer.from(await own.arrayBuffer()), book)
    checkpoint = 'continuous questions without opening reader'
    await typeQuestion('这份文件里讲了什么？')
    await done(2)
    assert.match(latest(), /practice|calligraphy/i)
    assert.ok(claims.at(-1)?.messages.some(item => item.content === '先聊一聊加法'))
    await typeQuestion('请继续讲上一处活动')
    await done(3)
    assert.match(latest(), /calligraphy/i)
    assert.equal(await page.$('.pdf-reader'), null)
    assert.equal((await page.$$('.message-row.assistant table.xy-table')).length, 3)
    assert.ok(claims.every(row => String(row.messages[0].content).includes('xy1-')))
    assert.ok(claims.every(row => row.messages.some(m => String(m.content).includes(preference))))
    await shot('continuous')
    checkpoint = 'toggle and drag while generating'
    await typeQuestion('边读边问，先找找卡在哪里')
    await page.waitForFunction(() => document.body.innerText.includes('正在一起看这份练习'))
    await open()
    await at('.stop-btn')
    const divider = await at('.pdf-divider')
    const bounds = await divider.boundingBox()
    await page.mouse.move(bounds.x + 5, bounds.y + 170)
    await page.mouse.down()
    await page.mouse.move(bounds.x + 130, bounds.y + 170, { steps: 15 })
    await page.mouse.up()
    assert.ok((await divider.boundingBox()).x > bounds.x + 100)
    await page.click('.pdf-reader [aria-label="下一页"]')
    await at('.pdf-paper.ready img')
    const goTo = async (n: number) => {
      await page.click('[aria-label="PDF 页码"]')
      await page.keyboard.type(String(n), { delay: 90 })
      await page.keyboard.press('Enter')
      await at('.pdf-paper.ready img')
      assert.equal(await page.$eval('[aria-label="PDF 页码"]', (el: HTMLInputElement) => el.value), String(n))
    }
    const beforeReading = claims.length
    await goTo(4)
    await goTo(2)
    await move('.pdf-paper', .08, .06, .5, .18)
    await at('.pdf-bubble')
    await page.hover('.pdf-viewport')
    const pageHeight = await page.$eval('.pdf-paper', (el: HTMLElement) => el.offsetHeight)
    await page.mouse.wheel({ deltaY: pageHeight + 16 })
    await at('.pdf-paper.ready[data-page="3"]')
    assert.equal(await page.$('.pdf-selection'), null)
    assert.match(await page.$eval('.pdf-context small', (el: HTMLElement) => el.innerText), /优先第 3 页/)
    await page.mouse.wheel({ deltaY: -pageHeight - 16 })
    await at('.pdf-paper.ready[data-page="2"]')
    await goTo(2)
    checkpoint = 'visible page is the default on send'
    await shot('visible-page')
    assert.match(await page.$eval('.pdf-context small', (el: HTMLElement) => el.innerText), /第 2 页/)
    assert.equal(claims.length, beforeReading)
    await page.click('.pdf-reader [aria-label="放大原页"]')
    await page.hover('.pdf-viewport')
    await page.mouse.wheel({ deltaY: 150 })
    await page.waitForFunction(() => document.querySelector('.pdf-paper')!.getBoundingClientRect().top <
      document.querySelector('.pdf-viewport')!.getBoundingClientRect().top - 100)
    const scrolled = await page.$eval('.pdf-viewport', (el: HTMLElement) => el.scrollTop)
    await shot('stream')
    await page.type('.chat-input', '先记下下一问')
    await close()
    await at('.stop-btn')
    assert.equal(await page.$eval('.chat-input', (el: HTMLTextAreaElement) => el.value), '先记下下一问')
    release()
    await done(4)
    await page.$eval('.chat-input', (el: HTMLTextAreaElement) => el.select())
    await page.keyboard.press('Backspace')
    await at('.agent-presentation')
    await page.click('.agent-presentation .coach-options label:nth-of-type(2)')
    await page.type('.agent-notes textarea', '不会比较')
    await open()
    assert.equal(await page.$eval('[aria-label="PDF 页码"]', (e: HTMLInputElement) => e.value), '2')
    assert.equal(await page.$eval('[aria-label="适合页宽"]', (e: HTMLElement) => e.innerText), '125%')
    assert.ok((await divider.boundingBox()).x > bounds.x + 100)
    assert.equal(await page.$eval('.agent-notes textarea', (e: HTMLTextAreaElement) => e.value), '不会比较')
    assert.ok(Math.abs(await page.$eval('.pdf-viewport', (el: HTMLElement) => el.scrollTop) - scrolled) < 3)
    await goTo(2)
    await page.waitForFunction(() => Math.abs(document.querySelector('.pdf-paper')!.getBoundingClientRect().top -
      document.querySelector('.pdf-viewport')!.getBoundingClientRect().top - 14) < 3)
    assert.ok((await page.$$('.message-row.assistant table.xy-table')).length >= 4)
    await shot('agent-split')
    await close()
    await page.click('.agent-submit:not(:disabled)')
    await done(5)
    await at('.agent-saved')
    assert.ok(claims.at(-1)?.messages.some(row => String(row.content).includes('不会比较')))
    assert.match(latest(), /calligraphy/i)
    checkpoint = 'current page without an extra click'
    await open()
    const visibleQuestion = page.waitForRequest((req: any) => req.method() === 'POST' && new URL(req.url()).pathname.endsWith('/messages/stream'))
    needsPicture = true
    await typeQuestion('这一页在讲什么？如果看不清，我需要框出哪里？')
    assert.match(JSON.parse((await visibleQuestion).postData()).attachments[0].url, /#view=2$/)
    await done(6)
    assert.match(await page.$$eval('.message-row.assistant', (items: HTMLElement[]) => items.at(-1)?.querySelector('.pdf-source-link')?.textContent || ''), /第 2 页/)
    assert.match(latest(), /发送时可见 PDF 第 2 页/)
    assert.ok(claims.at(-1)?.tools?.some(item => item.function.name === 'read_attached_pdf' && JSON.stringify(item.function.parameters).includes('wholeDocument')))
    assert.match(latest(), /第 2 页原页识别内容/)
    assert.equal(claims.at(-1)?.messages.at(-1)?.role, 'tool')
    assert.equal(recognized.length, 1)
    assert.match(latest(), /TWIG-PAGE/)
    assert.doesNotMatch(latest(), /TWIG-CROP/)
    checkpoint = 'box and native question'
    await move('.pdf-paper', .025, .095, .61, .22)
    await at('.pdf-bubble')
    await shot('box')
    await page.click('.pdf-bubble button[aria-label="自己问"]')
    await typeQuestion('根据这个区域让我独立试一题')
    await done(7)
    needsPicture = false
    assert.match(latest(), /第 2 页框选区域/)
    assert.equal(claims.at(-1)?.messages.at(-1)?.role, 'tool')
    assert.match(latest(), /TWIG-CROP/)
    assert.doesNotMatch(latest(), /TWIG-PAGE/)
    assert.equal(recognized.length, 2)
    assert.doesNotMatch(latest(), /刚提交的练习/)
    await at('.ai-coach-submit')
    await page.click('.coach-card-answer .coach-options label:nth-of-type(2)')
    const checkBlueCard = async () => {
      const colors = await page.$eval('.ai-coach-question-card', (card: Element) => ({
        surface: getComputedStyle(card).backgroundColor,
        title: getComputedStyle(card.querySelector('strong')!).color,
        border: getComputedStyle(card).borderTopColor,
        submit: getComputedStyle(card.querySelector('.ai-coach-submit')!).backgroundColor,
      }))
      assert.deepEqual(colors, {
        surface: 'rgb(234, 243, 255)', title: 'rgb(22, 42, 67)',
        border: 'rgb(215, 227, 240)', submit: 'rgb(21, 101, 192)',
      })
    }
    await checkBlueCard()
    await shot('card-split')
    await page.setViewport({ width: 1024, height: 768 })
    await at('.coach-card-answer input:checked')
    const layout = await page.evaluate(() => {
      const right = (s: string) => document.querySelector(s)!.getBoundingClientRect().right
      return { overflow: document.documentElement.scrollWidth - window.innerWidth,
        send: right('.send-btn') <= window.innerWidth, split: right('.pdf-reader') < window.innerWidth / 1.5 }
    })
    assert.deepEqual(layout, { overflow: 0, send: true, split: true })
    await shot('card-small-desktop')
    await page.setViewport({ width: 1440, height: 900 })
    await close()
    assert.equal(await page.$eval('.coach-card-answer input:checked', (e: HTMLInputElement) => e.value), 'B')
    await checkBlueCard()
    await shot('card-chat')
    const beforeAnswer = claims.length
    await page.click('.ai-coach-submit:not(:disabled)')
    await done(8)
    assert.equal(graded, 1)
    assert.equal(claims.length, beforeAnswer)
    assert.match(await page.evaluate(() => document.body.innerText), /这次选择正确/)
    await page.reload({ waitUntil: 'domcontentloaded' })
    await at('.pdf-context')
    await done(8)
    assert.match(await page.$eval('.pdf-context', (el: HTMLElement) => el.innerText), /框选/)
    await typeQuestion('解答之后回到这道题继续讲')
    await done(9)
    assert.match(latest(), /TWIG-CROP/)
    const checkPractice = (card: typeof question) => {
      assert.match(latest(), /刚提交的练习/)
      assert.ok(latest().includes(JSON.stringify({ stem: card.stem, options: card.options, studentAnswer: 'B' })))
      assert.doesNotMatch(latest(), /批改本次作答|AI_COACH_ANSWER/)
    }
    checkPractice(question)
    assert.ok(claims.at(-1)?.messages.some(row => String(row.content).includes('这次选择正确')))
    checkpoint = 'history and removal'
    await page.reload({ waitUntil: 'domcontentloaded' })
    await at('.pdf-context')
    await at('.agent-saved')
    await done(9)
    assert.match(await page.evaluate(() => document.body.innerText), /这次选择正确/)
    assert.match(await page.$eval('.pdf-context', (el: HTMLElement) => el.innerText), /框选/)
    const chatAtBottom = () => page.waitForFunction(() => {
      const el = document.querySelector('.messages-area')!
      return el.scrollHeight - el.scrollTop - el.clientHeight < 8
    })
    await chatAtBottom()
    await open()
    await at('.pdf-selection')
    await chatAtBottom()
    assert.ok((await (await at('.pdf-divider')).boundingBox()).x > bounds.x + 100)
    assert.ok((await page.$$('.message-row.assistant table.xy-table')).length >= 4)
    await shot('restored')
    const nativeViewer = browser.waitForTarget((target: any) => target.url().startsWith('blob:' + base + '/')
      && target.url().endsWith('#page=2'), { timeout: 10_000 })
    const original = page.waitForResponse((response: any) => new URL(response.url()).pathname === '/api' + location)
    await page.click('[aria-label="在新窗口打开完整 PDF"]')
    const [full, popup] = await Promise.all([original, nativeViewer])
    assert.equal(full.status(), 200)
    assert.match(full.headers()['content-type'], /^application\/pdf/)
    await (await popup.page())?.close()
    await page.bringToFront()
    const noQuestions = claims.length
    await goTo(1)
    await at('.pdf-paper.ready[data-page="1"]')
    const visitBox = async () => assert.ok(await page.evaluate(() => {
      const link = Array.from(document.querySelectorAll<HTMLButtonElement>('.pdf-source-link')).find(el => el.innerText.includes('框选内容'))
      link?.click()
      return !!link
    }))
    await visitBox()
    await at('.pdf-paper.ready[data-page="2"] .pdf-citation-highlight')
    assert.equal(await page.$('.pdf-selection'), null)
    assert.match(await page.$eval('.pdf-context small', (node: HTMLElement) => node.innerText), /优先第 2 页/)
    await shot('citation')
    const boxStyle = (selector: string) => page.$eval(selector, (el: HTMLElement) => el.getAttribute('style'))
    const cited = await boxStyle('.pdf-citation-highlight')
    await move('.pdf-paper', .135, .315, .51, .415)
    await at('.pdf-bubble')
    const pending = await boxStyle('.pdf-selection')
    assert.notEqual(pending, cited)
    assert.equal(await page.$('.pdf-citation-highlight'), null)
    await visitBox()
    await at('.pdf-citation-highlight')
    assert.equal(await boxStyle('.pdf-citation-highlight'), cited)
    assert.equal(await boxStyle('.pdf-selection'), pending)
    assert.match(await page.$eval('.pdf-context small', (node: HTMLElement) => node.innerText), /框选内容/)
    await shot('citation-and-selection')
    await goTo(1)
    await at('.pdf-paper.ready[data-page="1"]')
    assert.equal(await page.$('.pdf-citation-highlight'), null)
    assert.equal(claims.length, noQuestions)
    await close()
    await page.click('.pdf-context .pdf-remove')
    await typeQuestion('继续普通交流')
    await done(10)
    assert.doesNotMatch(latest(), /PDF 学习材料/)
    // A new tab with no view preferences must not reattach a document from an older message.
    await page.evaluate(() => {
      for (const key of Object.keys(sessionStorage)) if (key.startsWith('coach-pdf-view:')) sessionStorage.removeItem(key)
    })
    await page.reload({ waitUntil: 'domcontentloaded' })
    await done(10)
    assert.equal(await page.$('.pdf-context'), null)
    checkpoint = 'existing platform PDF before first question'
    // Delay just the original list request. A late history load must not clear the
    // book picker that the student already opened (or focus a different input).
    const isList = (req: any) => req.method() === 'GET' && new URL(req.url()).pathname === '/api/student/chat-sessions'
    await page.setRequestInterception(true)
    const passThrough = (req: any) => { if (!isList(req)) void req.continue() }
    page.on('request', passThrough)
    const pendingList = page.waitForRequest(isList)
    await page.goto(base + '/student/ai-teacher', { waitUntil: 'domcontentloaded' })
    const list = await pendingList
    await page.click('.add-materials')
    await page.click('[aria-controls="coach-material-picker"]')
    await at('#coach-material-picker .coach-material-search')
    await list.continue()
    await at('.conversation-item .conv-select')
    page.off('request', passThrough)
    await page.setRequestInterception(false)
    assert.ok(await page.evaluate(() => document.activeElement?.matches('#coach-material-picker .coach-material-search')))
    await page.type('.coach-material-search', '八年级上册英语')
    await at('.kb-option:not(:disabled)')
    await page.click('.kb-option:not(:disabled)')
    await at('.pdf-toggle')
    assert.equal(await page.$('#coach-material-picker'), null)
    assert.ok(await page.evaluate(() => document.activeElement?.matches('.chat-input')))
    await open()
    assert.equal(await page.$('.message-row'), null)
    await page.click('[aria-controls="pdf-contents"]')
    await at('#pdf-contents button')
    assert.ok(await page.$eval('#pdf-contents', (node: HTMLElement) => node.textContent?.includes('Fresh Start')))
    await page.click('#pdf-contents button')
    await page.waitForFunction(() => document.querySelector<HTMLInputElement>('[aria-label="PDF 页码"]')?.value === '2')
    await at('.pdf-paper.ready img')
    await page.click('.pdf-reader [aria-label="上一页"]')
    await at('.pdf-paper.ready img')
    await shot('platform')
    await page.click('.pdf-actions button:nth-child(2)')
    const beforeDirect = claims.length, visualCalls = recognized.length, completed = doneStreams.length
    const readingStream = page.waitForResponse((res: any) => new URL(res.url()).pathname.endsWith('/messages/stream'))
    await typeQuestion('教我这一页，只提示这一步。')
    await done(1)
    assert.equal(claims.length, beforeDirect + 1)
    assert.ok((await readingStream).ok())
    assert.equal(doneStreams.length, completed + 1)
    const marks = doneStreams[completed].timing
    assert.ok(marks.every(([name, ms], i) => /^[A-Za-z]+$/.test(name) && ms >= (i ? marks[i - 1][1] : 0)))
    assert.deepEqual(marks.map(([name]) => name).filter(name => ['layer', 'recognize', 'model', 'first', 'text'].includes(name)),
      ['layer', 'model', 'first', 'text'])
    assert.equal(recognized.length, visualCalls)
    assert.match(latest(), /第 1 页文字节选[\s\S]*Title page of this synthetic school book/)
    assert.equal(claims.at(-1)?.messages.at(-1)?.role, 'user')
    assert.match(latest(), /教我这一页，只提示这一步。/)
    assert.match(String(claims.at(-1)?.messages[0].content), /学生只要一步提示/)
    assert.ok(claims.at(-1)?.tools?.some(item => item.function.name === 'read_attached_pdf'))
    assert.ok(claims.at(-1)?.tools?.every(item => item.function.name !== 'search_learning_material'))
    await close()
    await page.click('.pdf-context button:nth-of-type(2)')
    const beforeLookup = claims.length
    await typeQuestion(firstUnitTitle)
    await done(2)
    assert.equal(claims.length, beforeLookup + 2)
    assert.ok(claims.at(-1)?.tools?.every(item => item.function.name !== 'read_attached_pdf'))
    assert.doesNotMatch(String(claims[beforeLookup].messages[0].content), /A Fresh Start/)
    assert.equal(claims.at(-1)?.messages.at(-1)?.role, 'tool')
    assert.match(latest(), /A Fresh Start/)
    assert.match(await page.$$eval('.message-row.assistant', (els: HTMLElement[]) => els.at(-1)!.innerText), /A Fresh Start/)
    await shot('platform-followup')
    checkpoint = 'platform scope after a reload'
    await page.reload({ waitUntil: 'domcontentloaded' })
    await done(2)
    await at('.pdf-context small')
    await at('.pdf-context .pdf-toggle:not(:disabled)')
    assert.match(await page.$eval('.pdf-context', (el: HTMLElement) => el.innerText), /整份 PDF/)
    assert.equal(await page.$('.pdf-paper'), null)
    checkpoint = 'preserve the configured coach and material on an existing session'
    const admin = await db.knowledgeBase.findUniqueOrThrow({ where: { id: kbId }, select: { createdById: true } })
    const prompt = await app.get(PromptAdminService).create({ name: '原有通用教练', description: '合成历史会话', status: 1,
      coachEnabled: true, requiresKnowledgeBase: false, systemPrompt: '旧版后台文本不替换内置教学规则。' }, admin.createdById!, 'admin_super')
    const version = await db.knowledgePromptVersion.findFirstOrThrow({ where: { currentForPrompt: { id: prompt.id } } })
    const sessionId = Number(new URL(page.url()).searchParams.get('session'))
    await db.chatSession.update({ where: { id: sessionId, userId: student.id }, data: { instructionVersionId: version.id } })
    await page.reload({ waitUntil: 'domcontentloaded' })
    await done(2)
    await at('.pdf-context small')
    await at('.pdf-context .pdf-toggle:not(:disabled)')
    await open()
    await page.click('.pdf-actions button:nth-child(2)')
    needsPicture = true
    await typeQuestion('还是用这本书，想接着学这一页。')
    await done(3)
    needsPicture = false
    assert.match(latest(), /第 1 页原页识别内容/)
    assert.match(String(claims.at(-1)?.messages[0].content), /知识学习闭环/)
    assert.doesNotMatch(String(claims.at(-1)?.messages[0].content), /旧版后台文本/)
    assert.equal(keptInstruction, 1)
    await close()
    const personal = page.waitForFileChooser()
    await page.click('.add-materials')
    await at('.materials-menu .pdf-upload')
    await page.click('.pdf-upload')
    await (await personal).accept([path])
    await page.waitForFunction(() => document.querySelector('.pdf-context')?.textContent?.includes('我的练习单'))
    await typeQuestion('这次请改看我上传的这份练习。')
    await done(4)
    assert.equal(keptInstruction, 2)
    assert.doesNotMatch(String(claims.at(-1)?.messages[0].content), /本轮没有匹配片段/)
    assert.match(latest(), /calligraphy/i)
    assert.match(latest(), /PDF 学习材料/)
    assert.match(String(claims.at(-1)?.messages[0].content), /xy1-/)
    assert.ok(claims.at(-1)!.messages.some(row => String(row.content).includes('还是用这本书')))
    const persisted = await db.chatSession.findUniqueOrThrow({ where: { id: sessionId } })
    assert.equal(persisted.instructionVersionId, version.id)
    await shot('configured')
    checkpoint = 'verified vision coach sees the selected pixels, without prior images'
    const record = await db.aiModel.findUniqueOrThrow({ where: { id: model.id }, select: { agentCapability: true } })
    await db.aiModel.update({ where: { id: model.id }, data: { agentCapability: { ...(record.agentCapability as object), vision: true } } })
    const oldRecognitions = recognized.length
    const readPixels = async (prompt: RegExp, fullPage: boolean) => {
      const request = claims.at(-1)!
      assert.match(String(request.messages[0].content), /xy1-/)
      assert.ok(request.messages.slice(0, -1).every(m => typeof m.content === 'string'))
      const content = request.messages.at(-1)!.content
      assert.ok(Array.isArray(content) && content.length === 2)
      const [description, image] = content
      assert.ok(description.type === 'text' && image.type === 'image_url')
      assert.match(description.text, prompt)
      if (fullPage) assert.match(description.text, /同页文字层[\s\S]*Title page of this synthetic school book/)
      else {
        assert.match(description.text, /框内文字层[\s\S]*Title page of/)
        assert.doesNotMatch(description.text, /同页文字层|synthetic school book/)
      }
      assert.match(image.image_url.url, /^data:image\/jpeg;base64,/)
      const info = await sharp(Buffer.from(image.image_url.url.split(',')[1], 'base64')).metadata()
      assert.ok(info.width && info.height)
      return [info.width, info.height]
    }
    await open()
    await page.click('.pdf-actions button:nth-child(2)')
    await typeQuestion('这张原页上有什么？')
    await done(5)
    const whole = await readPixels(/PDF 第 1 页原页/, true)
    assert.equal(Math.max(...whole), 1800)
    await move('.pdf-paper', .025, .095, .235, .22)
    await at('.pdf-bubble')
    await page.click('.pdf-bubble button[aria-label="自己问"]')
    await close()
    const construction = '再看我圈住的图。以 P 为圆心、PQ 为半径作弧，交射线 PX 于 T。我同桌说 PT 是弧。'
    await typeQuestion(construction)
    await done(6)
    const current = claims.at(-1)!.messages
    assert.equal(current[0].role, 'system')
    assert.match(String(current[0].content), /PT 是半径/)
    assert.doesNotMatch(String(current[0].content), /我同桌说|Title page of/)
    const speaker = current.at(-1)!
    assert.equal(speaker.role, 'user')
    assert.ok(questionText(speaker.content).includes(construction))
    assert.doesNotMatch(questionText(speaker.content), /PT 是半径/)
    const cropped = await readPixels(/PDF 第 1 页框选区域/, false)
    assert.ok(cropped[0] < whole[0] && cropped[1] < whole[1])
    assert.equal(recognized.length, oldRecognitions)
    const messages = await db.chatMessage.findMany({ where: { sessionId }, select: { attachments: true, content: true, agentState: true } })
    assert.doesNotMatch(JSON.stringify(messages), /data:image\//)
    await page.click('.pdf-context button:nth-of-type(2)')
    checkpoint = 'incomplete practice card, retry, grade, reload and follow up'
    await typeQuestion('请根据这份 PDF 给我一张练习卡。')
    await done(7)
    const retryHint = async () => {
      const text = await page.evaluate(() => (Array.from(document.querySelectorAll('.message-row.assistant')).at(-1) as HTMLElement).innerText)
      assert.match(text, /练习卡[\s\S]*再出一次/)
      assert.doesNotMatch(text, /AI_COACH_QUESTION|broken-pdf-card/)
      assert.deepEqual(await page.$eval('.pdf-card-retry button', (button: Element) => {
        const style = getComputedStyle(button)
        return [style.color, style.borderTopColor]
      }), ['rgb(21, 101, 192)', 'rgb(215, 227, 240)'])
      assert.equal(await page.$('.ai-coach-submit'), null)
    }
    await retryHint()
    await shot('retry')
    await page.reload({ waitUntil: 'domcontentloaded' })
    await done(7)
    await retryHint()
    await at('.pdf-context')
    await open()
    await page.click('.pdf-actions button:nth-child(2)')
    await page.waitForSelector('.pdf-card-retry button', { hidden: true })
    await page.click('.pdf-context button:nth-of-type(2)')
    await close()
    await at('.pdf-card-retry button')
    await page.click('.pdf-card-retry button')
    await done(8)
    const retryMessages = claims.at(-1)!.messages
    assert.ok(retryMessages.some(row => String(row.content).includes('给我一张练习卡')))
    assert.doesNotMatch(JSON.stringify(retryMessages), /broken-pdf-card/)
    assert.match(latest(), /PDF 学习材料/)
    assert.equal(await db.chatMessage.count({ where: { sessionId, role: 'assistant', content: brokenCard } }), 1)
    assert.equal((await page.$$('.ai-coach-submit')).length, 1)
    const units = async () => assert.deepEqual(await page.$$eval('.ai-coach-question-card .katex-html',
      (spans: HTMLElement[]) => spans.map(el => el.textContent?.replace(/\s/g, ''))), ['2cm', '3cm', '4cm', '5cm', '6cm', '7cm'])
    await units()
    await open()
    await units()
    await shot('units')
    await close()
    await page.click('.coach-card-answer .coach-options label:nth-of-type(2)')
    await page.click('.ai-coach-submit:not(:disabled)')
    await done(9)
    assert.equal(graded, 2)
    await page.reload({ waitUntil: 'domcontentloaded' })
    await done(9)
    await at('.pdf-context')
    await at('.ai-coach-submit:disabled')
    await units()
    assert.match(await page.evaluate(() => document.body.innerText), /这次选择正确/)
    await typeQuestion('我刚才答对的题和教材有什么关系？')
    await done(10)
    assert.ok(claims.at(-1)!.messages.some(row => String(row.content).includes('这次选择正确')))
    assert.doesNotMatch(JSON.stringify(claims.at(-1)!.messages), /broken-pdf-card/)
    assert.match(latest(), /PDF 学习材料/)
    checkPractice(withUnits)
    await shot('retry-restored')
    checkpoint = 'diagnostic supplied with the wrong protocol remains ungraded'
    await typeQuestion('把我的困惑做成自评，可以点选提交，不打分。')
    await page.waitForSelector('.message-row[data-status="streaming"] .msg-text')
    const waiting = await at('.message-row[data-status="streaming"] .coach-wait')
    assert.match(await waiting.evaluate((el: HTMLElement) => el.innerText), /等教练回答/)
    assert.doesNotMatch(await page.$eval('.message-row[data-status="streaming"]', (el: HTMLElement) => el.innerText), /AI_COACH|my-needs|提交答案/)
    await shot('waiting-for-card')
    finishDiagnostic()
    await done(11)
    await at('.self-assessment-label')
    assert.equal((await page.$$('.ai-coach-submit')).length, 1)
    await page.click('.agent-presentation .coach-options label:nth-of-type(2)')
    await open()
    await at('.agent-presentation input:checked')
    await close()
    await at('.agent-presentation input:checked')
    await page.click('.agent-submit:not(:disabled)')
    await done(12)
    await at('.agent-saved')
    assert.equal(graded, 2)
    assert.match(String(claims.at(-1)?.messages[0].content), /刚提交的是学习自评/)
    assert.match(latest(), /相等的情况/)
    await page.reload({ waitUntil: 'domcontentloaded' })
    await done(12)
    await at('.agent-saved')
    await at('.agent-presentation input:checked')
    assert.equal((await page.$$('.ai-coach-submit')).length, 1)
    await shot('diagnostic')
    checkpoint = 'changing a third side uses the requested lengths'
    await typeQuestion('请演示两根木条长 4 厘米和 7 厘米，拖动第三边能围成三角形吗？')
    await done(13)
    const slider = await at('.triangle-explorer input')
    const adjust = async (value: number, expected: RegExp) => {
      await slider.evaluate((el: HTMLInputElement, n: number) => {
        el.value = String(n)
        el.dispatchEvent(new Event('input', { bubbles: true }))
      }, value)
      assert.match(await page.$eval('.triangle-explorer [role="status"]', (el: HTMLElement) => el.innerText), expected)
    }
    await adjust(20, /太短/)
    await adjust(30, /同一直线/)
    await adjust(40, /组成了三角形/)
    await open()
    await adjust(110, /同一直线/)
    await close()
    assert.equal(await slider.evaluate((el: HTMLInputElement) => el.value), '110')
    await adjust(115, /太长/)
    await shot('experiment')
    checkpoint = 'a transient missing original can retry the same box and request while keeping a new draft'
    await open()
    await move('.pdf-paper', .025, .095, .235, .22)
    await at('.pdf-bubble')
    await page.click('.pdf-bubble button[aria-label="自己问"]')
    await close()
    const lastUser = await db.chatMessage.findFirstOrThrow({ where: { sessionId, role: 'user' }, orderBy: { sequence: 'desc' } })
    const privateUrl = (lastUser.attachments as any[]).find(file => file.type === 'pdf').url
    const { filePath } = await privatePdf(student.id, pdfTarget(privateUrl).key)
    const beforeRetry = claims.length
    await rename(filePath, filePath + '.unavailable')
    try {
      await typeQuestion('再解释这个框里的标题。')
      await at('.retry-question:not(:disabled)')
      assert.equal(claims.length, beforeRetry)
      assert.match(wireFailures.shift() || '', /source_preview_unavailable/)
    } finally {
      await rename(filePath + '.unavailable', filePath)
    }
    await page.type('.chat-input', '接着想问')
    await page.click('.retry-question')
    await done(14)
    assert.equal(claims.length, beforeRetry + 1)
    assert.equal(await db.chatMessage.count({ where: { sessionId, role: 'user', content: '再解释这个框里的标题。' } }), 1)
    assert.match(JSON.stringify(claims.at(-1)?.messages.at(-1)?.content), /框选区域/)
    assert.equal(await page.$eval('.chat-input', (el: HTMLTextAreaElement) => el.value), '接着想问')
    await page.$eval('.chat-input', (el: HTMLTextAreaElement) => el.select())
    await page.keyboard.press('Backspace')
    checkpoint = 'stop a scoped answer, retry without losing the draft or duplicating a message, then reload'
    const beforeStop = claims.length
    await typeQuestion(stopPrompt)
    await page.waitForFunction(() => document.querySelector('.message-row[data-status="streaming"]')?.textContent?.includes('先看框中第一行'))
    assert.match(questionText(claims.at(-1)?.messages.at(-1)?.content), /框选区域/)
    await page.type('.chat-input', '下一步想问的内容')
    await page.click('.stop-btn')
    await page.waitForFunction(() => document.querySelector('.process-status')?.textContent?.includes('已停止'))
    await at('.retry-question:not(:disabled)')
    const stoppedRow = () => db.chatMessage.findFirstOrThrow({ where: { sessionId, role: 'assistant' },
      orderBy: { sequence: 'desc' }, select: { id: true, contentType: true } })
    const deadline = Date.now() + 5000
    let stopped = await stoppedRow()
    while (stopped.contentType === 'process_pending' && Date.now() < deadline) {
      await new Promise(resolve => setTimeout(resolve, 40))
      stopped = await stoppedRow()
    }
    assert.equal(stopped.contentType, 'process_stopped')
    assert.equal(stopSignal?.aborted, true)
    await shot('stopped')
    await page.click('.retry-question')
    await done(15)
    assert.equal(claims.length, beforeStop + 2)
    assert.equal((await stoppedRow()).id, stopped.id)
    assert.equal(await db.chatMessage.count({ where: { sessionId, role: 'user', content: stopPrompt } }), 1)
    assert.ok(claims.at(-1)!.messages.some(row => questionText(row.content).includes('框选区域') && questionText(row.content).includes(stopPrompt)))
    assert.equal(await page.$eval('.chat-input', (el: HTMLTextAreaElement) => el.value), '下一步想问的内容')
    await page.$eval('.chat-input', (el: HTMLTextAreaElement) => el.select())
    await page.keyboard.press('Backspace')
    await page.reload({ waitUntil: 'domcontentloaded' })
    await done(15)
    assert.equal(claims.length, beforeStop + 2)
    assert.equal(graded, 2)
    await page.click('.pdf-context button:nth-of-type(2)')
    checkpoint = 'open exercise ends with the question, without extra advice or another model round'
    const beforeIndependent = claims.length
    await typeQuestion(independent)
    await done(16)
    assert.equal(claims.length, beforeIndependent + 1)
    const checkExercise = async () => {
      const row = await db.chatMessage.findFirstOrThrow({ where: { sessionId, role: 'assistant' }, orderBy: { sequence: 'desc' } })
      assert.equal(row.content, exercise)
      const visible = await page.$$eval('.message-row.assistant', (items: HTMLElement[]) => items.at(-1)!.innerText)
      assert.ok(visible.includes(exercise))
      assert.doesNotMatch(visible, /提示：|4\+9=13|assign_independent_question/)
      assert.equal(await page.$('.pdf-reader'), null)
    }
    await checkExercise()
    await shot('independent')
    checkpoint = 'the newest independent exercise survives a reload and older history pagination'
    await page.reload({ waitUntil: 'domcontentloaded' })
    // The latest page contains 30 messages. Check the new exercise first,
    // then bring back the initial exchange to verify all sixteen pairs.
    await done(15)
    await checkExercise()
    await at('.load-earlier:not(:disabled)')
    await page.click('.load-earlier:not(:disabled)')
    await done(16)
    await checkExercise()
    assert.equal(claims.length, beforeIndependent + 1)
    checkpoint = 'explain missing coverage'
    const beforeGap = claims.length
    await typeQuestion('PDF 第 99 页讲了什么？')
    await page.waitForFunction(() => document.querySelector('.process-status')?.textContent?.includes('请核对 PDF 页码'))
    // The coach decides to read the file. The scoped tool rejects a nonexistent page before OCR.
    assert.equal(claims.length, beforeGap + 1)
    assert.ok(claims.at(-1)?.tools?.some(item => item.function.name === 'read_attached_pdf'))
    assert.equal(wireFailures.length, 1)
    assert.match(wireFailures[0], /source_preview_unavailable/)
    assert.match(wireFailures[0], /共 6 页/)
    await shot('missing-page')
    assert.deepEqual(faults, [])
    checkpoint = 'book follow-ups delegate only actual report requests to the report service'
    const reportSession = await db.chatSession.create({ data: {
      userId: student.id, selectedKbIds: JSON.stringify([kbId]), selectedModelId: model.id,
    } })
    const reporter = app.get(StudentService)
    const routed: string[] = []
    Object.assign(reporter, { reportTool: { route: async (id: number, learner: number, messageId: number) => {
      assert.equal(id, reportSession.id)
      assert.equal(learner, student.id)
      const original = await db.chatMessage.findFirstOrThrow({ where: { id: messageId, sessionId: id, role: 'user' } })
      routed.push(original.content)
      return { content: '请确认要整理的学科范围。' }
    } } })
    let bookCard = ''
    for (const content of ['我不是说自己没懂，刚才是别人的想法。', bookDiagnostic, independent, verdict, reportRequest]) {
      const count = claims.length
      const output: string[] = []
      for await (const event of reporter.streamMessage(reportSession.id, student.id, undefined, { content, agentUiVersion: 2 })) {
        if (event.type === 'text_delta') output.push(event.text)
        if (event.type === 'agent_ui' && content === bookDiagnostic) bookCard = event.agentUi.presentations[0]?.id
      }
      assert.equal(claims.length, count + 1, JSON.stringify({ content, output: output.join('').slice(0, 125), routed, count, actual: claims.length }))
      assert.equal(routed.length, content === reportRequest ? 1 : 0)
      if (content === independent) assert.equal(output.join(''), exercise)
      if (content === verdict) {
        assert.doesNotMatch(JSON.stringify(claims.at(-1)!.messages.filter(m => m.role === 'assistant')), /先找出较短的两根|4\+9=13/)
        const request = claims.at(-1)!
        assert.match(String(request.messages[0].content), /上轮教练.*4 \+ 9 = 13 < 14.*14 - 13 = 1 cm/)
        assert.ok(request.messages.some(row => row.role === 'assistant' && questionText(row.content).includes('4 cm、9 cm、14 cm')))
        assert.doesNotMatch(questionText(request.messages.at(-1)?.content), /14 - 13/)
        assert.match(output.join(''), /还差 1 cm/)
      }
      if (content === bookDiagnostic) {
        assert.ok(bookCard)
        const before = graded
        const feedback: string[] = []
        for await (const event of reporter.streamMessage(reportSession.id, student.id, undefined, {
          content: '', agentUiVersion: 2, agentSubmission: { version: 2, requestId: 'book-diagnostic', presentationId: bookCard,
            answers: [{ blockId: 'where', optionId: 'read', notes: '我还没听懂' }] },
        })) if (event.type === 'text_delta') feedback.push(event.text)
        assert.equal(claims.length, count + 2, feedback.join('').slice(0, 125))
        assert.match(JSON.stringify(claims.at(-1)?.messages), /刚提交的是学习自评/)
        assert.ok(feedback.join('').includes('请告诉我你的想法'))
        assert.equal(graded, before)
        assert.equal(routed.length, 0)
      }
      if (content === reportRequest) assert.equal(output.join(''), '请确认要整理的学科范围。')
    }
    assert.deepEqual(routed, [reportRequest])
    const finished = await db.chatMessage.findFirstOrThrow({ where: { sessionId: reportSession.id, role: 'assistant' }, orderBy: { sequence: 'desc' } })
    assert.equal(finished.content, '请确认要整理的学科范围。')
    assert.equal(finished.contentType, null)
    checkpoint = 'soft view, explicit page, whole book and checked conclusion from the same agent'
    let actualPage: number | undefined
    const readFrom = async (content: string, n: number) => {
      actualPage = undefined
      const answer: string[] = []
      for await (const event of reporter.streamMessage(reportSession.id, student.id, undefined, {
        content, agentUiVersion: 2, attachments: [{ ...files[0], url: files[0].url + '#view=' + n }],
      })) {
        if (event.type === 'text_delta') answer.push(event.text)
        if (event.type === 'completed') actualPage = (event.assistantMessage as { pdfReadPage?: number })?.pdfReadPage
      }
      return answer.join('')
    }
    needsPicture = true
    await readFrom('这里呢？', 3)
    needsPicture = false
    assert.equal(actualPage, 3)
    assert.match(latest(), /第 3 页原页识别内容/)
    await readFrom(otherRequest, 3)
    assert.equal(actualPage, 4)
    assert.match(latest(), /第 4 页原页识别内容/)
    assert.doesNotMatch(latest(), /第 3 页原页识别内容/)
    await readFrom(bareRequest, 3)
    assert.equal(actualPage, 4)
    assert.match(latest(), /第 4 页原页识别内容/)
    assert.doesNotMatch(latest(), /第 3 页原页识别内容/)
    await readFrom(wholeRequest, 3)
    assert.equal(actualPage, undefined)
    assert.match(latest(), /calligraphy/i)
    assert.doesNotMatch(latest(), /第 3 页原页识别内容/)
    const beforeRange = claims.length
    const completeRange = await readFrom(rangeRequest, 3)
    assert.match(completeRange, /3 < x < 13/)
    assert.doesNotMatch(completeRange, /只要小于上限/)
    assert.equal(claims.length, beforeRange + 1)
    checkpoint = 'explicit return to a different physical page and one conceptual follow-up'
    const readsBefore = recognized.length
    const objection = await readFrom(rebuttal, 3)
    assert.equal(actualPage, 4)
    assert.match(objection, /2 < 13.*2 \+ 5 = 7 < 8.*不能围成/s)
    assert.doesNotMatch(objection, /已排除的上界当作反例|取 13|x = 13/)
    const savedObjection = await db.chatMessage.findFirstOrThrow({ where: { sessionId: reportSession.id, role: 'assistant' }, orderBy: { sequence: 'desc' } })
    assert.equal(savedObjection.content, objection)
    // Re-open the actual saved exchange. Check the math renderer, link and
    // the visible result independently of the service's text deltas.
    await page.goto(base + '/student/ai-teacher?session=' + reportSession.id, { waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => Array.from(document.querySelectorAll('.message-row.assistant')).at(-1)?.textContent?.includes('还不够'))
    const rendered = await page.$$eval('.message-row.assistant', (items: HTMLElement[]) => {
      const last = items.at(-1)!
      return {
        visible: last.innerText, page: last.querySelector('.pdf-source-link')?.textContent,
        math: Array.from(last.querySelectorAll('.katex annotation')).map(node => node.textContent),
      }
    })
    assert.match(rendered.page ?? '', /第 4 页/)
    assert.ok(rendered.math.includes('2 < 13') && rendered.math.includes('2 + 5 = 7 < 8'))
    assert.match(rendered.visible, /不能围成/)
    assert.doesNotMatch(rendered.visible, /已排除的上界当作反例|x = 13/)
    await shot('counterexample')
    assert.equal(await readFrom(followUp, 3), '刚好相等时，三根木棒只能排成一条直线。它们能围出面积吗？')
    assert.equal(claims.length, beforeRange + 3)
    assert.equal(recognized.length, readsBefore)
    checkpoint = 'a page quantity is ordinary speech and looking up a source keeps the independent exercise distinct'
    const countBefore = claims.length
    assert.match(await readFrom(pageCountProblem, 3), /每天的页数/)
    assert.equal(claims.length, countBefore + 1)
    assert.equal(actualPage, undefined)
    assert.equal(await readFrom(askRangeExercise, 3), rangeExercise)
    const beforeSupplement = claims.length
    const checked = await readFrom(checkRangeExercise, 3)
    assert.equal(actualPage, 4)
    assert.equal(claims.length, beforeSupplement + 2)
    assert.match(checked, /答案正确.*5 < x < 13.*4 \+ 5 = 9.*4 \+ 9 = 13/)
    assert.doesNotMatch(checked, /3 < x < 13/)
    checkpoint = 'a verified question offers a first step and checked comparisons in the same coach'
    // Exercise the desktop sender as well as the checked source and saved
    // reply. The page in the outgoing request must survive the whole turn.
    await page.reload({ waitUntil: 'domcontentloaded' })
    await at('.pdf-context small')
    await at('.pdf-context .pdf-toggle:not(:disabled)')
    if (!await page.$('.pdf-reader')) await open()
    const fromReader = async (content: string, n: number) => {
      checkpoint = 'go to source page ' + n
      await goTo(n)
      await at('.pdf-paper.ready[data-page="' + n + '"]')
      checkpoint = 'send and read source page ' + n
      const completed = doneStreams.length
      const before = await page.$$eval('.message-row.assistant', (items: HTMLElement[]) => items.length)
      const pending = page.waitForResponse((response: any) => response.request().method() === 'POST'
        && new URL(response.url()).pathname.endsWith('/messages/stream'))
      await typeQuestion(content)
      const response = await pending
      assert.ok(response.ok())
      const sent = JSON.parse(response.request().postData())
      assert.equal(sent.content, content)
      assert.equal(sent.attachments[0].url, files[0].url + '#view=' + n)
      checkpoint = 'completed answer on source page ' + n
      await page.waitForFunction((before: number) => {
        const rows = document.querySelectorAll('.message-row.assistant')
        return rows.length === before + 1 && !rows[before].hasAttribute('data-status') && !document.querySelector('.stop-btn')
      }, {}, before)
      assert.equal(doneStreams.length, completed + 1)
      const { text: answer, pdfReadPage } = doneStreams[completed]
      assert.ok(answer)
      assert.equal(pdfReadPage, n)
      const shown = await page.$$eval('.message-row.assistant', (rows: HTMLElement[]) => rows.at(-1)!.innerText)
      for (const paragraph of answer.split('\n\n')) assert.ok(shown.includes(paragraph), JSON.stringify({ paragraph, shown }))
      assert.deepEqual(faults, [])
      assert.equal(wireFailures.length, 1, 'only the earlier deliberate missing page')
      return answer
    }
    const beforeGuidance = claims.length
    const firstStep = await fromReader(introduction, 4)
    assert.equal(claims.length, beforeGuidance + 1)
    const beforeNextPageRead = recognized.length
    readingNextExercise = true
    const related = await fromReader(connection, 5)
    readingNextExercise = false
    await shot('page-connection')
    assert.equal(recognized.length, beforeNextPageRead + 1)
    assert.equal(claims.length, beforeGuidance + 3, 'one explicit source request and one grounded reply')
    const compared = await readFrom(explainCases, 4)
    assert.equal(claims.length, beforeGuidance + 4)
    assert.deepEqual([firstStep.startsWith('两根木棒的长度不变'), related.includes('上一题'),
      compared.includes('2 + 5 = 7 < 8'), compared.includes('5 + 8 = 13'),
      compared.includes('恰好相等'), compared.includes('小于 13')], [true, true, true, true, true, false],
      JSON.stringify({ firstStep, related, compared }))
    // Verify all visible paragraphs. The open question “能不能围成” itself
    // contains “不能围成”, so a substring check would reject the question.
    assert.deepEqual(firstStep.split('\n\n'), [
      '两根木棒的长度不变，换一换第三根，分别判断能不能围成三角形。',
      '“两根木棒长 5 cm 和 8 cm，第三根选 2 cm 或 13 cm，能围成三角形吗？”',
      '你想先试哪一根？',
    ])
    assert.deepEqual(related.split('\n\n'), [
      '上一题固定了 5 cm 和 8 cm 两根木棒，要分别试两种长度的第三根。',
      '两题都要判断能不能围成三角形，关键是较短的两段接起来能不能超过最长的一段。',
      '这次三条细绳的长度都已经给定。你会先挑出哪两条短的？',
      '“三条细绳长 7 cm、11 cm、15 cm，能围成三角形吗？”',
    ])
    const saved = await db.chatMessage.findMany({ where: { sessionId: reportSession.id, role: 'assistant' }, orderBy: { sequence: 'desc' }, take: 3 })
    assert.deepEqual(saved.map(m => m.content), [compared, related, firstStep])
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => Array.from(document.querySelectorAll('.message-row.assistant')).at(-1)?.textContent?.includes('恰好相等'))
    const refreshed = await page.$$eval('.message-row.assistant', (items: HTMLElement[]) => items.slice(-3).map(el => ({
      text: el.innerText, eq: Array.from(el.querySelectorAll('.katex annotation')).map(e => e.textContent),
    })))
    assert.match(refreshed[0].text, /分别判断.*5 cm 和 8 cm/s)
    assert.match(refreshed[1].text, /上一题固定了 5 cm 和 8 cm.*分别试两种长度.*判断能不能围成三角形.*较短的两段.*超过最长.*三条细绳的长度都已经给定.*挑出哪两条短的.*7 cm、11 cm、15 cm/s)
    assert.equal(refreshed[1].text.split('5 cm 和 8 cm').length, 2, 'the old values belong only in the previous comparison')
    assert.doesNotMatch(refreshed[1].text, /第三根选|一个新情境|哪道题对照|[+=<>]/)
    assert.ok(refreshed[2].eq.includes('5 + 8 = 13') && refreshed[2].eq.includes('2 + 5 = 7 < 8'))
    assert.doesNotMatch(JSON.stringify(refreshed), /两个结果|小于 13|guide_problem|compare_triangle_sides/)
    await shot('guided')
    // The same pages are now available before the agent's first call. Neither a
    // #view hint nor a previous citation can stand in for a selected question.
    checkpoint = 'follow the visible page with a warm source'
    if (!await page.$('.pdf-reader')) await open()
    const beforeRevisit = { calls: claims.length, images: recognized.length }
    const early: string[] = []
    observeGuide = async (text, comparing) => {
      // Hold the model's last field until real HTTP, storage and the mounted
      // browser have delivered the instructor's verified prose to the student.
      await page.waitForFunction((text: string) => {
        const message = Array.from(document.querySelectorAll<HTMLElement>('.message-row.assistant')).at(-1)
        return message?.innerText.includes(text) && !!document.querySelector('.stop-btn')
      }, { timeout: 6000 }, text)
      const visible = await page.$$eval('.message-row.assistant', (rows: HTMLElement[]) => rows.at(-1)!.innerText)
      assert.doesNotMatch(visible, /detail|nextStep|guide_problem|把两个结果|想先试哪一根|7 cm、11 cm、15 cm|这次三条细绳|挑出哪两条短的/)
      early.push(text)
      await shot(comparing ? 'stream-related' : 'stream-first')
    }
    assert.equal(await fromReader(introduction, 4), firstStep)
    assert.equal(await fromReader(connection, 5), related)
    observeGuide = undefined
    assert.equal(early.length, 2)
    assert.equal(claims.length, beforeRevisit.calls + 2)
    assert.equal(recognized.length, beforeRevisit.images)
    const sent = doneStreams.length
    const jumps: { page: number; elapsedMs: number; loaded: number[] }[] = []
    const jump = async (position: number, n: number) => {
      checkpoint = 'follow answer citation to its own page ' + n
      const rows = await page.$$('.message-row.assistant')
      const row = rows.at(position)!
      const links = await row.$$('.pdf-source-link')
      assert.equal(links.length, 1)
      assert.ok((await links[0].evaluate((el: HTMLElement) => el.innerText)).includes('第 ' + n + ' 页'))
      const loaded: number[] = []
      const observePage = (request: any) => {
        const hit = /\/coach-pdfs\/[^/]+\/pages\/(\d+)$/.exec(new URL(request.url()).pathname)
        if (hit) loaded.push(Number(hit[1]))
      }
      page.on('request', observePage)
      await links[0].evaluate((el: HTMLElement) => el.addEventListener('click', () => performance.mark('source-click'), { once: true }))
      await links[0].click()
      await page.waitForFunction((n: number) => {
        const page = document.querySelector<HTMLImageElement>('.pdf-paper.ready[data-page="' + n + '"] img')
        const view = document.querySelector('.pdf-viewport')?.getBoundingClientRect()
        if (!page?.naturalWidth || !view) return false
        const rect = page.getBoundingClientRect()
        return document.querySelector<HTMLInputElement>('[aria-label="PDF 页码"]')?.value === String(n)
          && rect.top < view.bottom && rect.bottom > view.top
      }, {}, n)
      const elapsedMs = await page.evaluate(() => performance.measure('source-ready', 'source-click').duration)
      page.off('request', observePage)
      jumps.push({ page: n, elapsedMs, loaded })
      assert.equal(doneStreams.length, sent)
      assert.equal(claims.length, beforeRevisit.calls + 2)
    }
    await shot('direct')
    await close()
    await shot('direct-closed')
    await jump(-1, 5)
    await shot('direct-open')
    await jump(-2, 4)
    assert.ok(jumps.every(jump => !jump.loaded.includes(jump.page)), 'same-edition navigation reuses the recently read pages')
    await shot('direct-first')
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => Array.from(document.querySelectorAll('.message-row.assistant')).at(-1)?.textContent?.includes('挑出哪两条短的'))
    await jump(-1, 5)
    assert.deepEqual(jumps.at(-1)!.loaded.filter(n => n === 5), [5], 'a new reader must authorize the page again')
    await shot('direct-restored')
    const direct = { pages: [5, 4, 5], calls: claims.length - beforeRevisit.calls, images: recognized.length - beforeRevisit.images }

    // A visible-page hint without a page number in the question does not by
    // itself authorize a citation. Stop after the checked explanation arrives.
    assert.equal(await fromReader(introduction, 4), firstStep)
    checkpoint = 'stop and retry a checked cross-page guide before the final field'
    await goTo(5)
    await at('.pdf-paper.ready[data-page="5"]')
    const beforeInterruption = claims.length, completedBeforeStop = doneStreams.length
    const lastGuide = () => db.chatMessage.findFirstOrThrow({ where: { sessionId: reportSession.id, role: 'assistant' },
      orderBy: { sequence: 'desc' }, select: { id: true, contentType: true, content: true, agentState: true } })
    interruptGuide = true
    await typeQuestion(connection)
    await page.waitForFunction(() => document.querySelector('.message-row[data-status="streaming"]')?.textContent?.includes('较短的两段'))
    await page.click('.stop-btn')
    await at('.retry-question:not(:disabled)')
    const until = Date.now() + 5000
    let interrupted = await lastGuide()
    while (interrupted.contentType === 'process_pending' && Date.now() < until) {
      await new Promise(resolve => setTimeout(resolve, 40))
      interrupted = await lastGuide()
    }
    assert.equal(interrupted.contentType, 'process_stopped')
    assert.ok(interrupted.content.includes('较短的两段'))
    assert.doesNotMatch(interrupted.content, /这次三条细绳|挑出哪两条短的|detail/)
    assert.equal((interrupted.agentState as any).pdfReadPage, undefined)
    assert.equal((interrupted.agentState as any).pendingReading?.source, '例9')
    assert.equal(doneStreams.length, completedBeforeStop)
    interruptGuide = false
    retryGuide = true
    await page.click('.retry-question')
    await page.waitForFunction(() => !document.querySelector('.stop-btn') && !document.querySelector('.retry-question'))
    assert.equal(claims.length, beforeInterruption + 2)
    assert.equal(doneStreams.length, completedBeforeStop + 1)
    const resumedGuide = doneStreams.at(-1)!
    assert.equal(resumedGuide.pdfReadPage, 5, 'retry must finish the checked guide and bind its own visible page')
    assert.equal(resumedGuide.text, related)
    const finalGuide = await lastGuide()
    assert.equal(finalGuide.id, interrupted.id)
    assert.equal(finalGuide.content, related)
    assert.equal(finalGuide.contentType, null)
    assert.equal((finalGuide.agentState as any).pdfReadPage, 5)
    assert.equal((finalGuide.agentState as any).pendingReading, undefined)
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => Array.from(document.querySelectorAll('.message-row.assistant')).at(-1)?.querySelector('.pdf-source-link'))
    const lastText = await page.$$eval('.message-row.assistant', (rows: HTMLElement[]) => rows.at(-1)!.innerText)
    assert.equal(lastText.split('较短的两段').length, 2)
    assert.match(lastText, /第\s*5\s*页/)
    assert.equal(claims.length, beforeInterruption + 2)
    for (const request of claims) {
      const system = String(request.messages[0].content)
      assert.match(system, /学生想了解题意时，只说清已知条件/)
      assert.match(system, /带练时一次只走一步/)
      assert.match(system, /独立练习换一组没出现过的条件/)
      assert.match(system, /不附方法提示/)
    }
    checkpoint = 'authorized original quote, private cache and restricted-network reload'
    // The guide fixture translates the synthetic English source. Translations
    // are not geometry. Exercise a literal historical quote on the same book.
    const noFurtherTurns = doneStreams.length
    const literal = 'Can three strings of lengths 7 cm, 11 cm and 15 cm form a triangle?'
    const archive = await db.chatSession.create({ data: {
      userId: student.id, selectedKbIds: JSON.stringify([kbId]), selectedModelId: model.id, title: '读题与原页核对',
      messages: { create: [
        { sequence: 1, role: 'user', content: '翻到这里了，和上一题有什么联系？', attachments: [{ ...files[0], url: files[0].url + '#view=5' }] },
        { sequence: 2, role: 'assistant', content: '两题都要看两条较短的边加起来能否超过最长边。这次三条边都给出来了。\n\n“' + literal + '”\n\n你先指出最长的一条，好吗？',
          agentState: { version: 1, runId: 'old-guide', status: 'completed', ui: { version: 2, presentations: [] }, receipts: [], pdfReadPage: 5 } },
      ] },
    } })
    const pagePath = '/api' + files[0].url + '/pages/5'
    const display = { ...headers, accept: 'image/jpeg, image/webp, image/png' }
    const opened = await fetch(base + pagePath, { headers: display })
    assert.equal(opened.status, 200)
    assert.match(opened.headers.get('cache-control') || '', /private, no-cache, must-revalidate/)
    const tag = opened.headers.get('etag')!
    assert.ok(tag)
    await opened.arrayBuffer()
    const conditional = { ...display, 'if-none-match': tag, 'cache-control': 'max-age=0' }
    assert.equal((await fetch(base + pagePath, { headers: conditional })).status, 304)
    const otherPreview = await fetch(base + pagePath, { headers: { ...conditional, ...auth(other) } })
    assert.equal(otherPreview.status, 200)
    assert.notEqual(otherPreview.headers.get('etag'), tag)
    await otherPreview.arrayBuffer()
    assert.equal((await fetch(base + pagePath, { headers: { 'if-none-match': tag } })).status, 401)
    const network = await page.createCDPSession()
    await network.send('Network.enable')
    const previews = new Set<string>(), rechecked: number[] = []
    network.on('Network.requestWillBeSent', (event: any) => {
      if (new URL(event.request.url).pathname === pagePath) previews.add(event.requestId)
    })
    network.on('Network.responseReceivedExtraInfo', (event: any) => {
      if (previews.has(event.requestId)) rechecked.push(event.statusCode)
    })
    await page.goto(base + '/student/ai-teacher?session=' + archive.id, { waitUntil: 'domcontentloaded' })
    await at('.pdf-source-link')
    await page.click('.pdf-source-link')
    await at('.pdf-paper.ready[data-page="5"] .pdf-citation-highlight')
    assert.equal(await page.$('.pdf-selection'), null)
    await shot('quote')
    await close()
    const targetReads = rechecked.length
    await network.send('Network.emulateNetworkConditions', { offline: false, latency: 120, downloadThroughput: 384 * 1024, uploadThroughput: 128 * 1024 })
    const restored = page.waitForResponse((r: any) => new URL(r.url()).pathname === pagePath, { timeout: 25000 })
    await page.reload({ waitUntil: 'domcontentloaded' })
    await restored
    await at('.message-row.assistant .pdf-source-link')
    await page.click('.pdf-source-link')
    await at('.pdf-paper.ready[data-page="5"] .pdf-citation-highlight')
    await shot('quote-reloaded')
    assert.deepEqual(rechecked.slice(targetReads), [304])
    assert.equal(await page.$('.pdf-selection'), null)
    assert.equal(doneStreams.length, noFurtherTurns)
    await network.detach()

    const proof = { firstStep, related, compared, rechecked, streamed: early.length, jumps, direct, retriedGuide: resumedGuide.pdfReadPage, browser: await browser.version(), model: 'synthetic-agent', matchedUpload: true, delayMs, refusedCorruptCopy: true, independentStemOnly: true, checkedRebuttal: objection, restoredMath: rendered.math, changedBytesUploaded: true, agentTurns: claims.length, graded, keptInstruction, recognized, whole, cropped,
      faults, expectedMissingPage: true, unexpectedFailures: wireFailures.length - 1, scopes: claims.map(r => ({ withPdf: JSON.stringify(r.messages.at(-1)?.content).includes('PDF 学习材料'),
        tools: r.tools?.map(tool => tool.function.name), messages: r.messages.length })) }
    await writeFile(join(output, 'pdf-result.json'), JSON.stringify(proof, null, 2))
  } catch (error: any) {
    await shotOnFailure(page, output)
    throw new Error(checkpoint + ': ' + error.message + ', ' + JSON.stringify({ faults, wireFailures, calls: claims.length,
      visible: await page.evaluate(() => document.body.innerText.slice(-650)) }))
  } finally {
    release()
    finishDiagnostic()
    for (const [key, value] of previousFlags) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
    await context.close()
    await app.close()
  }
}

async function shotOnFailure(page: any, output: string) {
  await page.screenshot({ path: join(output, 'pdf-failure.png') }).catch(() => {})
}

export async function uploadPlatformPdf(input: {
  browser: any; base: string; access: string; root: string; output: string; bytes: Buffer; id: number; toc: object[]
}) {
  const { browser, base, access, root, output, bytes, id, toc } = input
  const context = await browser.createBrowserContext()
  const page = await context.newPage()
  try {
    await page.setViewport({ width: 1440, height: 900 })
    page.setDefaultTimeout(15_000)
    await page.evaluateOnNewDocument((origin: string, auth: string) => {
      if (location.origin === origin) { localStorage.setItem('xy-token', auth); localStorage.setItem('xy-role', 'admin_super') }
    }, base, access)
    await page.goto(base + '/teacher/knowledge-base', { waitUntil: 'domcontentloaded' })
    const row = await page.waitForFunction(() => Array.from(document.querySelectorAll('.el-table__body tr'))
      .find(item => item.textContent?.includes('八年级上册英语（合成）'))?.querySelector('button'))
    await page.waitForFunction((button: HTMLButtonElement) => {
      const r = button.getBoundingClientRect()
      return button.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
    }, {}, row)
    const detail = page.waitForResponse((r: any) => new URL(r.url()).pathname === '/api/knowledge-admin/' + id)
    await row.asElement()!.click()
    assert.equal((await detail).status(), 200)
    const form = '.textbook-pdf-upload'
    const source = await page.waitForSelector(form + ' input[accept*="pdf"]', { visible: true })
    const path = join(root, 'synthetic-' + id + '.pdf')
    const directory = join(root, 'contents.json')
    await writeFile(path, bytes)
    await writeFile(directory, JSON.stringify(toc))
    await source.uploadFile(path)
    await page.click(form + ' summary')
    await (await page.$(form + ' input[accept*="json"]')).uploadFile(directory)
    const upload = page.waitForResponse((response: any) => new URL(response.url()).pathname === '/api/knowledge-admin/' + id + '/documents/textbook-pdf'
      && response.request().method() === 'POST')
    await page.click(form + ' button:not(:disabled)')
    const response = await upload
    assert.equal(response.status(), 202)
    const job = await response.json()
    await page.waitForFunction((s: string) => document.querySelector(s + ' p')?.textContent?.includes('已发布'), {}, form)
    await page.screenshot({ path: join(output, 'admin-published.png') })
    return { status: response.status(), json: async () => job }
  } catch (e) {
    await page.screenshot({ path: join(output, 'admin-failure.png') })
    throw e
  } finally { await context.close() }
}
