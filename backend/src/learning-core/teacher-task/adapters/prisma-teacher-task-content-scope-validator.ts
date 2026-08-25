import type { ContentScope } from '../../content/public/v1'
import type { ContentAccess } from '../../content/implementation/content-access'
import { LearningCoreError } from '../../public/v1/errors'
import { readCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import type { TeacherTaskContentScopeValidator } from '../implementation/teacher-task-assignment-handler'

type ScopeStore = {
  knowledgeDocument: {
    findUnique(args: unknown): Promise<{ id: number; knowledgeBaseId: number; qualityStatus: number } | null>
  }
  knowledgeBase: {
    findUnique(args: unknown): Promise<{
      id: number
      isActive: number
      parseStatus: number
      embeddingStatus: number
      totalChunks: number
    } | null>
  }
  documentOutline: {
    findUnique(args: unknown): Promise<{ id: number; documentId: number } | null>
  }
  documentSection: {
    findUnique(args: unknown): Promise<{ id: number; outline: { id: number; documentId: number } } | null>
  }
}

export class PrismaTeacherTaskContentScopeValidator implements TeacherTaskContentScopeValidator {
  constructor(
    private readonly store: ScopeStore,
    private readonly access: ContentAccess,
  ) {}

  async validate(input: { teacherRef: string; contentScope: ContentScope }): Promise<void> {
    const documentId = this.readRef(input.contentScope.documentRef, 'document')
    const document = await this.store.knowledgeDocument.findUnique({
      where: { id: documentId },
      select: { id: true, knowledgeBaseId: true, qualityStatus: true },
    })
    if (!document || document.qualityStatus === 3) {
      throw new LearningCoreError('invalid_command', '教师任务教材文档不可用')
    }
    const [knowledgeBase, allowed] = await Promise.all([
      this.store.knowledgeBase.findUnique({
        where: { id: document.knowledgeBaseId },
        select: { id: true, isActive: true, parseStatus: true, embeddingStatus: true, totalChunks: true },
      }),
      this.access.canAccess({
        actorRef: input.teacherRef,
        action: 'content.read',
        targetRef: `knowledge-base:${document.knowledgeBaseId}`,
      }),
    ])
    if (!allowed) throw new LearningCoreError('forbidden', '教师无权使用该教材发布任务')
    if (!knowledgeBase || knowledgeBase.isActive !== 1 || knowledgeBase.parseStatus !== 2
      || knowledgeBase.embeddingStatus !== 2 || knowledgeBase.totalChunks <= 0) {
      throw new LearningCoreError('invalid_command', '教师任务教材尚未就绪')
    }

    let chapterId: number | undefined
    if (input.contentScope.chapterRef) {
      chapterId = this.readRef(input.contentScope.chapterRef, 'document-outline')
      const chapter = await this.store.documentOutline.findUnique({
        where: { id: chapterId },
        select: { id: true, documentId: true },
      })
      if (!chapter || chapter.documentId !== documentId) {
        throw new LearningCoreError('invalid_command', '教师任务章节不属于所选教材')
      }
    }
    if (input.contentScope.sectionRef) {
      const sectionId = this.readRef(input.contentScope.sectionRef, 'document-section')
      const section = await this.store.documentSection.findUnique({
        where: { id: sectionId },
        select: { id: true, outline: { select: { id: true, documentId: true } } },
      })
      if (!section || section.outline.documentId !== documentId
        || (chapterId !== undefined && section.outline.id !== chapterId)) {
        throw new LearningCoreError('invalid_command', '教师任务小节不属于所选教材章节')
      }
    }
  }

  private readRef(ref: string, kind: 'document' | 'document-outline' | 'document-section'): number {
    const id = readCanonicalNumericLearningRef(ref, kind)
    if (id === null) throw new LearningCoreError('invalid_command', '教师任务教材范围引用无效')
    return id
  }
}
