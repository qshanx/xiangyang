// Local UI interactions only. This module is imported solely by vite.ui-preview.mjs.
// No upstream calls, credentials, model inference, or persisted learning records.
const stamp = '2026-09-19T08:00:00.000Z'
const version = 'a'.repeat(64)
const ok = data => ({ status: 200, data })
const sse = rawBody => ({ status: 200, contentType: 'text/event-stream; charset=utf-8', rawBody })
const frame = (event, data) => `${event ? `event: ${event}\n` : ''}data: ${JSON.stringify(data)}\n\n`
const model = { id: 1, label: '界面演示（非真实 AI）', usageTag: '本地预览' }
const projects = [{ id: 1, name: '数学 · 每天进步一点', kbIds: [11], requirements: '先给提示，让我自己思考，再一起检查答案。', version: 1 }, { id: 2, name: '英语 · 校园生活', kbIds: [12], requirements: '', version: 1 }]
let sessions = [{ id: 31, title: '负数为什么减去负数会变大？', updatedAt: stamp, selectedKbIds: '[]', selectedModel: model, totalMessages: 2 }, { id: 32, title: '一起理解有理数', updatedAt: stamp, learningProjectId: 1, selectedKbIds: '[11]', selectedModel: model, totalMessages: 2 }]
sessions.push(...['《春》一文的赏析', '帮我画一个平行四边形', '英语作文修改建议', '这道数学题怎么做？', '帮我制定学习计划', '请帮我讲解这道题', '关于语文的对话', '因式分解的步骤'].map((title, i) => ({ id: 40 + i, title, updatedAt: `2026-09-${String(19 - i).padStart(2, '0')}T07:13:00.000Z`, selectedKbIds: '[]', selectedModel: model, totalMessages: 0 })))
const messages = new Map(sessions.map(session => [session.id, [{ id: 1, role: 'user', content: '负数减去负数，为什么要变成加法？' }, { id: 2, role: 'assistant', content: '我们可以借助数轴来想。\n\n从 **−3** 出发，减去 **−2**，相当于向右走两步，最后到 **−1**。\n\n你能用同样的方法试一试 `−8 − (−5)` 吗？\n\n> 本段为界面演示示例，不是真实 AI 回复。' }]]))
const materials = ['数学', '英语'].map((subject, i) => ({ id: 11 + i, name: `七年级${subject} · 上册`, subjectName: subject, gradeName: '七年级', textbookName: '人教版', studentUsable: true, documentStats: { pass: 1, warn: 0, fail: 0 } }))
const progressByLesson = new Map()
const completedLessons = new Set()
const points = [{ knowledgePointId: 1, name: '有理数的加减法', teaching: '减去一个数，等于加上这个数的相反数。先处理符号，再计算数值。', example: '$(-8)-(-5)=(-8)+5=-3$', questions: ['减去一个负数，为什么可以变成加上一个正数？你可以试着用数轴解释。', '试一试：$(-8)+12-(-5)$ 等于多少？说说你的计算过程。'] }]
function lessonState(ref) {
  if (!progressByLesson.has(ref)) progressByLesson.set(ref, { lessonRef: ref, lessonTitle: '有理数的运算', attempt: 1, state: 'active', currentStep: 2, revision: 1, completedAt: null, steps: ['课前小测', '引导学习', '题型归纳', '课后小测', '反思复盘'].map((title, i) => ({ step: i + 1, title, status: i === 0 ? 'not_applicable' : i === 1 ? 'in_progress' : 'pending' })), preClassKnowledgePointRef: null, preClassConversationRef: null, preClassReason: 'first_learning', latestCompletedRoundRef: null, guidedProgress: [{ knowledgePointId: 1, name: points[0].name, passed: false, nextRelationIndex: 0 }], history: [] })
  return progressByLesson.get(ref)
}
const activities = ['完成有理数练习', '复习 Unit 1 词汇', '阅读光的反射'].map((title, i) => ({ activityRef: `learning-activity:${i + 1}`, kind: 'practice', occurredAt: stamp, localDate: '2026-09-19', title, summary: ['完成 8 道练习，答对 7 道', '复习 5 个单词', '完成课时阅读'][i], detailStatus: 'summary_only' }))
const reminder = { reminderRef: 'collaboration-reminder:1', senderKind: 'parent', reminderType: 'start', task: { title: '有理数的运算' }, body: '先完成今天的学习计划，有不明白的地方随时告诉我。', receipt: null, sentAt: stamp, repliedAt: null }
const words = [{ word: 'right now', meaning: '现在；立刻', ipa: '/raɪt naʊ/' }, { word: 'classroom', meaning: '教室', ipa: '/ˈklɑːsruːm/' }]
let wordQuota = 5
function wordCard(index = 0) { return { status: 'ready', roundId: 'round:preview', taskId: `task:${index + 1}`, entryId: `word:${index + 1}`, mode: index ? 'new' : 'review', lesson: { code: 'Unit 1', title: 'School Life', order: 1 }, prompt: words[index].word, ...words[index], audioRef: null, direction: 'english_to_chinese', progress: { completedTaskCount: index, currentTaskNumber: index + 1, totalTaskCount: 2, dueReviewCount: 1, newWordCount: 1, newWordQuota: wordQuota, newWordCompletedCount: 0 } } }
const wrongSnapshots = new Map()
const assessment = { assessmentRef: 'learning-assessment:1', kind: 'post_class', state: 'in_progress', lessonRef: 'lesson:1', knowledgePointRef: 'knowledge-point:1', questions: [{ questionRef: 'question:1', type: 'single_choice', stem: '计算 $-6-(-2)$。', sourceLabel: '本地示例题', options: [{ label: 'A', content: '-4' }, { label: 'B', content: '-8' }] }] }
const paper = { view: 'paper_assessment', attemptRef: 'paper-assessment:1', unitRef: 'lesson:1', candidateVersion: 1, state: 'review_required', candidates: [1, 2, 3].map(i => ({ candidateRef: `ocr-candidate:${i}`, text: `计算：${i}+(-2)`, clarity: 'clear', page: 1, answer: 'A', suggestions: [{ suggestionRef: `paper-question-suggestion:${String(i).repeat(40)}`, sourceLabel: '本地示例题库', type: 'single_choice', stem: `计算：${i}+(-2)`, options: [{ label: 'A', content: String(i - 2) }, { label: 'B', content: String(i + 2) }] }] })) }

