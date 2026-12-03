import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { StudentV2Service } from '../src/student-v2/student-v2.service'
import { encrypt } from '../src/common/crypto.util'
import { PrismaContentSupplyAdapter } from '../src/learning-core/content/adapters/prisma-content-supply'

process.env.ENCRYPTION_KEY ||= 'student-v2-model-selection-test-key'

function createContentSupply(
  prisma: any,
  retrieval: any,
  citations: any,
  isReady: (contentIds: number[]) => Promise<boolean> = async () => true,
) {
  return new PrismaContentSupplyAdapter({
    store: {
      knowledgeBase: {
        findUnique: async ({ where }: any) => ({
          id: where.id,
          isActive: 1,
          parseStatus: 2,
          embeddingStatus: 2,
        }),
      },
      knowledgeDocument: prisma.knowledgeDocument,
    },
    canRead: async () => true,
    isReady,
    retrieval,
    citations,
  })
}

test('student V2 lists every active model but only marks verified models selectable', async () => {
  const prisma: any = {
    aiModel: {
      findMany: async ({ where, orderBy, select }: any) => {
        assert.deepEqual(where, { isActive: 1 })
        assert.deepEqual(orderBy, [
          { isDefault: 'desc' },
          { sortOrder: 'asc' },
          { id: 'asc' },
        ])
        assert.deepEqual(select, {
          id: true,
          name: true,
          displayName: true,
          usageTag: true,
          isDefault: true,
          fallbackModelId: true,
          provider: true,
          encryptedApiKey: true,
          allowStudentSelect: true,
          connectionStatus: true,
        })
        return [{
          id: 10,
          name: 'deepseek',
          displayName: '解题大师',
          usageTag: '理科竞赛教练',
          isDefault: 0,
          fallbackModelId: null,
          provider: 'deepseek',
          encryptedApiKey: encrypt('sk-test-configured-deepseek'),
          allowStudentSelect: 1,
          connectionStatus: 1,
        }, {
          id: 2,
          name: 'OpenAI',
          displayName: '无效配置',
          usageTag: null,
          isDefault: 0,
          fallbackModelId: null,
          provider: 'openai',
          encryptedApiKey: encrypt('placeholder-do-not-use-in-production'),
          allowStudentSelect: 0,
          connectionStatus: 2,
        }]
      },
    },
  }
  const service = new StudentV2Service(prisma, {} as any, {} as any, {} as any, {} as any)

  const result = await service.getAvailableModels()

  assert.deepEqual(result, [{
    id: 10,
    displayName: '解题大师',
    usageTag: '理科竞赛教练',
    label: '解题大师 - 理科竞赛教练',
    isDefault: false,
    available: true,
    statusLabel: '可用',
  }, {
    id: 2,
    displayName: '无效配置',
    usageTag: null,
    label: '无效配置',
    isDefault: false,
    available: false,
    statusLabel: '未配置 API Key',
  }])
  assert.equal('encryptedApiKey' in result[0], false)
  assert.equal('provider' in result[0], false)
})

test('student V2 greets the user without searching the selected textbook', async () => {
  let messageId = 0
  let knowledgeQueryCount = 0
  const prisma: any = {
    $transaction: async (work: any) => work(prisma),
    chatSessionV2: {
      findUnique: async () => ({ id: 1, userId: 8, knowledgeBaseId: 1 }),
      update: async () => ({}),
    },
    chatMessageV2: {
      findFirst: async () => null,
      create: async ({ data }: any) => ({
        id: ++messageId,
        ...data,
        createdAt: new Date('2026-07-17T00:00:00.000Z'),
      }),
    },
    userRole: {
      findMany: async () => [{ roleId: 1, role: { name: 'admin_super' } }],
    },
    knowledgeBase: {
      findUnique: async () => ({ id: 1, name: '数学·七年级下册', isActive: 1, totalChunks: 95 }),
      findMany: async () => [{ id: 1 }],
    },
    knowledgeDocument: {
      findMany: async () => [{ id: 9, fileName: '数学七年级下册.pdf' }],
    },
    knowledgeChunk: {
      findMany: async () => {
        knowledgeQueryCount++
        return []
      },
    },
  }
  const service = new StudentV2Service(prisma, {} as any, {} as any, {} as any, {} as any)

  const result = await service.sendMessage(1, 8, { content: '你好' })

  assert.equal(result.queryDetail, null)
  assert.equal(knowledgeQueryCount, 0)
  assert.match(result.assistantMessage.content, /你好/)
  assert.doesNotMatch(result.assistantMessage.content, /未匹配|未命中/)
})

