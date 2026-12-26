import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const [from, until] = process.argv.slice(2).map(Date.parse)
assert(from < until, '起止时间无效')
const seen = new Map(), issues = {}, missing = [], signals = []
for (const row of JSON.parse(readFileSync(0,'utf8'))) {
  const id = row.number ?? row.issue_number
  const time = Date.parse(row.mergedAt ?? row.merged_at)
  assert(Number.isSafeInteger(id) && Number.isFinite(time) && typeof row.body === 'string')
  if (time <= from || time > until) continue
  if (seen.has(id)) { assert.equal(seen.get(id), row.body); continue }
  seen.set(id, row.body)
  const ids = new Set([...row.body.matchAll(/关联\s*#(\d+)/g)].map(m => m[1]))
  if (!ids.size) missing.push(id)
  for (const issue of ids) (issues[issue] ??= []).push(id)
  if (/返修|复现|旧版|修复前|回滚|未测|未验|未跑|未执行|未覆盖|待验|待复验/.test(row.body)) signals.push(id)
}
console.log(JSON.stringify({ count: seen.size, missing, signals, issues }))
