import { createHash, verify } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { loadMap, childRows, syncMaps, checklist } from './issue-map-gate.mjs'
import { loadSignerRegistry, verifyStatuses } from './local-ci-attestation.mjs'

export const marker = '<!-- xiangyang-acceptance:v1 -->'
export const auditMarker = '<!-- xiangyang-closure-audit:v1 -->'
export const digest = issue => createHash('sha256').update(`${issue.title}\n${issue.body || ''}`).digest('hex')
const text = v => typeof v === 'string' && v.trim().length > 0
const sha = v => typeof v === 'string' && /^[a-f0-9]{40}$/.test(v)
const trusted = c => ['OWNER', 'MEMBER', 'COLLABORATOR'].includes(c.author_association)
const designatedMaintainer = (c, approvers) => trusted(c) && c.user?.type === 'User' && approvers.includes(c.user.login)
const link = v => typeof v === 'string' && /^https:\/\/[^\s]+$/.test(v)

// Parse data only. Never execute a test command or follow a URL supplied in a comment.
function inspect(issue, comments, approvers, repository, isPullRequest) {
  const candidates = comments.filter(c => trusted(c) && c.body?.startsWith(marker))
  const comment = candidates.at(-1)
  if (!comment) return { errors: ['缺少维护者提交的结构化验收评论。'] }
  let record
  try { record = JSON.parse(comment.body.slice(marker.length).trim()) }
  catch { return { errors: ['最新验收评论不是有效 JSON。'] } }
  if (!record || typeof record !== 'object' || Array.isArray(record)) return { errors: ['验收记录必须是对象。'] }
  const errors = []
  if (record.requirementsHash !== digest(issue)) errors.push('需求标题或正文已变化，需要重新核查并生成验收记录。')
  if (!text(record.summary)) errors.push('缺少本次交付或关闭原因。')
  if (!Array.isArray(record.parents) || record.parents.some(n => !Number.isSafeInteger(n) || n < 1 || n === issue.number) || new Set(record.parents).size !== record.parents.length) errors.push('parents 必须是同仓库总单编号数组，不能重复或引用自己。')
  if (!Array.isArray(record.remaining) || record.remaining.length) errors.push('仍有未完成项，不能关闭；需完成或先更新约定范围。')
  if (!['delivered', 'not_planned'].includes(record.kind)) errors.push('kind 必须为 delivered 或 not_planned。')
  if (record.kind === 'delivered') {
    if (Object.hasOwn(record, 'ciReceipt') && !designatedMaintainer(comment, approvers)) errors.push('签名回执验收须由指定维护账号提交。')
    if (!sha(record.revision)) errors.push('缺少完整的 40 位验收提交 SHA。')
    if (issue.state_reason === 'not_planned') errors.push('交付验收不得以 not_planned 关闭。')
    if (!Array.isArray(record.requirements) || !record.requirements.length || record.requirements.some(r => !text(r?.name) || r.result !== 'passed' || !link(r.evidence))) errors.push('每项验收要求必须 passed 并附 HTTPS 证据链接。')
    if (!Array.isArray(record.tests) || !record.tests.length || record.tests.some(t => !text(t?.command) || t.result !== 'passed' || !link(t.evidence) || !['unit', 'mock-browser', 'real-integration', 'live', 'document'].includes(t.kind))) errors.push('测试必须注明命令、类型、passed 结果和证据链接；未跑、失败或跳过不能算通过。')
    if (!['functional', 'non-functional'].includes(record.scope)) errors.push('scope 必须区分 functional 与 non-functional。')
    if (record.scope === 'functional' && !(Array.isArray(record.tests) && record.tests.some(t => ['real-integration', 'live'].includes(t.kind) && t.result === 'passed'))) errors.push('功能交付需要真实集成或线上路径证据，模拟浏览器测试不能独自代替。')
  } else if (record.kind === 'not_planned') {
    if (issue.state === 'closed' && issue.state_reason !== 'not_planned') {
      errors.push('取消、重复或不再处理的任务应以 not_planned 关闭。')
    }
    if (Object.hasOwn(record, 'decision')) {
      if (!text(record.decision)) errors.push('缺少明确的关闭决定及来源。')
      if (!designatedMaintainer(comment, approvers)) errors.push('关闭决定记录须由指定维护账号提交。')
    }
  }

  // A decision, an evidence author or a signed CI receipt cannot authorize closure.
  const revision = record.kind === 'not_planned' ? 'not-planned' : record.revision
  if (!Number.isSafeInteger(comment.id) || comment.id <= 0) errors.push('缺少有效的验收评论 ID。')
  if (errors.length) return { errors, record, comment }
  const command = `/accept #${issue.number} ${revision} ${comment.id}`
  const approvals = comments.filter(c =>
    designatedMaintainer(c, approvers) && !c.performed_via_github_app &&
    Number.isSafeInteger(c.id) && c.id > 0 && c.id !== comment.id && c.body?.trim() === command &&
    Date.parse(c.created_at) > Date.parse(comment.updated_at) &&
    c.created_at === c.updated_at &&
    (!issue.closed_at || Date.parse(c.created_at) <= Date.parse(issue.closed_at)))
  const approval = approvals.at(-1)
  const confirmationIds = new Set(approvals.map(c => c.id))
  const reviewCommentIds = []
  let repeatedOverDiscussion = false
  let tasksChanged = false
  for (const c of comments) {
    if (c.user?.type !== 'User' || c.id === comment.id || confirmationIds.has(c.id) ||
      Date.parse(c.updated_at) < Date.parse(comment.updated_at)) continue
    reviewCommentIds.push(c.id)
    const { hasTasks, onlyPullRequests } = checklist(c.body, repository, isPullRequest)
    if (trusted(c) && hasTasks) tasksChanged = true
    // A repeated command cannot attest that the intervening discussion was reviewed.
    else if (approvals.length > 1 && !onlyPullRequests &&
      Date.parse(c.created_at || c.updated_at) <= Date.parse(approval.created_at)) {
      repeatedOverDiscussion = true
    }
  }
  if (tasksChanged) errors.push('维护者任务清单已变化，请复核范围并更新验收记录。')
  return { errors, record, comment, command, approval, reviewCommentIds, repeatedOverDiscussion }
}

