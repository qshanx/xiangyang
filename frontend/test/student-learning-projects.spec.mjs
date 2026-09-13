import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const source = readFileSync(new URL('../src/views/student/AiTeacher.vue', import.meta.url), 'utf8')
test('learning projects use all-subject history and retain legacy saved links', () => {
  assert.match(source, /await getChatSessions\(\)/)
  assert.doesNotMatch(source, /await getChatSessions\(currentSubject/)
  assert.doesNotMatch(source, /aria-label="切换学科"/)
  assert.match(source, /route\.query\.chatSession/)
  assert.match(source, /Number\(route\.query\.session\)/)
  assert.match(source, /Number\(route\.query\.project\)/)
  assert.match(source, /startNewSessionDraft\(\)/)
  assert.match(source, /startNewSessionDraft\(activeLearningProject\)/)
})
test('project switching protects drafts and failed history prevents sending', () => {
  assert.match(source, /composerDrafts = new Map/)
  assert.match(source, /sessionHistoryState\.value !== 'ready'/)
  assert.match(source, /if \(run !== sessionSwitchRun\) return/)
  assert.match(source, /learningProjectVersion = draftProjectVersion\.value/)
  assert.match(source, /createChatSession\(payload, retry\.key\)/)
  assert.match(source, /operation\.signal\.removeEventListener\('abort', cancelReader\)/)
})

test('conversation instruction starts with an editable, grade-neutral coach template', () => {
  const template = readFileSync(new URL('../src/modules/default-coach-conversation-instruction.ts', import.meta.url), 'utf8')

  assert.match(template, /defaultCoachConversationInstruction/)
  assert.match(template, /当前选择的教材和当地考情/)
  assert.match(template, /不把年级固定为八年级/)
  assert.doesNotMatch(template, /八年级数学 AI 学习教练/)
  assert.match(source, /defaultCoachConversationInstruction\(\{ subject: currentSubject\.value, grade: currentGrade\.value \}\)/)
  assert.match(source, /await updateChatSession\(currentSessionId\.value, \{ learningRequirements \}\)/)
  assert.match(source, /恢复默认提示词/)
})
