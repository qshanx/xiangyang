import { PRIVATE_COACH_CARD_ORIGIN } from '../../correction/public/v1/coach-card-wrong-question-owner.interface'
import { createHash } from 'node:crypto'
import { LearningCoreError } from '../../public/v1/errors'
import { readCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import { canonicalReviewedQuestionContentHash, isCompleteReviewedQuestionContent } from '../implementation/reviewed-question-content'
import { decodeReviewedQuestionSelectionSnapshot } from '../implementation/reviewed-question-selection-snapshot'
import { type QuestionSelectionGrader } from '../implementation/question-selection-grader'
import type { QuestionReviewOutcome, QuestionReviewOwner, ReviewQuestionCommand } from '../implementation/question-review-owner'
import type {
  PaperQuestionSuggestion,
  PaperQuestionSuggestionRequest,
  QuestionSupply,
  ReviewedQuestionLessonAvailability,
  ReviewedQuestionPresentation,
  ReviewedQuestionSelection,
  ReviewedQuestionSelectionRequest,
  ReviewedQuestionSupplyResult,
} from '../public/v1/question-supply.interface'
import type { FixPaperQuestionSelectionRequest, FixedPaperQuestionSelection, PaperQuestionSelectionOwner } from '../implementation/paper-question-selection-owner'
import type { LearningRoundQuestionSelectionOwner } from '../implementation/learning-round-question-selection-owner'
import type { LearningAssessmentQuestionSelectionOwner } from '../implementation/learning-assessment-question-selection-owner'
import { isWrittenResponseContent } from '../implementation/written-response-content'
import type {
  ReviewedWholePaperQuestionMatch,
  ReviewedWholePaperQuestionMatchRequest,
  ReviewedWholePaperQuestionSnapshotOwner,
} from '../implementation/reviewed-whole-paper-question-snapshot-owner'
import type { TeacherTaskQuestionSelectionOwner } from '../implementation/teacher-task-question-selection-owner'

type QuestionRow = {
  id: number
  type: string
  title: string
  content: unknown
  correctAnswer: string
  analysis: string | null
  difficulty: number
  chapterId: number | null
  knowledgePointId: number | null
  origin: string
  sourceLabel: string | null
  reviewStatus: string
  reviewVersion: number
  contentHash: string | null
  authoringState: string | null
  status: number
  options: Array<{ label: string; content: string; isCorrect: number }>
  knowledgePoints: Array<{ knowledgePointId: number }>
}

type QuestionSupplyStore = {
  $transaction<T>(work: (tx: QuestionSupplyStore) => Promise<T>): Promise<T>
  question: {
    findMany(args: unknown): Promise<QuestionRow[]>
    findUnique(args: unknown): Promise<QuestionRow | null>
    updateMany(args: unknown): Promise<{ count: number }>
  }
  questionReviewEvent: {
    create(args: unknown): Promise<unknown>
    findUnique(args: unknown): Promise<{ questionId: number; commandHash: string; toStatus: string; reviewVersion: number; contentHash: string } | null>
  }
  questionSelectionDecision: {
    findUnique(args: unknown): Promise<{ id: number; fingerprint: string; selectionRef: string; snapshot: unknown } | null>
    create(args: unknown): Promise<{ id: number; fingerprint: string; selectionRef: string; snapshot: unknown }>
  }
  user: { findUnique(args: unknown): Promise<{ id: number; status: number; roles: Array<{ role: { name: string } }> } | null> }
}

type StoredSnapshot = { policyVersion: 'reviewed-question-selection.v1'; items: ReviewedQuestionPresentation[]; grades: Array<{ questionRef: string; answer: string }> }

/**
 * Production content owner for approved objective questions.  The persisted
 * decision is the immutable selection boundary; the safe projection never
 * includes the grading snapshot held by the question rows.
 */
export class PrismaQuestionSupply implements QuestionSupply, PaperQuestionSelectionOwner, LearningRoundQuestionSelectionOwner, LearningAssessmentQuestionSelectionOwner, ReviewedWholePaperQuestionSnapshotOwner, TeacherTaskQuestionSelectionOwner {
  constructor(private readonly store: QuestionSupplyStore) {}

  async select(request: ReviewedQuestionSelectionRequest): Promise<ReviewedQuestionSupplyResult> {
    const ids = this.validateSelect(request)
    const fingerprint = this.hash({ ...request, excludeQuestionRefs: [...new Set(request.excludeQuestionRefs || [])].sort() })
    try {
      return await this.store.$transaction(async tx => {
        const existing = await tx.questionSelectionDecision.findUnique({ where: { learnerId_businessKey: { learnerId: ids.learnerId, businessKey: request.selectionBusinessKey } } })
        if (existing) return this.readStored(existing, fingerprint)
        const excluded = (request.excludeQuestionRefs || []).map(ref => readCanonicalNumericLearningRef(ref, 'question')).filter((id): id is number => id !== null)
        const candidates = await tx.question.findMany({
          where: {
            reviewStatus: 'approved', status: 1, chapterId: ids.chapterId, knowledgePointId: ids.knowledgePointId,
            OR: [{ authoringState: null }, { authoringState: 'published_ready' }],
            contentHash: { not: null }, sourceLabel: { not: null }, id: { notIn: excluded },
            type: { in: ['choice', 'single_choice', 'multiple_choice', 'true_false', 'fill_blank'] },
          },
          select: {
            id: true, type: true, title: true, content: true, correctAnswer: true, analysis: true, difficulty: true, chapterId: true, knowledgePointId: true,
            origin: true, sourceLabel: true, reviewStatus: true, reviewVersion: true, contentHash: true, authoringState: true, status: true,
            options: { select: { label: true, content: true, isCorrect: true }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] },
            knowledgePoints: { select: { knowledgePointId: true } },
          },
        })
        const usable = candidates.filter(item => this.isUsable(item, ids))
          .sort((left, right) => Math.abs(left.difficulty - request.targetDifficulty) - Math.abs(right.difficulty - request.targetDifficulty) || left.id - right.id)
        if (usable.length < request.count) return { status: 'insufficient', required: request.count, available: usable.length }
        const items = usable.slice(0, request.count).map(item => this.presentation(item))
        const snapshot: StoredSnapshot = { policyVersion: 'reviewed-question-selection.v1', items, grades: usable.slice(0, request.count).map(item => ({ questionRef: `question:${item.id}`, answer: item.correctAnswer })) }
        const selectionRef = `question-selection:${this.hash({ learnerRef: request.learnerRef, businessKey: request.selectionBusinessKey }).slice(0, 40)}`
        const created = await tx.questionSelectionDecision.create({ data: {
          learnerId: ids.learnerId, businessKey: request.selectionBusinessKey, fingerprint, selectionRef, policyVersion: snapshot.policyVersion, snapshot,
        } })
        return this.readStored(created, fingerprint)
      })
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      if ((error as { code?: unknown })?.code === 'P2002') {
        const existing = await this.store.questionSelectionDecision.findUnique({ where: { learnerId_businessKey: { learnerId: ids.learnerId, businessKey: request.selectionBusinessKey } } })
        if (existing) return this.readStored(existing, fingerprint)
      }
      throw new LearningCoreError('dependency_unavailable', '题目供给暂时不可用')
    }
  }

  async selectForTeacherTask(request: Parameters<TeacherTaskQuestionSelectionOwner['selectForTeacherTask']>[0]) {
    const learnerId = readCanonicalNumericLearningRef(request?.anchorLearnerRef, 'student')
    const lessonId = readCanonicalNumericLearningRef(request?.lessonRef, 'lesson')
    const knowledgePointId = readCanonicalNumericLearningRef(request?.knowledgePointRef, 'knowledge-point')
    if (learnerId === null || lessonId === null || knowledgePointId === null
      || !Number.isSafeInteger(request?.count) || request.count < 1 || request.count > 8
      || !this.bounded(request.selectionBusinessKey, 160)
      || (request.questionRefs !== undefined && (request.questionRefs.length !== request.count || new Set(request.questionRefs).size !== request.questionRefs.length
        || request.questionRefs.some(ref => readCanonicalNumericLearningRef(ref, 'question') === null)))) {
      throw new LearningCoreError('invalid_command', '教师任务选题请求格式错误')
    }
    if (request.questionRefs !== undefined) return this.selectExactForTeacherTask(request)
    const selected = await this.select({
      requesterRef: request.anchorLearnerRef,
      learnerRef: request.anchorLearnerRef,
      chapterRef: `chapter:${lessonId}`,
      knowledgePointRef: `knowledge-point:${knowledgePointId}`,
      targetDifficulty: 2,
      count: request.count,
      purpose: 'targeted_practice',
      selectionBusinessKey: request.selectionBusinessKey,
    })
    if (selected.status === 'insufficient') return selected
    const decision = await this.store.questionSelectionDecision.findUnique({
      where: { selectionRef: selected.selectionRef },
      select: { fingerprint: true, selectionRef: true, snapshot: true },
    })
    if (!decision || decision.selectionRef !== selected.selectionRef) {
      throw new LearningCoreError('dependency_unavailable', '教师任务题组快照暂时不可用')
    }
    const snapshot = decodeReviewedQuestionSelectionSnapshot(decision.snapshot)
    return {
      status: 'ready' as const,
      selectionRef: selected.selectionRef,
      items: snapshot.items,
      gradingSnapshot: snapshot.grades.map(item => ({ questionRef: item.questionRef, correctAnswer: item.answer })),
    }
  }

  private async selectExactForTeacherTask(request: Parameters<TeacherTaskQuestionSelectionOwner['selectForTeacherTask']>[0]) {
    const learnerId = readCanonicalNumericLearningRef(request.anchorLearnerRef, 'student')!
    const lessonId = readCanonicalNumericLearningRef(request.lessonRef, 'lesson')!
    const knowledgePointId = readCanonicalNumericLearningRef(request.knowledgePointRef, 'knowledge-point')!
    const ids = request.questionRefs!.map(ref => readCanonicalNumericLearningRef(ref, 'question')!)
    const fingerprint = this.hash({
      anchorLearnerRef: request.anchorLearnerRef, lessonRef: request.lessonRef, knowledgePointRef: request.knowledgePointRef,
      count: request.count, selectionBusinessKey: request.selectionBusinessKey, questionRefs: request.questionRefs,
    })
    try {
      return await this.store.$transaction(async tx => {
        const existing = await tx.questionSelectionDecision.findUnique({ where: { learnerId_businessKey: { learnerId, businessKey: request.selectionBusinessKey } } })
        if (existing) return this.toTeacherTaskSelection(existing, fingerprint)
        const candidates = await tx.question.findMany({
          where: { id: { in: ids }, reviewStatus: 'approved', status: 1, chapterId: lessonId, knowledgePointId,
            OR: [{ authoringState: null }, { authoringState: 'published_ready' }], contentHash: { not: null }, sourceLabel: { not: null },
            type: { in: ['choice', 'single_choice', 'multiple_choice', 'true_false', 'fill_blank'] },
          },
          select: {
            id: true, type: true, title: true, content: true, correctAnswer: true, analysis: true, difficulty: true, chapterId: true, knowledgePointId: true,
            origin: true, sourceLabel: true, reviewStatus: true, reviewVersion: true, contentHash: true, authoringState: true, status: true,
            options: { select: { label: true, content: true, isCorrect: true }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] },
            knowledgePoints: { select: { knowledgePointId: true } },
          },
        })
        const byId = new Map(candidates.filter(item => this.isUsable(item, { chapterId: lessonId, knowledgePointId })).map(item => [item.id, item]))
        const selected = ids.map(id => byId.get(id)).filter((item): item is QuestionRow => item !== undefined)
        if (selected.length !== request.count) return { status: 'insufficient' as const, required: request.count, available: selected.length }
        const items = selected.map(item => this.presentation(item))
        const snapshot: StoredSnapshot = { policyVersion: 'reviewed-question-selection.v1', items, grades: selected.map(item => ({ questionRef: `question:${item.id}`, answer: item.correctAnswer })) }
        const selectionRef = `question-selection:${this.hash({ learnerRef: request.anchorLearnerRef, businessKey: request.selectionBusinessKey }).slice(0, 40)}`
        const created = await tx.questionSelectionDecision.create({ data: { learnerId, businessKey: request.selectionBusinessKey, fingerprint, selectionRef, policyVersion: snapshot.policyVersion, snapshot } })
        return this.toTeacherTaskSelection(created, fingerprint)
      })
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      if ((error as { code?: unknown })?.code === 'P2002') {
        const existing = await this.store.questionSelectionDecision.findUnique({ where: { learnerId_businessKey: { learnerId, businessKey: request.selectionBusinessKey } } })
        if (existing) return this.toTeacherTaskSelection(existing, fingerprint)
      }
      throw new LearningCoreError('dependency_unavailable', '教师任务题组暂时不可用')
    }
  }

  private toTeacherTaskSelection(row: { fingerprint: string; selectionRef: string; snapshot: unknown }, fingerprint: string) {
    const selected = this.readStored(row, fingerprint)
    const snapshot = decodeReviewedQuestionSelectionSnapshot(row.snapshot)
    return { status: 'ready' as const, selectionRef: selected.selectionRef, items: selected.items,
      gradingSnapshot: snapshot.grades.map(item => ({ questionRef: item.questionRef, correctAnswer: item.answer })) }
  }

  /** Private round composition: selection is persisted by LearningRound, not QuestionSupply. */
  async selectForLearningRound(request: Parameters<LearningRoundQuestionSelectionOwner['selectForLearningRound']>[0]) {
    const learnerId = readCanonicalNumericLearningRef(request.learnerRef, 'student')
    const lessonId = readCanonicalNumericLearningRef(request.lessonRef, 'lesson')
    const knowledgePointId = readCanonicalNumericLearningRef(request.knowledgePointRef, 'knowledge-point')
    if (learnerId === null || lessonId === null || knowledgePointId === null || !this.bounded(request.selectionBusinessKey, 160)
      || (request.excludeQuestionRefs !== undefined && request.excludeQuestionRefs.some(ref => readCanonicalNumericLearningRef(ref, 'question') === null))) {
      throw new LearningCoreError('invalid_command', '学习轮次题目选择请求无效')
    }
    try {
      const excluded = [...new Set(request.excludeQuestionRefs || [])].map(ref => readCanonicalNumericLearningRef(ref, 'question')!)
      const candidates = await this.store.question.findMany({
        where: {
          reviewStatus: 'approved', status: 1, chapterId: lessonId, knowledgePointId, id: { notIn: excluded },
          OR: [{ authoringState: null }, { authoringState: 'published_ready' }],
          contentHash: { not: null }, sourceLabel: { not: null },
          type: { in: ['choice', 'single_choice', 'multiple_choice', 'true_false', 'fill_blank'] },
        },
        select: {
          id: true, type: true, title: true, content: true, correctAnswer: true, analysis: true, difficulty: true, chapterId: true, knowledgePointId: true,
          origin: true, sourceLabel: true, reviewStatus: true, reviewVersion: true, contentHash: true, authoringState: true, status: true,
          options: { select: { label: true, content: true, isCorrect: true }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] },
          knowledgePoints: { select: { knowledgePointId: true } },
        },
      })
      const selected = candidates
        .filter(item => this.isUsable(item, { chapterId: lessonId, knowledgePointId }))
        .sort((left, right) => Math.abs(left.difficulty - 2) - Math.abs(right.difficulty - 2) || left.id - right.id)
        .slice(0, 3)
      if (selected.length !== 3) {
        throw new LearningCoreError('dependency_unavailable', '题库暂不足以生成本轮三题微测')
      }
      const fingerprint = this.hash({
        learnerRef: request.learnerRef,
        selectionBusinessKey: request.selectionBusinessKey,
        excluded,
        questions: selected.map(item => [item.id, item.reviewVersion, item.contentHash]),
      })
      return {
        selectionRef: `learning-round-selection:${fingerprint.slice(0, 40)}`,
        items: selected.map(item => this.presentation(item)),
        gradingSnapshot: selected.map(item => ({ questionRef: `question:${item.id}`, correctAnswer: item.correctAnswer })),
      }
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '学习轮次题目供给暂时不可用')
    }
  }

  /** Private assessment composition. LearningAssessment persists the returned immutable snapshot. */
  async selectForLearningAssessment(request: Parameters<LearningAssessmentQuestionSelectionOwner['selectForLearningAssessment']>[0]) {
    const ids = this.validateLearningAssessmentSelection(request)
    try {
      const candidates = await this.store.question.findMany({
        where: {
          reviewStatus: 'approved', status: 1, chapterId: ids.lessonId, knowledgePointId: ids.knowledgePointId,
          OR: [{ authoringState: null }, { authoringState: 'published_ready' }],
          contentHash: { not: null }, sourceLabel: { not: null },
          type: { in: ['choice', 'single_choice', 'multiple_choice', 'true_false', 'fill_blank', 'written_response'] },
        },
        select: {
          id: true, type: true, title: true, content: true, correctAnswer: true, analysis: true, difficulty: true, chapterId: true, knowledgePointId: true,
          origin: true, sourceLabel: true, reviewStatus: true, reviewVersion: true, contentHash: true, authoringState: true, status: true,
          options: { select: { label: true, content: true, isCorrect: true }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] },
          knowledgePoints: { select: { knowledgePointId: true } },
        },
      })
      const usable = candidates
        .filter(item => this.isUsable(item, { chapterId: ids.lessonId, knowledgePointId: ids.knowledgePointId }))
        .sort((left, right) => Math.abs(left.difficulty - 2) - Math.abs(right.difficulty - 2) || left.id - right.id)
      const selected = request.kind === 'pre_class'
        ? usable.filter(item => ['choice', 'single_choice', 'multiple_choice', 'true_false', 'fill_blank'].includes(item.type)).slice(0, 3)
        : this.postClassAssessmentSelection(usable)
      const expected = request.kind === 'pre_class' ? 3 : 5
      if (selected.length !== expected) {
        throw new LearningCoreError('dependency_unavailable', request.kind === 'pre_class'
          ? '题库暂不足以生成三题课前小测'
          : '题库暂不足以生成两道选择、两道填空和一道解答题的课后测')
      }
      const fingerprint = this.hash({
        learnerRef: request.learnerRef, lessonRef: request.lessonRef, knowledgePointRef: request.knowledgePointRef,
        kind: request.kind, selectionBusinessKey: request.selectionBusinessKey,
        questions: selected.map(item => [item.id, item.reviewVersion, item.contentHash]),
      })
      return {
        selectionRef: `learning-assessment-selection:${fingerprint.slice(0, 40)}`,
        items: selected.map(item => this.presentation(item)),
        gradingSnapshot: selected.map(item => item.type === 'written_response'
          ? {
              questionRef: `question:${item.id}`, kind: 'written_response' as const, correctAnswer: item.correctAnswer,
              scoringRubric: [...(item.content as { scoringRubric: Array<{ criterion: string; points: number }> }).scoringRubric],
            }
          : { questionRef: `question:${item.id}`, kind: 'objective' as const, correctAnswer: item.correctAnswer }),
      }
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '课前课后测题目供给暂时不可用')
    }
  }

  async selectForLessonPostClass(request: Parameters<LearningAssessmentQuestionSelectionOwner['selectForLessonPostClass']>[0]) {
    const ids = this.validateLessonPostClassSelection(request)
    try {
      const candidates = await this.store.question.findMany({
        where: {
          reviewStatus: 'approved', status: 1, chapterId: ids.lessonId, knowledgePointId: { in: ids.knowledgePointIds },
          OR: [{ authoringState: null }, { authoringState: 'published_ready' }],
          contentHash: { not: null }, sourceLabel: { not: null },
          type: { in: ['choice', 'single_choice', 'multiple_choice', 'true_false', 'fill_blank', 'written_response'] },
        },
        select: {
          id: true, type: true, title: true, content: true, correctAnswer: true, analysis: true, difficulty: true, chapterId: true, knowledgePointId: true,
          origin: true, sourceLabel: true, reviewStatus: true, reviewVersion: true, contentHash: true, authoringState: true, status: true,
          options: { select: { label: true, content: true, isCorrect: true }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] },
          knowledgePoints: { select: { knowledgePointId: true } },
        },
      })
      const usable = candidates
        .filter(item => this.isUsable(item, { chapterId: ids.lessonId, knowledgePointId: item.knowledgePointId })
          && !ids.excludeQuestionIds.has(item.id))
        .sort((left, right) => this.kpOrder(ids.knowledgePointIds, left) - this.kpOrder(ids.knowledgePointIds, right)
          || Math.abs(left.difficulty - 2) - Math.abs(right.difficulty - 2) || left.id - right.id)
      const selected = this.lessonPostClassComposition(usable, ids.knowledgePointIds)
      if (selected.length < 3) {
        throw new LearningCoreError('dependency_unavailable', '题库暂不足以生成整课课后小测（需至少 3 题），请等待老师补充题库')
      }
      const fingerprint = this.hash({
        learnerRef: request.learnerRef, lessonRef: request.lessonRef, knowledgePointRefs: request.knowledgePointRefs,
        excludeQuestionRefs: request.excludeQuestionRefs, selectionBusinessKey: request.selectionBusinessKey,
        questions: selected.map(item => [item.id, item.reviewVersion, item.contentHash]),
      })
      return {
        selectionRef: `learning-assessment-selection:${fingerprint.slice(0, 40)}`,
        items: selected.map(item => this.presentation(item)),
        gradingSnapshot: selected.map(item => item.type === 'written_response'
          ? {
              questionRef: `question:${item.id}`, kind: 'written_response' as const, correctAnswer: item.correctAnswer,
              scoringRubric: [...(item.content as { scoringRubric: Array<{ criterion: string; points: number }> }).scoringRubric],
            }
          : { questionRef: `question:${item.id}`, kind: 'objective' as const, correctAnswer: item.correctAnswer }),
      }
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '整课课后测题目供给暂时不可用')
    }
  }

  private lessonPostClassComposition(candidates: QuestionRow[], knowledgePointIds: number[]) {
    const picked: QuestionRow[] = []
    const used = new Set<number>()
    const objective = (item: QuestionRow) => ['choice', 'single_choice', 'multiple_choice', 'true_false'].includes(item.type)
    const choiceBudget = 2
    const fillBudget = 2
    for (const type of ['objective', 'fill_blank'] as const) {
      for (const knowledgePointId of knowledgePointIds) {
        const budget = type === 'objective' ? choiceBudget : fillBudget
        const taken = picked.filter(item => type === 'objective' ? objective(item) : item.type === 'fill_blank').length
        if (taken >= budget) break
        const found = candidates.find(item => !used.has(item.id) && item.knowledgePointId === knowledgePointId
          && (type === 'objective' ? objective(item) : item.type === 'fill_blank'))
        if (found) { used.add(found.id); picked.push(found) }
      }
    }
    const written = candidates.find(item => !used.has(item.id) && item.type === 'written_response' && isWrittenResponseContent(item.content))
    if (written) { used.add(written.id); picked.push(written) }
    return picked.slice(0, 5)
  }

  private kpOrder(knowledgePointIds: number[], item: QuestionRow) {
    const index = knowledgePointIds.indexOf(item.knowledgePointId ?? -1)
    return index === -1 ? knowledgePointIds.length : index
  }

  private validateLessonPostClassSelection(request: Parameters<LearningAssessmentQuestionSelectionOwner['selectForLessonPostClass']>[0]) {
    const learnerId = readCanonicalNumericLearningRef(request?.learnerRef, 'student')
    const lessonId = readCanonicalNumericLearningRef(request?.lessonRef, 'lesson')
    if (learnerId === null || lessonId === null || !Array.isArray(request?.knowledgePointRefs) || request.knowledgePointRefs.length < 1 || request.knowledgePointRefs.length > 20
      || !Array.isArray(request?.excludeQuestionRefs) || request.excludeQuestionRefs.length > 50
      || !this.bounded(request?.selectionBusinessKey, 160)) {
      throw new LearningCoreError('invalid_command', '整课课后测题目选择请求格式错误')
    }
    const knowledgePointIds: number[] = []
    for (const ref of request.knowledgePointRefs) {
      const id = readCanonicalNumericLearningRef(ref, 'knowledge-point')
      if (id === null || knowledgePointIds.includes(id)) throw new LearningCoreError('invalid_command', '整课课后测知识点引用不合法')
      knowledgePointIds.push(id)
    }
    const excludeQuestionIds = new Set<number>()
    for (const ref of request.excludeQuestionRefs) {
      const id = readCanonicalNumericLearningRef(ref, 'question')
      if (id === null) throw new LearningCoreError('invalid_command', '整课课后测排除题目引用不合法')
      excludeQuestionIds.add(id)
    }
    return { learnerId, lessonId, knowledgePointIds, excludeQuestionIds }
  }

  async suggestForPaperCandidate(request: PaperQuestionSuggestionRequest): Promise<PaperQuestionSuggestion[]> {
    const ids = this.validatePaperSuggestion(request)
    try {
      const candidates = await this.store.question.findMany({
        where: {
          reviewStatus: 'approved', status: 1, chapterId: ids.lessonId,
          OR: [{ authoringState: null }, { authoringState: 'published_ready' }],
          contentHash: { not: null }, sourceLabel: { not: null },
          type: { in: ['choice', 'single_choice', 'multiple_choice', 'true_false', 'fill_blank'] },
        },
        select: {
          id: true, type: true, title: true, content: true, correctAnswer: true, analysis: true, difficulty: true, chapterId: true, knowledgePointId: true,
          origin: true, sourceLabel: true, reviewStatus: true, reviewVersion: true, contentHash: true, authoringState: true, status: true,
          options: { select: { label: true, content: true, isCorrect: true }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] },
          knowledgePoints: { select: { knowledgePointId: true } },
        },
      })
      const recognized = this.normalize(request.recognizedText)
      return candidates
        .filter(question => this.isUsable(question, { chapterId: ids.lessonId, knowledgePointId: question.knowledgePointId })
          && this.normalize(question.title) === recognized)
        .sort((left, right) => left.id - right.id)
        .slice(0, request.limit)
        .map(question => ({
          suggestionRef: `paper-question-suggestion:${this.hash({ lessonRef: request.lessonRef, candidateRef: request.candidateRef, questionId: question.id, reviewVersion: question.reviewVersion, contentHash: question.contentHash }).slice(0, 40)}`,
          sourceLabel: question.sourceLabel as string,
          type: question.type,
          stem: question.title,
          options: question.options.map(option => ({ label: option.label, content: option.content })),
        }))
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '试卷题目匹配暂时不可用')
    }
  }

  /**
   * Whole-paper matching is intentionally one item at a time. Exact canonical
   * text is required and ambiguity fails closed, so a later authoring change
   * can never silently alter an already persisted item snapshot.
   */
  async matchReviewedWholePaperQuestion(request: ReviewedWholePaperQuestionMatchRequest): Promise<ReviewedWholePaperQuestionMatch> {
    const lessonId = this.validateReviewedWholePaperMatch(request)
    try {
      const candidates = await this.store.question.findMany({
        where: {
          reviewStatus: 'approved', status: 1, chapterId: lessonId,
          OR: [{ authoringState: null }, { authoringState: 'published_ready' }],
          contentHash: { not: null }, sourceLabel: { not: null },
          type: { in: ['choice', 'single_choice', 'multiple_choice', 'true_false', 'fill_blank'] },
        },
        select: {
          id: true, type: true, title: true, content: true, correctAnswer: true, analysis: true, difficulty: true, chapterId: true, knowledgePointId: true,
          origin: true, sourceLabel: true, reviewStatus: true, reviewVersion: true, contentHash: true, authoringState: true, status: true,
          options: { select: { label: true, content: true, isCorrect: true }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] },
          knowledgePoints: { select: { knowledgePointId: true } },
        },
      })
      const matched = candidates.filter(question => this.isUsable(question, { chapterId: lessonId, knowledgePointId: question.knowledgePointId })
        && this.normalize(question.title) === this.normalize(request.questionText))
      if (matched.length !== 1) return { kind: 'unmatched' }
      const question = matched[0]
      if (question.knowledgePointId === null) return { kind: 'unmatched' }
      const answerRuleHash = this.hash({
        policyVersion: 'reviewed-whole-paper-answer-rule.v1', questionRef: `question:${question.id}`,
        snapshotVersion: question.reviewVersion, correctAnswer: this.normalize(question.correctAnswer),
      })
      return {
        kind: 'matched', questionRef: `question:${question.id}`, snapshotRef: `question-snapshot:${question.id}:${question.reviewVersion}`,
        snapshotVersion: question.reviewVersion, snapshotHash: question.contentHash as string, answerRuleHash,
        lessonRef: request.lessonRef, knowledgePointRef: `knowledge-point:${question.knowledgePointId}`,
        answerIsCorrect: this.normalize(question.correctAnswer) === this.normalize(request.studentAnswer),
      }
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '整卷题目匹配暂时不可用')
    }
  }

  async countAvailableForLessons(request: { lessonRefs: string[] }): Promise<ReviewedQuestionLessonAvailability[]> {
    const lessonIds = this.validateLessonAvailability(request)
    if (lessonIds.length === 0) return []
    try {
      const candidates = await this.store.question.findMany({
        where: {
          reviewStatus: 'approved', status: 1, chapterId: { in: lessonIds },
          OR: [{ authoringState: null }, { authoringState: 'published_ready' }],
          contentHash: { not: null }, sourceLabel: { not: null },
          type: { in: ['choice', 'single_choice', 'multiple_choice', 'true_false', 'fill_blank'] },
        },
        select: {
          id: true, type: true, title: true, content: true, correctAnswer: true, analysis: true, difficulty: true, chapterId: true, knowledgePointId: true,
          origin: true, sourceLabel: true, reviewStatus: true, reviewVersion: true, contentHash: true, authoringState: true, status: true,
          options: { select: { label: true, content: true, isCorrect: true }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] },
          knowledgePoints: { select: { knowledgePointId: true } },
        },
      })
      const counts = new Map<number, number>(lessonIds.map(id => [id, 0]))
      for (const question of candidates) {
        if (question.chapterId === null || question.knowledgePointId === null) continue
        if (this.isUsable(question, { chapterId: question.chapterId, knowledgePointId: question.knowledgePointId })) {
          counts.set(question.chapterId, (counts.get(question.chapterId) ?? 0) + 1)
        }
      }
      return lessonIds.map(lessonId => ({ lessonRef: `lesson:${lessonId}`, availableQuestionCount: counts.get(lessonId) ?? 0 }))
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '题目可用数量暂时不可用')
    }
  }

  async fixPaperSelection(request: FixPaperQuestionSelectionRequest): Promise<FixedPaperQuestionSelection> {
    const ids = this.validatePaperSelection(request)
    const fingerprint = this.hash(request)
    try {
      return await this.store.$transaction(async tx => {
        const existing = await tx.questionSelectionDecision.findUnique({ where: { learnerId_businessKey: { learnerId: ids.learnerId, businessKey: request.selectionBusinessKey } } })
        if (existing) {
          const stored = this.readStored(existing, fingerprint)
          return { selectionRef: stored.selectionRef, items: stored.items }
        }
        const questions = await tx.question.findMany({ where: { reviewStatus: 'approved', status: 1, chapterId: ids.lessonId, contentHash: { not: null }, sourceLabel: { not: null }, type: { in: ['choice', 'single_choice', 'multiple_choice', 'true_false', 'fill_blank'] }, OR: [{ authoringState: null }, { authoringState: 'published_ready' }] }, select: { id: true, type: true, title: true, content: true, correctAnswer: true, analysis: true, difficulty: true, chapterId: true, knowledgePointId: true, origin: true, sourceLabel: true, reviewStatus: true, reviewVersion: true, contentHash: true, authoringState: true, status: true, options: { select: { label: true, content: true, isCorrect: true }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] }, knowledgePoints: { select: { knowledgePointId: true } } } })
        const items = request.choices.map(choice => {
          const question = questions.find(item => this.isUsable(item, { chapterId: ids.lessonId, knowledgePointId: item.knowledgePointId }) && this.normalize(item.title) === this.normalize(choice.recognizedText) && `paper-question-suggestion:${this.hash({ lessonRef: request.lessonRef, candidateRef: choice.candidateRef, questionId: item.id, reviewVersion: item.reviewVersion, contentHash: item.contentHash }).slice(0, 40)}` === choice.suggestionRef)
          if (!question) throw new LearningCoreError('invalid_state', '试卷题目建议已失效')
          return question
        })
        if (new Set(items.map(item => item.id)).size !== 3) throw new LearningCoreError('invalid_command', '试卷题目不能重复')
        const presentations = items.map(item => this.presentation(item))
        const snapshot: StoredSnapshot = { policyVersion: 'reviewed-question-selection.v1', items: presentations, grades: items.map(item => ({ questionRef: `question:${item.id}`, answer: item.correctAnswer })) }
        const selectionRef = `question-selection:${this.hash({ learnerRef: request.learnerRef, businessKey: request.selectionBusinessKey }).slice(0, 40)}`
        const created = await tx.questionSelectionDecision.create({ data: { learnerId: ids.learnerId, businessKey: request.selectionBusinessKey, fingerprint, selectionRef, policyVersion: snapshot.policyVersion, snapshot } })
        const stored = this.readStored(created, fingerprint)
        return { selectionRef: stored.selectionRef, items: stored.items }
      })
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      if ((error as { code?: unknown })?.code === 'P2002') {
        const existing = await this.store.questionSelectionDecision.findUnique({ where: { learnerId_businessKey: { learnerId: ids.learnerId, businessKey: request.selectionBusinessKey } } })
        if (existing) {
          const stored = this.readStored(existing, fingerprint)
          return { selectionRef: stored.selectionRef, items: stored.items }
        }
      }
      throw new LearningCoreError('dependency_unavailable', '试卷题目选择暂时不可用')
    }
  }

  async reviewInternal(command: ReviewQuestionCommand): Promise<QuestionReviewOutcome> {
    const actorId = readCanonicalNumericLearningRef(command.actorRef, 'admin')
    const questionId = readCanonicalNumericLearningRef(command.questionRef, 'question')
    if (actorId === null || questionId === null || !Number.isSafeInteger(command.expectedReviewVersion) || command.expectedReviewVersion < 0 || !['approve', 'reject', 'retire'].includes(command.decision) || !this.bounded(command.idempotencyKey, 160) || (command.reason !== undefined && !this.bounded(command.reason, 500))) {
      throw new LearningCoreError('invalid_command', '题目审核请求格式错误')
    }
    const commandHash = this.hash({ questionRef: command.questionRef, decision: command.decision, expectedReviewVersion: command.expectedReviewVersion, reason: command.reason?.trim() || null })
    try {
      return await this.store.$transaction(async tx => {
        const reviewer = await tx.user.findUnique({ where: { id: actorId }, select: { id: true, status: true, roles: { select: { role: { select: { name: true } } } } } })
        if (!reviewer || reviewer.status !== 1 || !reviewer.roles.some(item => item.role.name === 'admin_super')) throw new LearningCoreError('forbidden', '无权审核题目')
        const receipt = await tx.questionReviewEvent.findUnique({ where: { adminRef_idempotencyKey: { adminRef: command.actorRef, idempotencyKey: command.idempotencyKey } } })
        if (receipt) {
          if (receipt.commandHash !== commandHash) throw new LearningCoreError('idempotency_conflict', '题目审核幂等键与已有请求冲突')
          return { questionRef: `question:${receipt.questionId}`, reviewStatus: receipt.toStatus as QuestionReviewOutcome['reviewStatus'], reviewVersion: receipt.reviewVersion, contentHash: receipt.contentHash }
        }
        const current = await tx.question.findUnique({ where: { id: questionId }, select: {
          id: true, type: true, title: true, content: true, correctAnswer: true, analysis: true, difficulty: true, chapterId: true, knowledgePointId: true, origin: true,
          sourceLabel: true, reviewStatus: true, reviewVersion: true, contentHash: true, authoringState: true, status: true,
          options: { select: { label: true, content: true, isCorrect: true }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] }, knowledgePoints: { select: { knowledgePointId: true } },
        } })
        if (!current || current.origin === PRIVATE_COACH_CARD_ORIGIN) throw new LearningCoreError('not_found', '题目不存在')
        if (current.reviewVersion !== command.expectedReviewVersion) throw new LearningCoreError('invalid_state', '题目审核版本已变化')
        const contentHash = this.contentHash(current)
        const status = command.decision === 'approve' ? 'approved' : command.decision === 'reject' ? 'rejected' : 'retired'
        if (status === 'approved' && !this.isUsable({ ...current, reviewStatus: 'approved', contentHash }, { chapterId: current.chapterId, knowledgePointId: current.knowledgePointId })) {
          throw new LearningCoreError('invalid_state', '题目不完整，无法审核通过')
        }
        const updated = await tx.question.updateMany({ where: { id: questionId, reviewVersion: command.expectedReviewVersion }, data: { reviewStatus: status, reviewedById: actorId, reviewedAt: new Date(), reviewVersion: { increment: 1 }, contentHash } })
        if (updated.count !== 1) throw new LearningCoreError('invalid_state', '题目审核版本已变化')
        const reviewVersion = command.expectedReviewVersion + 1
        await tx.questionReviewEvent.create({ data: { questionId, fromStatus: current.reviewStatus, toStatus: status, contentHash, reviewVersion, adminId: actorId, adminRef: command.actorRef, reason: command.reason?.trim() || null, idempotencyKey: command.idempotencyKey, commandHash } })
        return { questionRef: command.questionRef, reviewStatus: status, reviewVersion, contentHash }
      })
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '题目审核暂时不可用')
    }
  }

  private readStored(row: { fingerprint: string; selectionRef: string; snapshot: unknown }, fingerprint: string): ReviewedQuestionSelection {
    if (row.fingerprint !== fingerprint) throw new LearningCoreError('idempotency_conflict', '题目选择幂等键与已有请求冲突')
    if (!/^question-selection:[a-f0-9]{40}$/.test(row.selectionRef)) throw new LearningCoreError('invalid_state', '题目选择快照损坏')
    const snapshot = decodeReviewedQuestionSelectionSnapshot(row.snapshot)
    return { status: 'ready', selectionRef: row.selectionRef, policyVersion: snapshot.policyVersion, items: snapshot.items }
  }

  private validateSelect(request: ReviewedQuestionSelectionRequest) {
    const excluded = request.excludeQuestionRefs ?? []
    const requesterStudentId = readCanonicalNumericLearningRef(request.requesterRef, 'student')
    const learnerId = readCanonicalNumericLearningRef(request.learnerRef, 'student')
    const chapterId = readCanonicalNumericLearningRef(request.chapterRef, 'chapter')
    const knowledgePointId = readCanonicalNumericLearningRef(request.knowledgePointRef, 'knowledge-point')
    if (requesterStudentId === null || requesterStudentId !== learnerId
      || learnerId === null || chapterId === null || knowledgePointId === null
      || ![1, 2, 3].includes(request.targetDifficulty) || !Number.isSafeInteger(request.count) || request.count < 1 || request.count > 8
      || !['targeted_practice', 'paper_assessment'].includes(request.purpose) || !this.bounded(request.selectionBusinessKey, 160) || !Array.isArray(excluded) || excluded.some(ref => readCanonicalNumericLearningRef(ref, 'question') === null)) throw new LearningCoreError('invalid_command', '题目选择请求格式错误')
    return { learnerId, chapterId, knowledgePointId }
  }
  private validateLearningAssessmentSelection(request: Parameters<LearningAssessmentQuestionSelectionOwner['selectForLearningAssessment']>[0]) {
    const learnerId = readCanonicalNumericLearningRef(request?.learnerRef, 'student')
    const lessonId = readCanonicalNumericLearningRef(request?.lessonRef, 'lesson')
    const knowledgePointId = readCanonicalNumericLearningRef(request?.knowledgePointRef, 'knowledge-point')
    if (learnerId === null || lessonId === null || knowledgePointId === null
      || !['pre_class', 'post_class'].includes(request?.kind || '') || !this.bounded(request?.selectionBusinessKey, 160)) {
      throw new LearningCoreError('invalid_command', '课前课后测题目选择请求格式错误')
    }
    return { learnerId, lessonId, knowledgePointId }
  }

  private validatePaperSuggestion(request: PaperQuestionSuggestionRequest) {
    const requesterStudentId = readCanonicalNumericLearningRef(request.requesterRef, 'student')
    const learnerId = readCanonicalNumericLearningRef(request.learnerRef, 'student')
    const lessonId = readCanonicalNumericLearningRef(request.lessonRef, 'lesson')
    if (requesterStudentId === null || requesterStudentId !== learnerId || learnerId === null || lessonId === null
      || !/^ocr-candidate:[1-9]\d*$/.test(request.candidateRef) || !this.bounded(request.recognizedText, 4000)
      || !Number.isSafeInteger(request.limit) || request.limit < 1 || request.limit > 5) {
      throw new LearningCoreError('invalid_command', '试卷题目匹配请求格式错误')
    }
    return { lessonId }
  }
  private validateReviewedWholePaperMatch(request: ReviewedWholePaperQuestionMatchRequest) {
    const lessonId = readCanonicalNumericLearningRef(request?.lessonRef, 'lesson')
    if (!/^teacher:[1-9]\d*$/.test(request?.teacherRef || '') || !/^student:[1-9]\d*$/.test(request?.learnerRef || '')
      || !/^class:[1-9]\d*$/.test(request?.classRef || '') || !/^course:[1-9]\d*$/.test(request?.courseRef || '')
      || !/^course-content-binding:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(request?.bindingRef || '')
      || lessonId === null || !this.bounded(request.questionText, 20_000) || !this.bounded(request.studentAnswer, 4_000)) {
      throw new LearningCoreError('invalid_command', '整卷题目匹配请求格式错误')
    }
    return lessonId
  }
  private validateLessonAvailability(request: { lessonRefs: string[] }): number[] {
    if (!Array.isArray(request?.lessonRefs) || request.lessonRefs.length > 500) {
      throw new LearningCoreError('invalid_command', '题目可用数量请求格式错误')
    }
    const ids = request.lessonRefs.map(ref => readCanonicalNumericLearningRef(ref, 'lesson'))
    if (ids.some((id): id is null => id === null) || new Set(ids).size !== ids.length) {
      throw new LearningCoreError('invalid_command', '题目可用数量请求格式错误')
    }
    return ids as number[]
  }
  private validatePaperSelection(request: FixPaperQuestionSelectionRequest) {
    const learnerId = readCanonicalNumericLearningRef(request.learnerRef, 'student')
    const requesterId = readCanonicalNumericLearningRef(request.requesterRef, 'student')
    const lessonId = readCanonicalNumericLearningRef(request.lessonRef, 'lesson')
    if (learnerId === null || requesterId !== learnerId || lessonId === null || !/^paper-assessment:[1-9]\d*$/.test(request.attemptRef) || !this.bounded(request.selectionBusinessKey, 160) || request.choices.length !== 3 || new Set(request.choices.map(item => item.candidateRef)).size !== 3 || request.choices.some(item => !/^ocr-candidate:[1-9]\d*$/.test(item.candidateRef) || !/^paper-question-suggestion:[a-f0-9]{40}$/.test(item.suggestionRef) || !this.bounded(item.recognizedText, 4000))) throw new LearningCoreError('invalid_command', '试卷题目选择请求格式错误')
    return { learnerId, lessonId }
  }

  private isUsable(question: QuestionRow, scope: { chapterId: number | null; knowledgePointId: number | null }) {
    const hasPrimary = question.knowledgePointId !== null && question.knowledgePointId === scope.knowledgePointId && question.knowledgePoints.some(item => item.knowledgePointId === question.knowledgePointId)
    return question.origin !== PRIVATE_COACH_CARD_ORIGIN
      && (question.authoringState === null || question.authoringState === 'published_ready')
      && question.reviewStatus === 'approved' && question.status === 1 && question.chapterId === scope.chapterId && hasPrimary
      && isCompleteReviewedQuestionContent(question) && Boolean(question.contentHash)
      && question.contentHash === this.contentHash(question)
  }
  private postClassAssessmentSelection(candidates: QuestionRow[]) {
    const choices = candidates.filter(item => ['choice', 'single_choice', 'multiple_choice', 'true_false'].includes(item.type)).slice(0, 2)
    const blanks = candidates.filter(item => item.type === 'fill_blank').slice(0, 2)
    const written = candidates.filter(item => item.type === 'written_response' && isWrittenResponseContent(item.content)).slice(0, 1)
    return [...choices, ...blanks, ...written]
  }

  private presentation(question: QuestionRow): ReviewedQuestionPresentation {
    return { questionRef: `question:${question.id}`, snapshotRef: `question-snapshot:${question.id}:${question.reviewVersion}`, snapshotHash: question.contentHash!, chapterRef: `chapter:${question.chapterId}`, primaryKnowledgePointRef: `knowledge-point:${question.knowledgePointId}`, sourceLabel: question.sourceLabel!, type: question.type, difficulty: question.difficulty as 1 | 2 | 3, stem: question.title, options: question.options.map(option => ({ label: option.label, content: option.content })) }
  }
  private contentHash(question: Pick<QuestionRow, 'type' | 'title' | 'content' | 'correctAnswer' | 'analysis' | 'difficulty' | 'chapterId' | 'knowledgePointId' | 'origin' | 'sourceLabel' | 'options'>) { return canonicalReviewedQuestionContentHash(question) }
  private hash(value: unknown) { return createHash('sha256').update(JSON.stringify(value)).digest('hex') }
  private bounded(value: unknown, max: number) { return typeof value === 'string' && value.trim().length > 0 && value.length <= max }
  private normalize(value: string) { return value.normalize('NFKC').replace(/\s+/gu, ' ').trim().toLocaleLowerCase('zh-CN') }
  private decodeSnapshot(value: unknown): { policyVersion: 'reviewed-question-selection.v1'; items: ReviewedQuestionPresentation[]; grades: Array<{ questionRef: string; answer: string }> } {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new LearningCoreError('invalid_state', '题目选择快照损坏')
    const snapshot = value as Record<string, unknown>
    if (Object.keys(snapshot).some(key => !['policyVersion', 'items', 'grades'].includes(key)) || snapshot.policyVersion !== 'reviewed-question-selection.v1' || !Array.isArray(snapshot.items) || !Array.isArray(snapshot.grades) || snapshot.items.length === 0 || snapshot.items.length !== snapshot.grades.length) throw new LearningCoreError('invalid_state', '题目选择快照损坏')
    const items = snapshot.items.map(item => this.decodeItem(item))
    const grades = snapshot.grades.map(item => this.decodeGrade(item))
    if (new Set(items.map(item => item.questionRef)).size !== items.length || new Set(grades.map(item => item.questionRef)).size !== grades.length || items.some((item, index) => item.questionRef !== grades[index].questionRef)) throw new LearningCoreError('invalid_state', '题目选择快照损坏')
    return { policyVersion: 'reviewed-question-selection.v1', items, grades }
  }
  private decodeItem(value: unknown): ReviewedQuestionPresentation {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new LearningCoreError('invalid_state', '题目选择快照损坏')
    const item = value as Record<string, unknown>
    const allowed = ['questionRef', 'snapshotRef', 'snapshotHash', 'chapterRef', 'primaryKnowledgePointRef', 'sourceLabel', 'type', 'difficulty', 'stem', 'options']
    if (Object.keys(item).some(key => !allowed.includes(key)) || !this.canonical(item.questionRef, 'question') || !/^question-snapshot:[1-9]\d*:[1-9]\d*$/.test(String(item.snapshotRef)) || !/^[a-f0-9]{64}$/.test(String(item.snapshotHash)) || !this.canonical(item.chapterRef, 'chapter') || !this.canonical(item.primaryKnowledgePointRef, 'knowledge-point') || !this.bounded(item.sourceLabel, 200) || !['choice', 'single_choice', 'multiple_choice', 'true_false', 'fill_blank'].includes(String(item.type)) || typeof item.difficulty !== 'number' || ![1, 2, 3].includes(item.difficulty) || !this.bounded(item.stem, 20000) || !Array.isArray(item.options)) throw new LearningCoreError('invalid_state', '题目选择快照损坏')
    const options = item.options.map(option => this.decodeOption(option))
    if (String(item.type) === 'fill_blank' ? options.length !== 0 : options.length < 2) throw new LearningCoreError('invalid_state', '题目选择快照损坏')
    const questionId = readCanonicalNumericLearningRef(item.questionRef, 'question')
    if (questionId === null || item.snapshotRef !== `question-snapshot:${questionId}:${String(item.snapshotRef).split(':')[2]}`) throw new LearningCoreError('invalid_state', '题目选择快照损坏')
    return { questionRef: item.questionRef as string, snapshotRef: item.snapshotRef as string, snapshotHash: item.snapshotHash as string, chapterRef: item.chapterRef as string, primaryKnowledgePointRef: item.primaryKnowledgePointRef as string, sourceLabel: item.sourceLabel as string, type: item.type as string, difficulty: item.difficulty as 1 | 2 | 3, stem: item.stem as string, options }
  }
  private decodeOption(value: unknown) { if (!value || typeof value !== 'object' || Array.isArray(value)) throw new LearningCoreError('invalid_state', '题目选择快照损坏'); const option = value as Record<string, unknown>; if (Object.keys(option).some(key => key !== 'label' && key !== 'content') || !this.bounded(option.label, 10) || !this.bounded(option.content, 20000)) throw new LearningCoreError('invalid_state', '题目选择快照损坏'); return { label: option.label as string, content: option.content as string } }
  private decodeGrade(value: unknown) { if (!value || typeof value !== 'object' || Array.isArray(value)) throw new LearningCoreError('invalid_state', '题目选择快照损坏'); const grade = value as Record<string, unknown>; if (Object.keys(grade).some(key => key !== 'questionRef' && key !== 'answer') || !this.canonical(grade.questionRef, 'question') || !this.bounded(grade.answer, 20000)) throw new LearningCoreError('invalid_state', '题目选择快照损坏'); return { questionRef: grade.questionRef as string, answer: grade.answer as string } }
  private canonical(value: unknown, prefix: string) { return readCanonicalNumericLearningRef(value, prefix) !== null }
}

