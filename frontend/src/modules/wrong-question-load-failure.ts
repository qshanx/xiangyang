export type WrongQuestionLoadFailure = { message: string; action: 'login' | 'back' | 'retry' }

export function wrongQuestionLoadFailure(error: unknown): WrongQuestionLoadFailure {
  const failure = error as { response?: { status?: number }; code?: string; message?: string } | null
  const status = failure?.response?.status
  if (status === 401) return { message: '登录已失效，请重新登录后继续查看学习记录。', action: 'login' }
  if (status === 403 || status === 404) return { message: '当前账号无法查看这道错题，请返回错题本选择自己的题目。', action: 'back' }
  if (failure?.message === 'invalid_id' || status === 400) return { message: '错题链接无效，请从错题本重新进入。', action: 'back' }
  if (status === 429) return { message: '请求较多，请稍后重新加载。', action: 'retry' }
  if (status && status >= 500) return { message: '学习记录服务暂时不可用，请稍后重新加载。', action: 'retry' }
  if (failure?.message === 'invalid_response') return { message: '学习记录返回异常，请重新加载；若仍失败，请返回错题本重新进入。', action: 'retry' }
  return { message: '未能连接学习记录服务，请检查网络后重新加载。', action: 'retry' }
}
