import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

// 输入兼容旧 PR 数组。只输出公开编号与定位信息，绝不复制评论正文。
const [from, until] = process.argv.slice(2).map(Date.parse)
assert(from < until, '起止时间无效')
const data = JSON.parse(readFileSync(0, 'utf8'))
const legacy = Array.isArray(data)
const { prs, feedback, threads, watch } = legacy ? {prs:data,feedback:[],threads:[],watch:[]} : data
for (const a of [prs,feedback,threads,watch]) assert(Array.isArray(a))
const seen = new Map(), issues = {}, missing = [], signals = []
const validId = n => Number.isSafeInteger(n) && n > 0
const inRange = t => {
  const value = Date.parse(t)
  assert(Number.isFinite(value), '缺时间')
  return value > from && value <= until
}
for (const row of prs) {
  const id = row.number ?? row.issue_number
  const time = row.mergedAt ?? row.merged_at
  assert(validId(id) && typeof row.body === 'string')
  if (!inRange(time)) continue
  const signature = [Date.parse(time), row.body]
  if (seen.has(id)) { assert.deepEqual(seen.get(id), signature); continue }
  seen.set(id, signature)
  const ids = new Set([...row.body.matchAll(/关联\s*#([1-9]\d*)/g)].map(m => m[1]))
  if (!ids.size) missing.push(id)
  for (const issue of ids) (issues[issue] ??= []).push(id)
  if (/返修|复现|旧版|修复前|回滚|未测|未验|未跑|未执行|未覆盖|待验|待复验/.test(row.body)) signals.push(id)
}
const byUrl = new Map()
function add(c, type, n) {
  assert(validId(n) && typeof c.body === 'string')
  const url = c.url
  const prefix = 'https://github.com/qshanx/xiangyang/' + type + '/' + n + '#'
  assert(url.startsWith(prefix) && /^(issuecomment-|discussion_r)\d+$/.test(url.slice(prefix.length)))
  const stamp = c.updated_at || c.created_at
  if (!inRange(stamp)) return
  const old = byUrl.get(url)
  if (old && Date.parse(old.stamp) > Date.parse(stamp)) return
  if (old && Date.parse(old.stamp) === Date.parse(stamp)) assert.equal(old.body,c.body)
  const tags = Object.entries({
    现场:/正式站|生产|上线/, 异常:/失败|误判|未通过|阻塞|未出卡|漏选|未解决|错误|漏掉|串题/,
    返修:/返修|补核|重试|修正|修复/, 复验:/复验|重进|回读|刷新/, 验收回执:/xiangyang-acceptance/
  }).filter(([,re]) => re.test(c.body)).map(([tag]) => tag)
  const refs = [...new Set([...c.body.matchAll(/(?:#|\/pull\/)([1-9]\d*)/g)].map(m=>Number(m[1])).filter(validId))]
  byUrl.set(url,{url,stamp,tags,refs,body:c.body})
}
for (const c of feedback) add(c,'issues',c.issue)
const pending = new Map()
for (const t of threads) {
  assert(validId(t.pr) && /^[0-9a-f]{40}$/.test(t.head) && typeof t.resolved === 'boolean' &&
    typeof t.outdated === 'boolean' && /^[\w-]+$/.test(t.id) && t.comments.length)
  for (const c of t.comments) add(c,'pull',t.pr)
  if (!t.resolved) pending.set(t.id,{pr:t.pr,head:t.head,outdated:t.outdated,url:t.comments[0].url})
}
assert(watch.every(validId))
const revisit = [...new Set([...watch,...Object.keys(issues).map(Number),...feedback.map(c=>c.issue)])].sort((a,b)=>a-b)
const events = [...byUrl.values()].map(({body,...event})=>event).sort((a,b)=>a.url.localeCompare(b.url))
console.log(JSON.stringify({count:seen.size,missing,signals,issues,mode:legacy?'PR-only':'review',
  events,unresolved:[...pending.values()],revisit}))
