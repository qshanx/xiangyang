import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { StudentV2Service } from '../src/student-v2/student-v2.service'

function accessModels() {
  return {
    userRole: {
      findMany: async () => [{ roleId: 1, role: { name: 'admin_super' } }],
    },
    knowledgeBase: {
      findUnique: async () => ({ id: 74, name: '七年级地理·鲁教版五四制（上下册）', isActive: 1, totalChunks: 270 }),
      findMany: async () => [{ id: 74 }],
    },
  }
}

test('原始知识库查询按问题中的精确教材文件名锁定单一分册', async () => {
  const scopes: number[][] = []
  const documents = [
    { id: 457, fileName: '【教材】七年级上册地理鲁教版（五·四学制）.pdf' },
    { id: 458, fileName: '【教材】七年级下册地理鲁教版（五·四学制）.pdf' },
  ]
  const chunks = [
    { id: 1, documentId: 457, chunkIndex: 1, content: '第一章 从世界看中国', document: documents[0] },
    { id: 2, documentId: 458, chunkIndex: 99, content: '第十章 青藏地区 高寒牧区和河谷农业', document: documents[1] },
  ]
  const prisma: any = {
    ...accessModels(),
    chatSessionV2: { findUnique: async () => ({ id: 9, userId: 8, knowledgeBaseId: 74 }) },
    knowledgeDocument: { findMany: async () => documents },
    knowledgeChunk: {
      findMany: async ({ where }: any) => {
        const ids = where.documentId.in as number[]
        scopes.push([...ids])
        return chunks.filter(chunk => ids.includes(chunk.documentId))
      },
    },
  }
  const service = new StudentV2Service(prisma, {} as any, {} as any, {} as any, {} as any)

  const result = await service.queryKnowledgeBase(9, 8, {
    content: '【教材】七年级下册地理鲁教版（五·四学制） 青藏地区农业',
  })

  assert.ok(scopes.length > 0)
  assert.ok(scopes.every(scope => scope.length === 1 && scope[0] === 458))
  assert.deepEqual(result.results.map((item: any) => item.fileName), [documents[1].fileName])
})

test('章节 chunk 范围反向时按目录物理页和 chunk 页码自愈', async () => {
  const document = { id: 458, fileName: '【教材】七年级下册地理鲁教版（五·四学制）.pdf' }
  const chunks = [
    { id: 99, documentId: 458, chunkIndex: 99, content: '第十章 青藏地区 第一节 自然特征与农业', metadata: { pageStart: 99, pageEnd: 99 }, document },
    { id: 100, documentId: 458, chunkIndex: 100, content: '第二节 中华水塔——三江源地区', metadata: { pageStart: 106, pageEnd: 106 }, document },
  ]
  const prisma: any = {
    ...accessModels(),
    chatSessionV2: { findUnique: async () => ({ id: 10, userId: 8, knowledgeBaseId: 74 }) },
    knowledgeDocument: { findMany: async () => [document] },
    documentOutline: {
      findMany: async () => [{
        documentId: 458,
        chapterLabel: '第十章',
        chunkStartIndex: 2,
        chunkEndIndex: 1,
        pageStart: 98,
        pageEnd: 113,
        sections: [
          { sectionNo: '第一节', sectionTitle: '自然特征与农业' },
          { sectionNo: '第二节', sectionTitle: '“中华水塔”——三江源地区' },
        ],
      }],
    },
    knowledgeChunk: {
      findMany: async ({ where }: any) => {
        const bounds = where?.chunkIndex
        if (!bounds) return chunks
        return chunks.filter(chunk => chunk.chunkIndex >= bounds.gte
          && (bounds.lte == null || chunk.chunkIndex <= bounds.lte)
          && (bounds.lt == null || chunk.chunkIndex < bounds.lt))
      },
    },
  }
  const service = new StudentV2Service(prisma, {} as any, {} as any, {} as any, {} as any)

  const result = await service.queryKnowledgeBase(10, 8, {
    content: '请只根据《【教材】七年级下册地理鲁教版（五·四学制）.pdf》概括第十章青藏地区。',
  })

  assert.deepEqual(result.chapterRange, { fromChunk: 99, toChunk: 100 })
  assert.equal(result.totalFound, 2)
  assert.match(result.results[0].chunks[0].content, /第十章 青藏地区/)
})

