export const REQUIRED_SCENARIOS = Object.freeze([
  'opening_content', 'middle_content', 'closing_content',
  'formula_or_example', 'cross_book', 'unanswerable',
])

const fail = message => { throw new Error(`Benchmark 合同无效：${message}`) }

export function validateBenchmarkSuite(suite, target) {
  if (suite?.schemaVersion !== 2 || !Array.isArray(suite.cases) || !suite.name) fail('需要 schemaVersion=2、name 和 cases')
  if (suite.sourceSha256 !== target.sourceSha256 || suite.documentVersionRef !== target.expectedVersionRef) fail('原书或版本指纹与部署目标不一致')
  const found = new Set()
  const ids = new Set()
  for (const item of suite.cases) {
    if (typeof item.id !== 'string' || !item.id.trim() || ids.has(item.id)) fail('用例 ID 为空或重复')
    ids.add(item.id)
    if (!REQUIRED_SCENARIOS.includes(item.scenario)) fail(`${item.id} 的场景不受支持`)
    found.add(item.scenario)
    if (item.knowledgeBaseId !== target.knowledgeBaseId || item.documentId !== target.documentId
      || typeof item.subject !== 'string' || !item.subject.trim()
      || typeof item.prompt !== 'string' || !item.prompt.trim()
      || typeof item.rawQuery !== 'string' || !item.rawQuery.trim()) fail(`${item.id} 缺少目标身份或问题`)
    const expected = item.expected
    if (!Array.isArray(expected?.answerMustContain) || !expected.answerMustContain.length
      || expected.answerMustContain.some(term => typeof term !== 'string' || !term.trim())) fail(`${item.id} 缺少可判定的答案要点`)
    if (!Number.isFinite(expected.minimumScore) || expected.minimumScore < 85 || expected.minimumScore > 100) fail(`${item.id} 的最低分不能低于 85`)
    if (item.scenario === 'unanswerable') {
      if (expected.source?.mustBeEmpty !== true || expected.source?.required === true || expected.allowEmptyRawResults !== true) fail(`${item.id} 必须验证无依据拒答且没有伪造来源`)
    } else if (expected.source?.required !== true || expected.source?.documentId !== target.documentId
      || !Array.isArray(expected.rawMustKeepPhrases) || !expected.rawMustKeepPhrases.length) {
      fail(`${item.id} 必须核对正确原书来源和检索原文`)
    }
  }
  const missing = REQUIRED_SCENARIOS.filter(scenario => !found.has(scenario))
  if (missing.length) fail(`缺少场景：${missing.join(', ')}`)
  return { caseCount: suite.cases.length, scenarios: [...found] }
}

export function assessBenchmarkReport(suite, report, target) {
  validateBenchmarkSuite(suite, target)
  if (!Array.isArray(report?.results) || report.results.length !== suite.cases.length) return { status: 'FAIL', failures: ['报告缺少用例结果'] }
  const byId = new Map(report.results.map(item => [item.id, item]))
  const failures = []
  const matchesTarget = source => source?.documentId === target.documentId
    && source.documentVersionRef === target.expectedVersionRef
    && source.sourceSha256 === target.sourceSha256
  for (const item of suite.cases) {
    const result = byId.get(item.id)
    if (!result || result.status !== 'PASS') { failures.push(`${item.id}: 未通过`); continue }
    if (item.scenario !== 'unanswerable') {
      const sources = result.evidence?.sources
      const rawSources = result.evidence?.rawSources
      if (!Array.isArray(rawSources) || rawSources.length === 0 || rawSources.some(source => !matchesTarget(source))) {
        failures.push(`${item.id}: 原始检索的原书、版本或哈希不符/缺失`)
      }
      if (!Array.isArray(sources) || sources.length === 0 || sources.some(source => !matchesTarget(source))) {
        failures.push(`${item.id}: 来源混入其他教材、版本、哈希或缺失`)
      }
      const access = result.evidence?.sourceAccess
      if (!Array.isArray(access) || access.length === 0 || access.length !== sources?.length
        || access.some(source => source.passed !== true || !matchesTarget(source))) {
        failures.push(`${item.id}: 原 PDF 链接的目标版本/哈希未全部验证`)
      }
    } else if (result.evidence?.sources?.length) failures.push(`${item.id}: 拒答伪造来源`)
  }
  if (byId.size !== suite.cases.length) failures.push('报告包含未声明的用例')
  return { status: failures.length ? 'FAIL' : 'PASS', failures, caseCount: suite.cases.length, scenarioCount: REQUIRED_SCENARIOS.length }
}
