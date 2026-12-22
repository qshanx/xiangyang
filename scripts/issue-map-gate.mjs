// Explicit task lists are relations; ordinary mentions, quotes and examples are not.
export const mapMarker = '<!-- xiangyang-task-map:v1 -->'
const maintained = row => ['OWNER', 'MEMBER', 'COLLABORATOR'].includes(row.author_association)
const ownBot = row => row.user?.type === 'Bot' && row.user.login === 'github-actions[bot]'
// An unnumbered item needs review but must never create a parent/child edge.
export function checklist(body, repository, isPullRequest) {
  const lines = (body || '').split('\n')
  const refs = new Set()
  let unlinked = false, prLines = 0
  let fence = null
  for (const line of lines) {
    const boundary = line.match(/^\s*(`{3,}|~{3,})/)
    if (boundary) { if (!fence) fence = boundary[1][0]; else if (boundary[1][0] === fence) fence = null; continue }
    if (fence) continue
    const task = line.match(/^\s*[-*+]\s+\[[ xX]\]\s+(.+)$/)
    if (!task) continue
    const short = task[1].match(/^#([1-9]\d*)\b/)
    const url = task[1].match(/^(?:\[[^\]]*\]\()?https:\/\/github\.com\/([^\s/)]+\/[^\s/)]+)\/(issues|pull)\/([1-9]\d*)\b/)
    const local = url && url[1].toLowerCase() === repository.toLowerCase()
    const number = short ? Number(short[1]) : local ? Number(url[3]) : null
    if (number && isPullRequest?.(number)) prLines++
    else if (number && (short || url[2] === 'issues')) refs.add(number)
    else unlinked = true
  }
  return {
    refs: [...refs],
    hasTasks: unlinked || refs.size > 0,
    onlyPullRequests: prLines > 0 && prLines === lines.filter(line => line.trim()).length,
  }
}

export function taskRefs(body, repository) {
  return checklist(body, repository).refs
}

export async function loadMap(api, repository) {
  const root = `/repos/${repository}`
  const allIssues = await api('LIST', `${root}/issues?state=all`)
  const prNumbers = new Set(allIssues.filter(i => i.pull_request).map(i => i.number))
  const isPullRequest = n => prNumbers.has(n)
  const issues = new Map(allIssues.filter(i => !i.pull_request).map(i => [i.number, i]))
  const comments = new Map()
  for (const c of await api('LIST', `${root}/issues/comments`)) {
    const number = Number(c.issue_url?.split('/').at(-1))
    if (!issues.has(number)) continue
    if (!comments.has(number)) comments.set(number, [])
    comments.get(number).push(c)
  }
  const children = new Map(), parents = new Map(), nativeLoaded = new Set()
  const add = (p, c) => {
    if (isPullRequest(p) || isPullRequest(c)) return
    if (!children.has(p)) children.set(p, new Set())
    if (!parents.has(c)) parents.set(c, new Set())
    children.get(p).add(c); parents.get(c).add(p)
  }
  for (const [n, issue] of issues) {
    const sources = [issue, ...(comments.get(n) || [])].filter(maintained)
    for (const row of sources) for (const child of taskRefs(row.body, repository)) add(n, child)
  }
  const refreshNative = async number => {
    if (nativeLoaded.has(number)) return
    nativeLoaded.add(number)
    const checkRepo = i => { if (i.repository_url !== `https://api.github.com${root}`) throw new Error('存在跨仓库父子任务，当前权限范围无法完整核验'); issues.set(i.number, i); return i.number }
    try { const p = await api('GET', `${root}/issues/${number}/parent`); add(checkRepo(p), number) }
    catch (e) { if (e.status !== 404) throw e }
    for (const c of await api('LIST', `${root}/issues/${number}/sub_issues`)) add(number, checkRepo(c))
  }
  const descendants = async number => {
    const found = new Set(), visiting = new Set()
    const visit = async n => {
      if (visiting.has(n)) throw new Error(`任务关系存在循环（#${n}）`)
      if (found.size > 200) throw new Error('本总单超过200个后代，停止关闭；需要分层核验')
      visiting.add(n); await refreshNative(n)
      for (const c of children.get(n) || []) { if (visiting.has(c)) throw new Error(`任务关系存在循环（#${c}）`); if (!found.has(c)) { found.add(c); await visit(c) } }
      visiting.delete(n)
    }
    await visit(number); return [...found]
  }
  const ancestors = async number => {
    const found = new Set(), visiting = new Set()
    const visit = async n => {
      if (visiting.has(n)) throw new Error(`任务关系存在循环（#${n}）`)
      if (found.size > 200) throw new Error('父任务链超过200项，停止自动更新')
      visiting.add(n); await refreshNative(n)
      for (const p of parents.get(n) || []) { if (visiting.has(p)) throw new Error(`任务关系存在循环（#${p}）`); if (!found.has(p)) { found.add(p); await visit(p) } }
      visiting.delete(n)
    }
    await visit(number); return [...found]
  }
  return { issues, comments, children, parents, isPullRequest, refreshNative, descendants, ancestors, add }
}

export async function childRows({ api, repository, map, number, assess, approvers }) {
  const rows = []
  for (const n of await map.descendants(number)) {
    const issue = await api('GET', `/repos/${repository}/issues/${n}`)
    if (issue.pull_request) throw new Error(`任务清单 #${n} 指向PR，请改为实际Issue`)
    if (issue.state !== 'closed') { rows.push({ number: n, status: '未完成', passed: false }); continue }
    const comments = await api('LIST', `/repos/${repository}/issues/${n}/comments`)
    const result = assess(issue, comments, approvers, repository, map.isPullRequest)
    const audit = comments.filter(c => ownBot(c) && c.body?.startsWith('<!-- xiangyang-closure-audit:v1 -->')).at(-1)
    const lines = audit?.body.split(/\r?\n/)
    const audited = !result.errors.length && result.approval && lines?.[1] === '关闭校验通过。' &&
      lines.includes(`验收记录：${result.comment.html_url}`) &&
      lines.includes(`确认评论 ID：${result.approval.id}`) &&
      Date.parse(audit.created_at) >= Math.max(Date.parse(result.comment.updated_at), Date.parse(result.approval.created_at))
    rows.push({ number: n, passed: Boolean(audited), status: audited ? (result.record.kind === 'not_planned' ? '已确认取消/不做' : '已验收完成') : '已关闭，但验收凭据不齐或已失效' })
  }
  return rows
}

export async function syncMaps({ api, repository, map, number, assess, approvers, extraParents = [] }) {
  await map.refreshNative(number)
  for (const p of extraParents) map.add(p, number)
  const targets = new Set(await map.ancestors(number))
  const existing = await api('LIST', `/repos/${repository}/issues/${number}/comments`)
  if (map.children.get(number)?.size || existing.some(c => ownBot(c) && c.body?.startsWith(mapMarker))) targets.add(number)
  for (const parent of targets) {
    const rows = await childRows({ api, repository, map, number: parent, assess, approvers })
    const blockers = rows.filter(r => !r.passed)
    const current = await api('GET', `/repos/${repository}/issues/${parent}`)
    if (current.pull_request) throw new Error(`总单 #${parent} 是PR`)
    if (current.state === 'closed' && current.state_reason !== 'not_planned' && blockers.length) await api('PATCH', `/repos/${repository}/issues/${parent}`, { state: 'open' })
    const body = `${mapMarker}\n自动任务地图：共 ${rows.length} 项；已验收完成 ${rows.filter(r => r.status === '已验收完成').length} 项；已确认取消 ${rows.filter(r => r.status === '已确认取消/不做').length} 项；待处理 ${blockers.length} 项。\n\n${rows.map(r => `- #${r.number}：${r.status}`).join('\n')}\n\n${!rows.length ? '当前没有可识别的子任务关系；已清除旧汇总，不据此认定总单全部完成。' : blockers.length ? '仍有未完成或缺验收的子任务；已关闭的交付总单会重新打开。' : '子任务检查通过；总单仍需自身完整路径验收和人工确认，不自动关闭。'}\n仅统计原生父子任务、维护者明确任务清单及显式 parents，不把普通关联当作子任务。不改写需求正文。`
    const comments = await api('LIST', `/repos/${repository}/issues/${parent}/comments`)
    const previous = comments.find(c => ownBot(c) && c.body?.startsWith(mapMarker))
    if (previous?.body === body) continue
    await api(previous ? 'PATCH' : 'POST', previous ? `/repos/${repository}/issues/comments/${previous.id}` : `/repos/${repository}/issues/${parent}/comments`, { body })
  }
}
