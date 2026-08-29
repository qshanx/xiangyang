import type {
  LearnerCourseJourneyQuery,
  LearnerCourseJourneyResult,
} from '../public/v1'
import {
  LearnerCourseJourneyNotFound,
  type LearnerCourseJourneyReader,
  type LearnerCourseGoalSourceSnapshot,
} from '../implementation/learner-course-journey-reader'

type LearnerCourseJourneyFixtures = Record<
  string,
  {
    courses: Extract<LearnerCourseJourneyResult, { view: 'courses' }>['courses']
    coursesByRef?: Record<
      string,
      Extract<LearnerCourseJourneyResult, { view: 'course' }>['course']
    >
    lessonsByRef?: Record<
      string,
      Extract<LearnerCourseJourneyResult, { view: 'lesson' }>['lesson']
    >
    continuation?: Extract<
      LearnerCourseJourneyResult,
      { view: 'continuation' }
    >['continuation']
    goalSourcesByRef?: Record<string, LearnerCourseGoalSourceSnapshot>
    boundSourceStatesByRef?: Record<string, 'authorized' | 'revoked' | 'missing'>
  }
>

export class InMemoryLearnerCourseJourneyReader implements LearnerCourseJourneyReader {
  constructor(private readonly fixtures: LearnerCourseJourneyFixtures) {}

  async read(query: LearnerCourseJourneyQuery): Promise<LearnerCourseJourneyResult> {
    const fixture = this.fixtures[query.actorRef]
    if (query.view === 'courses') {
      return {
        view: 'courses',
        courses: (fixture?.courses ?? []).map(course => ({ ...course })),
      }
    }
    if (query.view === 'course') {
      const course = fixture?.coursesByRef?.[query.courseRef]
      if (!course) throw new LearnerCourseJourneyNotFound('course')
      return {
        view: 'course',
        course: {
          ...course,
          units: course.units.map(unit => ({
            ...unit,
            lessons: unit.lessons.map(lesson => ({ ...lesson })),
          })),
        },
      }
    }
    if (query.view === 'continuation') {
      return {
        view: 'continuation',
        continuation: fixture?.continuation
          ? {
              ...fixture.continuation,
              progress: { ...fixture.continuation.progress },
            }
          : null,
      }
    }
    const lesson = fixture?.lessonsByRef?.[query.lessonRef]
    if (!lesson) throw new LearnerCourseJourneyNotFound('lesson')
    return {
      view: 'lesson',
      lesson: {
        ...lesson,
        progress: { ...lesson.progress },
        ...(lesson.previousLesson ? { previousLesson: { ...lesson.previousLesson } } : {}),
        ...(lesson.nextLesson ? { nextLesson: { ...lesson.nextLesson } } : {}),
      },
    }
  }

  async readGoalSource(request: { actorRef: string; lessonRef: string }): Promise<LearnerCourseGoalSourceSnapshot> {
    const source = this.fixtures[request.actorRef]?.goalSourcesByRef?.[request.lessonRef]
    if (!source) throw new LearnerCourseJourneyNotFound('lesson')
    return { ...source, contentRefs: [...source.contentRefs] }
  }

  async checkBoundSource(request: { actorRef: string; binding: { lessonRef: string; courseRef: string } }) {
    const fixture = this.fixtures[request.actorRef]
    return fixture?.boundSourceStatesByRef?.[request.binding.lessonRef]
      || (fixture?.goalSourcesByRef?.[request.binding.lessonRef] ? 'authorized' : 'missing')
  }
}
