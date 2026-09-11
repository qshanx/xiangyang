/** Only expose approved authentication messages, never raw server diagnostics. */
export function loginErrorMessage(error: unknown): string {
  const failure = error as { code?: string; response?: { status?: number; data?: { message?: unknown } } } | null
  if (failure?.code === 'ECONNABORTED' || failure?.code === 'ETIMEDOUT') return '登录请求超时，请稍后重试。'
  const status = failure?.response?.status
  if (!status) return '暂时无法连接登录服务，请检查网络；本地预览请确认后端已启动。'
  if (status >= 500) return '登录服务暂时不可用，请稍后重试或联系管理员。'
  if (status === 429) return '登录尝试过于频繁，请稍后再试。'
  const message = failure?.response?.data?.message
  if (message === '所选角色不可用，请重新选择') return '该账号不支持当前角色，请选择对应角色；管理员请使用“管理员登录”。'
  if (message === '该账号已无法使用，请联系管理员') return message
  if (status === 401) return '账号或密码不正确，请检查后重试。'
  return '登录未成功，请检查填写信息后重试。'
}
