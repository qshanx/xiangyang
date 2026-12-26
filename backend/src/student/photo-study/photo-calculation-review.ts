import { calculatePhotoExpression } from './photo-calculator'
import { agreesWithResult, continuesCalculation, exactResult, matchesRestatedInput, numericClaims, numericText, reportedNumber, type NumericClaim } from './photo-numeric-claims'
import { triangleChecks, triangleVerdicts } from './photo-triangle-check'

export type PhotoExplanationSource = { title: string; originalAnswer?: string }
export type PhotoCalculationReview = ReturnType<typeof photoCalculationReview>

function calculations(source: string) {
  return numericClaims(source).flatMap(c => c.result && c.expression.length <= 120
    ? [{ expression: c.expression, ...c.result }] : []).slice(0, 20)
}

// Explicit subquestion numbers survive a change in summary order. Do not
// use a parenthesized operand in the middle of arithmetic as a section label.
function partNumbers(text: string) {
  const marker = /第\s*([一二三四五六七八九十]|\d{1,2})\s*(?:小?问|小?题)|(?:^|[。;,:!?\n])\s*\((\d{1,2})\)(?!\s*[+×÷*/=<>])/g
  const labels = [...text.matchAll(marker)].map(m => ({
    at: m.index, part: Number(m[1] || m[2]) || '一二三四五六七八九十'.indexOf(m[1]) + 1,
  }))
  labels.reverse()
  return (at: number) => labels.find(label => label.at <= at)?.part
}

// Reconcile an explicit numeric answer with the preceding calculation.
// Keep word problems distinct from direct evaluation of a single expression.
function missingOrConflictingResult(text: string, claims: NumericClaim[], givens: string, direct?: string) {
  const partAt = partNumbers(text)
  const answers = claims.filter(c => !c.attributed && c.result?.valid && c.result.operators.some(s => s === '=' || s === '≈'))
  // Check the arithmetic in an inverse check too, but do not report its
  // result (e.g. the original speed) in place of the requested distance.
  let verifying = false
  const solutions = answers.filter((claim, i) => {
    if (!i) return true
    const lead = text.slice(answers[i - 1].end, claim.start).trim()
    verifying = /(?:验算|反算|代回|回代|检验|验证)[^。!?;]{0,24}$/.test(lead)
      || verifying && /^[,、:\s]*(?:或|再|以及|和)?$/.test(lead)
    return !verifying
  })
  // Both values use the calculator's canonical fraction representation.
  // An approximation proves the rounded value only for its verified input.
  const solves = (claim: NumericClaim) => !direct || exactResult(claim.result!) === direct
  if (direct && !solutions.some(solves)) return true
  if (!answers.length && /^[+−\-]?\d+(?:\.\d+)?%?\s*(?:毫米|厘米|米|千米|秒|分钟|小时|克|千克|元|角|个|支|本|升|毫升)?[。.!]?\s*$/u.test(text.trim())) return true
  const result = /(?:合计|总计|一共|总价|总额|应付|需要付|共(?:需|要)?(?:支付|付|花)|还剩|剩下|(?:能|可)(?:行驶|走)|计算结果|计算得|算出|算得|得数|答案|结果|答[：:])(?:约等于|约为|约是|是|为|得到|有|共|[: ])*\s*/g
  for (const found of text.matchAll(result)) {
    const index = found.index + found[0].length
    const inline = claims.find(c => c.start === index)
    const report = reportedNumber(text.slice(index), inline)
    if (!report) continue
    const prefix = text.slice(Math.max(0, found.index - 16), found.index)
    if (/(?:原题|你写的|你的|错误|假设|如果|把|已知)[^。;]*$/.test(prefix)) continue
    // A final answer cannot be justified by a matching intermediate value.
    const verification = /(?:验算|反算|代回|回代|检验|验证)(?:的)?\s*$/.test(prefix)
    // A report uses the most recent solution, even without “所以”. A
    // reference to the original price can point back to the pre-discount step.
    const part = partAt(found.index)
    const pool = verification ? answers : solutions
    const eligible = part === undefined ? pool : pool.filter(c => partAt(c.start) === part)
    const prior = eligible.filter(c => c.end <= index)
    // Only an introductory quantity can be a given. A payment, explicit
    // answer or recap after a calculation must still agree with the result.
    if (!direct && !inline && !prior.length && eligible.length && /^(?:一共|合计|总计)/.test(found[0])
      && !/(?:答:|结论|答案|结果|最终|最后|所以|因此|应付|总价)[^。;!?]*$/.test(prefix)) {
      const matches = matchesRestatedInput(text, index, givens, eligible[0])
      // A conflicting condition cannot borrow a coincidentally equal total.
      if (matches === false) return true
      if (matches) continue
    }
    const steps = prior.length ? prior : eligible
    const beforeDiscount = /(?:折前|优惠前|原价|原来?)(?:的)?\s*$/.test(prefix)
    const recap = beforeDiscount && steps.length > 1 && prior.length === eligible.length
    // A price calculation can use the preceding count or amount. Its
    // label alone cannot turn a repeated old formula into a new step.
    const previous = prior.at(-1)
    const defining = inline && eligible.includes(inline) && (!previous || continuesCalculation(previous, inline))
    const step = defining ? inline : steps.at(recap ? -2 : -1)
    const precision = /(?:精确|准确)(?:的)?\s*$/.test(prefix) ? 'exact' : found[0].includes('约') ? 'rounded' : 'unspecified'
    if (!step || (!verification && !solves(step)) || !agreesWithResult(step, report, precision)) return true
  }
  return false
}

