import type { WrongQuestionItem } from '@/modules/wrong-question-correction'

// Public examples only; never populated from a learner's private records.
export const homeWrongbookExamples: WrongQuestionItem[] = [
  { id: 1, subject: '数学', title: '一块饼平均分成 4 份，拿走 3 份，用分数怎么表示？', userAnswer: '4/3', correctAnswer: '3/4', knowledgePoints: ['分数的意义'], isResolved: false },
  { id: 2, subject: '科学', title: '“立春”中的“立”是什么意思？', userAnswer: '站立', correctAnswer: '开始', knowledgePoints: ['二十四节气'], isResolved: false },
  { id: 3, subject: '数学', title: '一个三角形有几个角？', userAnswer: '4', correctAnswer: '3', knowledgePoints: ['认识三角形'], isResolved: true },
].map(item => ({
  ...item, questionId: item.id, questionType: 'fill_blank', sourceCourseName: '示例题目',
  sourceLessonTitle: '', knowledgePointStatus: 'matched', hasSourceImage: false, options: [],
  analysis: '', errorReason: '', createdAt: '', wrongCount: 1,
}))
