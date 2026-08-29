import { createHash } from 'node:crypto'
import { LearningCoreError } from '../../public/v1'
import { LearnerCourseProgressHandler } from '../implementation/learner-course-progress-handler'
import type {
  LearnerCourseProgressProcessor,
  LearnerLessonCompletionRequest,
  LearnerLessonCompletionResult,
} from '../implementation/learner-course-progress-processor'

type LearnerCourseProgressFixtures = Record<string, Array<{
  courseRef: string
  lessonRefs: string[]
  completedLessonRefs: string[]
}>>

class InMemoryLearnerCourseProgressProcessor implements LearnerCourseProgressProcessor {
  private readonly replays = new Map<string, {
    inputHash: string
    result: LearnerLessonCompletionResult
  }>()
  private evidenceSequence = 0

  constructor(private readonly fixtures: LearnerCourseProgressFixtures) {}

  async complete(request: LearnerLessonCompletionRequest): Promise<LearnerLessonCompletionResult> {
    const inputHash = this.hash(request)
    const replay = this.replays.get(request.context.idempotencyKey)
    if (replay) {
      if (replay.inputHash !== inputHash) {
        throw new LearningCoreError('idempotency_conflict', '课时完成幂等键与已有记录冲突')
      }
      return replay.result
    }

    const course = this.fixtures[request.learnerRef]
      ?.find(item => item.lessonRefs.includes(request.lessonRef))
    if (!course) throw new LearningCoreError('not_found', '课时不存在')

    const completed = new Set(course.completedLessonRefs)
    const alreadyCompleted = completed.has(request.lessonRef)
    const completion = alreadyCompleted && request.expectedProgressVersion !== undefined
      ? 'already_completed' as const
      : (alreadyCompleted ? 'updated' as const : 'created' as const)
    const sourceVersion = this.version({ courseRef: course.courseRef, lessonRef: request.lessonRef })
    const progressVersion = this.version({
      learnerRef: request.learnerRef,
      courseRef: course.courseRef,
      lessons: course.lessonRefs,
      completed: [...completed].sort(),
    })
    if (request.expectedLessonSourceVersion !== undefined && request.expectedLessonSourceVersion !== sourceVersion) {
      throw new LearningCoreError('invalid_state', '课时内容已更新，请刷新后重试')
    }
    if (request.expectedProgressVersion !== undefined && request.expectedProgressVersion !== progressVersion) {
      throw new LearningCoreError('invalid_state', '学习进度已更新，请刷新后重试')
    }
    if (completion === 'already_completed') {
      return {
        learnerRef: request.learnerRef,
        courseRef: course.courseRef,
        lessonRef: request.lessonRef,
        correlationId: request.context.correlationId,
        stateVersion: 1,
        completion,
        completedAt: request.context.occurredAt,
        durationMinutes: 15,
        lessonSourceVersion: sourceVersion,
        progressVersion,
        completedLessons: completed.size,
        totalLessons: course.lessonRefs.length,
        evidenceRefs: [],
      }
    }
    completed.add(request.lessonRef)
    course.completedLessonRefs = [...completed]
    const currentIndex = course.lessonRefs.indexOf(request.lessonRef)
    const result: LearnerLessonCompletionResult = {
      learnerRef: request.learnerRef,
      courseRef: course.courseRef,
      lessonRef: request.lessonRef,
      correlationId: request.context.correlationId,
      stateVersion: 1,
      completion,
      completedAt: request.context.occurredAt,
      durationMinutes: request.durationMinutes ?? 15,
      lessonSourceVersion: sourceVersion,
      progressVersion: this.version({
        learnerRef: request.learnerRef,
        courseRef: course.courseRef,
        lessons: course.lessonRefs,
        completed: [...completed].sort(),
      }),
      completedLessons: completed.size,
      totalLessons: course.lessonRefs.length,
      ...(currentIndex < course.lessonRefs.length - 1
        ? { nextLessonRef: course.lessonRefs[currentIndex + 1] }
        : {}),
      evidenceRefs: [`learning-evidence:${++this.evidenceSequence}`],
    }
    this.replays.set(request.context.idempotencyKey, { inputHash, result })
    return result
  }

  private hash(request: LearnerLessonCompletionRequest): string {
    return createHash('sha256').update(JSON.stringify({
      learnerRef: request.learnerRef,
      lessonRef: request.lessonRef,
      durationMinutes: request.durationMinutes,
      expectedLessonSourceVersion: request.expectedLessonSourceVersion,
      expectedProgressVersion: request.expectedProgressVersion,
    })).digest('hex')
  }

  private version(value: unknown): string {
    return createHash('sha256').update(JSON.stringify(value)).digest('hex')
  }
}

export class InMemoryLearnerCourseProgress extends LearnerCourseProgressHandler {
  constructor(fixtures: LearnerCourseProgressFixtures) {
    super(new InMemoryLearnerCourseProgressProcessor(fixtures))
  }
}
