import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { readLearningMapSteps } from '../src/student/wrong-question-map-steps'
import { QuestionCoachingService, newCoaching } from '../src/student/question-coaching/question-coaching.service'
import type { CoachTarget } from '../src/student/question-coaching/question-coaching.store'
import { PrismaQuestionCoachingStore } from '../src/student/question-coaching/prisma-question-coaching.store'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'

const steps = [{ title: '确认条件', content: '已知 $x=2$。' }, { title: '代入求值', content: '$$x+3=5$$' }]
function fixture(target: CoachTarget, desktopPhotoSolve = false) {
  let state: any = newCoaching(), calls = 0, maps = 0, foldedTitles: boolean | undefined, failure = false, race = false, waitForSteps: Promise<void> | undefined, enteredSteps: (() => void) | undefined
  let conversation: any = null
  const ai: any = {
    learningMap: async () => { maps++; return '已知 $x=2$，代入得到 $x+3=5$。' },
    learningMapStream: async function* () { maps++; yield { type: 'completed', content: '已知 $x=2$，代入得到 $x+3=5$。' } },
    learningMapSteps: async (_question: unknown, content: string, _photoStudyOfficialOnly: boolean, folded: boolean) => {
      foldedTitles = folded
      calls++; assert.match(content, /x/)
      enteredSteps?.()
      if (waitForSteps) await waitForSteps
      if (race) state = { ...state, version: state.version + 1, messages: [...state.messages, { role: 'user', content: '新消息' }] }
      if (failure) throw Error('private provider failure')
      return structuredClone(steps)
    },
  }
  const store: any = {
    load: async (userId: number) => {
      if (userId !== 8) throw Error('not found')
      return { target, id: target.id, userId, coachingState: structuredClone(state), desktopPhotoSolve, hasSourceImage: false, userAnswer: '', correctAnswer: '5',
        question: { title: '已知 x=2，求 x+3', type: 'fill_blank', options: [], knowledgePoints: [] },
        readConversation: async () => structuredClone(conversation), readTraining: async () => null, readHistory: async () => [] }
    },
    compareAndSwap: async (_user: number, _target: CoachTarget, expected: any, next: any) => {
      if (JSON.stringify(expected) !== JSON.stringify(state)) throw Error('stale map')
      state = structuredClone(next); return structuredClone(next)
    },
  }
  return { common: new QuestionCoachingService(store, ai), state: () => state, calls: () => calls, maps: () => maps, foldedTitles: () => foldedTitles,
    fail: () => { failure = true }, race: () => { race = true }, legacy: () => { state.learningMap = { content: '旧讲解 $x+3=5$。', recordedAt: '2026-10-12' } },
    blockSteps: () => {
      let release!: () => void, entered!: () => void
      const started = new Promise<void>(resolve => { entered = resolve })
      waitForSteps = new Promise<void>(resolve => { release = resolve })
      enteredSteps = entered
      return { started, release: () => { waitForSteps = undefined; enteredSteps = undefined; release() } }
    },
    conversation: () => { conversation = { messages: [{ id: 'u', role: 'user', content: '生成学习地图' }, { id: 'a', replyTo: 'u', role: 'assistant', stage: 'guide', status: 'complete', content: '已讲解 $x+3=5$。' }] } } }
}

