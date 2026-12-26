import { readTriangleLengths, triangleLengthScale } from '../../rag/triangle-side-relation'
import { calculatePhotoExpression } from './photo-calculator'
import { numericClaims, type NumericClaim } from './photo-numeric-claims'

const lengthPattern = /(?<![\d.−\-])(\d+(?:\.\d+)?)\s*(毫米|厘米|分米|千米|米|mm|cm|dm|km|m)?(?![\d.a-z²³])/gi
const lengths: Record<string, number> = { 毫米: 1, mm: 1, 厘米: 10, cm: 10, 分米: 100, dm: 100, 米: 1000, m: 1000, 千米: 1_000_000, km: 1_000_000 }
type Comparison = { sides: number[]; originalOrder: number[]; unit: string; arithmetic: string; otherSums: string[]; possible: boolean; relation: string }

function compareSum(a: number, b: number, c: number) {
  const expression = a + '+' + b
  const above = calculatePhotoExpression(expression + '>' + c)
  if (!above) return
  const [total, longest] = above.values
  const relation = above.valid ? '>' : total === longest ? '=' : '<'
  return { arithmetic: expression + '=' + total + (relation === '=' ? '' : relation + c), relation }
}

// Only stated lengths are conditions. A student's calculation is a claim,
// and ordinal numbers identify a stick rather than its length.
function sideTerms(input: string) {
  const plain = input.replace(/第([123])(?=[根段条])/g, (_, n) => '第' + '一二三'[Number(n) - 1])
  const text = numericClaims(plain).reduceRight((out, claim) =>
    out.slice(0, claim.start) + ' '.repeat(claim.end - claim.start) + out.slice(claim.end), plain)
  const terms = [...text.matchAll(lengthPattern)]
  const paired = (i: number) => !!terms[i + 1] && /^\s*(?:[,、和与及或]|或者)\s*$/.test(text.slice(terms[i].index + terms[i][0].length, terms[i + 1].index))
  if (terms.length > 48) return []
  const given = terms.filter((m, i) => m[2] || paired(i) || i > 0 && paired(i - 1)
    || /(?:换成|改为|改成|长为?|换为|变成|是)\s*$/.test(text.slice(0, m.index)))
  return given.map((m, i) => ({
    number: m[1], unit: m[2]?.toLowerCase(), paired: paired(terms.indexOf(m)),
    before: text.slice(i ? given[i - 1].index + given[i - 1][0].length : 0, m.index),
  }))
}

const replacement = /(?:换|改|变)(?:成|为)\s*$/
const reset = /(?:回到|恢复(?:到)?|按|从|重新(?:从|按)?)(?:最初的?|原来的?|原始的?)?(?:原题|原条件|原长度|题目|条件|长度)/