function decision(result) {
  const errors = [...result.errors]
  if (result.repeatedOverDiscussion) errors.push(`重复确认不能覆盖待核评论（${result.reviewCommentIds.join(', ')}），请指定验收人复核后更新验收记录并重新确认。`)
  if (result.command && !result.approval) errors.push(`缺少指定验收人的新确认：${result.command}（须在验收记录最后编辑后独立发表，不能编辑旧评论代替）。`)
  return { ...result, errors, evidencePassed: !result.errors.length, closureAllowed: !errors.length && Boolean(result.approval) }
}

export function assess(issue, comments, approvers, repository = '', isPullRequest) {
  return decision(inspect(issue, comments, approvers, repository, isPullRequest))
}

export async function runGate({ api, repository, number, approvers, verifyCI, dryRun = false, mapChecks = false }) {
  const root = `/repos/${repository}`
  const issue = await api('GET', `${root}/issues/${number}`)
  if (issue.pull_request) return { skipped: 'PR 不作为 Issue 关闭对象' }
  let map, mapError
  if (mapChecks) {
    try { map = await loadMap(api, repository) }
    catch (e) { mapError = `任务地图读取失败，不能视为全部完成：${e.message}` }
  }
  if (!dryRun && issue.state !== 'closed') {
    if (mapError) throw new Error(mapError)
    if (map) await syncMaps({ api, repository, map, number, assess, approvers })
    return { skipped: 'Issue 当前开放，仅同步任务地图，不自动关闭' }
  }
  const comments = await api('LIST', `${root}/issues/${number}/comments`)
  const result = inspect(issue, comments, approvers, repository, map?.isPullRequest)
  if (mapError) result.errors.push(mapError)
  if (map) {
    try {
      const discovered = await map.ancestors(number)
      result.parents = [...new Set([...discovered, ...(Array.isArray(result.record?.parents) ? result.record.parents : [])])]
      if (result.record?.kind !== 'not_planned') {
        result.children = await childRows({ api, repository, map, number, assess, approvers })
        for (const child of result.children.filter(c => !c.passed)) result.errors.push(`子任务 #${child.number}：${child.status}`)
      }
    } catch (e) { result.errors.push(`任务地图核验受阻：${e.message}`) }
  }
  if (!result.errors.length && result.record.kind === 'delivered') {
    try { await verifyCI(result.record.revision, result.record, issue) }
    catch (error) { result.errors.push(`该版本可信 local-ci 校验未通过：${error.message}`) }
  }
  // Validate parent existence before accepting closure; no automatic parent closure.
  if (!result.errors.length) {
    for (const parent of result.parents || result.record.parents) {
      try { const p = await api('GET', `${root}/issues/${parent}`); if (p.pull_request) throw new Error('编号是 PR'); }
      catch { result.errors.push(`总单 #${parent} 不存在、不是 Issue 或不可读取。`) }
    }
  }
  const fresh = await api('GET', `${root}/issues/${number}`)
  if (!dryRun && fresh.state !== 'closed') return { skipped: '并发操作已重新打开' }
  if (digest(fresh) !== digest(issue)) result.errors.push('校验期间需求改变，请重新核查。')
  const latestComments = await api('LIST', `${root}/issues/${number}/comments`)
  const latest = inspect(fresh, latestComments, approvers, repository, map?.isPullRequest)
  if (!result.errors.length && (latest.errors.length || latest.comment?.id !== result.comment.id ||
    latest.comment?.body !== result.comment.body || latest.comment?.updated_at !== result.comment.updated_at)) {
    result.errors.push('校验期间验收记录或关闭原因发生变化。')
  }
  if (latest.approval?.id !== result.approval?.id) result.approval = undefined
  result.reviewCommentIds = [...new Set([...(result.reviewCommentIds || []), ...(latest.reviewCommentIds || [])])]
  result.repeatedOverDiscussion ||= latest.repeatedOverDiscussion
  const checked = decision(result)
  if (dryRun) return { ...checked, requirementsHash: digest(fresh) }
  const ok = checked.closureAllowed
  if (!ok) await api('PATCH', `${root}/issues/${number}`, { state: 'open' })
  const revision = result.record?.kind === 'not_planned' ? 'not_planned' : result.record?.revision || 'missing'
  const verified = result.record?.kind === 'not_planned'
    ? '已核对取消依据及指定账号的独立确认。'
    : '已核对交付证据结构、所需 CI 证明及指定账号的独立确认。业务验收依据见验收记录。'
  const body = `${auditMarker}\n${ok ? '关闭校验通过' : '关闭校验未通过，已重新打开'}。\n\n${ok ? `验收记录：${result.comment.html_url}\n确认评论 ID：${result.approval.id}\n版本：${revision}\n${verified}` : checked.errors.map(e => `- ${e}`).join('\n')}\n\n配置说明：docs/agents/issue-closure-gate.md`
  const lastAudit = latestComments.findLast(c => c.user?.type === 'Bot' && c.user.login === 'github-actions[bot]' && c.body?.startsWith(auditMarker))
  if (lastAudit?.body !== body) await api('POST', `${root}/issues/${number}/comments`, { body })
  // Upsert a single roll-up comment per child, also correcting a stale success after reopening.
  const parents = result.parents || (Array.isArray(result.record?.parents) ? result.record.parents : [])
  if (!map) for (const parent of new Set(parents.filter(n => Number.isSafeInteger(n) && n > 0 && n !== number))) {
    const parentMarker = `<!-- xiangyang-child-status:${number} -->`
    const parentBody = `${parentMarker}\n子任务 #${number}：${ok ? '关闭校验通过' : '验收未通过，已重新打开'}。\n版本：${revision}\n详情：https://github.com/${repository}/issues/${number}\n本记录仅同步该子任务，不代表总单全部完成。`
    const previous = (await api('LIST', `${root}/issues/${parent}/comments`)).find(c => c.user?.type === 'Bot' && c.body?.startsWith(parentMarker))
    if (previous?.body === parentBody) continue
    await api(previous ? 'PATCH' : 'POST', previous ? `${root}/issues/comments/${previous.id}` : `${root}/issues/${parent}/comments`, { body: parentBody })
  }
  if (map) {
    try { await syncMaps({ api, repository, map, number, assess, approvers, extraParents: parents.filter(p => Number.isSafeInteger(p) && p > 0 && p !== number) }) }
    catch (e) {
      await api('PATCH', `${root}/issues/${number}`, { state: 'open' })
      const reason = `任务地图同步失败，已重新打开：${e.message}`
      checked.closureAllowed = false
      checked.errors.push(reason)
      await api('POST', `${root}/issues/${number}/comments`, { body: `${auditMarker}\n${reason}` })
    }
  }
  return checked
}