/** Internal adapter: the only review write path performs a live admin-role check. */
export class PrismaQuestionReviewOwner implements QuestionReviewOwner {
  constructor(private readonly supply: PrismaQuestionSupply) {}
  review(command: ReviewQuestionCommand) { return this.supply.reviewInternal(command) }
}

/** Only LearningUnit-internal handlers receive this provider. */
export class PrismaQuestionSelectionGrader implements QuestionSelectionGrader {
  constructor(private readonly store: Pick<QuestionSupplyStore, 'questionSelectionDecision'>) {}

  async grade(request: Parameters<QuestionSelectionGrader['grade']>[0]) {
    if (!/^question-selection:[a-f0-9]{40}$/.test(request.selectionRef) || !Array.isArray(request.responses)) throw new LearningCoreError('invalid_command', '题目判分请求格式错误')
    const decision = await this.store.questionSelectionDecision.findUnique({ where: { selectionRef: request.selectionRef } })
    if (!decision) throw new LearningCoreError('not_found', '题目选择不存在')
    const snapshot = decision.snapshot as StoredSnapshot
    if (!Array.isArray(snapshot?.grades) || snapshot.grades.length === 0 || request.responses.length !== snapshot.grades.length || new Set(request.responses.map(item => item.questionRef)).size !== request.responses.length) {
      throw new LearningCoreError('invalid_command', '题目判分输入不完整')
    }
    const answers = new Map(snapshot.grades.map(item => [item.questionRef, item.answer]))
    return request.responses.map(item => {
      const expected = answers.get(item.questionRef)
      if (expected === undefined || typeof item.answer !== 'string') throw new LearningCoreError('invalid_command', '题目判分输入不匹配')
      return { questionRef: item.questionRef, correct: item.answer.trim() === expected.trim(), correctAnswer: expected }
    })
  }
}