// Resolve each turn separately, keeping the original stick order. Alternatives
// in one question share a starting group. Only a single new case carries over.
export function triangleChecks(title: string, followUp = '', history: string[] = []): Comparison[] {
  if (!/(?:围|拼|摆|搭|组|构|形)(?:成|出)(?:一?个)?三角形|三角形的?三边关系/.test(title)) return []
  const stem = title.replace(/\((?:配图|图中|图示|示意图)[^()]*\)/g, '').replace(/(?:^|\n)\s*\d+[.、](?!\d)|\(\d+\)|第\d+问|(?<![第\d])3(?=[条根段])/g, '')
  const original = sideTerms(stem)
  if (original.length < 3 || original.length > 24) return []
  const dialogue = [...history, followUp]
  const restart = dialogue.map(turn => reset.test(turn)).lastIndexOf(true)
  const turns = [original, ...dialogue.slice(Math.max(0, restart)).map(turn => {
    const terms = sideTerms(turn)
    // A reference to a length alone is not a request to replace a side.
    return terms.some(t => replacement.test(t.before)) || terms.length === 3 && terms[0].paired ? terms : []
  })]
  const given = turns.flat()
  const unit = given.find(m => m.unit)?.unit || ''
  const values = readTriangleLengths(given.map(m => m.number).join('、'), given.length)
  if (!values) return []
  const base = Math.min(...given.map(m => lengths[m.unit || unit] || 1))
  const scaled = values.map((v, i) => v * ((lengths[given[i].unit || unit] || 1) / base))
  if (scaled.some(v => !Number.isSafeInteger(v) || v > Number.MAX_SAFE_INTEGER / 2)) return []
  const first = scaled.slice(0, 3)
  let current = first
  let groups = [first]
  let offset = 0
  for (const [turn, terms] of turns.entries()) {
    const requested: number[][] = []
    const sizes = scaled.slice(offset, offset + terms.length)
    offset += terms.length
    let position = 2
    let previousPosition: number | undefined
    for (let i = turn ? 0 : 3; i < terms.length;) {
      const { before, paired } = terms[i]
      if (i + 2 < terms.length && !replacement.test(before) && (paired || /(?:另|如下|下列|[组问])/.test(before))) {
        requested.push(sizes.slice(i, i + 3))
        previousPosition = undefined
        i += 3
        continue
      }
      const which = /第([一二三])(?:根|条|段)/.exec(before)
      const byLength = i + 1 < terms.length && current.includes(sizes[i])
        && replacement.test(terms[i + 1].before) && !replacement.test(before)
      if (which) position = '一二三'.indexOf(which[1])
      else if (byLength) position = current.indexOf(sizes[i])
      if (byLength) i++
      // Two named sides in one request describe a single trial. "Or",
      // separate questions and several lengths for one side are alternatives.
      const combine = previousPosition !== undefined && position !== previousPosition && (which || byLength)
        && !/(?:或|还是|单独|只把|另一种|如果|假如|[。;!?])/.test(before)
      const next = combine ? requested.pop()! : [...current]
      next[position] = sizes[i++]
      requested.push(next)
      previousPosition = position
    }
    if (!turn && restart < 0) groups.push(...requested)
    else if (turn && requested.length) {
      groups = requested
      if (requested.length === 1) current = requested[0]
    }
  }

  const results: Comparison[] = []
  for (const group of groups) {
    const originalOrder = group.map(n => n / triangleLengthScale)
    const sides = [...originalOrder].sort((a, b) => a - b)
    if (results.some(r => r.sides.every((n, i) => n === sides[i]))) continue
    const [a, b, c] = sides
    const shortest = compareSum(a, b, c), second = compareSum(a, c, b), third = compareSum(b, c, a)
    if (!shortest || !second || !third) return []
    results.push({ sides, originalOrder, unit: given.find(m => m.unit && lengths[m.unit] === base)?.unit || '',
      ...shortest, otherSums: [second.arithmetic, third.arithmetic], possible: shortest.relation === '>' })
  }
  return results
}

function sameLength(value: string, from: string | undefined, side: number, to: string) {
  const scale = from && lengths[from.toLowerCase()]
  if (from && !scale) return false
  const target = to && lengths[to.toLowerCase()]
  return calculatePhotoExpression('(' + value + ')*' + (scale || target || 1) + '=' + side + '*' + (target || scale || 1))?.valid === true
}

function comparisonSides(claim: NumericClaim) {
  if (!claim.result?.valid || claim.attributed || !claim.result.operators.length) return
  // normalizeUnits expresses each labelled operand in the result unit.
  const terms = claim.expression.split(/[=<>]|\\[lg]t/, 1)[0].split('+')
  if (terms.length !== 2) return
  const relation = claim.result.operators.at(-1)!
  const target = claim.result.values.at(-1)!
  const adds = (a: number, b: number, unit: string) => {
    const same = (value: string, side: number) => sameLength(value, claim.normalizedUnit, side, unit)
    return (same(terms[0], a) && same(terms[1], b)) || (same(terms[0], b) && same(terms[1], a))
  }
  const matches = (a: number, b: number, c: number, unit: string) =>
    sameLength(target, claim.normalizedUnit, c, unit) && adds(a, b, unit)
  return { relation, matches, adds }
}

type TurnCases = { original: Comparison[]; previous: Comparison[] }

const turnReference = /(原题|原来|原先|原本|最初)|(刚才|刚刚|上次|上轮|上一[问轮次]|之前)|(现在|本轮|这一轮|这次|目前|当前|(改成|换成|改为|换为|变成))/g

const partReference = /第\s*([一二三四五六七八1-8])\s*[问组]/g
const subjectReference = new RegExp('(?:' + turnReference.source + ')(?:\\s*' + partReference.source + ')?|' + partReference.source, 'g')

function partNumber(lead: string) {
  const part = [...lead.matchAll(partReference)].at(-1)?.[1]
  return part ? Number(part) || '一二三四五六七八'.indexOf(part) + 1 : undefined
}