const ciReceiptLifetime = 3600
const nowSeconds = () => Math.floor(Date.now() / 1000)

export function ciReceiptMessage({ repository, issue, requirementsHash, revision, receipt }) {
  return Buffer.from('xiangyang-issue-ci-receipt/v1\0' + JSON.stringify([
    repository, issue, requirementsHash, revision, receipt.tree,
    receipt.localCI, receipt.checkedAt,
  ]))
}

export function verifyCIReceipt(input, { registry, now = nowSeconds() }) {
  const { receipt, repository, revision } = input
  if (!receipt || typeof receipt !== 'object') throw Error('缺少有效 CI 核验回执')
  if (!Number.isSafeInteger(receipt.checkedAt) || receipt.checkedAt > now + 60 || now - receipt.checkedAt > ciReceiptLifetime) {
    throw Error('CI 核验回执已过期或时间无效')
  }
  const proof = verifyStatuses({
    statuses: [{ context: 'local-ci', state: 'success', target_url: receipt.localCI }],
    repository, sha: revision, tree: receipt.tree, registry, now,
  })
  const signer = registry.signers.find(candidate => candidate.id === proof.keyId)
  if (receipt.checkedAt < proof.issuedAt || receipt.checkedAt >= proof.expiresAt ||
      !/^[A-Za-z0-9_-]{86}$/.test(receipt.signature || '') ||
      !verify(null, ciReceiptMessage(input), signer.publicKey, Buffer.from(receipt.signature, 'base64url'))) {
    throw Error('CI 核验回执签名无效')
  }
  return proof
}

