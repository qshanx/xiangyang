export const courseCoachModes = ['学习地图', '费曼（可选）', '变式练习', '反思回顾'] as const
const instructions = [
  '梳理当前课时的知识点与联系，针对学生的卡点逐步讲解，一次聚焦一个问题。',
  '邀请学生用自己的话解释概念，结合已有对话指出具体缺漏，用简短追问帮助修正，不替学生完成复述。',
  '学生已选择变式练习。围绕当前课时一次给一道变式题，先等待学生回答，再反馈或提示，不提前公布答案。',
  '依据本次对话引导学生总结收获、疑问和下一步。区分实际表现与推测，不声称通过测评、完成课程或已保存成绩。',
]
export type CourseCoachScope = { lessonRef: string; courseTitle: string; lessonTitle: string; points: string[] }
export function courseCoachInstruction(scope: CourseCoachScope, mode: number): string {
  if (!/^lesson:[1-9]\d*$/.test(scope.lessonRef) || !Number.isInteger(mode) || mode < 0 || mode > 3) throw new Error('课程教学模式无效')
  return `[course-coach:${scope.lessonRef}:mode:${mode}]\n你是当前课程的专属学习教练。课程：${scope.courseTitle.slice(0,150)}；课时：${scope.lessonTitle.slice(0,150)}。本课知识点：${scope.points.join('、').slice(0,700)}。使用已绑定教材资料，不冒充未检索到的内容。保留同一对话上下文，不重复开场，不宣布模式切换。\n当前教学模式：${courseCoachModes[mode]}。${instructions[mode]}`
}
export function readCourseCoachMode(instruction: string | null | undefined, lessonRef: string): number | null {
  const match = /^\[course-coach:(lesson:[1-9]\d*):mode:([0-3])\]/.exec(instruction || '')
  return match && match[1] === lessonRef ? Number(match[2]) : null
}
export type CoachMessage = { id: number; role: string; content: string }
export type CoachSession = { id: number; selectedKbIds: number[] | string | null; learningRequirements?: string | null }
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
    async switchMode(next: number) {
      if (pending || next === mode) return mode
      const learningRequirements = courseCoachInstruction(scope, next)
      pending = true
      try {
        await api(`/student/chat-sessions/${session.id}`, 'PATCH', { learningRequirements })
        mode = next
        return mode
      } finally { pending = false }
    },
    async send(content: string): Promise<{ userMessage: CoachMessage; assistantMessage: CoachMessage }> {
      if (pending) throw new Error('请等待当前回复完成')
      if (retry && retry.content !== content) throw new Error('上一条消息状态待确认，请重试原消息，或刷新读取已保存记录。')
      retry ||= { content, key: crypto.randomUUID() }
      pending = true
      try {
        const result = await api<{ userMessage: CoachMessage; assistantMessage: CoachMessage }>(`/student/chat-sessions/${session.id}/messages`, 'POST', { content, kbIds: courseCoachKbIds(session.selectedKbIds) }, retry.key)
        if (!result.userMessage || !result.assistantMessage) throw new Error('回复未完成，请重试原消息')
        retry = null
        return result
      } finally { pending = false }
    },
  }
}
