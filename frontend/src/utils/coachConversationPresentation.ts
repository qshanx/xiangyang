/** Extract a readable first-clause title without another model call or altering history. */
export function coachConversationTitle(value: string): string {
  const original = value.trim()
  if (original.length <= 20) return original || '新对话'
  const topic = original
    .replace(/^我是[^，。\n]{1,16}[，。]\s*/, '')
    .replace(/^(?:请用[^，：:]{1,10}[，：:]\s*)?(?:请)?(?:帮我|简短)?(?:解释|讲解|画出|画|分析|说明)[：:：\s]*/, '')
    .split(/[，。；！？\n]/)[0].trim()
  return topic.length > 22 ? topic.slice(0, 22) + '…' : topic || original.slice(0, 22)
}

export function quotedFollowup(text: string): string {
  return `请只解释下面引用的内容，用两三句话讲清，最多一个必要公式；不要重复整题，不出练习题。\n\n引用：\n${text.trim().slice(0, 600).split('\n').map(line => `> ${line}`).join('\n')}\n`
}