async function main() {
  const repository = process.env.GITHUB_REPOSITORY
  const number = Number(process.env.ISSUE_NUMBER)
  if (!/^[\w.-]+\/[\w.-]+$/.test(repository || '') || !Number.isSafeInteger(number) || number < 1) throw new Error('缺少有效 GITHUB_REPOSITORY / ISSUE_NUMBER')
  const readOnlyCLI = process.argv.includes('--check') && process.argv.includes('--via-gh')
  const token = process.env.GH_TOKEN
  if (!token && !readOnlyCLI) throw new Error('缺少 GH_TOKEN')
  const api = async (method, path, body) => {
    if (method === 'LIST') {
      const all = []
      for (let page = 1; ; page++) { const rows = await api('GET', `${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${page}`); all.push(...rows); if (rows.length < 100) return all; }
    }
    if (readOnlyCLI) {
      if (method !== 'GET') throw Error('CLI 预检仅支持只读查询')
      return JSON.parse(execFileSync('gh', ['api', '--method', 'GET', path], { encoding: 'utf8', timeout: 30000 }))
    }
    const response = await fetch(`https://api.github.com${path}`, { method, headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(30000) })
    if (!response.ok) { const error = new Error(`GitHub API ${method} ${path}: HTTP ${response.status}`); error.status = response.status; throw error }
    return response.json()
  }
  const config = JSON.parse(readFileSync('.github/issue-closure-policy.json', 'utf8'))
  const verifyCI = async (revision, record, issue) => {
    const registry = loadSignerRegistry('.github/local-ci-trusted-signers.json')
    if (Object.hasOwn(record, 'ciReceipt')) {
      return verifyCIReceipt({ repository, revision, issue: issue.number, requirementsHash: digest(issue), receipt: record.ciReceipt }, {
        registry,
      })
    }
    const commit = await api('GET', `/repos/${repository}/git/commits/${revision}`)
    const statuses = await api('LIST', `/repos/${repository}/commits/${revision}/statuses`)
    return verifyStatuses({ statuses, repository, sha: revision, tree: commit.tree.sha, registry })
  }
  const result = await runGate({ api, repository, number, approvers: config.approvers, verifyCI, dryRun: process.argv.includes('--check'), mapChecks: true })
  console.log(JSON.stringify(result, null, 2))
  if (result.errors?.length) process.exitCode = 1
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch(error => { console.error(error.message); process.exitCode = 1 })
