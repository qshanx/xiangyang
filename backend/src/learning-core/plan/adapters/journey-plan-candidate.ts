import type {
  PlanCandidateRequest,
  PlanCandidateSource,
} from '../implementation/learning-plan-ports'
import type { PlanCandidate } from '../implementation/plan-priority'
import type { LearnerCourseJourney } from '../../journey/public/v1'

/**
 * 课程下一课候选源：经 LearnerCourseJourney 读侧取第一个未完成的课程，
 * 再取其中第一个未完成且有内容的课时；不直接访问课程表。
 */
export class JourneyPlanCandidateSource implements PlanCandidateSource {
  constructor(private readonly journey: LearnerCourseJourney) {}

  async collect(request: PlanCandidateRequest): Promise<PlanCandidate[]> {
    const courses = await this.journey.read({
      view: 'courses',
      actorRef: request.learnerRef,
    })
    const active = courses.courses.find(course => course.progress < 100)
    if (!active) return []
    const detail = await this.journey.read({
      view: 'course',
      actorRef: request.learnerRef,
      courseRef: active.courseRef,
    })
    for (const unit of detail.course.units) {
      const nextLesson = unit.lessons.find(lesson => !lesson.completed && lesson.hasContent)
      if (!nextLesson) continue
      return [{
        candidateKey: `next-lesson:${nextLesson.lessonRef}`,
        sourceType: 'course_next_lesson' as const,
        sourceSnapshot: {
          courseRef: active.courseRef,
          courseName: detail.course.name,
          lessonRef: nextLesson.lessonRef,
          lessonTitle: nextLesson.title,
        },
        title: `继续学习：${nextLesson.title}`,
        description: `《${detail.course.name}》的下一课。`,
        scheduledFor: null,
        dueAt: null,
        action: {
          kind: 'commit_plan_item' as const,
          target: { kind: 'course_lesson' as const, lessonRef: nextLesson.lessonRef },
        },
      }]
    }
    return []
  }
}
