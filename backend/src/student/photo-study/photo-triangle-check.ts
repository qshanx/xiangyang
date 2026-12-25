import { readTriangleLengths, triangleLengthScale } from '../../rag/triangle-side-relation'
import { calculatePhotoExpression } from './photo-calculator'
import { numericClaims, type NumericClaim } from './photo-numeric-claims'

const lengthPattern = /(?<![\d.−\-])(\d+(?:\.\d+)?)\s*(毫米|厘米|分米|千米|米|mm|cm|dm|km|m)?(?![\d.a-z²³])/gi
const lengths: Record<string, number> = { 毫米: 1, mm: 1, 厘米: 10, cm: 10, 分米: 100, dm: 100, 米: 1000, m: 1000, 千米: 1_000_000, km: 1_000_000 }
type Comparison = { sides: number[]; unit: string; arithmetic: string; otherSums: string[]; possible: boolean; relation: string }

function compareSum(a: number, b: number, c: number) {
  const expression = a + '+' + b
  const above = calculatePhotoExpression(expression + '>' + c)
  if (!above) return
  const [total, longest] = above.values
  const relation = above.valid ? '>' : total === longest ? '=' : '<'
  return { arithmetic: expression + '=' + total + (relation === '=' ? '' : relation + c), relation }
}

// Preserve the unsorted input order until a replacement has been applied.
// A repeated illustration is supporting evidence, not another trial.
export function triangleChecks(title: string, followUp = ''): Comparison[] {
  if (!/(?:围|拼|摆|搭|组|构|形)(?:成|出)(?:一?个)?三角形|三角形的?三边关系/.test(title)) return []
  const stem = title.replace(/第([123])(?=[根段条])/g, (_, n) => '第' + '一二三'[Number(n) - 1]).replace(/\((?:配图|图中|图示|示意图)[^()]*\)/g, '').replace(/(?:^|\n)\s*\d+[.、](?!\d)|\(\d+\)|第\d+问|(?<!\d)3(?=[条根段])/g, '')
  // An equation in a learner's message is a claim, not a new length.
  const clean = (s: string) => numericClaims(s).reduceRight((out, claim) =>
    out.slice(0, claim.start) + ' '.repeat(claim.end - claim.start) + out.slice(claim.end), s)
  const text = clean(stem) + '\n' + clean(followUp)
  const terms = [...text.matchAll(lengthPattern)]
  const paired = (i: number) => !!terms[i + 1] && /^\s*(?:[,、和与及或]|或者)\s*$/.test(text.slice(terms[i].index + terms[i][0].length, terms[i + 1].index))
  const given = terms.filter((m, i) => m[2] || paired(i) || i > 0 && paired(i - 1)
    || /(?:换成|改为|改成|长为?|换为|变成|是)\s*$/.test(text.slice(0, m.index)))
  if (given.length < 3 || given.length > 24) return []
  const priorCount = given.filter(m => m.index < stem.length).length
  const unit = given.find(m => m[2])?.[2]?.toLowerCase() || ''
  const values = readTriangleLengths(given.map(m => m[1]).join('、'), given.length)
  if (!values) return []
  const base = Math.min(...given.map(m => lengths[m[2]?.toLowerCase() || unit] || 1))
  const scaled = values.map((v, i) => v * ((lengths[given[i][2]?.toLowerCase() || unit] || 1) / base))
  if (scaled.some(v => !Number.isSafeInteger(v) || v > Number.MAX_SAFE_INTEGER / 2)) return []
  const groups = [scaled.slice(0, 3)]
  const requested: number[][] = []
  let position = 2
  for (let i = 3; i < given.length;) {
    const between = text.slice(given[i - 1].index + given[i - 1][0].length, given[i].index)
    if (i + 2 < given.length && !/(?:换|改|变)(?:成|为)/.test(between)
      && (paired(terms.indexOf(given[i])) || /(?:另|如下|下列|[组问])/.test(between))) {
      groups.push(scaled.slice(i, i + 3))
      if (i >= priorCount) requested.push(groups.at(-1)!)
      i += 3
      continue
    }
    const next = [...groups[0]]
    const which = /第([一二三])(?:根|条|段)/.exec(between)
    if (i + 1 < given.length && next.includes(scaled[i]) && /(?:换成|改成|改为|换为)/.test(text.slice(given[i].index, given[i + 1].index))) {
      next[next.indexOf(scaled[i])] = scaled[i + 1]
      i += 2
    } else {
      if (which) position = '一二三'.indexOf(which[1])
      next[position] = scaled[i++]
    }
    groups.push(next)
    if (i > priorCount) requested.push(next)
  }

  const results: Comparison[] = []
  for (const group of requested.length ? requested : groups) {
    const sides = group.sort((a, b) => a - b).map(n => n / triangleLengthScale)
    if (results.some(r => r.sides.every((n, i) => n === sides[i]))) continue
    const [a, b, c] = sides
    const shortest = compareSum(a, b, c), second = compareSum(a, c, b), third = compareSum(b, c, a)
    if (!shortest || !second || !third) return []
    results.push({ sides, unit: unit && given.find(m => lengths[m[2]?.toLowerCase()] === base)?.[2] || '',
      ...shortest, otherSums: [second.arithmetic, third.arithmetic], possible: shortest.relation === '>' })
  }
  return results
}

