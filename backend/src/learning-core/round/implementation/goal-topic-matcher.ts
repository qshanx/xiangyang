import { createHash } from 'node:crypto'
import type { TeachingLearningRoundGoalCatalog } from '../../../courses-admin/learning-round-goal-catalog'
import type { LearnerCourseGoalSource } from '../../journey/implementation/learner-course-goal-source'

export type GoalSuggestionCandidate = {
  lessonRef: string
  lessonTitle: string
  knowledgePointRef: string
  title: string
  reasonCode: 'exact_name' | 'contained_name' | 'bigram_overlap' | 'section_heading'
  versionFence: string
}

/** Private deterministic matcher. It never accepts or creates trusted refs. */
export class GoalTopicMatcher {
  constructor(private readonly lessons: LearnerCourseGoalSource, private readonly catalog: TeachingLearningRoundGoalCatalog) {}

  async suggest(actorRef: string, topic: string): Promise<GoalSuggestionCandidate[]> {
    const normalized = normalize(topic)
    if (!normalized || Array.from(normalized).length > 200) return []
    const matches: Array<GoalSuggestionCandidate & { score: number; courseIndex: number; lessonIndex: number }> = []
    for (const lesson of await this.lessons.listGoalSources({ actorRef })) {
      const catalog = await this.catalog.listLessonKnowledgePoints({ lessonRef: lesson.lessonRef, contentRefs: lesson.contentRefs })
      for (const point of catalog.candidates) {
        const direct = score(normalized, normalize(point.title))
        const heading = score(normalized, normalize(lesson.lessonTitle))
        const best = direct.score >= heading.score ? direct : { ...heading, reasonCode: 'section_heading' as const }
        if (best.score < 80) continue
        matches.push({ lessonRef: lesson.lessonRef, lessonTitle: lesson.lessonTitle, knowledgePointRef: point.knowledgePointRef, title: point.title, reasonCode: best.reasonCode, versionFence: digest({ actorRef, courseRef: lesson.courseRef, lessonRef: lesson.lessonRef, knowledgePointRef: point.knowledgePointRef, contentRefs: [...lesson.contentRefs].sort(), lessonEligibilityRevision: lesson.lessonEligibilityRevision, membershipRevision: catalog.membershipRevision, knowledgePointRevision: point.revision }), score: best.score, courseIndex: lesson.courseIndex, lessonIndex: lesson.lessonIndex })
      }
    }
    return matches.sort((a, b) => b.score - a.score || a.courseIndex - b.courseIndex || a.lessonIndex - b.lessonIndex || a.knowledgePointRef.localeCompare(b.knowledgePointRef)).slice(0, 3).map(({ score: _score, courseIndex: _course, lessonIndex: _lesson, ...item }) => item)
  }
}

function normalize(value: string) { return value.normalize('NFC').toLowerCase().replace(/[\p{P}\p{S}]+/gu, ' ').replace(/\s+/g, ' ').trim() }
function digest(value: unknown) { return createHash('sha256').update(JSON.stringify(value)).digest('hex') }
function score(topic: string, name: string): { score: number; reasonCode: GoalSuggestionCandidate['reasonCode'] } {
  if (topic === name) return { score: 100, reasonCode: 'exact_name' }
  if (Math.min(Array.from(topic).length, Array.from(name).length) >= 2 && (topic.includes(name) || name.includes(topic))) return { score: 90, reasonCode: 'contained_name' }
  const grams = (value: string) => Array.from(value).slice(0, -1).map((item, index, all) => item + all[index + 1])
  const left = grams(topic); const right = grams(name); if (!left.length || !right.length) return { score: 0, reasonCode: 'bigram_overlap' }
  const count = left.filter(item => right.includes(item)).length; return { score: Math.round(200 * count / (left.length + right.length)), reasonCode: 'bigram_overlap' }
}