test('步骤协议只读取明确有序数组，不按 Markdown 猜步骤', () => {
  assert.deepEqual(readLearningMapSteps(steps), steps)
  for (const invalid of [null, '## 第一步\n猜测', [], [{ title: 'A', content: '' }], Array(21).fill(steps[0]), [{ title: 'A', content: 'x'.repeat(6001) }]]) assert.equal(readLearningMapSteps(invalid), undefined)
})
test('步骤生成校验拒绝损坏公式和丢失原图，不能发布残缺步骤', async () => {
  const ai: any = Object.create(StudentWrongQuestionAiAnalysisService.prototype)
  let result: any = { steps }
  ai.learningJson = async (_operation: string, _prompt: string, _data: unknown, validate: any) => validate(result)
  assert.deepEqual(await ai.learningMapSteps({}, '原图的文字'), steps)
  result = { steps: [{ title: '第一步', content: '$x=2' }] }
  await assert.rejects(() => ai.learningMapSteps({}, '原图文字'), /暂时不可用/)
  result = { steps }
  await assert.rejects(() => ai.learningMapSteps({}, '```geometry\nA=point(0,1)\n```'), /缺少原有图形/)
  result = { steps: null }; assert.equal(await ai.learningMapSteps({}, '无可靠顺序'), undefined)
})
test('错题与拍题地图先保存正文，点击分步才生成步骤，重复读取不重新生成', async () => {
  for (const target of [{ kind: 'wrong-question', id: 7 }, { kind: 'photo-session', id: 'p-1' }] as CoachTarget[]) {
    const f = fixture(target), initial = await f.common.prepareLearningMap(8, target)
    assert.equal(initial.learningMap?.steps, undefined); assert.equal(f.calls(), 0)
    const result = await f.common.prepareLearningMap(8, target)
    assert.deepEqual(result.learningMap?.steps, steps)
    assert.equal(result.phase, 'guide'); assert.equal(f.state().conversation, undefined)
    await f.common.prepareLearningMap(8, target)
    assert.equal(f.calls(), 1); assert.equal(f.maps(), 1)
    await assert.rejects(() => f.common.prepareLearningMap(9, target), /not found/)
  }
})
test('桌面拍题的步骤请求写出折叠后的关键思路，错题本和其他拍题沿用原提示', async () => {
  const photo: CoachTarget = { kind: 'photo-session', id: 'p-1' }
  const bookmark: CoachTarget = { kind: 'wrong-question', id: 7 }
  const ai: any = Object.create(StudentWrongQuestionAiAnalysisService.prototype)
  let prompt = ''
  const reasoning = [{ title: '第 2 空：have fun 后接动词的 -ing 形式', content: '所以填 playing。' }]
  ai.learningJson = async (operation: string, system: string, input: unknown, validate: any) => {
    assert.equal(operation, 'learning_map_steps')
    assert.deepEqual(input, { question: { title: 'have fun ___ (play)' }, content: '用 have fun doing 判断词形。' })
    prompt = system
    return validate({ steps: reasoning })
  }
  for (const [target, desktop] of [[photo, true], [photo, false], [bookmark, false]] as const) {
    const f = fixture(target, desktop)
    await f.common.prepareLearningMap(8, target)
    await f.common.prepareLearningMap(8, target)
    assert.equal(f.foldedTitles(), desktop)
    const result = await ai.learningMapSteps({ title: 'have fun ___ (play)' }, '用 have fun doing 判断词形。', target === photo, f.foldedTitles())
    assert.deepEqual(result, reasoning)
    assert.equal(prompt.includes('只看每段 title'), desktop)
    assert.equal(prompt.includes('简单题合并重复及连续化简'), desktop)
  }
})
test('同一地图并发补步骤只调用一次模型', async () => {
  const target: CoachTarget = { kind: 'photo-session', id: 'p-1' }, f = fixture(target)
  await f.common.prepareLearningMap(8, target)
  const gate = f.blockSteps()
  const first = f.common.prepareLearningMap(8, target)
  await gate.started
  const second = f.common.prepareLearningMap(8, target)
  await Promise.resolve()
  assert.equal(f.calls(), 1)
  gate.release()
  const [firstResult, secondResult] = await Promise.all([first, second])
  assert.deepEqual(firstResult.learningMap?.steps, steps)
  assert.deepEqual(secondResult.learningMap?.steps, steps)
  assert.equal(f.calls(), 1)
})
test('流式地图完成不等待步骤模型，点击分步后才额外生成并保存', async () => {
  const target: CoachTarget = { kind: 'photo-session', id: 'p-1' }, f = fixture(target), events: any[] = []
  for await (const event of f.common.prepareLearningMapStream(8, target)) events.push(event)
  const completed = events.at(-1)
  assert.equal(completed.type, 'completed'); assert.ok(completed.result.learningMap.content)
  assert.equal(completed.result.learningMap.steps, undefined); assert.equal(f.calls(), 0); assert.equal(f.maps(), 1)
  await f.common.prepareLearningMap(8, target)
  assert.deepEqual(f.state().learningMap.steps, steps); assert.equal(f.calls(), 1); assert.equal(f.maps(), 1)
})
test('旧地图按原文补步骤，生成失败保留完整地图、不暴露内部错误', async () => {
  const target: CoachTarget = { kind: 'wrong-question', id: 7 }, f = fixture(target)
  f.legacy(); f.fail()
  const result = await f.common.prepareLearningMap(8, target)
  assert.equal(result.learningMap?.content, '旧讲解 $x+3=5$。')
  assert.equal(result.learningMap?.steps, undefined); assert.equal(result.version, 0); assert.equal(f.maps(), 0)
})
test('普通对话已完成地图只重组原文，不重新解题', async () => {
  const target: CoachTarget = { kind: 'wrong-question', id: 7 }, f = fixture(target)
  f.conversation()
  const result = await f.common.prepareLearningMap(8, target)
  assert.equal(result.learningMap?.content, '已讲解 $x+3=5$。'); assert.deepEqual(result.learningMap?.steps, steps)
  assert.equal(f.maps(), 0)
})
test('旧步骤生成异步回包不能覆盖新的学习记录', async () => {
  const target: CoachTarget = { kind: 'photo-session', id: 'p-1' }, f = fixture(target)
  await f.common.prepareLearningMap(8, target)
  f.race()
  await assert.rejects(() => f.common.prepareLearningMap(8, target), /stale map/)
  assert.equal(f.state().messages.at(-1).content, '新消息'); assert.equal(f.state().learningMap.steps, undefined)
})