test('形式合法但指向目录页的旧章节范围也按物理页证据自愈', async () => {
  const document = { id: 458, fileName: '【教材】七年级下册地理鲁教版（五·四学制）.pdf' }
  const chunks = [
    { id: 2, documentId: 458, chunkIndex: 2, content: '第九章 西北地区\n第十章 青藏地区', metadata: { pageStart: 4, pageEnd: 5 }, document },
    { id: 99, documentId: 458, chunkIndex: 99, content: '第九章 西北地区\n第十章 青藏地区\n海拔高，空气稀薄，日', metadata: { pageStart: 99, pageEnd: 99 }, document },
    { id: 100, documentId: 458, chunkIndex: 100, content: '照充足，太阳辐射强烈\n第十一章 走向世界的中国', metadata: { pageStart: 100, pageEnd: 100 }, document },
  ]
  const prisma: any = {
    ...accessModels(),
    chatSessionV2: { findUnique: async () => ({ id: 11, userId: 8, knowledgeBaseId: 74 }) },
    knowledgeDocument: { findMany: async () => [document] },
    documentOutline: {
      findMany: async () => [{
        documentId: 458,
        chapterLabel: '第十章',
        chapterTitle: '青藏地区',
        chunkStartIndex: 2,
        chunkEndIndex: 2,
        pageStart: 98,
        pageEnd: 100,
        sections: [],
      }],
    },
    knowledgeChunk: {
      findMany: async ({ where }: any) => {
        const bounds = where?.chunkIndex
        if (!bounds) return chunks
        return chunks.filter(chunk => chunk.chunkIndex >= bounds.gte
          && (bounds.lte == null || chunk.chunkIndex <= bounds.lte))
      },
    },
  }
  const service = new StudentV2Service(prisma, {} as any, {} as any, {} as any, {} as any)

  const result = await service.queryKnowledgeBase(11, 8, {
    content: '【教材】七年级下册地理鲁教版（五·四学制） 青藏地区 气候 农业',
  })

  assert.deepEqual(result.chapterRange, { fromChunk: 99, toChunk: 100 })
  const content = result.results[0].chunks.map((chunk: any) => chunk.content).join('\n')
  assert.doesNotMatch(content, /第九章/)
  assert.doesNotMatch(content, /第十一章/)
  assert.match(content.replace(/\s+/g, ''), /海拔高，空气稀薄，日照充足，太阳辐射强烈/)
})

test('客户原话“罗列八年级上册章节内容”在原始查询接口返回全部章和小节', async () => {
  const document = { id: 467, fileName: '【教材】八年级上册数学鲁教版（五·四学制）.pdf' }
  const outlines = [
    {
      chapterNo: 1,
      chapterLabel: '第一章',
      chapterTitle: '因式分解',
      sections: [
        { sectionNo: '1-1', sectionTitle: '因式分解' },
        { sectionNo: '1-2', sectionTitle: '提公因式法' },
      ],
    },
    {
      chapterNo: 2,
      chapterLabel: '第二章',
      chapterTitle: '分式与分式方程',
      sections: [
        { sectionNo: '2-1', sectionTitle: '分式' },
        { sectionNo: '2-2', sectionTitle: '分式的乘除法' },
      ],
    },
  ]
  const prisma: any = {
    ...accessModels(),
    chatSessionV2: { findUnique: async () => ({ id: 12, userId: 8, knowledgeBaseId: 74 }) },
    knowledgeDocument: { findMany: async () => [document] },
    documentOutline: {
      findMany: async () => outlines,
    },
    knowledgeChunk: {
      findMany: async () => {
        throw new Error('目录请求不应退回普通分块检索')
      },
    },
  }
  const service = new StudentV2Service(prisma, {} as any, {} as any, {} as any, {} as any)

  const result = await service.queryKnowledgeBase(12, 8, {
    content: '罗列八年级上册章节内容',
  })

  assert.equal(result.message, '2 个章节 · 4 个小节')
  const content = result.results[0].chunks[0].content
  assert.match(content, /第一章 因式分解[\s\S]*1-1\. 因式分解[\s\S]*1-2\. 提公因式法/)
  assert.match(content, /第二章 分式与分式方程[\s\S]*2-1\. 分式[\s\S]*2-2\. 分式的乘除法/)
})

test('完整目录并列首尾章时仍返回整本教材目录，而不是只命中首章', async () => {
  const document = { id: 458, fileName: '【教材】七年级下册地理鲁教版（五·四学制）.pdf' }
  const outlines = [
    { chapterNo: 6, chapterLabel: '第六章', chapterTitle: '中国的地理差异', sections: [{ sectionNo: '6-X1', sectionTitle: '了解二十四节气' }] },
    { chapterNo: 7, chapterLabel: '第七章', chapterTitle: '北方地区', sections: [{ sectionNo: '7-1', sectionTitle: '自然特征与农业' }] },
    { chapterNo: 11, chapterLabel: '第十一章', chapterTitle: '奋进中的中国', sections: [{ sectionNo: '11-X1', sectionTitle: '从广交会到进博会' }] },
  ]
  const prisma: any = {
    ...accessModels(),
    chatSessionV2: { findUnique: async () => ({ id: 13, userId: 8, knowledgeBaseId: 74 }) },
    knowledgeDocument: { findMany: async () => [document] },
    documentOutline: { findMany: async () => outlines },
    knowledgeChunk: { findMany: async () => assert.fail('完整目录请求不应退回普通分块检索') },
  }
  const service = new StudentV2Service(prisma, {} as any, {} as any, {} as any, {} as any)

  const result = await service.queryKnowledgeBase(13, 8, {
    content: '【教材】七年级下册地理鲁教版（五·四学制） 完整目录 第六章 第十一章',
  })

  assert.equal(result.results[0].chunks[0].matchType, 'chapter_directory')
  const content = result.results[0].chunks[0].content
  assert.match(content, /第六章 中国的地理差异/)
  assert.match(content, /第七章 北方地区/)
  assert.match(content, /第十一章 奋进中的中国/)
})