// A shared conclusion ("both A and B") must hold for every named
// subject. Keep each part number attached to its own reference.
function sharedSubjects(lead: string) {
  if (!/(?:都|均|皆)(?:是|仍然|仍|也)?\s*$/.test(lead)) return
  const refs = [...lead.matchAll(subjectReference)]
  if (refs.length < 2) return
  let first = refs.length - 1
  while (first > 0) {
    const prev = refs[first - 1]
    const gap = lead.slice(prev.index + prev[0].length, refs[first].index)
    if (!/^\s*(?:和|与|及|跟|、)\s*$/.test(gap)) break
    first--
  }
  if (first === refs.length - 1) return
  // In “原题第一问和第二问” the second part inherits the first turn.
  let turn = ''
  return refs.slice(first).map(([subject]) => {
    const mark = subject.match(turnReference)?.[0]
    if (!mark) return turn + subject
    turn = mark
    return subject
  })
}

// Only an explicit reference can move a calculation out of the current turn.
// "和刚才一样" describes the method, not the lengths being compared.
function comparedTurn(lead: string, current: Comparison[], turns?: TurnCases, role: 'single' | 'pair' | 'from' = 'single') {
  if (!turns) return
  const clause = lead.split(/[。;!?]/).at(-1)!
  const marks = [...clause.matchAll(turnReference)]
    .filter(m => !/^(?:的?方法)?(?:一样|一致|相同)|^的?(?:条件)?(?:排列|排序|顺序|方法)/.test(clause.slice(m.index + m[0].length)))
  // A comparison "从 … 变成 …" names the earlier sum first. A length
  // followed by "时" can identify a case even without repeating the turn.
  const from = role === 'from' || /从\s*$/.test(clause)
  let mark = from ? marks.reverse().find(m => !m[3]) : marks.at(-1)
  // “Last time we changed …” still describes the earlier turn.
  const prior = marks.at(-2)
  if (mark?.[4] && prior?.[2] && !/[,:\n]/.test(clause.slice(prior.index, mark.index))) mark = prior
  let pair = false
  const part = partNumber(mark ? clause.slice(mark.index) : clause)
  if (mark?.[3] || (!mark && part && !from)) {
    return part ? current.slice(part - 1, part) : current
  }
  // “Compared with X” introduces the new result. A stated condition
  // following the heading (“when the third side was 7”) still names X.
  if (!from && mark) {
    const tail = clause.slice(mark.index + mark[0].length)
    const reference = /^(?:\s*第\s*[一二三四五六七八1-8]\s*[问组])?\s*(?:相比|对比|比较|比起来)/.test(tail)
    const condition = /\d\s*(?:毫米|厘米|分米|千米|米|mm|cm|dm|km|m)?\s*时\s*[,:]?\s*$/.test(tail)
    if (reference && !condition) {
      if (role !== 'pair') return current
      pair = true
    }
    if (/^\s*的?(?:结论|结果|判断)(?:发生了变化|改变了|变了)/.test(tail)) return current
  }
  let groups = mark?.[1] ? turns.original : turns.previous
  if (!mark && role !== 'from') {
    const label = /(\d+(?:\.\d+)?)\s*(毫米|厘米|分米|千米|米|mm|cm|dm|km|m)\s*时(?:是|为)?(?:\s*[,:])?\s*$/.exec(clause)
    if (!label) return
    const named = (c: Comparison) => c.sides.some(n => sameLength(label[1], label[2], n, c.unit))
    if (current.some(named)) return current.filter(named)
    groups = [...turns.previous, ...turns.original].filter(named)
  }
  const selected = groups[(part ?? 1) - 1]
  if (!selected) return []
  // A question about unchanged conditions can itself be the current proof.
  const same = current.find(c => c.originalOrder.every((side, i) =>
    sameLength(String(side), c.unit, selected.originalOrder[i], selected.unit)))
  return pair && !same ? [...current, selected] : [same || selected]
}

