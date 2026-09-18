import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const source = readFileSync(new URL('../src/views/student/LessonFiveStep.vue', import.meta.url), 'utf8')

test('五步学习第 2 步复用错题本式的直接对话流', () => {
  assert.match(source, /<header v-if="progress\.currentStep !== 2" class="fs-hero">/)
  assert.match(source, /<ol v-if="progress\.currentStep !== 2" class="fs-progress"/)
  assert.match(source, /<header class="fs-thread-head"><button class="fs-thread-back"[^>]*>← 返回课程<\/button>/)
  assert.match(source, /@click="showGuidedExplanation">看讲解<\/button>/)
  assert.match(source, /v-if="guidedExplanationVisible" class="fs-message fs-message-coach fs-guided-explanation"/)
  assert.match(source, /<button class="fs-text-button"[^>]*>给点提示<\/button>/)
  assert.match(source, /placeholder="说说你的想法…"/)
  assert.match(source, /if \(clearDraft\) guidedAnswer\.value = ''/)
  assert.match(source, /async function loadGuidedRelations\(resetExplanation = true\)/)
  assert.match(source, /if \(resetExplanation\) guidedExplanationVisible\.value = false/)
  assert.match(source, /await loadGuidedRelations\(false\)/)
  assert.match(source, /const advancedToNextRelation = currentGuidedRelation\.value\?\.knowledgePointId !== activeKnowledgePointId \|\| guidedRelationIndex\.value !== activeRelationIndex/)
  assert.match(source, /guidedExplanationVisible\.value = guidedExplanationVisible\.value && !advancedToNextRelation/)
  assert.doesNotMatch(source, /一步一步聊明白/)
  assert.doesNotMatch(source, /卡住了？先看讲解和例子/)
  assert.doesNotMatch(source, /输入你的想法…/)
  assert.doesNotMatch(source, /回车发送 · Shift \+ 回车换行<\/p>/)
})
