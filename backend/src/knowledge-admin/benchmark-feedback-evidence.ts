export interface BenchmarkFeedbackRecord {
  id: number
  userId: number
  rating: string
  category: string | null
  detail: string | null
  correction: string | null
  questionSnapshot: string
  answerSnapshot: string
  sourcesSnapshot: unknown
  subject: string
  knowledgeBaseId: number | null
  reviewStatus: string
  createdAt: Date
}

export function buildFeedbackEvidenceBundle(feedback: BenchmarkFeedbackRecord) {
  return {
    feedbackId: feedback.id,
    subject: feedback.subject,
    knowledgeBaseId: feedback.knowledgeBaseId,
    reviewStatus: feedback.reviewStatus,
    question: feedback.questionSnapshot,
    answer: feedback.answerSnapshot,
    evidenceSources: [
      {
        kind: 'USER_FEEDBACK',
        feedbackId: feedback.id,
        userId: feedback.userId,
        category: feedback.category,
        detail: feedback.detail,
        correction: feedback.correction,
        submittedAt: feedback.createdAt,
      },
      {
        kind: 'ANSWER_SOURCE_SNAPSHOT',
        sources: Array.isArray(feedback.sourcesSnapshot) ? feedback.sourcesSnapshot : [],
      },
    ],
  }
}
