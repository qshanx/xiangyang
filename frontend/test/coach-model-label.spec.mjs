import assert from 'node:assert/strict'
import { test } from 'node:test'
import { coachModelLabel } from '../src/modules/coach-model-label.ts'

test('student labels hide only approved provider annotations', () => {
  assert.equal(coachModelLabel('DeepSeek 直连'), 'DeepSeek')
  assert.equal(coachModelLabel('GPT 5.6 (ERGO)'), 'GPT-5.6')
  assert.equal(coachModelLabel('GPT-5.6（ERGO）'), 'GPT-5.6')
  assert.equal(coachModelLabel('GLM 5.3（智谱）'), 'GLM-5.3')
  assert.equal(coachModelLabel('Kimi'), 'Kimi')
})
test('unconfirmed versions and meaningful variants are preserved', () => {
  for (const label of ['GPT 5.7 (ERGO)', 'DeepSeek V4 Pro', 'GPT-5.6 sol', 'GLM 5.4（智谱）', '学校专用模型']) assert.equal(coachModelLabel(label), label)
  assert.equal(coachModelLabel(null), '暂无可用模型')
})