function photoReadingMapFixture(missing: string[], storedMap?: string, recheck?: { subject: string; title: string; reply: string }) {
  const target = { kind: 'photo-session', id: 'f0000000-0000-4000-8000-000000000001' } as const
  let state = { ...newCoaching(), ...(storedMap ? { learningMap: { content: storedMap, recordedAt: '2026-12-05' }, learningMapContext: JSON.stringify(['', '']) } : {}) }
  const candidate = {
    status: 'ready', batch: { mode: 'teacher', contractVersion: 3 },
    recognitionEvidence: { complete: !missing.length, missing, answerStatus: 'readable', source: 'image' },
    source: { kind: 'whole_page', pageId: 'f0000000-0000-4000-8000-000000000002', questionKey: 'q1', questionNo: '25' },
    card: recheck?.subject === '数学'
      ? { title: recheck.title, type: 'short_answer', subject: '数学', userAnswer: '', correctAnswer: '', options: [] }
      : { title: recheck?.title ?? (missing.length ? 'Where is Alice’s bike?' : 'Alice keeps her bike in the hall. Where is Alice’s bike?'),
      type: 'single_choice', subject: '英语', userAnswer: 'B', correctAnswer: '',
      options: [{ label: 'A', content: 'In the hall.' }, { label: 'B', content: 'In the yard.' }] },
  }
  const store = new PrismaQuestionCoachingStore({ photoStudySession: { findFirst: async () => ({
    id: target.id, revision: 1, candidate, coachingState: structuredClone(state),
  }) } } as any, {} as any)
  const source = { mimeType: 'image/png', data: Buffer.from('synthetic question image') }
  store.readSourceImage = async () => source
  store.compareAndSwap = async (_owner, _target, _expected, next) => (state = structuredClone(next))
  const inputs: unknown[] = []
  const ai = {
    async learningMap(input: { originalAnswer?: string }, official: boolean, image: unknown) {
      inputs.push(input)
      if (recheck) {
        assert.equal(official, true)
        assert.deepEqual(image, source)
        return recheck.reply
      }
      return input.originalAnswer ? '按学生作答猜了 B 是正确答案。' : '题干说明自行车在大厅，所以应选 A。'
    },
    async *learningMapStream(input: { originalAnswer?: string }, official: boolean, _signal: unknown, _observation: unknown, image: unknown) {
      yield { type: 'completed', content: await this.learningMap(input, official, image) }
    },
  }
  return { common: new QuestionCoachingService(store, ai as any), target, inputs, state: () => state }
}

test('已建拍题会话缺阅读原文时两种学习地图入口均保留待核对，不展示旧猜测', async () => {
  const f = photoReadingMapFixture(['这一题缺少 Alice 相关阅读材料'], 'B 是正确答案。')
  const before = f.state()
  assert.equal((await f.common.coaching(8, f.target)).learningMap, undefined)
  await assert.rejects(() => f.common.prepareLearningMap(8, f.target), /补拍.*阅读原文/)
  await assert.rejects(async () => {
    for await (const event of f.common.prepareLearningMapStream(8, f.target)) assert.fail(JSON.stringify(event))
  }, /补拍.*阅读原文/)
  assert.deepEqual(f.inputs, [])
  assert.deepEqual(f.state(), before)
})

