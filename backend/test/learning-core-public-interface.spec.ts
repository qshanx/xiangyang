import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  CONTENT_CATALOG,
  CONTENT_SUPPLY,
  QUESTION_SUPPLY,
  INTERVENTION,
  LEARNING_ACCESS,
  LEARNING_EVIDENCE_READER,
  LEARNING_EVENTS,
  LEARNING_CALENDAR_POLICY,
  LEARNING_PLAN,
  LEARNER_COURSE_PROGRESS,
  LEARNER_COURSE_JOURNEY,
  LEARNING_PROJECTION,
  LEARNING_UNIT,
  WRONG_QUESTION_BOOK,
  type ContentCatalog,
  type ContentSupply,
  type QuestionSupply,
  type Intervention,
  type LearningAccess,
  type LearningEvidenceReader,
  type LearningEvents,
  type LearningCalendarPolicy,
  type LearningPlan,
  type LearnerCourseProgress,
  type LearnerCourseJourney,
  type LearningProjection,
  type LearningUnit,
  type WrongQuestionBook,
} from '../src/learning-core/public/v1'

test('future Modules consume all reusable learning capabilities through one public/v1 entrypoint', () => {
  const tokens: symbol[] = [
    LEARNING_UNIT,
    INTERVENTION,
    LEARNING_ACCESS,
    CONTENT_CATALOG,
    CONTENT_SUPPLY,
    QUESTION_SUPPLY,
    LEARNING_EVIDENCE_READER,
    LEARNING_EVENTS,
    LEARNING_CALENDAR_POLICY,
    LEARNER_COURSE_PROGRESS,
    LEARNER_COURSE_JOURNEY,
    LEARNING_PLAN,
    LEARNING_PROJECTION,
    WRONG_QUESTION_BOOK,
  ]
  const interfaces: Array<
    LearningUnit | Intervention | LearningAccess | ContentCatalog | ContentSupply | QuestionSupply | LearningEvidenceReader
      | LearningEvents | LearningProjection | WrongQuestionBook
      | LearnerCourseJourney | LearnerCourseProgress | LearningPlan | LearningCalendarPolicy
  > = []

  assert.equal(tokens.length, 14)
  assert.deepEqual(interfaces, [])
})

