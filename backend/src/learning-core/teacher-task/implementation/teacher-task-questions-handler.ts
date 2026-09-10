import { createHash } from 'node:crypto'
import type { PrismaClient } from '@prisma/client'
import { LearningCoreError, type ContentCatalog, type LearningAccess } from '../../public/v1'
import { readCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import { PrismaTeacherTaskQuestionPreviewStore } from '../adapters/prisma-teacher-task-question-preview-store'
import { PrismaQuestionImportBatchPreviewReader } from '../../content/adapters/prisma-question-import-batch-preview-reader'
import type { TeacherTaskQuestionSelectionOwner } from '../../content/implementation/teacher-task-question-selection-owner'
import type { TeacherTaskQuestions, TeacherTaskQuestionQuery, TeacherTaskQuestionPreviewCommand } from '../public/v1/teacher-task-questions'

export class TeacherTaskQuestionsHandler implements TeacherTaskQuestions {
  private readonly questionPreviews: PrismaTeacherTaskQuestionPreviewStore
  private readonly importBatchPreviews: PrismaQuestionImportBatchPreviewReader
  constructor(
    private readonly prisma: PrismaClient,
    private readonly contentCatalog: ContentCatalog,
    private readonly access: LearningAccess,
    private readonly selectionOwner: TeacherTaskQuestionSelectionOwner,
  ) {
    this.questionPreviews = new PrismaTeacherTaskQuestionPreviewStore(prisma)
    this.importBatchPreviews = new PrismaQuestionImportBatchPreviewReader(prisma)
  }

  async list(input: TeacherTaskQuestionQuery) {
    this.requireTeacher(input)
    const scope = await this.resolveAssignableScope(input)
    const courseId = readCanonicalNumericLearningRef(scope.courseRef, 'course')
    const lessonId = readCanonicalNumericLearningRef(scope.lessonRef, 'lesson')
    const knowledgePointId = readCanonicalNumericLearningRef(input.knowledgePointRef, 'knowledge-point')
    if (courseId === null || lessonId === null || knowledgePointId === null) {
      throw new LearningCoreError('dependency_unavailable', '教师题组库暂时不可用')
    }
    const batches = await this.prisma.questionImportBatch.findMany({
      where: { courseId, lessonId, primaryKnowledgePointId: knowledgePointId, classificationStatus: 'confirmed', questionSetVersions: { some: { status: 'published' } } },
      orderBy: { createdAt: 'desc' }, take: 100,
      select: {
        batchRef: true, title: true, kind: true, createdAt: true,
        items: { select: { ordinal: true, questionContentVersion: true, questionContentHash: true, question: { select: { contentVersion: true, contentHash: true } } }, orderBy: { ordinal: 'asc' } },
        questionSetVersions: { where: { status: 'published' }, orderBy: { version: 'desc' }, take: 1, select: { questionSet: { select: { setRef: true } } } },
      },
    })
    return { items: batches.flatMap(batch => {
      const questionSetRef = batch.questionSetVersions[0]?.questionSet.setRef
      const fixedFive = batch.items.length === 5 && batch.items.every((item, index) => item.ordinal === index + 1
        && item.question.contentVersion === item.questionContentVersion && item.question.contentHash === item.questionContentHash)
      return questionSetRef && fixedFive ? [{ importBatchRef: batch.batchRef, questionSetRef, title: batch.title, kind: batch.kind, questionCount: 5, createdAt: batch.createdAt.toISOString() }] : []
    }) }
  }

  async preview(dto: TeacherTaskQuestionPreviewCommand) {
    const { teacherId, classId } = this.requireTeacher(dto)
    const { actor, classRef, context } = dto
    if (!context.idempotencyKey?.trim()) throw new LearningCoreError('invalid_command', '教师任务预览缺少幂等标识')
    const scope = await this.resolveAssignableScope(dto)
    const learnerIds = await this.authorizedTaskLearnerIds(actor, classRef, context, dto.learnerIds)
    const anchorLearnerId = learnerIds[0]
    const questionRefs = await this.importBatchPreviews.read({ importBatchRef: dto.importBatchRef, lessonRef: scope.lessonRef, knowledgePointRef: dto.knowledgePointRef })
    const selection = await this.selectionOwner.selectForTeacherTask({
      anchorLearnerRef: `student:${anchorLearnerId}`,
      lessonRef: scope.lessonRef,
      knowledgePointRef: dto.knowledgePointRef,
      count: 5,
      questionRefs,
      selectionBusinessKey: `teacher-task-preview:${createHash('sha256').update(context.idempotencyKey).digest('hex')}`,
    })
    if (selection.status === 'insufficient') {
      throw new LearningCoreError('invalid_state', `已审核题库不足 ${selection.required} 题，当前仅 ${selection.available} 题`)
    }
    const issued = await this.questionPreviews.issue({
      teacherId,
      classId,
      anchorLearnerId,
      lessonRef: scope.lessonRef,
      knowledgePointRef: dto.knowledgePointRef,
      questionSelectionRef: selection.selectionRef,
      idempotencyKey: context.idempotencyKey,
      requestFingerprint: createHash('sha256').update(JSON.stringify({
        classRef, bindingRef: dto.bindingRef, knowledgePointRef: dto.knowledgePointRef, importBatchRef: dto.importBatchRef, learnerIds,
      })).digest('hex'),
    })
    return {
      questionPreviewRef: issued.previewRef,
      replayed: issued.replayed,
      questions: selection.items.map((item, index) => {
        const grade = selection.gradingSnapshot[index]
        if (!grade || grade.questionRef !== item.questionRef) throw new LearningCoreError('dependency_unavailable', '教师任务题组答案暂时不可用')
        return {
          type: item.type,
          stem: item.stem,
          options: item.options.map(option => ({ ...option })),
          correctAnswer: grade.correctAnswer,
        }
      }),
    }
  }

  private requireTeacher(input: TeacherTaskQuestionQuery) {
    const teacherId = readCanonicalNumericLearningRef(input.actor.actorId, 'teacher')
    const classId = readCanonicalNumericLearningRef(input.classRef, 'class')
    if (input.actor.role !== 'teacher' || teacherId === null || classId === null) throw new LearningCoreError('forbidden', '仅教师可读取授权题组')
    return { teacherId, classId }
  }
  private async resolveAssignableScope(input: {
    actor: { actorId: `teacher:${number}`; role: 'teacher' }
    classRef: string
    bindingRef: string
    knowledgePointRef: string
    context: { requestId: string; correlationId: string; occurredAt: string }
  }) {
    const seen = new Set<string>()
    let cursor: string | undefined
    let pages = 0
    let items = 0
    for (;;) {
      if (++pages > 100) throw new LearningCoreError('dependency_unavailable', '教师任务教材范围暂时不可用')
      const page = await this.requireContentCatalog().listTeacherAssignableScopes({
        actor: input.actor,
        classRef: input.classRef,
        limit: 100,
        ...(cursor !== undefined ? { cursor } : {}),
        context: input.context,
      })
      if ((items += page.items.length) > 10_000) {
        throw new LearningCoreError('dependency_unavailable', '教师任务教材范围暂时不可用')
      }
      const scope = page.items.find(item => item.bindingRef === input.bindingRef)
      if (scope) {
        if (!scope.knowledgePoints.some(point => point.knowledgePointRef === input.knowledgePointRef)) {
          throw new LearningCoreError('not_found', '教师任务知识点目标不可用')
        }
        return scope
      }
      if (!page.nextCursor) throw new LearningCoreError('not_found', '教师任务教材范围不可用')
      if (seen.has(page.nextCursor)) throw new LearningCoreError('dependency_unavailable', '教师任务教材范围暂时不可用')
      seen.add(page.nextCursor)
      cursor = page.nextCursor
    }
  }

  private requireContentCatalog(): ContentCatalog {
    if (!this.contentCatalog) throw new LearningCoreError('dependency_unavailable', '教师任务教材范围暂时不可用')
    return this.contentCatalog
  }

  private async authorizedTaskLearnerIds(
    actor: { actorId: `teacher:${number}`; role: 'teacher' },
    classRef: string,
    context: { requestId: string; correlationId: string; occurredAt: string },
    requested: number[] | undefined,
  ): Promise<number[]> {
    const authorized = await this.access.listAuthorizedLearners({ actor, capability: 'teacher_task.assign', context })
    const roster = authorized.learners
      .filter(learner => learner.assignments.some(assignment => assignment.classRef === classRef))
      .map(learner => Number(learner.learnerRef.slice('student:'.length)))
      .filter(id => Number.isSafeInteger(id) && id > 0)
      .sort((left, right) => left - right)
    const selected = requested === undefined ? roster : [...new Set(requested)].sort((left, right) => left - right)
    if (selected.length === 0 || selected.some(id => !roster.includes(id))) {
      throw new LearningCoreError('forbidden', '教师无权向所选学生预览任务题组')
    }
    return selected
  }

}
