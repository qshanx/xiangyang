import 'reflect-metadata'
import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { LlmService } from '../src/rag/llm.service'

test('Kimi 参考资料上下文包含二级章节、稳定显示码和 PDF 物理页', () => {
  const service = new LlmService({} as any, {} as any, {} as any)
  const context = (service as any).buildContext([{
    chunkId: 92,
    documentId: 450,
    fileName: '六年级下册数学.pdf',
    content: '用关系式表示变量之间的关系。',
    score: 1,
    knowledgeBaseId: 70,
    chapterPath: '第九章 变量之间的关系',
    sectionPath: '第九章 变量之间的关系 / 2 用关系式表示变量之间的关系',
    sectionCode: '9-2',
    pageStart: 149,
    pageEnd: 150,
  }])

  assert.match(context, /第九章 变量之间的关系 \/ 2 用关系式/)
  assert.match(context, /编号 9-2/)
  assert.match(context, /PDF 第 149-150 页/)
  assert.match(context, /\[S1\]/)
})
