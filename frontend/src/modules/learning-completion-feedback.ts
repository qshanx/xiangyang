export type LearningCompletionInput =
  | { type: 'practice'; correctCount: number; totalCount: number }
  | { type: 'lesson' }

export type LearningCompletionFeedback = {
  changes: Array<{ label: string; text: string; up: boolean }>
  nextSuggestion: string
  nextButtonText: string
  nextRoute: '/student/practice' | '/student/wrong-book'
}

function incompletePracticeFeedback(): LearningCompletionFeedback {
  return {
    changes: [{ label: '本次练习', text: '已完成', up: true }],
    nextSuggestion: '本次练习结果暂未同步，可以继续练习或稍后查看练习记录。',
    nextButtonText: '继续练习',
    nextRoute: '/student/practice',
  }
}

function hasValidPracticeCounts(input: {
  correctCount?: number
  totalCount?: number
}): input is { correctCount: number; totalCount: number } {
  return typeof input.correctCount === 'number'
    && typeof input.totalCount === 'number'
    && Number.isInteger(input.correctCount)
    && Number.isInteger(input.totalCount)
    && input.totalCount > 0
    && input.correctCount >= 0
    && input.correctCount <= input.totalCount
}

export function summarizeLearningCompletion(
  input: LearningCompletionInput,
): LearningCompletionFeedback {
  if (input.type === 'lesson') {
    return {
      changes: [{ label: '课时学习', text: '已完成', up: true }],
      nextSuggestion: '建议进入练习中心完成一次练习，巩固本节课内容。',
      nextButtonText: '去练习中心',
      nextRoute: '/student/practice',
    }
  }

  if (!hasValidPracticeCounts(input)) return incompletePracticeFeedback()

  const accuracy = Math.round((input.correctCount / input.totalCount) * 100)
  const needsPractice = accuracy < 60
  return {
    changes: [
      { label: '本次正确率', text: `${accuracy}%`, up: !needsPractice },
      { label: '本次练习', text: '已完成', up: true },
    ],
    nextSuggestion: needsPractice
      ? '建议继续巩固当前知识点，连续练习有助于提升正确率。'
      : '正确率表现不错，建议去错题本巩固已学知识点。',
    nextButtonText: needsPractice ? '继续练习' : '去错题本巩固',
    nextRoute: needsPractice ? '/student/practice' : '/student/wrong-book',
  }
}
