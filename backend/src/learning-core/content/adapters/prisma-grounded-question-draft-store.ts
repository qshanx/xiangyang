import { readCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import type { GroundedQuestionDraft, GroundedQuestionDraftStore } from '../implementation/lesson-grounded-question-supply'

type DraftStore = {
  user: { findUnique(args: unknown): Promise<{ id: number; status: number } | null> }
  chapter: { findUnique(args: unknown): Promise<{ id: number; course: { id: number; name: string; gradeId: number | null; subjectId: number | null } } | null> }
  knowledgePoint: { findUnique(args: unknown): Promise<{ id: number; chapterId: number } | null> }
  questionBank: { upsert(args: unknown): Promise<{ id: number }> }
  question: { create(args: unknown): Promise<{ id: number }> }
}

/** Writes an unreviewed textbook-grounded draft; it never publishes a learner-visible question. */
export class PrismaGroundedQuestionDraftStore implements GroundedQuestionDraftStore {
  constructor(private readonly store: DraftStore) {}

  async saveDraft(draft: GroundedQuestionDraft) {
    const lessonId = readCanonicalNumericLearningRef(draft.lessonRef, 'lesson')
    const knowledgePointId = readCanonicalNumericLearningRef(draft.knowledgePointRef, 'knowledge-point')
    if (lessonId === null || knowledgePointId === null) throw new Error('TEXTBOOK_QUESTION_DRAFT_SCOPE_INVALID')
    const [actor, lesson, point] = await Promise.all([
      this.store.user.findUnique({ where: { id: draft.actorId }, select: { id: true, status: true } }),
      this.store.chapter.findUnique({ where: { id: lessonId }, select: { id: true, course: { select: { id: true, name: true, gradeId: true, subjectId: true } } } }),
      this.store.knowledgePoint.findUnique({ where: { id: knowledgePointId }, select: { id: true, chapterId: true } }),
    ])
    if (!actor || actor.status !== 1 || !lesson || !point || point.chapterId !== lessonId) throw new Error('TEXTBOOK_QUESTION_DRAFT_SCOPE_INVALID')
    const bank = await this.store.questionBank.upsert({
      where: { courseId: lesson.course.id },
      create: {
        courseId: lesson.course.id,
        name: `${lesson.course.name}·教材对齐待审题库`,
        description: '仅保存教材证据驱动的待审核题目草稿。',
        gradeId: lesson.course.gradeId,
        subjectId: lesson.course.subjectId,
        createdById: actor.id,
        status: 0,
      },
      update: {},
      select: { id: true },
    })
    const sourceRef = draft.sourceRefs.find(ref => ref.startsWith('document-content-version:')) ?? draft.sourceRefs[0]
    const question = await this.store.question.create({
      data: {
        questionBankId: bank.id,
        type: draft.type,
        title: draft.stem,
        content: {
          schemaVersion: 'textbook-grounded-question-draft.v1',
          sourceType: draft.sourceType,
          sourceRefs: draft.sourceRefs,
          generationLabel: draft.generationLabel,
          answerValidation: draft.answerValidation,
        },
        ...(draft.analysis ? { analysis: draft.analysis } : {}),
        correctAnswer: draft.answer,
        difficulty: draft.difficulty,
        status: 0,
        origin: draft.sourceType,
        sourceRef,
        sourceLabel: draft.generationLabel,
        reviewStatus: 'pending_review',
        authoringState: 'draft',
        contentVersion: 1,
        placementVersion: 0,
        chapterId: lessonId,
        knowledgePointId,
        gradeId: lesson.course.gradeId,
        subjectId: lesson.course.subjectId,
        createdById: actor.id,
        ...(draft.options ? {
          options: {
            create: draft.options.map((option, sortOrder) => ({
              label: option.label,
              content: option.content,
              isCorrect: option.label === draft.answer ? 1 : 0,
              sortOrder,
            })),
          },
        } : {}),
      },
      select: { id: true },
    })
    return { questionRef: `question:${question.id}` }
  }
}
