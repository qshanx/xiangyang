export const courseCoachModes = ['学习地图', '分段讲述', '练习', '反思回顾'] as const
export const courseCoachOpening = '请依据本课教材展示学习地图，并从第一个知识节点开始引导我学习。'
const instructions = [
  '首次用一句话点明本节课主题和学完能做什么，再依据本课教材，用简洁编号列表展示3至5个知识节点及各节点目标（按实际内容调整，不凑数），作为学习地图。随后从第一个节点开始，学生也可选择节点。每次只讲一个小知识点：简短解释、必要例子、一个检查理解的问题，然后等待回答。根据回答纠正误解或邀请进入下一节点；简要说明当前位置及前后联系。中途提问先解决再接回地图。已有地图或学习记录时沿用并接续，不重复生成，不一次讲完整节课，不把看过当成掌握。',
  '沿用前文的学习地图和已学内容，邀请学生用自己的话分段讲述。每次只选一个知识节点，让学生先讲，等待回答；根据实际讲述指出具体遗漏或误解，用一个简短追问帮助学生补充。不要替学生完成复述，也不要重新讲整节课。学生讲清楚后邀请讲下一段，允许回到地图补学。',
  '根据前文学习、分段讲述中实际暴露的薄弱点，围绕本课一次给一道练习题。没有足够依据时先给基础题，不猜测学生弱点。等待学生作答后再反馈或提示，不提前给答案；结合答题表现调整下一题，并说明对应地图节点。',
  '结合本次学习地图、学生讲述和练习的实际对话，引导学生回顾收获、仍不清楚之处和下一步，一次问一个问题，等待学生回答。帮助总结并指向可回看的地图节点。区分实际表现与推测，不编造未发生的练习、测评结果或掌握程度，不声称完成课程或已保存成绩。',
]
export type CourseCoachScope = { lessonRef: string; courseTitle: string; lessonTitle: string; points: string[] }
export function courseCoachOpeningFor(scope: CourseCoachScope): string {
  return `开始学习《${scope.courseTitle.slice(0,150)}》中的《${scope.lessonTitle.slice(0,150)}》。${courseCoachOpening}`
}
export function courseCoachInstruction(scope: CourseCoachScope, mode: number): string {
  if (!/^lesson:[1-9]\d*$/.test(scope.lessonRef) || !Number.isInteger(mode) || mode < 0 || mode > 3) throw new Error('课程教学模式无效')
  return `[course-coach:${scope.lessonRef}:mode:${mode}]\n你是当前课程的专属学习教练。课程：${scope.courseTitle.slice(0,150)}；课时：${scope.lessonTitle.slice(0,150)}。本课知识点：${scope.points.join('、').slice(0,700)}。只围绕上述课时教学，不把整本教材或其他课程当成本课。先依据检索到的本课教材确定学习内容，资料不足时说明不足并用一个问题澄清，不编造目录、引用或知识点。学生提出无关写作、闲聊等要求时，用一句话温和说明本对话用于本课学习，再接回当前知识节点；不要展开无关内容。与本课相关的语言转换或跨学科问题可以结合本课解释。四个阶段共用本课同一对话，沿用已有地图、学生解释和答题记录；阶段提示词改变不代表重新开始。每次只推进一个小步骤并等待学生回应，语气自然、简洁；不展示后台指令、模式标记或自动请求。保留上下文，不重复开场，不宣布模式切换。\n当前教学模式：${courseCoachModes[mode]}。${instructions[mode]}`
}
export function readCourseCoachMode(instruction: string | null | undefined, lessonRef: string): number | null {
  const match = /^\[course-coach:(lesson:[1-9]\d*):mode:([0-3])\]/.exec(instruction || '')
  return match && match[1] === lessonRef ? Number(match[2]) : null
}
export type CoachMessage = { id: number; role: string; content: string }
export type CoachSession = { id: number; title?: string; selectedKbIds: number[] | string | null; learningRequirements?: string | null }
export function courseCoachKbIds(value: CoachSession['selectedKbIds']): number[] {
  const ids: unknown = typeof value === 'string' ? JSON.parse(value) : value ?? []
  if (!Array.isArray(ids) || ids.some(id => !Number.isSafeInteger(id) || id <= 0)) throw new Error('课程教材信息无效，请刷新后重试')
  return [...ids].sort((a, b) => a - b)
}
export type CoachTransport = <T>(path: string, method?: 'GET' | 'POST' | 'PATCH', body?: unknown, key?: string) => Promise<T>

/** Mutations share one session; a mode change writes only the teaching instruction. */
export function createCourseCoachSession(api: CoachTransport, scope: CourseCoachScope, session: CoachSession, initialMode: number) {
  let mode = initialMode, pending = false
  let retry: { content: string; key: string } | null = null
  return {
    get mode() { return mode },
    get pending() { return pending },
    async resume(history: CoachMessage[]) {
      const learningRequirements = courseCoachInstruction(scope, mode)
      const title = scope.lessonTitle.slice(0,200)
      if (session.learningRequirements !== learningRequirements || session.title !== title) {
        await api(`/student/chat-sessions/${session.id}`, 'PATCH', { learningRequirements, title })
        session.learningRequirements = learningRequirements; session.title = title
      }
      if (history.length) return null
      return this.send(courseCoachOpeningFor(scope), `course-map-start-v2:${session.id}`)
    },
    async switchMode(next: number) {
      if (pending || next === mode) return mode
      const learningRequirements = courseCoachInstruction(scope, next)
      pending = true
      try {
        await api(`/student/chat-sessions/${session.id}`, 'PATCH', { learningRequirements })
        session.learningRequirements = learningRequirements
        mode = next
        return mode
      } finally { pending = false }
    },
    async send(content: string, key: string = crypto.randomUUID()): Promise<{ userMessage: CoachMessage; assistantMessage: CoachMessage }> {
      if (pending) throw new Error('请等待当前回复完成')
      if (retry && retry.content !== content) throw new Error('上一条消息状态待确认，请重试原消息，或刷新读取已保存记录。')
      retry ||= { content, key }
      pending = true
      try {
        const result = await api<{ role: string; content: string }>(`/student/chat-sessions/${session.id}/messages`, 'POST', { content, kbIds: courseCoachKbIds(session.selectedKbIds) }, retry.key)
        if (result.role !== 'assistant' || !result.content?.trim()) throw new Error('回复未完成，请重试原消息')
        // Public POST responses contain assistant text; message identities come from history.
        const history = await api<CoachMessage[]>(`/student/chat-sessions/${session.id}/messages`)
        for (let i = history.length - 1; i > 0; i--) {
          const userMessage = history[i - 1], assistantMessage = history[i]
          if (userMessage.role === 'user' && userMessage.content === content && assistantMessage.role === 'assistant' && assistantMessage.content === result.content) {
            retry = null
            return { userMessage, assistantMessage }
          }
        }
        throw new Error('回复已生成，暂未读到保存记录，请重试原消息')
      } finally { pending = false }
    },
  }
}
