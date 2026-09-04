import { randomUUID } from 'node:crypto'
import { LearningCoreError } from '../../public/v1/errors'

type PreviewRow = {
  previewRef: string
  teacherId: number
  classId: number
  lessonRef: string
  knowledgePointRef: string
  questionSelectionRef: string
  requestFingerprint: string
}

type Store = {
  teacherTaskQuestionPreview: {
    findUnique(args: unknown): Promise<PreviewRow | null>
    create(args: unknown): Promise<PreviewRow>
  }
}

/** HTTP preview receipt store. Claiming remains inside the teacher-task publication transaction. */
export class PrismaTeacherTaskQuestionPreviewStore {
  constructor(private readonly store: Store) {}

  async issue(input: {
    teacherId: number
    classId: number
    anchorLearnerId: number
    lessonRef: string
    knowledgePointRef: string
    questionSelectionRef: string
    idempotencyKey: string
    requestFingerprint: string
  }): Promise<{ previewRef: string; replayed: boolean }> {
    const existing = await this.store.teacherTaskQuestionPreview.findUnique({
      where: { teacherId_idempotencyKey: { teacherId: input.teacherId, idempotencyKey: input.idempotencyKey } },
      select: {
        previewRef: true, teacherId: true, classId: true, lessonRef: true,
        knowledgePointRef: true, questionSelectionRef: true, requestFingerprint: true,
      },
    })
    if (existing) {
      this.assertSame(existing, input)
      return { previewRef: existing.previewRef, replayed: true }
    }
    try {
      const created = await this.store.teacherTaskQuestionPreview.create({
        data: {
          previewRef: `teacher-task-question-preview:${randomUUID()}`,
          teacherId: input.teacherId,
          classId: input.classId,
          anchorLearnerId: input.anchorLearnerId,
          lessonRef: input.lessonRef,
          knowledgePointRef: input.knowledgePointRef,
          questionSelectionRef: input.questionSelectionRef,
          idempotencyKey: input.idempotencyKey,
          requestFingerprint: input.requestFingerprint,
        },
        select: {
          previewRef: true, teacherId: true, classId: true, lessonRef: true,
          knowledgePointRef: true, questionSelectionRef: true, requestFingerprint: true,
        },
      })
      return { previewRef: created.previewRef, replayed: false }
    } catch (error) {
      if ((error as { code?: unknown })?.code === 'P2002') {
        const raced = await this.store.teacherTaskQuestionPreview.findUnique({
          where: { teacherId_idempotencyKey: { teacherId: input.teacherId, idempotencyKey: input.idempotencyKey } },
          select: {
            previewRef: true, teacherId: true, classId: true, lessonRef: true,
            knowledgePointRef: true, questionSelectionRef: true, requestFingerprint: true,
          },
        })
        if (raced) {
          this.assertSame(raced, input)
          return { previewRef: raced.previewRef, replayed: true }
        }
      }
      throw new LearningCoreError('dependency_unavailable', '教师题组预览暂时无法保存')
    }
  }

  private assertSame(existing: PreviewRow, input: { teacherId: number; classId: number; lessonRef: string; knowledgePointRef: string; questionSelectionRef: string; requestFingerprint: string }) {
    if (existing.teacherId !== input.teacherId || existing.classId !== input.classId
      || existing.lessonRef !== input.lessonRef || existing.knowledgePointRef !== input.knowledgePointRef
      || existing.questionSelectionRef !== input.questionSelectionRef || existing.requestFingerprint !== input.requestFingerprint) {
      throw new LearningCoreError('idempotency_conflict', '教师题组预览幂等键与已有请求不一致')
    }
  }
}