test('目录结构问题在语义索引未就绪时仍读取章节树', async () => {
  let messageId = 0
  let readinessChecks = 0
  let retrievalCalls = 0
  let llmCalls = 0
  const prisma: any = {
    $transaction: async (work: any) => work(prisma),
    chatSessionV2: {
      findUnique: async () => ({ id: 46, userId: 8, knowledgeBaseId: 46, subject: '地理' }),
      update: async () => ({}),
    },
    chatMessageV2: {
      findFirst: async () => null,
      findMany: async () => [],
      create: async ({ data }: any) => ({
        id: ++messageId,
        ...data,
        createdAt: new Date('2026-07-20T00:00:00.000Z'),
      }),
    },
    userRole: {
      findMany: async () => [{ roleId: 1, role: { name: 'admin_super' } }],
    },
    knowledgeBase: {
      findMany: async () => [{ id: 46 }],
    },
    knowledgeDocument: {
      findMany: async () => [{ id: 382 }],
    },
    aiModel: {
      findMany: async () => [{
        id: 6,
        displayName: 'Kimi',
        name: 'Kimi',
        usageTag: null,
        isDefault: 1,
        fallbackModelId: null,
        provider: 'moonshot',
        encryptedApiKey: encrypt('sk-fixture-non-production'),
      }],
    },
  }
  const retrieval: any = {
    isDeterministicOutlineRequest: () => true,
    retrieve: async () => {
      retrievalCalls++
      return [{
        chunkId: 0,
        documentId: 382,
        fileName: '【教材】七年级下册地理.pdf',
        content: '第七章 南方地区\n  第一节 自然特征与农业',
        score: 999999,
        knowledgeBaseId: 46,
      }]
    },
  }
  const llm: any = {
    answerWithModel: async () => {
      llmCalls++
      return { content: '不应调用模型' }
    },
  }
  const citations: any = {
    resolve: async () => [{
      citationLabel: 'S1',
      documentId: 382,
      documentName: '【教材】七年级下册地理.pdf',
    }],
    selectForAnswer: () => [],
  }
  const embedder: any = {
    areKnowledgeBasesReady: async () => {
      readinessChecks++
      return false
    },
  }
  const service = new StudentV2Service(
    prisma,
    retrieval,
    llm,
    citations,
    embedder,
    undefined,
    createContentSupply(prisma, retrieval, citations, ids => embedder.areKnowledgeBasesReady(ids)),
  )

  const result = await service.sendMessage(46, 8, {
    content: '这本书一共有多少章？请完整列出每章和所有小节。',
  })

  assert.equal(readinessChecks, 0)
  assert.equal(retrievalCalls, 1)
  assert.equal(llmCalls, 0)
  assert.match(result.assistantMessage.content, /第七章/)
  assert.match(result.assistantMessage.content, /\[S1\]/)
  assert.equal(result.assistantMessage.sources.length, 1)
  assert.equal(result.queryDetail.retrievalMode, 'outline')
  assert.doesNotMatch(result.assistantMessage.content, /语义索引尚未就绪/)
})

test('学生对话中的单页章节定位明确返回闭区间页码范围', async () => {
  let messageId = 0
  const prisma: any = {
    $transaction: async (work: any) => work(prisma),
    chatSessionV2: {
      findUnique: async () => ({ id: 47, userId: 8, knowledgeBaseId: 47, subject: '地理' }),
      update: async () => ({}),
    },
    chatMessageV2: {
      findFirst: async () => null,
      findMany: async () => [],
      create: async ({ data }: any) => ({
        id: ++messageId,
        ...data,
        createdAt: new Date('2026-07-20T00:00:00.000Z'),
      }),
    },
    userRole: { findMany: async () => [{ roleId: 1, role: { name: 'admin_super' } }] },
    knowledgeBase: { findMany: async () => [{ id: 47 }] },
    knowledgeDocument: { findMany: async () => [{ id: 457 }] },
  }
  const retrieval: any = {
    isDeterministicOutlineRequest: () => false,
    isDeterministicSectionLocationRequest: () => true,
    isDeterministicSectionLocationResult: () => true,
    isMissingChapterResult: () => false,
    retrieve: async () => [{
      chunkId: 701,
      documentId: 457,
      fileName: '【教材】七年级上册地理.pdf',
      content: '第一节 疆域',
      score: 999997,
      knowledgeBaseId: 47,
      chapterPath: '第一章 从世界看中国',
      sectionPath: '第一章 从世界看中国 / 第一节 疆域',
      sectionCode: '1-1',
      pageStart: 7,
      pageEnd: 7,
      retrievalKind: 'section_location',
    }],
  }
  const citations: any = {
    resolve: async () => [{
      citationLabel: 'S1',
      knowledgeBaseId: 47,
      knowledgeBaseName: '七年级地理',
      documentId: 457,
      chunkId: 701,
      documentName: '【教材】七年级上册地理.pdf',
      fileType: 'pdf',
      fileHash: 'a'.repeat(64),
      chapter: '第一章 从世界看中国',
      section: '第一章 从世界看中国 / 第一节 疆域',
      sectionCode: '1-1',
      pageStart: 7,
      pageEnd: 7,
      snippet: '第一节 疆域',
    }],
  }
  const service = new StudentV2Service(
    prisma,
    retrieval,
    {} as any,
    citations,
    {} as any,
    undefined,
    createContentSupply(prisma, retrieval, citations),
  )

  const result = await service.sendMessage(47, 8, {
    content: '“第一节 疆域”属于哪个章节？请回答章节编号和 PDF 物理页范围。',
  })

  assert.match(result.assistantMessage.content, /PDF 物理页范围\*\*：第 7–7 页（单页）/)
  assert.equal(result.queryDetail.retrievalMode, 'section_location')
})

