// 只读取脱敏的实测记录。每次传一种记录，不输出原始载荷。
import { readFileSync } from 'node:fs'
import { ok, deepStrictEqual as same } from 'node:assert'

const { kind, samples } = JSON.parse(readFileSync(0, 'utf8'))
const id = x => typeof x === 'string' && x.trim().length > 0
const unique = xs => new Set(xs).size === xs.length
function rows(xs) {
  ok(Array.isArray(xs) && xs.length && xs.every(r => id(r.question) && id(r.answer) && Number.isFinite(r.score)))
  ok(unique(xs.map(r => r.question)))
  return Object.fromEntries(xs.map(({question,answer,score}) => [question,[answer,score]]))
}
ok(Array.isArray(samples) && samples.length)
for (const s of samples) {
  if (kind === 'retry') {
    const { sent, replay, before, restored } = s
    ok([sent.request,sent.payload,before.question,before.receipt,before.answer,before.firstAt].every(id))
    same([replay.request,replay.payload],[sent.request,sent.payload])
    for (const k of ['question','receipt','answer','firstAt']) same(restored[k],before[k])
    same(s.writes,1)
  } else if (kind === 'publish') {
    const expected = rows(s.frozen)
    same(rows(s.published),expected)
    same(rows(s.republished),expected)
    ok(id(s.release))
    same(s.secondRelease,s.release)
    same(s.releaseCount,1)
  } else if (kind === 'median') {
    const a = s.values
    ok(Array.isArray(a) && a.length && a.every(Number.isSafeInteger))
    const sorted = [...a].sort((x,y)=>x-y)
    const sum = BigInt(sorted[(a.length-1)>>1]) + BigInt(sorted[a.length>>1])
    ok(sum <= BigInt(Number.MAX_SAFE_INTEGER) && sum >= BigInt(Number.MIN_SAFE_INTEGER))
    same(s.shown,Number(sum)/2)
    same(s.reopened,s.shown)
  } else throw Error('未知证据类型')
}
console.log(kind, samples.length, '组记录一致')