// Require an auditable comparison and a consistent verdict for each case.
// The sign comes only from the supplied lengths, never from the model's prose.
export function triangleVerdicts(text: string, claims: NumericClaim[], cases: Comparison[], turns?: TurnCases) {
  const requireAll = !turns
  if (!cases.length) return true
  const anchors: { claim: NumericClaim; c: Comparison; pair?: Comparison[] }[] = []
  const proved = new Set<Comparison>()
  const conjunction = /^\s*(?:与|和|及|、|对比|相比|vs\.?)\s*$/i
  let pair: Comparison[] | undefined
  for (const [i, claim] of claims.entries()) {
    const proof = comparisonSides(claim)
    if (!proof) continue
    const lead = text.slice(Math.max(anchors.at(-1)?.claim.end || 0, claim.start - 90), claim.start)
    // A comparison can put both formulas side by side in either order.
    // Only a connected pair gets both candidates. Each needs its own proof.
    const nextClaim = claims[i + 1]
    const linked = nextClaim && conjunction.test(text.slice(claim.end, nextClaim.start))
    const second = pair && conjunction.test(lead) ? pair : undefined
    const selected = second || comparedTurn(lead, cases, turns, linked ? 'pair' : 'single')
    pair = undefined
    const choices = second ? second.filter(c => c !== anchors.at(-1)?.c) : selected || cases
    const full = choices.find(({ sides: [a, b, longest], unit, relation }) =>
      proof.relation === relation && proof.matches(a, b, longest, unit))
    // Repeated sums can identify a single case, but never replace a full proof.
    const sums = !full && selected && proof.relation === '='
      ? choices.filter(({ sides: [a, b], unit }) => proof.adds(a, b, unit)) : []
    const matched = full || (sums.length === 1 && sums[0])
    if (matched) {
      anchors.push({ claim, c: matched, pair: second })
      if (full) proved.add(full)
      if (!second && linked && selected?.some(c => !cases.includes(c)) && selected.some(c => cases.includes(c))) pair = selected
      continue
    }
    if (requireAll) continue
    const otherSum = !second && proof.relation === '>' && choices.some(({ sides: [a, b, longest], unit }) =>
      proof.matches(a, longest, b, unit) || proof.matches(b, longest, a, unit))
    if (!otherSum && (selected || proof.relation === '<' || proof.relation === '>')) return false
  }
  const currentProved = cases.some(c => proved.has(c))
  if (turns && !currentProved && anchors.some(a => !cases.includes(a.c))) return false
  const verdict = /(不可能|不能够|不能|不可以|无法|没法|可能会?|可以|能够|能|可)(?:围|拼|组|摆|构|搭|形)(?:成|出)(?:(?:一?个)?三角形|(?=[了的。;，,\s！!”’」"']|变成|变为|改为|改成|转为|到|$))|(?:围|拼|组|摆|构|搭)不成(?:一?个)?(?:三角形)?/g
  const explained = new Set<Comparison>()
  const conclusions = [...text.matchAll(verdict)]
  let transitionEnd = -1
  for (const [i, conclusion] of conclusions.entries()) {
    const prefix = text.slice(Math.max(0, conclusion.index - 72), conclusion.index)
    const after = text.slice(conclusion.index + conclusion[0].length)
    if (/^(?:吗|呢|[?？])/.test(after) || /(?:才|是否|能否|就一定|若|如果)$/.test(prefix)) continue
    // A summary may return to an earlier question. Bind an explicit label
    // before falling back to the most recent complete comparison.
    const anchor = anchors.filter(a => a.claim.end <= conclusion.index).at(-1)
    if (/^可能会?$/.test(conclusion[1]) || /(?:不一定|未必|可能|也许|不能确定|难以判断|无法确定)\s*(?:会|就)?\s*$/.test(prefix)) return false
    const negated = /(?:并非|不是|并不)\s*$/.test(prefix)
    const positive = /^(能|能够|可|可以)$/.test(conclusion[1]) !== negated
    // An opening rule can precede cases with opposite outcomes. Check
    // the rule itself without using it as the verdict for any group.
    if (!anchor) {
      const rule = /((?:不?[大小等]于)(?:或[大小等]于)?)(?:最长边|第三边)?(?:时|的情况下)?[, ]*(?:就|则)$/.exec(prefix)
      if (rule) {
        const accepts = rule[1].split('或').every(sign =>
          positive ? sign === '大于' : ['等于', '小于', '不大于'].includes(sign))
        if (!accepts) return false
        continue
      }
    }
    const clause = text.slice(Math.max(anchor?.claim.end || 0, conclusion.index - 90), conclusion.index).split(/[。;!?\n]/).at(-1)!
    const index = partNumber(clause)
    // In a recap a full list may end in a shared side. Identify the group
    // by the latest distinguishing side, not just by its final length.
    const named = [...clause.matchAll(/(\d+(?:\.\d+)?)\s*(毫米|厘米|分米|千米|米|mm|cm|dm|km|m)/g)]
    const matching = named.map(m => cases.filter(c => c.sides.some(side => sameLength(m[1], m[2], side, c.unit)))).filter(matches => matches.length === 1).at(-1)
    const original = /原(?:先|来|本|题|有|三根|三条|条件|小棒|长度)/.test(clause)
    // In “from X to Y”, the old verdict may follow a complete current
    // calculation. Bind both ends together, including short quoted verdicts.
    const following = conclusions[i + 1]
    const fromVerdict = !!(turns && following && /(?:从|由)\s*[“‘「"']?\s*$/.test(clause)
      && /^\s*[”’」"']?\s*(?:变成|变为|改为|改成|转为|到)了?\s*[“‘「"']?\s*$/.test(text.slice(conclusion.index + conclusion[0].length, following.index)))
    const selected = i === transitionEnd ? cases : comparedTurn(fromVerdict ? prefix : clause, cases, turns, fromVerdict ? 'from' : 'single')
    if (fromVerdict) transitionEnd = i + 1
    // A turn can contain several cases. Prefer an explicit part, then
    // the relevant measurement or most recent proof within that turn.
    const candidate = index ? cases[index - 1] : matching?.[0] ?? (original && !selected ? cases[0] : anchor?.c || anchors[0]?.c)
    const expected = selected && (!candidate || !selected.includes(candidate)) ? selected[0] : candidate
    const shared = turns && (sharedSubjects(clause)?.map(part => comparedTurn(part, cases, turns)?.[0])
      ?? (/(?:都|均|皆)\s*$/.test(clause) ? anchor?.pair : undefined))
    for (const subject of shared ?? [expected]) {
      if (!subject || positive !== subject.possible) return false
      // A verbal recap cannot serve as evidence for the current verdict.
      if (cases.includes(subject) ? !proved.has(subject) : !currentProved) return false
      explained.add(subject)
    }
  }
  let next = 0
  for (const [index, { claim, c }] of anchors.entries()) {
    const context = text.slice(claim.end, anchors[index + 1]?.claim.start)
    const prose = context.replace(/(?:不满足|要求|必须满足|不符合|需要满足|不符合条件)[“"「]?[^。!?，,\n]+/g, '')
    const description = /(?:^\s*|两(?:条|根)?(?:短边|较短的边)(?:长度)?(?:之|的)?和|和)(?:刚好|恰好|严格|正好)?(等于|大于|小于)(?:最[长大](?:的)?边|第三边)/g
    for (const match of prose.matchAll(description)) {
      const after = prose.slice(match.index + match[0].length)
      // A prerequisite for forming any triangle is distinct from what
      // actually happened for this group. Check later descriptions too.
      const criterion = /^(?:时|的情况下)?[, ]*才(?:可以|能|能够|可)(?:围|拼|组|摆|构|搭|形)(?:成|出)/.test(after)
      const scope = comparedTurn(prose.slice(Math.max(0, match.index - 90), match.index), cases, turns)
      const described = scope?.length === 1 ? scope[0] : c
      const expected = criterion ? '大于' : ({ '=': '等于', '<': '小于', '>': '大于' })[described.relation]
      if (match[1] !== expected) return false
    }
    const heading = text.slice(Math.max(anchors[index - 1]?.claim.end || 0, claim.start - 70), claim.start)
    const label = /(?:第([一二三123])(?:根|条|段)(?:小棒)?(?:长|为|是|换成|改为|改成)|换成|改为|改成)\s*(\d+(?:\.\d+)?)\s*(毫米|厘米|分米|千米|米|mm|cm|dm|km|m)[^。;?\d]*$/.exec(heading)
    if (label) {
      const position = Number(label[1]) || '一二三'.indexOf(label[1]) + 1
      const candidates = position ? [c.originalOrder[position - 1]] : c.sides
      if (!candidates.some(side => sameLength(label[2], label[3], side, c.unit))) return false
    }
    if (cases[next] === c && explained.has(c)) next++
  }
  if (cases.length === 2) {
    const change = /(?:结果|结论|判断)(没有|并未|不会|不|会|发生了|有了)(?:发生)?改变/.exec(text)
    if (change && /^(?:会|发生了|有了)$/.test(change[1]) !== (cases[0].possible !== cases[1].possible)) return false
  }
  return !requireAll || next === cases.length
}