test('LearningCoreNestModule exports content public interfaces without exposing physical module paths to callers', () => {
  const coreNestModule = readFileSync(join(
    process.cwd(),
    'src/learning-core/learning-core.nest-module.ts',
  ), 'utf8')
  const studentV2Module = readFileSync(join(
    process.cwd(),
    'src/student-v2/student-v2.module.ts',
  ), 'utf8')

  assert.match(coreNestModule, /ContentSupplyNestModule/)
  assert.match(coreNestModule, /exports: \[[\s\S]*ContentSupplyNestModule/)
  assert.match(studentV2Module, /LearningCoreNestModule/)
  assert.doesNotMatch(studentV2Module, /content\/content-supply\.nest-module/)
})

test('the public WrongQuestionBook Interface hides persistence and legacy compatibility fields', () => {
  const source = readFileSync(join(
    process.cwd(),
    'src/learning-core/correction/public/v1/wrong-question-book.interface.ts',
  ), 'utf8')
  const coreNestModule = readFileSync(join(
    process.cwd(),
    'src/learning-core/learning-core.nest-module.ts',
  ), 'utf8')

  assert.match(source, /interface WrongQuestionBook/)
  assert.match(source, /readLifecycle\(query: WrongQuestionLifecycleQuery\)/)
  assert.doesNotMatch(source, /advanceLifecycle|Prisma|userId|questionId|legacy|mastered|correctAnswer|learnerAnswer/i)
  assert.match(coreNestModule, /exports: \[[^\]]*WrongQuestionBookNestModule/)
})

test('the production WrongQuestionBook assembly preserves its narrow Store type', () => {
  const source = readFileSync(join(
    process.cwd(),
    'src/learning-core/correction/wrong-question-book.nest-module.ts',
  ), 'utf8')

  assert.doesNotMatch(source, /as any/)
  assert.match(source, /createPrismaWrongQuestionBookStore/)
})

test('the public LearnerCourseJourney Interface is one stable read seam', () => {
  const source = readFileSync(join(
    process.cwd(),
    'src/learning-core/journey/public/v1/learner-course-journey.interface.ts',
  ), 'utf8')
  const coreNestModule = readFileSync(join(
    process.cwd(),
    'src/learning-core/learning-core.nest-module.ts',
  ), 'utf8')

  assert.match(source, /interface LearnerCourseJourney/)
  assert.match(source, /read\(query:/)
  assert.doesNotMatch(source, /learning_goal_source|GoalSource/)
  assert.doesNotMatch(source, /Prisma|userId|courseId|projectId|chapterId|lessonId/)
  assert.match(coreNestModule, /exports: \[[^\]]*LearnerCourseJourneyNestModule/)
})

test('the public LearnerCourseProgress Interface is one stable write seam', () => {
  const source = readFileSync(join(
    process.cwd(),
    'src/learning-core/progress/public/v1/learner-course-progress.interface.ts',
  ), 'utf8')
  const coreNestModule = readFileSync(join(
    process.cwd(),
    'src/learning-core/learning-core.nest-module.ts',
  ), 'utf8')

  assert.match(source, /interface LearnerCourseProgress/)
  assert.match(source, /complete\(command:/)
  assert.doesNotMatch(source, /Prisma|userId|courseId|lessonId|StudyRecord/)
  assert.match(coreNestModule, /exports: \[[^\]]*LearnerCourseProgressNestModule/)
})

test('the student course-progress HTTP Adapter owns the only lesson-completion compatibility route', () => {
  const adapter = readFileSync(join(
    process.cwd(),
    'src/student/student-course-progress.controller.ts',
  ), 'utf8')
  const oldController = readFileSync(join(
    process.cwd(),
    'src/student/student.controller.ts',
  ), 'utf8')
  const oldService = readFileSync(join(
    process.cwd(),
    'src/student/student.service.ts',
  ), 'utf8')
  const learningCoreImports = [...adapter.matchAll(
    /from ['"]([^'"]*learning-core\/[^'"]+)['"]/g,
  )].map(match => match[1])

  assert.deepEqual(learningCoreImports, ['../learning-core/public/v1'])
  assert.doesNotMatch(adapter, /StudentService|Prisma/)
  assert.doesNotMatch(oldController, /@Post\('study-records'\)/)
  assert.doesNotMatch(oldService, /getCourseProgress\(|createStudyRecord\(/)
})

test('the student course-journey HTTP Adapter owns the only three compatibility routes', () => {
  const adapter = readFileSync(join(
    process.cwd(),
    'src/student/student-course-journey.controller.ts',
  ), 'utf8')
  const oldController = readFileSync(join(
    process.cwd(),
    'src/student/student.controller.ts',
  ), 'utf8')
  const oldService = readFileSync(join(
    process.cwd(),
    'src/student/student.service.ts',
  ), 'utf8')
  const learningCoreImports = [...adapter.matchAll(
    /from ['"]([^'"]*learning-core\/[^'"]+)['"]/g,
  )].map(match => match[1])

  assert.deepEqual(learningCoreImports, ['../learning-core/public/v1'])
  assert.doesNotMatch(adapter, /StudentService|Prisma/)
  assert.doesNotMatch(oldController, /@Get\('courses'\)|@Get\('courses\/:id'\)|@Get\('lessons\/:id'\)/)
  assert.doesNotMatch(oldService, /getCourses\(|getCourseDetail\(|getLessonDetail\(/)
})

test('the student wrong-question HTTP Adapter depends only on the public learning seam', () => {
  const source = readFileSync(join(
    process.cwd(),
    'src/student/student-wrong-question-book.controller.ts',
  ), 'utf8')
  const learningCoreImports = [...source.matchAll(
    /from ['"]([^'"]*learning-core\/[^'"]+)['"]/g,
  )].map(match => match[1])

  assert.deepEqual(learningCoreImports, ['../learning-core/public/v1'])
  assert.doesNotMatch(source, /StudentService|Prisma/)
})

test('the deprecated manual mastery route is isolated from StudentService and cannot replace canonical correction state', () => {
  const legacyController = readFileSync(join(
    process.cwd(),
    'src/student/student-wrong-question-legacy-mastery.controller.ts',
  ), 'utf8')
  const legacyAdapter = readFileSync(join(
    process.cwd(),
    'src/student/student-wrong-question-legacy-mastery.ts',
  ), 'utf8')
  const studentService = readFileSync(join(process.cwd(), 'src/student/student.service.ts'), 'utf8')

  assert.match(legacyController, /@Post\(':id\/master'\)/)
  assert.match(legacyAdapter, /data:\s*{[\s\S]*isMastered:[\s\S]*masteredAt:/)
  assert.doesNotMatch(studentService, /toggleWrongQuestionMaster/)
})

test('the public LearningAccess Interface hides relationships, persistence and audit storage', () => {
  const source = readFileSync(join(
    process.cwd(),
    'src/learning-core/access/public/v1/learning-access.interface.ts',
  ), 'utf8')
  const nestModule = readFileSync(join(
    process.cwd(),
    'src/learning-core/learning-core.nest-module.ts',
  ), 'utf8')

  assert.doesNotMatch(source, /Prisma|ParentChild|ClassStudent|ClassTeacher|AuditLog/)
  assert.match(source, /authorize\(query: AuthorizationQuery\)/)
  assert.match(nestModule, /exports: \[[^\]]*LearningAccessNestModule/)
})

test('the public LearningUnit Interface does not expose implementation ports', () => {
  const source = readFileSync(join(
    process.cwd(),
    'src/learning-core/public/v1/learning-unit.interface.ts',
  ), 'utf8')

  for (const internalPort of [
    'MicroAssessmentGrader',
    'MicroAssessmentRecorder',
    'CorrectionAttemptProcessor',
    'VariantPracticeAttemptProcessor',
    'VariantPracticeHandler',
    'TeachbackEvaluator',
    'LearningTaskScheduler',
    'SpacedRetestRecorder',
  ]) {
    assert.doesNotMatch(source, new RegExp(`interface ${internalPort}`))
  }
})

test('QuestionSupply keeps grading and PaperAssessment selection ownership out of the root public Interface', () => {
  const source = readFileSync(join(process.cwd(), 'src/learning-core/content/public/v1/question-supply.interface.ts'), 'utf8')
  const root = readFileSync(join(process.cwd(), 'src/learning-core/public/v1/index.ts'), 'utf8')
  assert.doesNotMatch(source, /correctAnswer|grader|grade\(|review\(|fixPaperSelection/i)
  assert.doesNotMatch(root, /QUESTION_SELECTION_GRADER|QuestionSelectionGrader|QUESTION_REVIEW_OWNER|QuestionReviewOwner|PAPER_QUESTION_SELECTION_OWNER|PaperQuestionSelectionOwner/)
})

test('learning rounds consume owner facts through narrow internal ports only', () => {
  const publicEntry = readFileSync(join(
    process.cwd(),
    'src/learning-core/public/v1/index.ts',
  ), 'utf8')
  const roundHandler = readFileSync(join(
    process.cwd(),
    'src/learning-core/round/implementation/learning-round-handler.ts',
  ), 'utf8')
  const roundModule = readFileSync(join(
    process.cwd(),
    'src/learning-core/round/learning-round.nest-module.ts',
  ), 'utf8')

  assert.doesNotMatch(publicEntry, /LEARNER_COURSE_GOAL_SOURCE|LEARNING_ROUND_CONTENT|TEACHING_LEARNING_ROUND_GOAL_CATALOG/)
  assert.doesNotMatch(roundHandler, /journey\/implementation|prisma-learner-course|prisma-learning-round-store|courses-admin/)
  assert.match(roundModule, /LEARNER_COURSE_GOAL_SOURCE/)
  assert.match(roundModule, /LEARNING_ROUND_CONTENT/)
  assert.match(roundModule, /TEACHING_LEARNING_ROUND_GOAL_CATALOG/)
})

test('learning-round Nest composition imports only the CoursesAdmin private owner capability', () => {
  const roundModule = readFileSync(join(
    process.cwd(),
    'src/learning-core/round/learning-round.nest-module.ts',
  ), 'utf8')
  const ownerModule = readFileSync(join(
    process.cwd(),
    'src/courses-admin/courses-admin-learning-round-owner.nest-module.ts',
  ), 'utf8')
  const catalog = readFileSync(join(
    process.cwd(),
    'src/courses-admin/learning-round-goal-catalog.ts',
  ), 'utf8')

  assert.match(roundModule, /CoursesAdminLearningRoundOwnerNestModule/)
  assert.doesNotMatch(roundModule, /CoursesAdminModule/)
  assert.doesNotMatch(ownerModule, /from '\.\/(courses-admin\.controller|course-generation-ai\.service)'|from '\.\.\/rag\//)
  assert.doesNotMatch(catalog, /canonical-learning-ref|learning-core\/implementation/)
  assert.match(catalog, /from '\.\.\/learning-core\/public\/v1'/)
})

test('spaced retest delegates task completion to the single Intervention owner', () => {
  const recorder = readFileSync(join(
    process.cwd(),
    'src/learning-core/adapters/prisma/prisma-spaced-retest-recorder.ts',
  ), 'utf8')
  const handler = readFileSync(join(
    process.cwd(),
    'src/learning-core/implementation/spaced-retest-handler.ts',
  ), 'utf8')
  const taskCompletion = readFileSync(join(
    process.cwd(),
    'src/learning-core/adapters/prisma/prisma-task-completion-processor.ts',
  ), 'utf8')

  assert.doesNotMatch(recorder, /studyTasksDaily|task_completed/)
  assert.match(recorder, /pg_advisory_xact_lock/)
  assert.match(handler, /Intervention/)
  assert.match(handler, /intervention\.dispatch\(\{/)
  assert.match(taskCompletion, /behaviorTypes: \['retest_scheduled'\]/)
  assert.match(taskCompletion, /behaviorTypes: \['retest_submitted'\]/)
  assert.match(taskCompletion, /record\.evidenceRef === request\.context\.causationId/)
})

test('the canonical numeric reference policy remains an internal learning-core seam', () => {
  const rootEntry = readFileSync(join(
    process.cwd(),
    'src/learning-core/public/v1/index.ts',
  ), 'utf8')

  assert.doesNotMatch(
    rootEntry,
    /canonical-learning-ref|CanonicalNumericLearningRef/,
  )
})

test('the public Intervention Interface does not expose persistence processors', () => {
  const source = readFileSync(join(
    process.cwd(),
    'src/learning-core/public/v1/intervention.interface.ts',
  ), 'utf8')
  const coreNestModule = readFileSync(join(
    process.cwd(),
    'src/learning-core/learning-core.nest-module.ts',
  ), 'utf8')
  const legacyRuntime = readFileSync(join(
    process.cwd(),
    'src/learning-runtime/learning-runtime.nest-module.ts',
  ), 'utf8')

  assert.doesNotMatch(source.replace(/\/\*[\s\S]*?\*\//g, ''), /TaskCompletionProcessor|Prisma|Nest|StudyTasksDaily/)
  assert.match(coreNestModule, /exports: \[[^\]]*InterventionNestModule/)
  assert.doesNotMatch(legacyRuntime, /PrismaTaskCompletionProcessor|InterventionHandler/)
})

test('the public LearningEvents Interface does not expose Outbox delivery machinery', () => {
  const source = readFileSync(join(
    process.cwd(),
    'src/learning-core/events/public/v1/learning-events.interface.ts',
  ), 'utf8')

  assert.doesNotMatch(source, /Outbox|Prisma|Nest|attempts|publishedAt|availableAt/)
})

test('LearnerInsight remains internal and exposes only a read snapshot seam', () => {
  const rootEntry = readFileSync(join(
    process.cwd(),
    'src/learning-core/public/v1/index.ts',
  ), 'utf8')
  const insightInterface = readFileSync(join(
    process.cwd(),
    'src/learning-core/insight/public/v1/learner-insight.interface.ts',
  ), 'utf8')
  const nestModule = readFileSync(join(
    process.cwd(),
    'src/learning-core/learning-core.nest-module.ts',
  ), 'utf8')

  assert.doesNotMatch(rootEntry, /LearnerInsight|LEARNER_INSIGHT/)
  assert.match(insightInterface, /interface LearnerInsightReader/)
  assert.doesNotMatch(insightInterface, /consume\(|rebuild\(|Prisma|Nest|LearningEvidenceRecordedEvent/)
  assert.doesNotMatch(nestModule, /exports: \[[^\]]*LearnerInsightNestModule/)
  assert.match(nestModule, /exports: \[[^\]]*LearningProjectionNestModule/)
})

test('the public LearningProjection Interface hides insight and persistence machinery', () => {
  const source = readFileSync(join(
    process.cwd(),
    'src/learning-core/projection/public/v1/learning-projection.interface.ts',
  ), 'utf8')

  assert.match(source, /interface LearningProjection/)
  assert.match(source, /read\(query: LearningProjectionQuery\)/)
  assert.doesNotMatch(source, /LearnerInsight|Prisma|Nest|LearningEvidenceRecord/)
})

test('role projection Adapters depend only on the public learning seam', () => {
  for (const relativePath of [
    'src/student/student-learning-projection.controller.ts',
    'src/parent/parent-learning-projection.controller.ts',
    'src/teacher/teacher-learning-projection.controller.ts',
  ]) {
    const source = readFileSync(join(process.cwd(), relativePath), 'utf8')
    const learningCoreImports = [...source.matchAll(
      /from ['"]([^'"]*learning-core\/[^'"]+)['"]/g,
    )].map(match => match[1])

    assert.deepEqual(learningCoreImports, ['../learning-core/public/v1'])
    assert.match(source, /common\/learning-core-http/)
  }
})

test('the public LearningPlan Interface owns daily decisions without exposing persistence or task state', () => {
  const source = readFileSync(join(
    process.cwd(),
    'src/learning-core/plan/public/v1/learning-plan.interface.ts',
  ), 'utf8')
  const coreNestModule = readFileSync(join(
    process.cwd(),
    'src/learning-core/learning-core.nest-module.ts',
  ), 'utf8')

  assert.match(source, /interface LearningPlan/)
  assert.match(source, /read\(query: LearnerTodayPlanQuery\)/)
  assert.match(source, /dispatch\(command: CommitPlanItemCommand\)/)
  assert.doesNotMatch(source, /Prisma|Nest|Store|pg_advisory|StudyTasksDaily|taskStatus/)
  assert.match(coreNestModule, /exports: \[[^\]]*LearningPlanNestModule/)
})

test('the public calendar policy exposes range and closed-period DTOs without calendar internals', () => {
  const source = readFileSync(join(
    process.cwd(),
    'src/learning-core/plan/public/v1/learning-plan.interface.ts',
  ), 'utf8')
  assert.match(source, /interface LearningCalendarPolicy[\s\S]*range\(input: \{ startDate: string; endDate: string \}\)/)
  assert.match(source, /normalizeClosedPeriod\(input: \{ selector: LearningCalendarPeriodSelector \}\)/)
  assert.match(source, /export type LearningCalendarRange = \{[\s\S]*timezone:[\s\S]*localStart:[\s\S]*localEnd:[\s\S]*periodStart:[\s\S]*periodEnd:[\s\S]*localDayCount:[\s\S]*policyVersion:/)
  assert.match(source, /export type NormalizedClosedLearningPeriod = \{[\s\S]*timezoneSource: 'system_default'[\s\S]*periodEnd:[\s\S]*policyVersion:/)
  assert.doesNotMatch(source, /Prisma|DateTimeFormat|timezoneOffsetMs|CalendarClock/)
})

test('role HTTP Adapters for today-learning depend only on the public learning seam', () => {
  for (const relativePath of [
    'src/student/student-today-learning.controller.ts',
    'src/family-learning/family-learning.controller.ts',
  ]) {
    const source = readFileSync(join(process.cwd(), relativePath), 'utf8')
    const learningCoreImports = [...source.matchAll(
      /from ['"]([^'"]*learning-core\/[^'"]+)['"]/g,
    )].map(match => match[1])

    assert.deepEqual(learningCoreImports, ['../learning-core/public/v1'])
    assert.doesNotMatch(source, /StudentService|Prisma/)
  }
})

test('learning-core never imports student role Modules', () => {
  const root = join(process.cwd(), 'src/learning-core')
  const violations = listTypeScriptFiles(root).flatMap(file => {
    const source = readFileSync(file, 'utf8')
    return source.split('\n').flatMap((line, index) => (
      /from ['"][^'"]*\/student(?:-v2)?(?:\/|['"])/.test(line)
        ? [`${file.replace(process.cwd(), '')}:${index + 1}`]
        : []
    ))
  })

  assert.deepEqual(violations, [])
})

function listTypeScriptFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) return listTypeScriptFiles(path)
    return entry.isFile() && entry.name.endsWith('.ts') ? [path] : []
  })
}