// Earlier learner turns provide conditions only, never new numeric assertions.
// No new assessment of the uploaded work or mutation of an older conversation.
export function photoCalculationReview(question: unknown, followUp?: string, history: string[] = []) {
  const { title, originalAnswer } = question as PhotoExplanationSource
  const stem = numericText(title || '')
  const turn = numericText(followUp || '')
  const source = [stem, numericText(originalAnswer || ''), turn].join('\n')
  const earlier = history.map(numericText)
  const solutions = triangleChecks(stem, turn, earlier)
  const original = followUp !== undefined && solutions.length ? triangleChecks(stem) : undefined
  const turns = original && { original, previous: earlier.length ? triangleChecks(stem, '', earlier) : original }
  const givens = [stem, turn].join('\n')
  const facts = calculations(givens)
  const expression = stem.trim().replace(/^(?:\d+[.、]\s*)?(?:请)?(?:计算|求值|求|算一算|算出)[: ]*/u, '').replace(/(?:等于多少|的值|是多少|[=?。；;: ])+$/u, '')
  const evaluated = followUp === undefined && /[+\-−×·*÷/^²³%√\\]/.test(expression) ? calculatePhotoExpression(expression) : undefined
  const direct = evaluated?.operators.length === 0 ? evaluated.values[0] : undefined
  const guidance = [
    '本次讲解的计算由系统计算工具逐式核对。凡涉及数值计算，写明实际代入的完整算式、结果和单位，不能只报数字或用文字跳过算式。明确区分估算与等式，不把错误算式当作正确推导。引用题目、学生错式或反例时，用引号并在紧邻处明确指出错误。仅讨论思路时不要强加计算。',
    facts.length ? '以下只核对数值，不代表式子符合题意。' + JSON.stringify(facts) : '',
    solutions.length ? '三边核算按原题条件排列。每组用独立一段，先写核算中的完整比较式，紧接着明确能围成三角形或不能围成三角形并解释原因。' +
      (followUp === undefined ? '按顺序讲全各问，避免另列脱离算式的结论。' : '只回答本轮追问。先给出当前条件下的比较与结论。需要对照时，明确标出原题或上一轮，分别列式，不另答其他小问。') + JSON.stringify(solutions) : '',
  ].filter(Boolean).join('\n')
  return {
    instruction: '\n' + guidance,
    issue(content: string): string | undefined {
      const text = numericText(content)
      const claims = numericClaims(text, source)
      const failures = claims.filter(c => !c.attributed && !c.result?.valid)
      const unchecked = missingOrConflictingResult(text, claims, givens, direct)
      if (claims.length <= 128 && !failures.length && !unchecked && triangleVerdicts(text, claims, solutions, turns)) return
      // Give the same model only bounded tool facts. Never interpolate the untrusted draft into instructions.
      const conflict = failures.slice(0, 12).map(c => ({ expression: c.expression.slice(0, 180), values: c.result?.values ?? null }))
      const task = followUp === undefined ? '结合原题各问分别重写完整回复' : '只重答本轮追问，按当前条件核算，不要另答其他小问。学生没问对照时不追加其他假设或旧例。确需比较时按原题、上一轮、本轮分段标明，每段只列对应条件的算式和判断'
      return '计算工具复核未通过。' + task + '，保持原要求的输出格式。逐式核对数值、比较方向和文字结论。无法计算时请拆分步骤，不要复述错误草稿或内部核算信息。\n'
        + JSON.stringify({ conflict, missingCalculation: unchecked, triangles: solutions, calculations: facts })
    },
  }
}
