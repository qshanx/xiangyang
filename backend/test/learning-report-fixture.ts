import type { ReportContent } from '../src/learning-core/learning-report/public/v1/learning-report.interface'
export const scope = { sessionId: 1, cutoffSequence: 20, subjects: ['英语', '数学'], from: null, to: null }
export const fixture = (): ReportContent => ({ schemaVersion: 1, title: '英语数学学习报告', learnerName: '学习者', scope,
  sections: [
    { id: 'goals', title: '学习目标', kind: 'goals', subject: null, items: [{ id: 'goal', title: '回顾本次学习', basis: 'observed', evidenceRefs: ['chat-message:1'], questionIds: [], answerFor: [], blocks: [{ kind: 'paragraph', content: [{ kind: 'text', text: '已阅读讲解，尚无独立作答记录。Read and compare.' }] }] }] },
    { id: 'practice', title: '变式训练', kind: 'practice', subject: '数学', items: [{ id: 'p1', title: '第 1 题', basis: 'suggested', evidenceRefs: [], questionIds: ['q1'], answerFor: [], blocks: [{ kind: 'paragraph', content: [{ kind: 'text', text: '计算 ' }, { kind: 'math', latex: '\\frac{1}{2}+\\frac{1}{2}=x^2' }] }] }] },
    { id: 'plan', title: '巩固计划', kind: 'plan', subject: null, items: [{ id: 'plan1', title: '3 天巩固安排', basis: 'suggested', evidenceRefs: [], questionIds: [], answerFor: [], blocks: [{ kind: 'table', headers: ['日期', '任务'], rows: [[[{ kind: 'text', text: '第 1 天' }], [{ kind: 'text', text: '重做错题并解释原因' }]], [[{ kind: 'text', text: '第 2 天' }], [{ kind: 'text', text: 'Complete the practice independently.' }]]] }] }] },
    { id: 'answers', title: '参考答案与自测标准', kind: 'answers', subject: null, items: [{ id: 'a1', title: '第 1 题答案', basis: 'suggested', evidenceRefs: [], questionIds: [], answerFor: ['q1'], blocks: [{ kind: 'paragraph', content: [{ kind: 'math', latex: '(1)^2=1\\leq 2' }, { kind: 'text', text: '，所以 x = 1 或 x = -1。' }] }] }] },
  ], limitations: [] })
