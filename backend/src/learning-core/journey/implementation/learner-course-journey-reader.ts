import type {
  LearnerCourseJourneyQuery,
  LearnerCourseJourneyResult,
} from '../public/v1'

export interface LearnerCourseJourneyReader {
  read(query: LearnerCourseJourneyQuery): Promise<LearnerCourseJourneyResult>
}

export class LearnerCourseJourneyNotFound extends Error {
  constructor(readonly resource: 'course' | 'lesson') {
    super(`${resource} not found`)
    this.name = 'LearnerCourseJourneyNotFound'
  }
}