test('指定大章的结构问题只直出该章完整目录块', () => {
  const service = new StudentV2Service({} as any, {} as any, {} as any, {} as any, {} as any)
  const content = [
    '【教材目录】',
    '第七章 北方地区',
    '[第七章统计] 编号课/正式小节 4 个；全部目录项 5 个。',
    '  第一节 自然特征与农业',
    '第八章 南方地区',
    '[第八章统计] 编号课/正式小节 4 个；全部目录项 5 个。',
    '  第一节 自然特征与农业',
    '  第二节 “鱼米之乡”——长江三角洲地区',
    '  第三节 特别行政区——香港和澳门',
    '  第四节 祖国的神圣领土——台湾省',
    '  【学习与探究】 “黄金水道”的绿色发展',
    '第九章 西北地区',
    '[第九章统计] 编号课/正式小节 2 个；全部目录项 3 个。',
  ].join('\n')

  const answer = (service as any).buildDeterministicOutlineAnswer(
    '第八章一共有多少个小节和专题？请按教材顺序完整列出。',
    [{ content }],
    [{ citationLabel: 'S1' }],
  )

  assert.match(answer, /第八章 南方地区/)
  assert.match(answer, /编号课\/正式小节 4 个；全部目录项 5 个/)
  assert.match(answer, /“黄金水道”的绿色发展/)
  assert.match(answer, /\[S1\]/)
  assert.doesNotMatch(answer, /第七章|第九章/)
})

test('指定英文 Unit 的结构问题只直出该 Unit', () => {
  const service = new StudentV2Service({} as any, {} as any, {} as any, {} as any, {} as any)
  const content = [
    '【教材目录】',
    'UNIT 6 Home Sweet Home',
    '[UNIT 6统计] 编号课/正式小节 3 个；全部目录项 3 个。',
    '  A Section A',
    '  B Section B',
    '  OTY Over to You',
    'UNIT 7 Avoid Danger, Keep Safe',
    '[UNIT 7统计] 编号课/正式小节 3 个；全部目录项 3 个。',
    '  A Section A',
    '  B Section B',
    '  OTY Over to You',
  ].join('\n')

  const answer = (service as any).buildDeterministicOutlineAnswer(
    'Unit 7 有几个 Section？请按教材顺序完整列出。',
    [{ content }],
    [{ citationLabel: 'S1' }],
  )

  assert.match(answer, /UNIT 7 Avoid Danger, Keep Safe/)
  assert.match(answer, /A Section A[\s\S]*B Section B[\s\S]*OTY Over to You/)
  assert.match(answer, /\[S1\]/)
  assert.doesNotMatch(answer, /UNIT 6/)
})

test('student V2 rejects a selected model that is not currently student-usable', async () => {
  let messageQueryCount = 0
  const prisma: any = {
    chatSessionV2: {
      findUnique: async () => ({ id: 1, userId: 8, knowledgeBaseId: 1 }),
    },
    aiModel: {
      findMany: async ({ where }: any) => {
        assert.deepEqual(where, {
          id: 6,
          isActive: 1,
          connectionStatus: 1,
          allowStudentSelect: 1,
        })
        return [{
          id: 6,
          name: 'Kimi',
          displayName: 'Kimi',
          usageTag: '备用模型',
          isDefault: 0,
          fallbackModelId: null,
          provider: 'moonshot',
          encryptedApiKey: encrypt('placeholder-do-not-use-in-production'),
        }]
      },
    },
    chatMessageV2: {
      findFirst: async () => { messageQueryCount++; return null },
    },
  }
  const service = new StudentV2Service(prisma, {} as any, {} as any, {} as any, {} as any)

  await assert.rejects(
    () => service.sendMessage(1, 8, { content: '请解答', modelId: 6 }),
    /当前不可用/,
  )
  assert.equal(messageQueryCount, 0)
})

test('完整的指代式教材问题不携带无关历史，简短追问仍保留上下文', () => {
  const service = new StudentV2Service({} as any, {} as any, {} as any, {} as any, {} as any)

  assert.equal((service as any).needsConversationHistory('这个教材的一元一次不等式定义是什么？'), false)
  assert.equal((service as any).needsConversationHistory('这个为什么？'), true)
  assert.equal((service as any).needsConversationHistory('其中“第三章 烃的衍生物”一共有哪些小节？'), true)
  assert.equal((service as any).needsConversationHistory('继续'), true)
  assert.equal((service as any).needsConversationHistory('它属于第几章第几小节？'), true)
  assert.equal((service as any).needsConversationHistory('它表达了什么？请只根据教材回答，并告诉我出处。'), true)
  assert.equal((service as any).needsConversationHistory('输出完整的'), true)
  assert.equal((service as any).needsConversationHistory('一共有多少节课'), true)
  assert.equal((service as any).needsConversationHistory('请告诉我原文在哪一页'), true)
  assert.equal(
    (service as any).buildContextualRetrievalQuestion(
      '它属于第几章第几小节？',
      [
        { role: 'user', content: '用关系式表示变量之间的关系讲了什么？' },
        { role: 'assistant', content: '这一节讲如何用关系式刻画两个变量。' },
      ],
    ),
    '用关系式表示变量之间的关系讲了什么？\n追问：它属于第几章第几小节？',
  )
  assert.equal(
    (service as any).buildContextualRetrievalQuestion(
      '它表达了什么？请只根据教材回答，并告诉我出处。',
      [
        { role: 'user', content: '《梅岭三章》属于第几单元、第几个小节？请给出章节编号和 PDF 物理页。' },
        { role: 'assistant', content: '《梅岭三章》位于第一单元，章节编号为 1-2。' },
      ],
    ),
    '《梅岭三章》属于第几单元、第几个小节？请给出章节编号和 PDF 物理页。\n追问：它表达了什么？请只根据教材回答，并告诉我出处。',
  )
  assert.equal(
    (service as any).buildContextualRetrievalQuestion(
      '一共有多少节课',
      [
        { role: 'user', content: '九年级下册有哪些章节目录' },
        { role: 'assistant', content: '下册共有六个单元。' },
        { role: 'user', content: '输出完整的' },
        { role: 'assistant', content: '已输出完整目录。' },
      ],
    ),
    '九年级下册有哪些章节目录\n追问：一共有多少节课',
  )
  assert.equal(
    (service as any).buildContextualRetrievalQuestion(
      '请告诉我原文在哪一页',
      [
        { role: 'user', content: '用关系式表示变量之间的关系讲了什么？' },
        { role: 'assistant', content: '这一节讲如何用关系式表示变量关系。' },
        { role: 'user', content: '它属于第几章第几小节？' },
        { role: 'assistant', content: '属于第九章第 2 小节。' },
      ],
    ),
    '用关系式表示变量之间的关系讲了什么？\n追问：请告诉我原文在哪一页',
  )
  assert.equal(
    (service as any).buildContextualRetrievalQuestion(
      '请告诉我原文在哪一页',
      [
        { role: 'user', content: '梅岭三章属于哪个章节？' },
        { role: 'assistant', content: '《梅岭三章》位于第一单元第 2 课。' },
      ],
    ),
    '梅岭三章属于哪个章节？\n追问：请告诉我原文在哪一页',
  )
  assert.match((service as any).getGreetingReply('我准备好了'), /开始|教材|问题/)
})