export function learningPreviewResponse(url, method, body) {
  const path = decodeURIComponent(url.pathname)
  if (path === '/api/health') return ok({ status: 'local_preview' })
  if (path === '/api/student-v2/models') return ok([{ ...model, displayName: model.label, available: true, isDefault: true }])
  if (path === '/api/student-v2/sessions') return ok([])
  if (path === '/api/student-v2/knowledge-bases') return ok(materials)
  if (/^\/api\/student\/today-learning\/items\/\d+\/commit$/.test(path)) return ok({ taskRef: 'daily-task:1', replayed: false })
  if (path === '/api/student/available-ai-models') return ok([model])
  if (path === '/api/student/subjects') return ok(['数学', '英语', '语文', '物理'].map((name, i) => ({ id: i + 1, name, isActive: true })))
  if (path === '/api/student/grades') return ok([{ id: 7, name: '七年级' }])
  if (path === '/api/student/knowledge-bases') return ok(materials)
  if (path === '/api/student/learning-materials') return ok({ materials: materials.map(m => ({ contentRef: `knowledge-base:${m.id}`, title: m.name, subject: m.subjectName, grade: m.gradeName, textbook: m.textbookName })) })
  if (path === '/api/student/learning-projects') {
    if (method === 'POST') { const project = { id: Math.max(...projects.map(p => p.id)) + 1, name: body.name, kbIds: [], requirements: '', version: 1 }; projects.push(project); return ok(project) }
    return ok(projects)
  }
  const projectMatch = path.match(/^\/api\/student\/learning-projects\/(\d+)$/)
  if (projectMatch && method === 'PATCH') { const project = projects.find(p => p.id === Number(projectMatch[1])); if (!project) return { status: 404 }; Object.assign(project, body, { version: project.version + 1 }); return ok(project) }
  if (path === '/api/student/chat-sessions') {
    if (method === 'POST') { const session = { id: Math.max(32, ...sessions.map(s => s.id)) + 1, title: body.title || '新对话', learningProjectId: body.learningProjectId, selectedKbIds: JSON.stringify(body.kbIds || []), selectedModel: model, updatedAt: stamp, totalMessages: 0 }; sessions.unshift(session); messages.set(session.id, []); return ok(session) }
    if (method === 'DELETE') { sessions = []; return ok({}) }
    return ok(sessions)
  }
  const chatMatch = path.match(/^\/api\/student\/chat-sessions\/(\d+)(.*)$/)
  if (chatMatch) {
    const id = Number(chatMatch[1]); const tail = chatMatch[2]; const session = sessions.find(s => s.id === id)
    if (!session) return { status: 404, message: '本地示例会话已重置，请新建对话' }
    if (tail === '/messages' && method === 'GET') return ok(messages.get(id) || [])
    if (tail === '/messages/stream' || tail === '/messages') {
      const text = body.content || body.message || ''
      const reply = '收到你的想法了。我们先把问题拆成一小步。\n\n**先看符号，再做计算。**\n\n例如 `−8 − (−5)`，减去负数变成加正数，也就是 `−8 + 5 = −3`。\n\n现在换你试试：`−6 − (−2)` 应该是多少？\n\n> 本地界面演示：这是预设回复，不会调用真实 AI 或提交学习记录。'
      const history = messages.get(id) || []; history.push({ id: Date.now(), role: 'user', content: text }, { id: Date.now() + 1, role: 'assistant', content: reply }); messages.set(id, history); session.totalMessages = history.length; if (session.title === '新对话') session.title = text.slice(0, 24)
      return tail.endsWith('stream') ? sse(frame('', { t: reply }) + frame('done', {})) : ok(history.at(-1))
    }
    if (method === 'DELETE') { sessions = sessions.filter(s => s.id !== id); messages.delete(id); return ok({}) }
    if (method === 'PUT' || method === 'PATCH') { Object.assign(session, body); return ok(session) }
  }
  const lessonMatch = path.match(/^\/api\/student\/learning-lessons\/(lesson:\d+)(.*)$/)
  if (lessonMatch) {
    const ref = lessonMatch[1]; const tail = lessonMatch[2]; const state = lessonState(ref)
    if (!tail) return ok({ schemaVersion: 1, lesson: { lessonRef: ref, courseRef: 'course:1', title: '有理数的运算', content: '## 今天的学习目标\n\n理解有理数加减法的运算法则，并能用数轴说明计算过程。\n\n### 先想一想\n\n温度从 −3°C 上升 5°C，现在的温度是多少？\n\n### 加法与减法\n\n**减去一个数，等于加上这个数的相反数。**\n\n$$a-b=a+(-b)$$\n\n> 先处理符号，再计算数值。\n\n### 试着解释\n\n为什么 $(-8)-(-5)=-3$？请用自己的话说一说。', durationMinutes: 20, lessonSourceVersion: version, progressVersion: version, courseName: '七年级 · 数学', chapterTitle: '有理数', completed: completedLessons.has(ref), progress: { completedLessons: 12, totalLessons: 20, percent: 60 } } })
    if (tail === '/complete') { completedLessons.add(ref); return ok({}) }
    if (tail === '/five-step') { const { guidedProgress, history, ...progress } = state; return ok(progress) }
    if (tail.endsWith('/guided/relations')) return ok({ knowledgePoints: points, revision: state.revision, progress: state.guidedProgress, history: state.history })
    if (tail.endsWith('/guided/turn')) { const first = body.relationIndex === 0; state.revision++; state.guidedProgress[0] = { ...state.guidedProgress[0], nextRelationIndex: first ? 1 : 1, passed: !first }; const turn = { knowledgePointId: 1, relationIndex: body.relationIndex, message: body.message, correct: true, feedback: first ? '【本地演示反馈】在数轴上，减去负数相当于向右移动。我们接着看一道计算题。' : '【本地演示反馈】先把减去负数变成加法，再计算：$-8+12+5=9$。真实判定将在正式环境中进行。', nextPrompt: first ? points[0].questions[1] : '' }; state.history.push(turn); return ok({ ...turn, revision: state.revision, progress: state.guidedProgress }) }
    if (tail.endsWith('/question-type-summary')) return ok({ types: [{ type: 'fill_blank', count: 3, exampleStem: '$(-8)+12-(-5)=$ ____', exampleAnalysis: '先去括号，再合并：$-8+12+5=9$。' }] })
    const complete = tail.match(/\/steps\/(\d+)\/complete$/)
    if (complete || tail.endsWith('/pre-class/not-applicable')) { const step = complete ? Number(complete[1]) : 1; state.steps[step - 1].status = 'completed'; state.currentStep = Math.min(step + 1, 5); state.steps[state.currentStep - 1].status = step === 5 ? 'completed' : 'in_progress'; state.revision++; if (step === 5) state.state = 'completed'; const { guidedProgress, history, ...progress } = state; return ok(progress) }
    if (tail.endsWith('/reflection')) return ok({})
    if (tail.endsWith('/post-class')) return ok(assessment)
  }
  if (path.startsWith('/api/student/learning-assessments/')) {
    if (path.endsWith('/answers')) { assessment.answers = body.answers; return ok(assessment) }
    if (path.endsWith('/submit') || path.endsWith('/rubric-review')) { const correct = body.answers?.[0]?.answer === 'A'; assessment.state = 'completed'; assessment.outcome = { objectiveScore: correct ? '1/1' : '0/1', writtenReviewRequired: false, items: [{ questionRef: 'question:1', status: correct ? 'correct' : 'incorrect', correctAnswer: 'A' }] }; return ok({ assessmentRef: assessment.assessmentRef, state: 'completed', ...assessment.outcome }) }
    return ok(assessment)
  }
  const workspace = path.match(/^\/api\/student\/learning-answer-workspaces\/(micro-assessment|correction|variant-practice|spaced-retest)\/(learning-round:\d+)$/)
  if (workspace) {
    const kind = workspace[1].replaceAll('-', '_')
    if (method === 'POST') return ok({ accepted: true, assessmentFeedback: { total: 1, correct: 1, score: 100, nextAction: 'explain_reasoning' } })
    return ok({ schemaVersion: 1, locator: { workspaceKind: kind, ownerRef: workspace[2] }, workspaceKind: kind, workspaceState: 'answering', ownerVersion: { kind: 'learning_round', roundStateVersion: 1 }, title: '有理数 · 本地演示题', progress: { current: 1, total: 1 }, questions: [{ ordinal: 1, inputKind: 'single_choice', prompt: '【本地示例】计算：$(-8)+12-(-5)$', options: [{ optionRef: `answer-option:${'a'.repeat(40)}`, label: 'A', content: '9' }, { optionRef: `answer-option:${'b'.repeat(40)}`, label: 'B', content: '-1' }], required: true }], primaryAction: { type: `submit_${kind}` }, secondaryAction: { type: 'return_to_learn' } })
  }
  if (/^\/api\/student\/lessons\/\d+$/.test(path)) return ok({ id: Number(path.split('/').at(-1)), lessonRef: 'lesson:1', courseId: 1, courseName: '七年级 · 数学', chapterTitle: '有理数', title: '有理数的运算', content: '## 学习目标\n\n理解有理数加减法，学会用数轴解释运算。\n\n## 核心知识\n\n减去一个数，等于加上这个数的相反数。\n\n$$(-8)-(-5)=-3$$\n\n## 本课小结\n\n先看符号，再做计算。', durationMinutes: 20, completed: false, progress: { percent: 60, totalLessons: 20, completedLessons: 12 } })
  if (/^\/api\/student\/courses\/\d+$/.test(path)) return ok({ id: 1, name: '七年级 · 数学', grade: '七年级', subject: '数学', progress: 60, totalLessons: 20, completedLessons: 12, chapters: [{ id: 1, title: '有理数', isFree: true, duration: '20 分钟', children: [{ id: 1, title: '有理数的运算', duration: '20 分钟', isFree: true, completed: false, hasContent: true }] }] })
  if (path === '/api/student/paper-assessments/1') return ok(paper)
  if (path.startsWith('/api/student/vocabulary/')) {
    const tail = path.slice('/api/student/vocabulary/'.length)
    if (tail === 'scopes') return ok([{ grade: '七年级', edition: '人教版', volume: '上册', recommended: true, lessons: [{ code: 'Unit 1', title: 'School Life', order: 1, completed: false, locked: false }, { code: 'Unit 2', title: 'My Family', order: 2, completed: false, locked: true }] }])
    if (tail === 'plan') return ok({ status: 'ready', lesson: { code: 'Unit 1', title: 'School Life' }, dueReviewCount: 1, newWordCount: 1, totalTaskCount: 2, newWordQuota: Number(url.searchParams.get('newWordQuota')) || 5, activeRound: null })
    if (tail === 'timing') return ok({})
    if (tail === 'rounds' || tail === 'next') { wordQuota = body.newWordQuota || 5; return ok(wordCard()) }
    if (tail.endsWith('/advance')) return ok(tail.includes('task:1') ? wordCard(1) : { status: 'daily_complete', round: { completedWordCount: 2, needsReviewWordCount: 1 } })
    if (tail === 'answers' || tail.endsWith('/reveal')) { const i = (body.taskId || tail).includes('task:2') ? 1 : 0; const correct = words[i].meaning.split('；').some(value => body.answer?.trim() === value); return ok({ verdict: tail.endsWith('reveal') ? 'revealed' : correct ? 'correct' : 'incorrect', correctAnswer: words[i].meaning, explanation: '本地示例：用于查看卡片与反馈的交互效果。', ...words[i], audioRef: null }) }
    if (['pause', 'resume', 'audio-feedback'].includes(tail)) return ok({})
  }
  if (path === '/api/student/learning-activity') return ok(url.searchParams.get('view') === 'calendar' ? { schemaVersion: 1, view: 'calendar', month: url.searchParams.get('month'), timezone: 'Asia/Shanghai', freshness: 'current', monthActiveDays: 12, currentStreakDays: 6, days: [{ localDate: '2026-09-19', activities }] } : { schemaVersion: 1, view: 'timeline', filter: url.searchParams.get('filter'), timezone: 'Asia/Shanghai', freshness: 'current', items: activities })
  if (path.startsWith('/api/student/learning-activity/')) return ok({ schemaVersion: 1, view: 'detail', item: { ...activities.find(a => path.endsWith(a.activityRef)), detail: 'summary_only' } })
  if (path === '/api/student/attention-center') return ok({ accessAuditRef: 'local-preview', learnerRef: 'student:1', scope: 'learner_full', tab: url.searchParams.get('tab'), view: 'learner_attention_center', sources: Object.fromEntries(['familyAgreements', 'collaboration', 'periodicReports', 'parentSupport'].map(key => [key, { count: key === 'collaboration' ? 1 : 0, items: key === 'collaboration' ? [{ itemRef: reminder.reminderRef, occurredAt: stamp, source: 'collaboration_reminder', status: url.searchParams.get('tab'), title: '记得给今天的学习留一点时间' }] : [], nextCursor: null, partial: false }])) })
  if (path === '/api/student/collaboration-reminders/inbox') return ok({ items: [reminder] })
  if (path.endsWith('/collaboration-reminders/1/receipt')) { reminder.receipt = body.receipt; reminder.repliedAt = stamp; return ok({}) }
  if (path === '/api/student/practice-stats') return ok({ todayCount: 8, dailyGoal: 12, subjects: [{ subject: '数学', totalQuestions: 56, accuracy: 82 }, { subject: '英语', totalQuestions: 32, accuracy: 90 }] })
  if (path === '/api/student/practice-recommendation') return ok({ recommendedSubject: '数学', reason: '巩固有理数运算，留意减号和负号的区别。', questionCount: 8, estimateMinutes: 16 })
  if (path === '/api/student/special-practice') return ok([{ lessonId: 1, lessonTitle: '有理数的运算', courseName: '七年级 · 数学', unitTitle: '有理数', accuracy: 56, totalQuestions: 18, wrongCount: 8, availableQuestions: 8, lastPractice: stamp }])
  if (path === '/api/student/sync-practice') return ok([{ courseId: 1, courseName: '七年级 · 数学', subjectName: '数学', gradeName: '七年级', completedLessons: 12, totalLessons: 20, totalQuestions: 80, totalAnswered: 56, courseAccuracy: 82, lastPractice: stamp, lessons: [{ lessonId: 1, lessonTitle: '有理数的运算', unitId: 1, unitTitle: '有理数', totalQuestions: 8, availableQuestions: 8, answeredCount: 5, accuracy: 80 }] }])
  if (path === '/api/student/smart-practice') return ok([{ lessonId: 1, lessonTitle: '有理数的运算', courseName: '七年级 · 数学', subjectName: '数学', reason: '复习最近的易错点，先巩固再向前。', totalQuestions: 18, wrongCount: 8, accuracy: 56, availableQuestions: 8 }])
  const wrong = path.match(/^\/api\/student\/wrong-questions\/(\d+)\/coaching(.*)$/)
  if (wrong) {
    const id = Number(wrong[1]); const tail = wrong[2]
    if (!wrongSnapshots.has(id)) wrongSnapshots.set(id, { wrongQuestionId: id, question: { subject: '数学', title: '计算 $(-8)+12-(-5)$。', userAnswer: '-1', options: [], hasSourceImage: false }, messages: [], learningMap: { content: '### 先把减号和负号分清\n\n减去一个负数，等于加上它的相反数。我们用一道例题慢慢理解。\n\n> 本地 UI 示例内容。', recordedAt: stamp }, conversation: { sessionId: 'preview', revision: 1, stage: 'guide', drafts: {}, collection: { status: 'idle', through: 0 }, messages: [] } })
    const snapshot = wrongSnapshots.get(id)
    if (tail === '/action') { if (body.targetStage) snapshot.conversation.stage = body.targetStage; snapshot.conversation.revision++; return ok(snapshot) }
    if (tail.endsWith('/stream')) { snapshot.conversation.messages.push({ id: String(Date.now()), role: 'user', stage: snapshot.conversation.stage, status: 'complete', content: body.message, requestId: body.requestId }, { id: String(Date.now() + 1), role: 'assistant', stage: snapshot.conversation.stage, status: 'complete', content: '【本地演示】先将减去负数变成加法，再从左往右计算。你想先试哪一步？' }); snapshot.conversation.revision++; return sse(frame('done', snapshot)) }
    if (!tail) return ok(snapshot)
  }
}