test('题面完整但暂未核得参考的英语拍题仍能讲解，模型首轮不读取学生选项', async () => {
  for (const streaming of [false, true]) {
    const f = photoReadingMapFixture([])
    if (streaming) for await (const _ of f.common.prepareLearningMapStream(8, f.target)) { /* drain */ }
    else await f.common.prepareLearningMap(8, f.target)
    assert.equal(f.inputs.length, 1)
    const [input] = f.inputs as [{ originalAnswer?: string; correctAnswer: string; title: string }]
    assert.match(input.title, /Alice/)
    assert.equal(input.originalAnswer, undefined)
    assert.equal(input.correctAnswer, '')
    const saved = await f.common.coaching(8, f.target)
    assert.match(saved.learningMap?.content ?? '', /大厅，所以应选 A/)
    assert.equal(saved.question.userAnswer, 'B')
  }
})

for (const example of [
  {
    subject: '英语', title: 'Where is Alice’s bike?', answer: 'B',
    old: '你的选择 B 与标准答案一致，回答正确。',
    reply: '本图只有问题和选项，缺少阅读原文。请补拍对应的文章，暂时无法核对原作答。',
  },
  {
    subject: '数学', title: '如图，计算阴影部分的周长和面积。', answer: '',
    old: '以正方形的两个对角顶点为圆心，两条四分之一圆弧围成了梭形。',
    reply: '右边弧的两个端点分别是右上角和右下角，右边为直径，这条弧是半圆弧。',
  },
]) for (const streaming of [false, true]) {
  test(`#938 ${example.subject}旧地图无参考且未核图，${streaming ? '流式' : '非流式'}重取同题图后保留原作答、历史和新讲解`, async () => {
    const f = photoReadingMapFixture([], example.old, example)
    const opened = await f.common.coaching(8, f.target)
    assert.equal(opened.learningMap, undefined)
    assert.equal(f.state().learningMap?.content, example.old)
    if (streaming) {
      let lastEvent
      for await (const event of f.common.prepareLearningMapStream(8, f.target)) lastEvent = event.type
      assert.equal(lastEvent, 'completed')
    } else {
      await f.common.prepareLearningMap(8, f.target)
    }
    assert.equal(f.inputs.length, 1)
    const refreshed = await f.common.coaching(8, f.target)
    assert.equal(refreshed.sessionId, f.target.id)
    assert.equal(refreshed.learningMap?.content, example.reply)
    assert.equal(refreshed.question.userAnswer, example.answer)
    const history = await f.common.learningHistory(8, f.target)
    assert.equal(history.learningMap?.content, example.reply)
    assert.deepEqual(history.previousLearningMaps?.map(map => map.content), [example.old])
  })
}

for (const [title, reply] of [
  ['What is the past tense of go?', 'go 的过去式是 went，属于不规则变化。'],
  ['Which word is a verb?', 'run 可表示动作，是动词，happy 描述状态，是形容词。'],
]) test('#938 独立语言题仍可读原学习地图，不要求补拍文章 ' + title, async () => {
  const f = photoReadingMapFixture([], reply, { subject: '英语', title, reply })
  assert.equal((await f.common.prepareLearningMap(8, f.target)).learningMap?.content, reply)
  assert.equal(f.inputs.length, 0)
})

test('#938 同页含文章的描述题仍从原图核对，不因收窄疑问词条件跳过', async () => {
  const reply = '文章说明这群小猫很可爱，找到形容外貌的原句就可以作答。'
  const f = photoReadingMapFixture([], '旧讲解', { subject: '英语', title: 'What do the kittens look like?', reply })
  assert.equal((await f.common.prepareLearningMap(8, f.target)).learningMap?.content, reply)
  assert.equal(f.inputs.length, 1)
})

for (const title of ['What can we learn from the text?', 'What is the best title for this text?', 'What is the meaning of this phrase in the text?']) {
  test('#938 明确依赖文章时不沿用旧猜测 ' + title, async () => {
    const reply = '当前未取得对应材料，请补拍阅读原文。'
    const f = photoReadingMapFixture([], '你答对了。', { subject: '英语', title, reply })
    assert.equal((await f.common.coaching(8, f.target)).learningMap, undefined)
    assert.equal((await f.common.prepareLearningMap(8, f.target)).learningMap?.content, reply)
    assert.equal((await f.common.coaching(8, f.target)).learningMap?.content, reply)
    assert.equal(f.inputs.length, 1)
  })
}
