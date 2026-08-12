import 'reflect-metadata'
import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { StudentV2Service } from '../src/student-v2/student-v2.service'

test('确定性章节定位回答明确区分 PDF 物理页并保留可点击来源标号', () => {
  const service = Object.create(StudentV2Service.prototype) as any
  const answer = service.buildDeterministicSectionLocationAnswer(
    '在教材中，“第一节 疆域”属于哪个大章节？请回答章节编号、PDF 物理起始页。',
    [{
      citationLabel: 'S1',
      knowledgeBaseId: 74,
      knowledgeBaseName: '七年级地理',
      documentId: 457,
      chunkId: 1,
      documentName: '【教材】七年级上册地理鲁教版.pdf',
      fileType: 'pdf',
      fileHash: 'a'.repeat(64),
      chapter: '第一章 从世界看中国',
      section: '第一章 从世界看中国 / 第一节 疆域',
      sectionCode: '1-1',
      pageStart: 7,
      pageEnd: 7,
      snippet: '第一节 疆域',
    }],
  )

  assert.match(answer, /第一章 从世界看中国/)
  assert.match(answer, /章节编号\*\*：1-1/)
  assert.match(answer, /PDF 物理页范围\*\*：第 7–7 页（单页）/)
  assert.match(answer, /\[S1\]/)
})

test('确定性章节定位回答优先返回金标准 PDF 物理页范围', () => {
  const service = Object.create(StudentV2Service.prototype) as any
  const answer = service.buildDeterministicSectionLocationAnswer(
    '请在教材中定位小节“第三节 特别行政区——香港和澳门”：说明父节点、sectionCode 和 PDF 物理页范围。',
    [{
      citationLabel: 'S1',
      knowledgeBaseId: 74,
      knowledgeBaseName: '七年级地理',
      documentId: 458,
      chunkId: 910,
      documentName: '【教材】七年级下册地理鲁教版.pdf',
      fileType: 'pdf',
      fileHash: 'a'.repeat(64),
      chapter: '第八章 南方地区',
      section: '第八章 南方地区 / 第三节 特别行政区——香港和澳门',
      sectionCode: '8-3',
      pageStart: 69,
      pageEnd: 74,
      snippet: '第三节 特别行政区——香港和澳门',
    }],
  )

  assert.match(answer, /PDF 物理页范围\*\*：第 69–74 页/)
  assert.doesNotMatch(answer, /物理起始页/)
})

test('1-3 断档追问继承上一轮的九年级下册范围', () => {
  const service = Object.create(StudentV2Service.prototype) as any
  const firstQuestion = '九年级下册第一单元有哪些课文？请按章节编号完整列出。'
  const followup = '你少了 1-3。1-3 是什么？'

  assert.equal(service.needsConversationHistory(followup), true)
  assert.equal(
    service.buildContextualRetrievalQuestion(followup, [
      { role: 'user', content: firstQuestion },
      { role: 'assistant', content: '第一单元目录' },
    ]),
    `${firstQuestion}\n追问：${followup}`,
  )
})

test('页码追问优先继承最近一轮点名的具体小节', () => {
  const service = Object.create(StudentV2Service.prototype) as any
  const locationQuestion = '其中“整式的乘法”属于8-几？'
  const pageQuestion = '请告诉我原文在哪一页，并给出可点击来源。'

  assert.equal(service.needsConversationHistory(locationQuestion), true)
  assert.equal(
    service.buildContextualRetrievalQuestion(pageQuestion, [
      { role: 'user', content: '这本数学教材一共有几个大章节？请按顺序完整列出。' },
      { role: 'assistant', content: '共 9 章。' },
      { role: 'user', content: '第8章有几个小章节？请按教材顺序完整列出。' },
      { role: 'assistant', content: '第八章目录。' },
      { role: 'user', content: locationQuestion },
      { role: 'assistant', content: '属于 8-2。' },
    ]),
    `${locationQuestion}\n追问：${pageQuestion}`,
  )
})
