import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { LlmService } from '../src/rag/llm.service'

test('教材直接问答使用精简专用提示词，完整作答且不泄露思考过程', () => {
  const service = new LlmService({} as any, {} as any, {} as any)
  const prompt = (service as any).buildSystemPrompt('[S1] 5x=10，x=2，y=3。', {
    subject: '数学',
    teacherName: 'Seven老师',
    responseMode: 'direct_answer',
  })

  assert.match(prompt, /必须完成计算并给出最终结果/)
  assert.match(prompt, /不得输出思考过程/)
  assert.match(prompt, /原命题成立不代表它的逆命题必然成立/)
  assert.match(prompt, /复述定义或定理时.*不添加额外条件/)
  assert.match(prompt, /答案首段必须完整写出该名称/)
  assert.match(prompt, /检索文本没有展开表格单元格.*不能断言原 PDF 没有数据/)
  assert.match(prompt, /不得把原表描述为“空白表格”或“空表”/)
  assert.match(prompt, /不得用其他页面或常识补写分数标准/)
  assert.match(prompt, /行内数学公式统一使用 \$\.\.\.\$/)
  assert.match(prompt, /独立数学公式统一使用 \$\$\.\.\.\$\$/)
  assert.match(prompt, /不要把数学公式放入代码块/)
  assert.match(prompt, /\[S1\] 5x=10，x=2，y=3/)
  assert.doesNotMatch(prompt, /Seven诊断式教学规则/)
  assert.doesNotMatch(prompt, /我先不直接告诉你答案/)
})

test('教材方程组答案不完整时，从命中原文补齐最终解', () => {
  const service = new LlmService({} as any, {} as any, {} as any)
  const chunks = [
    { chunkId: 1, documentId: 2, fileName: '讲义.docx', knowledgeBaseId: 1, score: 1, content: '加减消元法可以消去一个未知数。' },
    { chunkId: 2, documentId: 1, fileName: '教材.pdf', knowledgeBaseId: 1, score: 2, content: '上一个例题的解是 x = 10，y = 21。3 x + 5 y = 21，2 x - 5 y = -11。两式相加得 5 x = 10，x = 2。将 x = 2 代入得 y = 3。' },
  ]

  const completed = (service as any).ensureDirectAnswerCompleteness(
    '用加减消元法解方程组：3x+5y=21，2x-5y=-11。',
    '两个方程相加后得 5x=10。[S2]',
    chunks,
  )

  assert.match(completed, /x = 2，y = 3。\[S2\]/)
})

test('表格单元格未展开时，不把文本抽取缺失误报为原 PDF 没有数据', () => {
  const service = new LlmService({} as any, {} as any, {} as any)
  const chunks = [{
    chunkId: 1,
    documentId: 439,
    fileName: '教材.pdf',
    knowledgeBaseId: 63,
    score: 1,
    content: '教师普通话测试成绩单 考号 评委1 评委2 评委3 评委4 得分 （1）将上面的两个统计表补充完整。',
  }]

  const completed = (service as any).ensureDirectAnswerCompleteness(
    '请概括这张成绩单。',
    [
      '教材给出了两个未填写具体分数的原始成绩单表格。',
      '每张表都有得分栏，但数据为空，留给学生补充。',
      '要求学生将统计表补充完整（即填入具体分数并计算得分）。',
      '成绩单需学生自行填入数据。',
      '普通话等级参照标准：一级甲等96～100分，一级乙等92～95分。',
      '普通话等级分数标准来自：[S3]（第104页）',
    ].join('\n'),
    chunks,
  )

  assert.doesNotMatch(completed, /自行填入数据/)
  assert.doesNotMatch(completed, /得分数据是空着的/)
  assert.doesNotMatch(completed, /未填写具体分数/)
  assert.doesNotMatch(completed, /数据为空/)
  assert.doesNotMatch(completed, /填入具体分数并计算得分/)
  assert.match(completed, /补全表中尚未完成的得分项/)
  assert.doesNotMatch(completed, /96～100/)
  assert.doesNotMatch(completed, /普通话等级分数标准来自/)
  assert.match(completed, /当前检索文本未完整展示表格单元格数据/)
  assert.match(completed, /不能据此判断哪些数据已填写/)
})
