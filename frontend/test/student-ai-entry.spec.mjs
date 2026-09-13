import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { parseStudentAiEntryMode } from '../src/config/student-ai-entry-mode.ts'

const source = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

test('student AI entry mode has one safe build-time parser', () => {
  assert.equal(parseStudentAiEntryMode(undefined), 'v1')
  assert.equal(parseStudentAiEntryMode(''), 'v1')
  assert.equal(parseStudentAiEntryMode('invalid'), 'v1')
  assert.equal(parseStudentAiEntryMode('dual'), 'dual')
  assert.equal(parseStudentAiEntryMode('v1'), 'v1')

  const layout = source('../src/layout/StudentLayout.vue')
  assert.match(layout, /isStudentAiV1EntryMode/)
  assert.match(layout, /AI 学习教练/)
  assert.equal(layout.includes(':hide-navigation="isAiTeacherRoute"'), true)
  assert.match(layout, /!isStudentAiV1EntryMode \? \[\{ path: '\/student\/ai-teacher-v2'/)
})

test('all released learning-coach sources use V1 stable hints and V2 remains a deep-link compatibility page', () => {
  const router = source('../src/router/index.ts')
  const dashboard = source('../src/views/student/Dashboard.vue')
  const lesson = source('../src/views/student/LearningLesson.vue')
  const courseDetail = source('../src/views/student/LearningCourseDetail.vue')
  const coach = source('../src/views/student/AiTeacher.vue')
  const v2 = source('../src/views/student/AiTeacherV2.vue')

  assert.match(router, /path: 'ai-teacher', name: 'StudentAiTeacher'/)
  assert.match(router, /path: 'ai-teacher-v2', name: 'StudentAiTeacherV2'/)
  assert.doesNotMatch(router, /ai-teacher-v3/)

  assert.match(dashboard, /query: \{ taskRef: target\.taskRef \}/)
  assert.match(lesson, /query: \{ lessonRef: lesson\.value\.lessonRef \}/)
  assert.match(courseDetail, /name: 'StudentLessonFiveStep', params: \{ lessonRef \}/)
  assert.match(coach, /const routeCoachLessonRef = computed/)
  assert.match(coach, /item\.lessonRef === lessonRef/)
  assert.match(coach, /learningRound\.loadTaskPreview\(taskRef\)/)
  assert.match(coach, /learningRound\.loadWrongQuestionPreview\(wrongQuestionRef/)
  assert.match(coach, /learningRound\.loadPreview\(candidate\.lessonRef, candidate\.knowledgePointRef\)/)

  const v2Return = v2.slice(v2.indexOf('function openCanonicalCoach'), v2.indexOf('interface SessionV2'))
  assert.match(v2Return, /router\.push\(\{ name: 'StudentAiTeacher' \}\)/)
  assert.doesNotMatch(v2Return, /query|activeSessionId/)
  assert.match(v2, /历史会话不会自动合并/)
})

test('AI coach keeps one readable desktop column and one visible mobile composer surface', () => {
  const coach = source('../src/views/student/AiTeacher.vue')

  assert.match(coach, /\.message-row \{ width: min\(920px, 100%\); \}/)
  assert.match(coach, /\.composer-shell \{[\s\S]*width: min\(920px, calc\(100% - 48px\)\);/)
  assert.match(coach, /\.composer-toolbar \{[\s\S]*display: flex;[\s\S]*border-bottom: 1px solid var\(--coach-border\);/)
  assert.match(coach, /\.ai-teacher-page \{ height: 100%; min-height: 0; overflow: hidden; \}/)
  assert.match(coach, /\.messages-area \{ min-height: 0; padding: 22px 16px 28px; overflow-y: auto; \}/)
  assert.match(coach, /@media \(max-width: 768px\)[\s\S]*\.composer-shell \{ width: calc\(100% - 28px\);/)
})

test('AI 教练只从底部编辑指令，并保留项目指令的作用范围说明', () => {
  const coach = source('../src/views/student/AiTeacher.vue')
  const editor = source('../src/views/student/components/LearningProjectEditor.vue')
  assert.doesNotMatch(coach, /class="project-prompt-shortcut"/)
  assert.match(coach, /focus: 'instruction'/)
  assert.match(editor, /AI 教练指令（选填）/)
  assert.match(editor, /教材范围、答题和学习流程仍以系统规则为准/)
  assert.match(editor, /props\.focus === 'instruction'/)
})

test('AI 教练输入区可保存本次对话指令，并在首条消息前带入新会话', () => {
  const coach = source('../src/views/student/AiTeacher.vue')
  const api = source('../src/api/student.ts')

  assert.match(coach, /编辑整个项目的指令/)
  assert.match(coach, /本次对话指令/)
  assert.match(coach, /不会覆盖教材范围、答题规则或平台教练指令/)
  assert.match(coach, /pendingConversationInstruction/)
  assert.match(coach, /payload\.learningRequirements = pendingConversationInstruction\.value/)
  assert.match(coach, /updateChatSession\(currentSessionId\.value, \{ learningRequirements \}\)/)
  assert.match(api, /learningRequirements\?: string \| null/)
})

test('AI coach collapses mobile history into a dismissible drawer', () => {
  const coach = source('../src/views/student/AiTeacher.vue')

  assert.match(coach, /const mobileHistoryOpen = ref\(false\)/)
  assert.match(coach, /class="conversation-sidebar" :class="\{ 'mobile-open': mobileHistoryOpen \}"/)
  assert.match(coach, /class="mobile-history-toggle"/)
  assert.match(coach, /aria-controls="mobile-conversation-drawer"/)
  assert.match(coach, /mobileHistoryOpen\.value = false/)
  assert.match(coach, /\.conversation-sidebar\.mobile-open \{[\s\S]*height: min\(62dvh, 520px\)/)
  assert.match(coach, /\.mobile-history-backdrop \{[\s\S]*inset: 54px 0 0/)
})

test('AI coach attaches a whole textbook or directly starts one routed knowledge point', () => {
  const coach = source('../src/views/student/AiTeacher.vue')
  const textbookEntry = coach.slice(
    coach.indexOf('async function enterTextbookConversation'),
    coach.indexOf('async function enterKnowledgePointConversation'),
  )
  const knowledgePointEntry = coach.slice(
    coach.indexOf('async function enterKnowledgePointConversation'),
    coach.indexOf('async function enterRoutedKnowledgePointConversation'),
  )

  assert.match(coach, /@click="enterTextbookConversation\(kb\)"/)
  assert.match(textbookEntry, /createScopedCoachConversation\(getKbDisplayName\(knowledgeBase\), knowledgeBase\)/)
  assert.doesNotMatch(textbookEntry, /sendMessage\(/)
  assert.match(coach, /route\.query\.contentRef/)
  assert.match(coach, /route\.query\.knowledgePointRef/)
  assert.match(coach, /enterKnowledgePointConversation\(resolved\.topic, resolved\.knowledgeBase\)/)
  assert.match(knowledgePointEntry, /createScopedCoachConversation\(topic\.displayName, knowledgeBase\)/)
  assert.match(knowledgePointEntry, /await sendMessage\(\)/)
  assert.match(coach, /subject: currentSubject\.value/)
  assert.match(coach, /kbIds: \[knowledgeBase\.id\]/)
})

test('AI coach gates the LearningRound surface on an active teacher task', () => {
  const coach = source('../src/views/student/AiTeacher.vue')

  assert.match(coach, /const isLearningRoundReleased = computed\(\(\) => Boolean\(roundTaskRef\.value\)\)/)
  assert.doesNotMatch(coach, /from '@\/config\/learning-round-release'/)
  assert.match(coach, /<section v-if="!currentSessionId && hasRoutedCoachTarget" class="coach-scope-panel"/)
})

test('wrong book opens its own question-bound coaching route without enabling legacy coach rounds', () => {
  const wrongBook = source('../src/views/student/WrongBook.vue')
  const coach = source('../src/views/student/WrongQuestionCoach.vue')
  const router = source('../src/router/index.ts')
  assert.doesNotMatch(wrongBook, /isLearningRoundReleased|StudentAiTeacher/)
  assert.match(wrongBook, /wrongQuestionCoachRoute/)
  assert.match(router, /name: 'StudentWrongQuestionCoach'/)
  assert.match(router, /WrongQuestionCoach\.vue/)
  assert.match(coach, /\/student\/wrong-questions\//)
  assert.match(coach, /\/coaching/)
  assert.doesNotMatch(wrongBook, /\/review|提交答案/)
})
