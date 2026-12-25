import { calculatePhotoExpression } from './photo-calculator'
import { agreesWithResult, numericClaims, numericText, reportedUnit, type NumericClaim } from './photo-numeric-claims'
import { triangleChecks, triangleVerdicts } from './photo-triangle-check'

export type PhotoExplanationSource = { title: string; originalAnswer?: string }
export type PhotoCalculationReview = ReturnType<typeof photoCalculationReview>

function calculations(source: string) {
  return numericClaims(source).flatMap(c => c.result && c.expression.length <= 120
    ? [{ expression: c.expression, ...c.result }] : []).slice(0, 20)
}

// Reconcile an explicit numeric answer with the preceding calculation.
// Keep word problems distinct from direct evaluation of a single expression.
function missingOrConflictingResult(text: string, claims: NumericClaim[], direct?: string) {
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
  const values = solutions.map(c => c.result!.values.at(-1)!)
  if (direct && !values.some(v => calculatePhotoExpression('(' + direct + ')=(' + v + ')')?.valid)) return true
  if (!answers.length && /^[+−\-]?\d+(?:\.\d+)?%?\s*(?:毫米|厘米|米|千米|秒|分钟|小时|克|千克|元|角|个|支|本|升|毫升)?[。.!]?\s*$/u.test(text.trim())) return true
  const result = /(?:合计|总计|一共|总价|总额|应付|需要付|共(?:需|要)?(?:支付|付|花)|还剩|剩下|(?:能|可)(?:行驶|走)|计算结果|计算得|算出|算得|得数|答案|结果|答[：:])(?:约为|是|为|得到|有|共|[: ])*\s*([+−\-]?\d+(?:\.\d+)?%?)(?![\d.])/g
  for (const found of text.matchAll(result)) {
    const index = found.index + found[0].lastIndexOf(found[1])
    if (claims.some(c => c.start <= index && c.end > index)) continue
    const after = text.slice(index + found[1].length)
    const label = reportedUnit(after)
    if (!label && /^\s*(?:[a-zA-Z]|[+\-*/×÷^=]|[²³]|[:：,、]\d|[项种问道步组个]?解|个(?:方法|步骤|条件|问题|选项))/.test(after)) continue
    const prefix = text.slice(Math.max(0, found.index - 16), found.index)
    if (/(?:原题|你写的|你的|错误|假设|如果|把|已知)[^。;]*$/.test(prefix)) continue
    // A final answer cannot be justified by a matching intermediate value.
    const verification = /(?:验算|反算|代回|回代|检验|验证)(?:的)?\s*$/.test(prefix)
    const final = /(?:所以|因此|最终|最后|故|本题)(?:的)?\s*[, ]*$/.test(prefix) || /^(?:答|得数|计算结果|应付|需要付)/.test(found[0])
    // Only a report explicitly about the check may cite its value. A generic
    // “结果是…” must still be backed by an answer-producing equation.
    const eligible = verification ? answers : solutions
    const prior = eligible.filter(c => c.end <= index).at(-1)
    const candidates = (final || verification) && prior ? [prior] : eligible
    if (direct && !verification && !calculatePhotoExpression('(' + direct + ')=' + found[1])?.valid) return true
    if (!candidates.some(c => agreesWithResult(c, found[1], label))) return true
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
  const solutions = triangleChecks(stem, turn, history.map(numericText))
  const facts = calculations([stem, turn].join('\n'))
  const expression = stem.trim().replace(/^(?:\d+[.、]\s*)?(?:请)?(?:计算|求值|求|算一算|算出)[: ]*/u, '').replace(/(?:等于多少|的值|是多少|[=?。；;: ])+$/u, '')
  const evaluated = followUp === undefined && /[+\-−×·*÷/^²³%√\\]/.test(expression) ? calculatePhotoExpression(expression) : undefined
  const direct = evaluated?.operators.length === 0 ? evaluated.values[0] : undefined
  const guidance = [
    '本次讲解的计算由系统计算工具逐式核对。凡涉及数值计算，写明实际代入的完整算式、结果和单位，不能只报数字或用文字跳过算式。明确区分估算与等式，不把错误算式当作正确推导。引用题目、学生错式或反例时，用引号并在紧邻处明确指出错误。仅讨论思路时不要强加计算。',
    facts.length ? '以下只核对数值，不代表式子符合题意。' + JSON.stringify(facts) : '',
    solutions.length ? '三边核算按原题条件排列。每组用独立一段，先写核算中的完整比较式，紧接着明确能围成三角形或不能围成三角形并解释原因。' +
      (followUp === undefined ? '按顺序讲全各问，避免另列脱离算式的结论。' : '只讨论当前追问涉及的组。') + JSON.stringify(solutions) : '',
  ].filter(Boolean).join('\n')
  return {
    instruction: '\n' + guidance,
    issue(content: string): string | undefined {
      const text = numericText(content)
      const claims = numericClaims(text, source)
      const failures = claims.filter(c => !c.attributed && !c.result?.valid)
      const unchecked = missingOrConflictingResult(text, claims, direct)
      if (claims.length <= 128 && !failures.length && !unchecked && triangleVerdicts(text, claims, solutions, followUp === undefined)) return
      // Give the same model only bounded tool facts. Never interpolate the untrusted draft into instructions.
      const conflict = failures.slice(0, 12).map(c => ({ expression: c.expression.slice(0, 180), values: c.result?.values ?? null }))
      return '计算工具复核未通过。结合原题各问分别重写完整回复，保持原要求的输出格式。逐式核对数值、比较方向和文字结论。无法计算时请拆分步骤，不要复述错误草稿或内部核算信息。\n'
        + JSON.stringify({ conflict, missingCalculation: unchecked, triangles: solutions, calculations: facts })
    },
  }
}
