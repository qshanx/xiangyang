import { LearningCoreError } from '../../public/v1/errors'
import { readCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'

type BatchRow = {
  lessonId: number
  primaryKnowledgePointId: number
  classificationStatus: string
  items: Array<{
    ordinal: number
    questionContentVersion: number
    questionContentHash: string
    question: { id: number; contentVersion: number | null; contentHash: string | null }
  }>
}

type Store = {
  questionImportBatch: { findUnique(args: unknown): Promise<BatchRow | null> }
}

/** Resolves only a confirmed five-question import receipt inside an already-authorized teaching scope. */
export class PrismaQuestionImportBatchPreviewReader {
  constructor(private readonly store: Store) {}

  async read(input: { importBatchRef: string; lessonRef: string; knowledgePointRef: string }): Promise<string[]> {
    if (!/^question-import-batch:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(input.importBatchRef)) {
      throw new LearningCoreError('invalid_command', '题库导入批次引用无效')
    }
    const lessonId = readCanonicalNumericLearningRef(input.lessonRef, 'lesson')
    const knowledgePointId = readCanonicalNumericLearningRef(input.knowledgePointRef, 'knowledge-point')
    if (lessonId === null || knowledgePointId === null) throw new LearningCoreError('invalid_command', '题库导入范围无效')
    const batch = await this.store.questionImportBatch.findUnique({
      where: { batchRef: input.importBatchRef },
      select: {
        lessonId: true, primaryKnowledgePointId: true, classificationStatus: true,
        items: { select: {
          ordinal: true, questionContentVersion: true, questionContentHash: true,
          question: { select: { id: true, contentVersion: true, contentHash: true } },
        }, orderBy: { ordinal: 'asc' } },
      },
    })
    if (!batch || batch.lessonId !== lessonId || batch.primaryKnowledgePointId !== knowledgePointId || batch.classificationStatus !== 'confirmed') {
      throw new LearningCoreError('not_found', '当前授权范围内没有该题库导入批次')
    }
    if (batch.items.length !== 5 || batch.items.some((item, index) => item.ordinal !== index + 1
      || item.question.contentVersion !== item.questionContentVersion || item.question.contentHash !== item.questionContentHash)) {
      throw new LearningCoreError('invalid_state', '题库导入批次内容已变化，不能用于发布')
    }
    return batch.items.map(item => `question:${item.question.id}`)
  }
}