test('教材目录追问只向 ContentSupply 传递上一条来源的单一稳定文档引用', () => {
  const service = new StudentV2Service({} as any, {} as any, {} as any, {} as any, {} as any)

  assert.deepEqual(
    (service as any).resolveConversationDocumentRefs([
      { role: 'assistant', sources: [{ documentId: 396 }, { documentId: 396 }] },
    ]),
    ['document:396'],
  )
  assert.deepEqual(
    (service as any).resolveConversationDocumentRefs([
      { role: 'assistant', sources: [{ documentId: 394 }, { documentId: 396 }] },
    ]),
    [],
  )
  assert.deepEqual(
    (service as any).resolveConversationDocumentRefs([
      { role: 'assistant', sources: [{ documentId: 999 }] },
    ]),
    ['document:999'],
  )
})

test('指代式追问必须锁定上一条来源章节，不能混入同教材其他小节', () => {
  const service = new StudentV2Service({} as any, {} as any, {} as any, {} as any, {} as any)
  const historyMessages = [{
    role: 'assistant',
    sources: [{ documentId: 400, sectionCode: '3-1' }],
  }]
  const chunks = [
    { documentId: 400, sectionCode: '3-1', content: '目标小节正文' },
    { documentId: 400, sectionCode: '3', content: '目标小节的父章节目录' },
    { documentId: 400, sectionCode: '3-3', content: '同教材其他小节正文' },
  ]

  assert.deepEqual(
    (service as any).filterChunksToConversationScope(chunks, historyMessages)
      .map((chunk: any) => chunk.sectionCode),
    ['3-1', '3'],
  )
})

test('问题明确写出课文标题时必须锁定对应小节，不能混入语文园地', () => {
  const service = new StudentV2Service({} as any, {} as any, {} as any, {} as any, {} as any)
  const chunks = [
    {
      documentId: 446,
      sectionCode: '1-1',
      sectionPath: '第一单元 / 1 白鹭',
      content: '白鹭是一首精巧的诗。',
    },
    {
      documentId: 446,
      sectionCode: '1-7',
      sectionPath: '第一单元 / 语文园地',
      content: '语文园地中的对比写法。',
    },
  ]

  assert.deepEqual(
    (service as any).filterChunksToExplicitQuestionScope(
      chunks,
      '教材开头的“第一单元 / 1 白鹭”中，原文怎样说明白鹭的美？',
    ).map((chunk: any) => chunk.sectionCode),
    ['1-1'],
  )
})

