import { StudentLessonFiveStepGuidedService } from '../src/student/student-lesson-five-step-guided.service'

export function guidedFixture(options?: { multiplePoints?: boolean }) {
  const learning = { id: 1, learnerId: 8, lessonId: 644, courseId: 1, revision: 1, state: 'active', currentStep: 2, attempt: 1 }
  const events: any[] = []
  const requests: any[] = []
  let failNext = false
  let nextEvaluationContent: string | undefined
  const point = { id: 11, name: '认识二元一次方程组', description: '含有两个未知数，未知项的次数都是1；方程组的解同时满足两个方程。' }
  const points = options?.multiplePoints
    ? [point, { id: 12, name: '检验方程组的解', description: '把同一对数分别代入两个方程，两个等式都成立才是方程组的解。' }]
    : [point]
  const prisma: any = {
    chapter: { findFirst: async () => ({ title: point.name, lessonContent: point.description, course: { defaultAiModelId: 7, grade: { name: '八年级' } } }) },
    knowledgePoint: { findMany: async () => points },
    lessonFiveStepLearning: {
      findFirst: async () => ({ ...learning }),
      updateMany: async ({ where, data }: any) => { if (where.revision !== learning.revision) return { count: 0 }; Object.assign(learning, data); return { count: 1 } },
    },
    lessonFiveStepLearningEvent: { findMany: async () => [...events], create: async ({ data }: any) => { events.push({ ...data, id: events.length + 1 }); return data } },
    question: { findMany: async () => [{ type: 'choice', title: '哪组数同时满足两个方程？', analysis: '分别代入两个方程检验，必须同时成立。' }] },
    $transaction: async (work: any) => work(prisma),
  }
  const generation: any = { completeJson: async (request: any) => {
    requests.push(request)
    if (failNext) { failNext = false; throw new Error('测试：AI 暂时不可用，请重试') }
    if (request.userPrompt.includes('输出格式：{"relations"')) {
      const requested = JSON.parse(request.userPrompt.split('知识点：')[1].split('\n')[0])
      return { content: JSON.stringify({ relations: requested.map((item: any) => ({ knowledgePointId: item.id, teaching: '二元一次方程含有两个未知数，含未知数的项的次数都是 1。把两个这样的方程放在一起，要求它们同时成立，就组成二元一次方程组。方程组的解是一对能同时满足两个方程的数。', example: '例如 $x+y=5$ 和 $x-y=1$。当 $x=3$、$y=2$ 时，$3+2=5$，$3-2=1$，两个等式都成立，所以这对数是这个方程组的解。', questions: ['一对数只满足方程组中的一个方程，能算方程组的解吗？说明理由。', '请检验 $x=4$、$y=2$ 是否是方程组 $x+y=6$、$x-y=2$ 的解，直接写出你的检验过程。'], relations: ['必须同时满足两个方程', '4+2=6 且 4-2=2，所以是解'] })) }) }
    }
    const message = request.userPrompt.split('学生回答：')[1].split('\n')[0]
    const history = JSON.parse(request.userPrompt.split('本知识点历史互动：')[1].split('\n')[0])
    const correct = message.includes('同时满足') || message.includes('4-2=2')
    const helpCount = history.filter((x: any) => x.message?.includes('不懂')).length
    const content = nextEvaluationContent ?? JSON.stringify({ correct, feedback: correct ? '你抓住了“同时成立”这个关键，检验时两个方程都要满足。' : message.includes('4-2=3') ? '思路对了，请检查第二个方程中 4−2 的计算。' : helpCount > 0 ? '把同一对数分别代入两个方程，检查每个等号是否成立。例子中 3 和 2 同时让两个等式成立。' : '可以先想想“方程组”要求两个等式有什么关系。', nextPrompt: correct ? '继续应用' : '结合这个提示，再试着回答当前问题。' })
    nextEvaluationContent = undefined
    return { content }
  } }
  return { service: new StudentLessonFiveStepGuidedService(prisma, {} as any, generation), learning, events, requests, fail: () => { failNext = true }, replyWith: (content: string) => { nextEvaluationContent = content } }
}
