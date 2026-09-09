import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { guidedFixture } from './support-guided-learning-fixture'
import { decodeRelationAttempts, knowledgePointPassed } from '../src/learning-core/five-step/implementation/lesson-five-step-progress-handler'
const input = { learnerId: 8, lessonId: 644 }
test('先返回教学与具体问题，不暴露标准答案；刷新恢复求助记录', async () => {
  const f = guidedFixture()
  const opened = await f.service.relations(input)
  assert.ok(opened.knowledgePoints[0].teaching)
  assert.equal(opened.knowledgePoints[0].questions.length, 2)
  assert.equal('relations' in opened.knowledgePoints[0], false)
  await f.service.turn({ ...input, knowledgePointId: 11, relationIndex: 0, message: '我还不懂', expectedRevision: opened.revision })
  const resumed = await f.service.relations(input)
  assert.equal(resumed.history[0].message, '我还不懂')
  assert.equal(resumed.progress[0].passed, false)
  assert.equal(f.requests[0].preferredModelId, 7)
})

test('只在进入当前知识点时生成教练首轮，下一知识点按需生成', async () => {
  const f = guidedFixture({ multiplePoints: true })
  const first = await f.service.relations(input)
  assert.equal(first.knowledgePoints.length, 1)
  assert.equal(f.requests[0].maxTokens, 1200)
  await f.service.turn({ ...input, knowledgePointId: 11, relationIndex: 0, message: '必须同时满足两个方程', expectedRevision: first.revision })
  await f.service.turn({ ...input, knowledgePointId: 11, relationIndex: 1, message: '4+2=6 且 4-2=2，所以是解', expectedRevision: f.learning.revision })
  const second = await f.service.relations(input)
  assert.equal(second.knowledgePoints.length, 2)
  assert.equal(f.requests.filter(request => request.userPrompt.includes('输出格式：{"relations"')).length, 2)
})

test('概念理解后应用失误不重置，修正后通过；旧revision拒绝', async () => {
  const f = guidedFixture(); await f.service.relations(input)
  const send = (message: string, relationIndex: number) => f.service.turn({ ...input, knowledgePointId: 11, relationIndex, message, expectedRevision: f.learning.revision })
  await send('必须同时满足两个方程', 0)
  const wrong = await send('4+2=6，4-2=3', 1)
  assert.equal(wrong.progress[0].nextRelationIndex, 1)
  assert.equal(wrong.progress[0].passed, false)
  await assert.rejects(() => f.service.turn({ ...input, knowledgePointId: 11, relationIndex: 1, message: '4-2=2', expectedRevision: 1 }), /进度已更新/)
  const corrected = await send('4+2=6，4-2=2，所以是解', 1)
  assert.equal(corrected.progress[0].passed, true)
  assert.equal(knowledgePointPassed(decodeRelationAttempts(f.events), 11), true)
})
test('模型失败不写入通过事实或消耗revision，可以重试', async () => {
  const f = guidedFixture(); await f.service.relations(input)
  const revision = f.learning.revision; f.fail()
  await assert.rejects(() => f.service.turn({ ...input, knowledgePointId: 11, relationIndex: 0, message: '我还不懂', expectedRevision: revision }))
  assert.equal(f.learning.revision, revision)
  assert.equal(f.events.filter(x => x.transition === 'relation_attempt').length, 0)
})

test('判定回复带说明和 JSON 代码块时仍能接受正确作答', async () => {
  const f = guidedFixture(); const opened = await f.service.relations(input)
  f.replyWith('老师判断如下：\n```json\n{"correct":true,"feedback":"你判断得很准确。"}\n```')
  const result = await f.service.turn({ ...input, knowledgePointId: 11, relationIndex: 0, message: '必须同时满足两个方程', expectedRevision: opened.revision })
  assert.equal(result.correct, true)
  assert.equal(result.nextPrompt, '请检验 $x=4$、$y=2$ 是否是方程组 $x+y=6$、$x-y=2$ 的解，直接写出你的检验过程。')
})

test('旧关系快照升级为先教后问，保留已经完成的概念证据', async () => {
  const f = guidedFixture()
  f.events.push({ step: 2, transition: 'relations_snapshot', summary: { relations: [{ knowledgePointId: 11, name: '认识二元一次方程组', relations: ['旧关系一', '旧关系二'] }] } })
  f.events.push({ step: 2, transition: 'relation_attempt', summary: { knowledgePointId: 11, relationIndex: 0, correct: true } })
  const result = await f.service.relations(input)
  assert.ok(result.knowledgePoints[0].teaching)
  assert.equal(result.progress[0].nextRelationIndex, 1)
  assert.equal(f.events.filter(x => x.transition === 'relations_snapshot').length, 2)
})

test('并发提交同一revision只能写入一条作答事实', async () => {
  const f = guidedFixture(); const opened = await f.service.relations(input)
  const command = { ...input, knowledgePointId: 11, relationIndex: 0, message: '我还不懂', expectedRevision: opened.revision }
  const results = await Promise.allSettled([f.service.turn(command), f.service.turn(command)])
  assert.equal(results.filter(x => x.status === 'fulfilled').length, 1)
  assert.equal(f.events.filter(x => x.transition === 'relation_attempt').length, 1)
})