test('历史对话回归：《梅岭三章》连续两轮必须锁定 1-2 且追问来源精确打开 PDF 第 13 页', async () => {
  const fixture = JSON.parse(readFileSync(
    join(__dirname, 'fixtures/textbook-historical-regressions.json'),
    'utf8',
  ))
  const historicalCase = fixture.cases.find((item: any) => item.id === 'grade9_chinese_toc_followups')
  const locationQuestion = historicalCase.questions[3]
  const followupQuestion = historicalCase.questions[4]
  const locationStructure = historicalCase.assertions.structure.find((item: any) => item.turn === 4)
  const followupStructure = historicalCase.assertions.structure.find((item: any) => item.turn === 5)
  const locationSourceExpectation = historicalCase.assertions.sources.find((item: any) => item.turn === 4)
  const followupSourceExpectation = historicalCase.assertions.sources.find((item: any) => item.turn === 5)

  assert.ok(locationStructure, '回归集必须为第 4 轮单独声明结构断言')
  assert.ok(followupStructure, '回归集必须为第 5 轮单独声明结构断言')
  assert.ok(locationSourceExpectation, '回归集必须为第 4 轮单独声明来源断言')
  assert.ok(followupSourceExpectation, '回归集必须为第 5 轮单独声明来源断言')

  let nextMessageId = 0
  const messages: any[] = []
  const retrievalQuestions: string[] = []
  const prisma: any = {
    $transaction: async (work: any) => work(prisma),
    chatSessionV2: {
      findUnique: async () => ({
        id: 88,
        userId: 8,
        knowledgeBaseId: 88,
        subject: '语文',
      }),
      update: async () => ({}),
    },
    chatMessageV2: {
      findFirst: async () => {
        const last = [...messages].sort((a, b) => b.sequence - a.sequence)[0]
        return last ? { sequence: last.sequence } : null
      },
      findMany: async ({ where, orderBy, take }: any) => {
        const before = where?.sequence?.lt ?? Number.MAX_SAFE_INTEGER
        const sorted = messages
          .filter(message => message.sequence < before)
          .sort((a, b) => orderBy?.sequence === 'desc'
            ? b.sequence - a.sequence
            : a.sequence - b.sequence)
        return sorted.slice(0, take || sorted.length).map(({ role, content }) => ({ role, content }))
      },
      create: async ({ data }: any) => {
        const message = {
          id: ++nextMessageId,
          ...data,
          createdAt: new Date('2026-07-19T16:00:00.000Z'),
        }
        messages.push(message)
        return message
      },
    },
    userRole: {
      findMany: async () => [{ roleId: 1, role: { name: 'admin_super' } }],
    },
    knowledgeBase: {
      findUnique: async () => ({ id: 88, name: '九年级下册语文', isActive: 1, totalChunks: 154 }),
      findMany: async () => [{ id: 88 }],
    },
    knowledgeDocument: {
      findMany: async () => [{ id: 479, fileName: '【教材】九年级下册语文人教部编版.pdf' }],
    },
    aiModel: {
      findMany: async () => [{
        id: 6,
        displayName: 'Kimi',
        name: 'Kimi',
        usageTag: null,
        isDefault: 1,
        fallbackModelId: null,
        provider: 'moonshot',
        encryptedApiKey: encrypt('sk-fixture-non-production'),
      }],
    },
  }
  const locationChunk = {
    chunkId: 1201,
    documentId: 479,
    fileName: '【教材】九年级下册语文人教部编版.pdf',
    content: '第一单元 2* 梅岭三章 / 陈毅',
    score: 1,
    knowledgeBaseId: 88,
    chapterPath: '第一单元',
    sectionPath: '第一单元 / 2* 梅岭三章 / 陈毅',
    sectionCode: '1-2',
    pageStart: 12,
    pageEnd: 13,
  }
  const followupChunk = {
    ...locationChunk,
    chunkId: 1202,
    content: followupStructure.goldenEvidenceText.join('；'),
    pageStart: 13,
    pageEnd: 13,
  }
  const retrieval: any = {
    retrieve: async (question: string) => {
      retrievalQuestions.push(question)
      return retrievalQuestions.length === 1 ? [locationChunk] : [followupChunk]
    },
  }
  const sourceFor = (chunk: any) => ({
    citationLabel: 'S1',
    knowledgeBaseId: 88,
    knowledgeBaseName: '九年级下册语文',
    documentId: 479,
    chunkId: chunk.chunkId,
    documentName: chunk.fileName,
    fileType: 'pdf',
    fileHash: 'fixture-doc479-sha256',
    chapter: chunk.chapterPath,
    section: chunk.sectionPath,
    sectionCode: chunk.sectionCode,
    pageStart: chunk.pageStart,
    pageEnd: chunk.pageEnd,
    snippet: chunk.content,
  })
  const citations: any = {
    resolve: async (chunks: any[]) => chunks.map(sourceFor),
    selectForAnswer: (answer: string, sources: any[]) => answer.includes('[S1]') ? sources : [],
  }
  const llm: any = {
    answerWithModel: async (question: string, chunks: any[], _modelId: number, options: any) => {
      if (question === locationQuestion) {
        assert.deepEqual(options.historyMessages, [])
        return { content: '《梅岭三章》位于第一单元，章节编号是 1-2，原文见 PDF 第 12-13 页。[S1]' }
      }
      assert.equal(question, followupQuestion)
      assert.deepEqual(options.historyMessages.map((message: any) => message.role), ['user', 'assistant'])
      return { content: `${followupStructure.goldenEvidenceText.join('；')}[S1]` }
    },
  }
  const embedder: any = { areKnowledgeBasesReady: async () => true }
  const service = new StudentV2Service(
    prisma,
    retrieval,
    llm,
    citations,
    embedder,
    undefined,
    createContentSupply(prisma, retrieval, citations),
  )

  const location = await service.sendMessage(88, 8, { content: locationQuestion })
  const followup = await service.sendMessage(88, 8, { content: followupQuestion })

  assert.deepEqual(retrievalQuestions, [
    locationQuestion,
    `${locationQuestion}\n追问：${followupQuestion}`,
  ])
  assert.match(location.assistantMessage.content, /第一单元/)
  assert.match(location.assistantMessage.content, /1-2/)
  assert.deepEqual(location.assistantMessage.sources.map((source: any) => ({
    knowledgeBaseId: source.knowledgeBaseId,
    documentId: source.documentId,
    chapter: source.chapter,
    section: source.section,
    sectionCode: source.sectionCode,
    pageStart: source.pageStart,
    pageEnd: source.pageEnd,
  })), [{
    knowledgeBaseId: locationSourceExpectation.knowledgeBaseId,
    documentId: locationSourceExpectation.allDocumentIds[0],
    chapter: locationStructure.chapterLabel,
    section: `${locationStructure.chapterLabel} / ${locationStructure.sectionTitle}`,
    sectionCode: locationStructure.sectionCode,
    pageStart: locationStructure.expectedPhysicalPdfPages[0],
    pageEnd: locationStructure.expectedPhysicalPdfPages[1],
  }])
  assert.deepEqual(followup.assistantMessage.sources.map((source: any) => ({
    knowledgeBaseId: source.knowledgeBaseId,
    documentId: source.documentId,
    sectionCode: source.sectionCode,
    pageStart: source.pageStart,
    pageEnd: source.pageEnd,
    hasFileHash: Boolean(source.fileHash),
  })), [{
    knowledgeBaseId: followupSourceExpectation.knowledgeBaseId,
    documentId: followupSourceExpectation.allDocumentIds[0],
    sectionCode: followupStructure.sectionCode,
    pageStart: followupSourceExpectation.expectedOpenPhysicalPdfPage,
    pageEnd: followupStructure.expectedPhysicalPdfPage,
    hasFileHash: true,
  }])
  assert.equal(
    followup.assistantMessage.sources[0].pageStart,
    followupSourceExpectation.expectedOpenPhysicalPdfPage,
  )
  for (const evidence of followupStructure.goldenEvidenceText) {
    assert.ok(
      followup.assistantMessage.content.includes(evidence)
        || followup.assistantMessage.sources.some((source: any) => source.snippet.includes(evidence)),
      `第 5 轮缺少金标证据：${evidence}`,
    )
  }
  const forbiddenPatterns = historicalCase.assertions.forbiddenContent
    .filter((group: any) => group.turns.includes(5))
    .flatMap((group: any) => group.patterns)
  const followupEvidence = [
    followup.assistantMessage.content,
    ...followup.assistantMessage.sources.flatMap((source: any) => [
      source.chapter,
      source.section,
      source.sectionCode,
      source.snippet,
    ]),
  ].filter(Boolean).join('\n')
  for (const pattern of forbiddenPatterns) {
    assert.doesNotMatch(followupEvidence, new RegExp(pattern), `第 5 轮串入禁止内容: ${pattern}`)
  }
})

