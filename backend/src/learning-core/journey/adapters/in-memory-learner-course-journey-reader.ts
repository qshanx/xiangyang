import type {
  LearnerCourseJourneyQuery,
  LearnerCourseJourneyResult,
} from '../public/v1'
import {
  LearnerCourseJourneyNotFound,
  type LearnerCourseJourneyReader,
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
}