function matchesComparison(claim: NumericClaim, { sides: [a, b, c], relation }: Comparison) {
  if (!claim.result?.valid || claim.attributed) return false
  const sum = /^(\d+(?:\.\d+)?)\s*\+\s*(\d+(?:\.\d+)?)/.exec(claim.expression)
  if (!sum || Math.min(+sum[1], +sum[2]) !== a || Math.max(+sum[1], +sum[2]) !== b) return false
  const { values, operators } = claim.result
  return operators.at(-1) === relation && Number(values.at(-1)) === c
}

// Require an auditable comparison and a consistent verdict for each case.
// The sign comes only from the supplied lengths, never from the model's prose.
export function triangleVerdicts(text: string, claims: NumericClaim[], cases: Comparison[], requireAll: boolean) {
  if (!cases.length) return true
  const anchors = claims.flatMap(claim => cases.filter(c => matchesComparison(claim, c)).map(c => ({ claim, c })))
  const verdict = /(不可能|不能够|不能|不可以|无法|没法|可能会?|可以|能够|能|可)(?:围|拼|组|摆|构|搭|形)(?:成|出)(?:(?:一?个)?三角形|(?=[了的。;，,\s！!]|$))|(?:围|拼|组|摆|构|搭)不成(?:一?个)?(?:三角形)?/g
  const explained = new Set<Comparison>()
  for (const conclusion of text.matchAll(verdict)) {
    const prefix = text.slice(Math.max(0, conclusion.index - 72), conclusion.index)
    const after = text.slice(conclusion.index + conclusion[0].length)
    if (/^(?:吗|呢|[?？])/.test(after) || /(?:才|是否|能否|就一定|若|如果)$/.test(prefix)) continue
    // A summary may return to an earlier question. Bind an explicit label
    // before falling back to the most recent complete comparison.
    const anchor = anchors.filter(a => a.claim.end <= conclusion.index).at(-1)
    if (/^可能会?$/.test(conclusion[1]) || /(?:不一定|未必|可能|也许|不能确定|难以判断|无法确定)\s*(?:会|就)?\s*$/.test(prefix)) return false
    const negated = /(?:并非|不是|并不)\s*$/.test(prefix)
    const positive = /^(能|能够|可|可以)$/.test(conclusion[1]) !== negated
    const clause = text.slice(Math.max(anchor?.claim.end || 0, conclusion.index - 90), conclusion.index).split(/[。;!?\n]/).at(-1)!
    const number = [...clause.matchAll(/第\s*([一二三四五六七八1-8])\s*(?:问|组)/g)].at(-1)?.[1]
    const index = number && (Number(number) || '一二三四五六七八'.indexOf(number) + 1)
    // In a recap a full list may end in a shared side. Identify the group
    // by the latest distinguishing side, not just by its final length.
    const named = [...clause.matchAll(/(\d+(?:\.\d+)?)\s*(?:毫米|厘米|分米|千米|米|mm|cm|dm|km|m)/g)]
    const matching = named.map(m => cases.filter(c => c.sides.includes(Number(m[1])))).filter(matches => matches.length === 1).at(-1)
    const original = /原(?:先|来|本|题|有|三根|三条|条件|小棒|长度)/.test(clause)
    const expected = matching?.[0] ?? (index ? cases[index - 1] : original ? cases[0] : anchor?.c || anchors[0]?.c)
    if (!expected || positive !== expected.possible) return false
    if (!anchors.some(a => a.c === expected)) return false
    explained.add(expected)
  }
  let next = 0
  for (const [index, { claim, c }] of anchors.entries()) {
    const context = text.slice(claim.end, anchors[index + 1]?.claim.start)
    const description = /(?:两(?:条|根)?(?:短边|较短的边)(?:长度)?(?:之|的)?和|和)(?:刚好|恰好|严格|正好)?(等于|大于|小于)(?:最[长大](?:的)?边|第三边)/.exec(context.replace(/(?:不满足|要求|必须满足|不符合|需要满足|不符合条件)[“"「]?[^。!?，,\n]+/g, ''))
    if (description && description[1] !== ({ '=': '等于', '<': '小于', '>': '大于' })[c.relation]) return false
    const heading = text.slice(Math.max(anchors[index - 1]?.claim.end || 0, claim.start - 70), claim.start)
    const label = /(?:第三根(?:小棒)?(?:长|为|是)|换成|改为|改成)\s*(\d+(?:\.\d+)?)\s*(毫米|厘米|分米|千米|米|mm|cm|dm|km|m)[^。;?\d]*$/.exec(heading)
    if (label && label[2] === c.unit && !c.sides.includes(Number(label[1]))) return false
    if (cases[next] === c && explained.has(c)) next++
  }
  if (cases.length === 2) {
    const change = /(?:结果|结论|判断)(没有|并未|不会|不|会|发生了|有了)(?:发生)?改变/.exec(text)
    if (change && /^(?:会|发生了|有了)$/.test(change[1]) !== (cases[0].possible !== cases[1].possible)) return false
  }
  return !requireAll || next === cases.length
}