test('新增历史五轮通过 sendMessage 读取真实历史并保持下册、1-2 与 PDF 第 12-13 页', async () => {
  const fixture = JSON.parse(readFileSync(
    join(__dirname, 'fixtures/textbook-historical-regressions.json'),
    'utf8',
  ))
  const historicalCase = fixture.cases.find(
    (item: any) => item.id === 'grade9_chinese_count_list_and_page_followups',
  )
  const [tocQuestion, countQuestion, listQuestion, locationQuestion, pageQuestion] = historicalCase.questions
  const outlineText = [
    '【教材目录 — 从PDF正文中提取的完整章节列表】',
    '结构统计：正式章/单元 6 个；全部根级目录项 6 个；编号课/正式小节 24 个；全部子目录项 38 个。',
    '第一单元', '  1 祖国啊, 我亲爱的祖国', '  2 梅岭三章',
    '第二单元', '第三单元', '第四单元', '第五单元', '第六单元',
  ].join('\n')
  const outlineChunk = {
    chunkId: 0,
    documentId: 479,
    fileName: '【教材】九年级下册语文人教版（五·四学制）.pdf',
    content: outlineText,
    score: 1,
    knowledgeBaseId: 88,
    chapterPath: '教材目录与章节结构',
    sectionPath: '教材目录与章节结构',
    sectionCode: '0',
    pageStart: 9,
    pageEnd: 158,
  }
  const page12Chunk = {
    ...outlineChunk,
    chunkId: 1201,
    content: '5 阅 读 陈 毅 2 梅岭三章',
    chapterPath: '第一单元',
    sectionPath: '第一单元 / 2 梅岭三章',
    sectionCode: '1-2',
    pageStart: 12,
    pageEnd: 12,
  }
  const page13Chunk = {
    ...page12Chunk,
    chunkId: 1202,
    content: '《梅岭三章》正是一名革命者在生死关头的告白。',
    pageStart: 13,
    pageEnd: 13,
  }

  let nextMessageId = 0
  const messages: any[] = []
  const retrievalQuestions: string[] = []
  const prisma: any = {
    $transaction: async (work: any) => work(prisma),
    chatSessionV2: {
      findUnique: async () => ({ id: 41, userId: 8, knowledgeBaseId: 88, subject: '语文' }),
      update: async () => ({}),
    },
    chatMessageV2: {
      findFirst: async () => {
        const last = [...messages].sort((a, b) => b.sequence - a.sequence)[0]
        return last ? { sequence: last.sequence } : null
      },
      findMany: async ({ where, orderBy, take }: any) => {
        const before = where?.sequence?.lt ?? Number.MAX_SAFE_INTEGER
        const sorted = messages
          .filter(message => message.sequence < before)
          .sort((a, b) => orderBy?.sequence === 'desc'
            ? b.sequence - a.sequence
            : a.sequence - b.sequence)
        return sorted.slice(0, take || sorted.length).map(({ role, content }) => ({ role, content }))
      },
      create: async ({ data }: any) => {
        const message = {
          id: ++nextMessageId,
          ...data,
          createdAt: new Date('2026-07-19T19:26:00.000Z'),
        }
        messages.push(message)
        return message
      },
    },
    userRole: {
      findMany: async () => [{ roleId: 1, role: { name: 'admin_super' } }],
    },
    knowledgeBase: {
      findMany: async () => [{ id: 88 }],
    },
    knowledgeDocument: {
      findMany: async () => [{ id: 479 }],
    },
    aiModel: {
      findMany: async () => [{
        id: 6,
        displayName: 'Kimi',
        name: 'Kimi',
        usageTag: null,
        isDefault: 1,
        fallbackModelId: null,
        provider: 'moonshot',
        encryptedApiKey: encrypt('sk-fixture-non-production'),
      }],
    },
  }
  const retrieval: any = {
    isDeterministicOutlineRequest: (question: string) => (
      question === tocQuestion
      || question === `${tocQuestion}\n追问：${countQuestion}`
      || question === `${tocQuestion}\n追问：${listQuestion}`
    ),
    isMissingChapterResult: () => false,
    retrieve: async (question: string) => {
      retrievalQuestions.push(question)
      if (question.includes(`追问：${pageQuestion}`)) return [page12Chunk, page13Chunk]
      if (question === locationQuestion) return [page12Chunk]
      return [outlineChunk]
    },
  }
  const sourceFor = (chunk: any, index: number) => ({
    citationLabel: `S${index + 1}`,
    knowledgeBaseId: 88,
    knowledgeBaseName: '九年级语文·人教部编版五四制（上下册）',
    documentId: 479,
    chunkId: chunk.chunkId,
    documentName: chunk.fileName,
    fileType: 'pdf',
    fileHash: '0e64d7d43493a0142e36b3cbc2c02203d34b29e624f3843d568602aa9821cf19',
    chapter: chunk.chapterPath,
    section: chunk.sectionPath,
    sectionCode: chunk.sectionCode,
    pageStart: chunk.pageStart,
    pageEnd: chunk.pageEnd,
    snippet: chunk.content,
  })
  const citations: any = {
    resolve: async (chunks: any[]) => chunks.map(sourceFor),
    selectForAnswer: (answer: string, sources: any[]) => sources.filter(
      (source: any) => answer.includes(`[${source.citationLabel}]`),
    ),
  }
  const llm: any = {
    answerWithModel: async (question: string, _chunks: any[], _modelId: number, options: any) => {
      if (question === locationQuestion) {
        assert.deepEqual(options.historyMessages, [])
        return { content: '《梅岭三章》位于第一单元，章节编号为 1-2，见 PDF 第 12 页。[S1]' }
      }
      assert.equal(question, pageQuestion)
      assert.equal(options.historyMessages.at(-2).content, locationQuestion)
      assert.match(options.historyMessages.at(-1).content, /第一单元.*1-2/)
      return { content: '《梅岭三章》的原文在 PDF 第 12 页和第 13 页。[S1][S2]' }
    },
  }
  const service = new StudentV2Service(
    prisma,
    retrieval,
    llm,
    citations,
    { areKnowledgeBasesReady: async () => true } as any,
    undefined,
    createContentSupply(prisma, retrieval, citations),
  )

  const results: any[] = []
  for (const question of historicalCase.questions) {
    results.push(await service.sendMessage(41, 8, { content: question }))
  }

  assert.deepEqual(retrievalQuestions, [
    tocQuestion,
    `${tocQuestion}\n追问：${countQuestion}`,
    `${tocQuestion}\n追问：${listQuestion}`,
    locationQuestion,
    `${locationQuestion}\n追问：${pageQuestion}`,
  ])
  for (const index of [0, 1, 2]) {
    assert.match(results[index].assistantMessage.content, /正式章\/单元 6 个/)
    assert.match(results[index].assistantMessage.content, /编号课\/正式小节 24 个/)
    assert.match(results[index].assistantMessage.content, /全部子目录项 38 个/)
    assert.doesNotMatch(results[index].assistantMessage.content, /敬业与乐业|精神的三间小屋/)
  }
  assert.deepEqual(
    results[3].assistantMessage.sources.map((source: any) => [
      source.documentId, source.sectionCode, source.pageStart,
    ]),
    [[479, '1-2', 12]],
  )
  assert.deepEqual(
    results[4].assistantMessage.sources.map((source: any) => [
      source.documentId, source.sectionCode, source.pageStart,
    ]),
    [[479, '1-2', 12], [479, '1-2', 13]],
  )
})

test('student V2 atomically persists semantic answers, sources and model failure replies', async () => {
  let messageId = 0
  let transactionCount = 0
  let fallbackEnabled = false
  let deepSeekEnabled = false
  const createdMessages: any[] = []
  const source = {
    citationLabel: 'S1',
    knowledgeBaseId: 1,
    knowledgeBaseName: '数学·七年级下册',
    documentId: 9,
    chunkId: 11,
    documentVersionId: 19,
    documentVersionRef: 'document-version:9:2',
    documentName: '数学七年级下册.pdf',
    fileType: 'pdf',
    fileHash: 'book-hash',
    chapter: '第七章 二元一次方程组',
    pageStart: 13,
    pageEnd: 14,
    snippet: '代入消元法可以把二元一次方程组转化为一元一次方程。',
  }
  const prisma: any = {
    $transaction: async (work: any) => {
      transactionCount++
      return work(prisma)
    },
    chatSessionV2: {
      findUnique: async () => ({ id: 1, userId: 8, knowledgeBaseId: 1, subject: '数学' }),
      update: async () => ({}),
    },
    chatMessageV2: {
      findFirst: async () => null,
      findMany: async ({ where, select }: any) => {
        if (!select?.id) return []
        return createdMessages
          .filter(message => message.sessionId === where.sessionId)
          .map((message, index) => ({
            ...message,
            id: index + 1,
            createdAt: new Date('2026-07-17T00:00:00.000Z'),
            tutorAnswerIdentity: null,
            feedbacks: [],
          }))
      },
      create: async ({ data }: any) => {
        createdMessages.push(data)
        return { id: ++messageId, ...data, createdAt: new Date('2026-07-17T00:00:00.000Z') }
      },
    },
    userRole: {
      findMany: async () => [{ roleId: 1, role: { name: 'admin_super' } }],
    },
    knowledgeBase: {
      findUnique: async () => ({ id: 1, name: '数学·七年级下册', isActive: 1, totalChunks: 95 }),
      findMany: async () => [{ id: 1 }],
    },
    knowledgeDocument: {
      findMany: async () => [{ id: 9, fileName: '数学七年级下册.pdf' }],
    },
    aiModel: {
      findMany: async ({ where }: any) => {
        if (where?.id) return [{
            id: 7,
            displayName: '本地Qwen',
            name: '本地Qwen',
            usageTag: null,
            isDefault: 0,
            fallbackModelId: null,
            provider: 'ollama',
            encryptedApiKey: '',
          }]
        return [{
            id: 4,
            displayName: 'Kimi',
            name: 'Kimi',
            usageTag: null,
            isDefault: 1,
            fallbackModelId: fallbackEnabled ? 7 : null,
            provider: 'moonshot',
            encryptedApiKey: encrypt('sk-test-configured-kimi'),
          }, ...(deepSeekEnabled ? [{
            id: 10,
            displayName: '解题大师',
            name: 'DeepSeek',
            usageTag: '理科竞赛教练',
            isDefault: 0,
            fallbackModelId: null,
            provider: 'deepseek',
            encryptedApiKey: encrypt('sk-test-configured-deepseek'),
          }] : [])]
      },
    },
  }
  const embedder: any = { areKnowledgeBasesReady: async () => true }
  const retrieval: any = {
    retrieve: async () => [{
      chunkId: 11,
      documentId: 9,
      documentVersionId: source.documentVersionId,
      fileName: '数学七年级下册.pdf',
      content: source.snippet,
      score: 0.91,
      knowledgeBaseId: 1,
    }],
  }
  const llm: any = {
    answerWithModel: async (_question: string, _chunks: any[], modelId: number, options: any) => {
      assert.equal(modelId, 7)
      assert.equal(options.responseMode, 'direct_answer')
      assert.deepEqual(options.historyMessages, [])
      return { content: '可以先用代入消元法，把其中一个未知数表示出来。[S1]' }
    },
  }
  const citations: any = {
    resolve: async () => [source],
    selectForAnswer: (_answer: string, sources: any[]) => sources,
  }
  const service = new StudentV2Service(
    prisma,
    retrieval,
    llm,
    citations,
    embedder,
    undefined,
    createContentSupply(prisma, retrieval, citations),
  )

  const result = await service.sendMessage(1, 8, { content: '二元一次方程组怎么解？', modelId: 7 })

  assert.equal(result.assistantMessage.content, '可以先用代入消元法，把其中一个未知数表示出来。[S1]')
  assert.deepEqual(result.assistantMessage.sources, [source])
  assert.deepEqual(createdMessages[1].sources, [source])
  assert.deepEqual(createdMessages[1].textbookRetrievalTrace, {
    version: 1, kbIds: [1], mode: 'versioned', attempts: 1, candidateCount: 1,
    lastCandidates: [{ kbId: 1, documentId: 9, versionId: 19, chunkId: 11, pageStart: null, pageEnd: null }],
    resolvedSourceCount: 1, verifiedPageCount: null, topScore: 0.91, sourceCount: 1, reason: null,
  })
  assert.equal('textbookRetrievalTrace' in result.assistantMessage, false)
  const refreshed = await service.getMessages(1, 8)
  assert.deepEqual(refreshed[1].sources, [source])
  assert.equal(transactionCount, 1)

  llm.answerWithModel = async () => { throw new Error('本地模型超时') }
  const failureResult = await service.sendMessage(1, 8, { content: '再讲一次' })

  assert.match(failureResult.assistantMessage.content, /暂时不可用/)
  assert.deepEqual(failureResult.assistantMessage.sources, [])
  assert.deepEqual(createdMessages[3].sources, [])
  assert.equal(createdMessages[3].textbookRetrievalTrace.reason, 'answer_failed')
  assert.equal(createdMessages[3].textbookRetrievalTrace.candidateCount, 1)
  assert.equal(createdMessages[3].textbookRetrievalTrace.sourceCount, 0)
  assert.equal(transactionCount, 2)

  deepSeekEnabled = true
  llm.answerWithModel = async (_question: string, _chunks: any[], modelId: number) => {
    if (modelId === 4) throw new Error('Kimi / Moonshot API 429: insufficient balance')
    assert.equal(modelId, 10)
    return { content: '已自动切换 DeepSeek：相反数相加为零，所以可以消去未知数。[S1]' }
  }
  const automaticDeepSeekResult = await service.sendMessage(1, 8, { content: 'Kimi 不可用时怎么回答？' })

  assert.equal(automaticDeepSeekResult.assistantMessage.content, '已自动切换 DeepSeek：相反数相加为零，所以可以消去未知数。[S1]')
  assert.deepEqual(automaticDeepSeekResult.assistantMessage.sources, [source])
  assert.deepEqual(createdMessages[5].sources, [source])
  assert.equal(transactionCount, 3)

  deepSeekEnabled = false
  fallbackEnabled = true
  llm.answerWithModel = async (_question: string, _chunks: any[], modelId: number) => {
    if (modelId === 4) throw new Error('主模型余额不足')
    return { content: '已切换本地模型：相反数相加为零，所以可以消去未知数。[S1]' }
  }
  const fallbackResult = await service.sendMessage(1, 8, { content: '为什么能消元？' })

  assert.equal(fallbackResult.assistantMessage.content, '已切换本地模型：相反数相加为零，所以可以消去未知数。[S1]')
  assert.deepEqual(fallbackResult.assistantMessage.sources, [source])
  assert.deepEqual(createdMessages[7].sources, [source])
  assert.equal(transactionCount, 4)
})
