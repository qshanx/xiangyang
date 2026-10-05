const CHAPTER_PATTERN = /第[一二三四五六七八九十百零\d]+章/g
const AI_SYSTEM_FAILURE_PATTERN = /(?:教材检索或\s*AI\s*老师暂时不可用|语义索引尚未就绪|当前没有可用的\s*AI\s*老师|请稍后再试)/i

function compact(value) {
  return String(value || '')
    .replace(/\s+/g, '')
    .replace(/[“”「」『』"']/g, '')
    .replace(/[,.，。．]/g, '')
    .toLocaleLowerCase('zh-CN')
    .trim()
}

// Only preserve identity observed in responses; a numeric version row ID is not
// the generation in document-version:<documentId>:<generation>.
function observedSourceIdentity(source) {
  const sourceSha256 = source?.sourceSha256 ?? source?.fileHash
  return {
    documentId: Number(source?.documentId) || null,
    documentVersionRef: source?.documentVersionRef || null,
    sourceSha256: typeof sourceSha256 === 'string' && /^[a-f0-9]{64}$/.test(sourceSha256)
      && (!source?.fileHash || source.fileHash === sourceSha256) ? sourceSha256 : null,
  }
}

function rawChunks(rawResponse) {
  const groups = Array.isArray(rawResponse?.results) ? rawResponse.results : []
  return groups
    .flatMap(group => Array.isArray(group?.chunks) ? group.chunks : [])
    .map(chunk => ({
      chunkIndex: Number(chunk?.chunkIndex),
      content: String(chunk?.content || ''),
    }))
    .sort((left, right) => left.chunkIndex - right.chunkIndex)
}

function addFailure(failures, code, message, hard = true) {
  failures.push({ code, message, hard })
}

function phraseSplitAcrossChunks(phrase, chunks) {
  const target = compact(phrase)
  const normalized = chunks.map(chunk => compact(chunk.content))
  for (let split = 1; split < target.length; split += 1) {
    const prefix = target.slice(0, split)
    const suffix = target.slice(split)
    for (let left = 0; left < normalized.length - 1; left += 1) {
      if (!normalized[left].includes(prefix)) continue
      for (let right = left + 1; right < normalized.length; right += 1) {
        if (normalized[right].includes(suffix)) return true
      }
    }
  }
  return false
}

function chapterRange(rawResponse) {
  const from = Number(rawResponse?.chapterRange?.fromChunk)
  const to = Number(rawResponse?.chapterRange?.toChunk)
  if (Number.isInteger(from) && Number.isInteger(to)) return { from, to }
  const message = String(rawResponse?.message || '')
  const match = message.match(/从片段\s*(-?\d+)\s*到片段\s*(-?\d+)/)
  return match ? { from: Number(match[1]), to: Number(match[2]) } : null
}

function matchingSources(sources, expectedSource) {
  return sources.filter(source => {
    if (expectedSource.documentId && Number(source?.documentId) !== Number(expectedSource.documentId)) return false
    if (expectedSource.sectionCode && source?.sectionCode !== expectedSource.sectionCode) return false
    return true
  })
}

function evaluateQualityCase(testCase, observation) {
  const expected = testCase?.expected || {}
  const failures = []
  const checks = {}
  const chunks = rawChunks(observation?.rawResponse)
  const answer = String(observation?.answer || '')
  const sources = Array.isArray(observation?.sources) ? observation.sources : []
  const sourceAccess = Array.isArray(observation?.sourceAccess) ? observation.sourceAccess : []

  let apiScore = 0
  if (observation?.rawResponse && answer.trim()) apiScore = 10
  else addFailure(failures, 'API_RESPONSE_INCOMPLETE', '查询或 AI 回答未返回完整结果')
  if (AI_SYSTEM_FAILURE_PATTERN.test(answer)) {
    addFailure(failures, 'AI_SYSTEM_FAILURE', 'AI 回答为模型或检索系统失败文案')
  }

  let retrievalScore = 0
  if (chunks.length > 0 || expected.allowEmptyRawResults === true) retrievalScore += 5
  else addFailure(failures, 'RAW_RESULTS_EMPTY', '原始检索没有返回教材块')

  const range = chapterRange(observation?.rawResponse)
  const rangePassed = !range || range.from <= range.to
  checks.chapterRange = { passed: rangePassed, range }
  if (rangePassed) retrievalScore += 5
  else addFailure(failures, 'CHAPTER_RANGE_REVERSED', `章节 chunk 范围反向：${range.from} > ${range.to}`)

  const phraseChecks = []
  const requiredPhrases = Array.isArray(expected.rawMustKeepPhrases) ? expected.rawMustKeepPhrases : []
  for (const phrase of requiredPhrases) {
    const target = compact(phrase)
    const kept = chunks.some(chunk => compact(chunk.content).includes(target))
    const split = !kept && phraseSplitAcrossChunks(phrase, chunks)
    phraseChecks.push({ phrase, kept, split })
    if (!kept) {
      addFailure(
        failures,
        split ? 'RAW_PHRASE_SPLIT' : 'RAW_PHRASE_MISSING',
        split ? `教材原文短语被拆到不同 chunk：${phrase}` : `教材原文短语未入库：${phrase}`,
      )
    }
  }
  checks.rawPhrases = phraseChecks
  if (phraseChecks.every(check => check.kept)) retrievalScore += 15

  const allowedChapters = new Set(Array.isArray(expected.allowedChapterLabels) ? expected.allowedChapterLabels : [])
  const foundChapters = [...new Set(chunks.flatMap(chunk => chunk.content.match(CHAPTER_PATTERN) || []))]
  const unexpectedChapters = allowedChapters.size > 0
    ? foundChapters.filter(label => !allowedChapters.has(label))
    : []
  checks.chapterContamination = { passed: unexpectedChapters.length === 0, foundChapters, unexpectedChapters }
  if (unexpectedChapters.length === 0) retrievalScore += 5
  else addFailure(failures, 'CROSS_CHAPTER_CONTAMINATION', `检索结果混入其他章节：${unexpectedChapters.join('、')}`)

  const answerTerms = Array.isArray(expected.answerMustContain) ? expected.answerMustContain : []
  const answerTermChecks = answerTerms.map(term => ({ term, passed: compact(answer).includes(compact(term)) }))
  const answerAnyOfGroups = Array.isArray(expected.answerMustContainAny)
    ? expected.answerMustContainAny.filter(group => Array.isArray(group) && group.length > 0)
    : []
  const answerAnyOfChecks = answerAnyOfGroups.map(terms => ({
    terms,
    passed: terms.some(term => compact(answer).includes(compact(term))),
  }))
  const answerChecks = [...answerTermChecks, ...answerAnyOfChecks]
  const answerRatio = answerChecks.length === 0
    ? (answer.trim() ? 1 : 0)
    : answerChecks.filter(check => check.passed).length / answerChecks.length
  const answerScore = Math.round(answerRatio * 30)
  checks.answerFacts = { passed: answerRatio === 1, terms: answerTermChecks, anyOf: answerAnyOfChecks }
  for (const check of answerTermChecks.filter(item => !item.passed)) {
    // Benchmark 中列出的教材事实是验收基线，而不是可选加分项；漏一项即不能放行。
    addFailure(failures, 'ANSWER_EXPECTED_FACT_MISSING', `AI 回答缺少教材要点：${check.term}`)
  }
  for (const check of answerAnyOfChecks.filter(item => !item.passed)) {
    addFailure(failures, 'ANSWER_EXPECTED_FACT_MISSING', `AI 回答缺少教材等价要点之一：${check.terms.join(' / ')}`)
  }

  let traceabilityScore = 0
  const expectedSource = expected.source || {}
  const matchedSources = matchingSources(sources, expectedSource)
  const sourceRequired = expectedSource.required === true
  const sourceMustBeEmpty = expectedSource.mustBeEmpty === true
  const sourcePassed = sourceMustBeEmpty ? sources.length === 0 : (!sourceRequired || matchedSources.length > 0)
  checks.source = {
    passed: sourcePassed,
    required: sourceRequired,
    mustBeEmpty: sourceMustBeEmpty,
    matchedCount: matchedSources.length,
  }
  if (sourcePassed) traceabilityScore += 20
  else if (sourceMustBeEmpty) addFailure(failures, 'SOURCE_SHOULD_BE_EMPTY', '拒答不存在章节时不应伪造教材来源')
  else addFailure(failures, 'SOURCE_MISMATCH', '回答没有引用正确教材和章节')

  const sourceAccessPassed = !sourceRequired
    || (sourceAccess.length > 0 && sourceAccess.every(item => item?.passed === true))
  checks.sourceAccess = { passed: sourceAccessPassed, checkedCount: sourceAccess.length }
  if (sourceAccessPassed) traceabilityScore += 10
  else addFailure(failures, 'SOURCE_LINK_UNAVAILABLE', '教材原文链接无法访问')

  const minimumScore = Number(expected.minimumScore) || 85
  const hardFailure = failures.some(failure => failure.hard)
  const rawScore = apiScore + retrievalScore + answerScore + traceabilityScore
  const score = hardFailure ? Math.min(rawScore, minimumScore - 1) : rawScore
  return {
    id: testCase.id,
    status: !hardFailure && score >= minimumScore ? 'PASS' : 'FAIL',
    score,
    minimumScore,
    components: {
      api: apiScore,
      retrievalIntegrity: retrievalScore,
      answerAccuracy: answerScore,
      traceability: traceabilityScore,
    },
    checks,
    failures,
    evidence: {
      rawMessage: String(observation?.rawResponse?.message || ''),
      rawSources: (Array.isArray(observation?.rawResponse?.results) ? observation.rawResponse.results : [])
        .flatMap(group => (Array.isArray(group?.chunks) ? group.chunks : [])
          .map(chunk => observedSourceIdentity({ ...group, ...chunk }))),
      chunks: chunks.map(chunk => ({
        chunkIndex: chunk.chunkIndex,
        start: chunk.content.replace(/\s+/g, ' ').slice(0, 160),
        end: chunk.content.replace(/\s+/g, ' ').slice(-160),
      })),
      answer,
      sources: sources.map(source => ({
        ...observedSourceIdentity(source),
        citationLabel: source?.citationLabel || null,
        documentVersionId: Number(source?.documentVersionId) || null,
        documentName: source?.documentName || null,
        sectionCode: source?.sectionCode || null,
        pageStart: Number(source?.pageStart) || null,
        pageEnd: Number(source?.pageEnd) || null,
      })),
      sourceAccess,
    },
  }
}

async function runQualitySuite({ suite, client }) {
  if (!suite || !Array.isArray(suite.cases)) throw new Error('验收套件缺少 cases')
  if (!client) throw new Error('验收套件缺少 API client')
  const results = []
  for (const testCase of suite.cases) {
    try {
      const session = await client.createSession(testCase)
      await client.selectKnowledgeBase(session.id, testCase.knowledgeBaseId)
      const rawResponse = await client.queryKnowledgeBase(session.id, testCase.rawQuery || testCase.prompt)
      const answerResponse = await client.sendQuestion(session.id, testCase.prompt)
      const assistant = answerResponse?.assistantMessage || {}
      const sources = Array.isArray(assistant.sources) ? assistant.sources : []
      const expectedSource = testCase.expected?.source || {}
      const matched = matchingSources(sources, expectedSource)
      const sourceAccess = []
      if (expectedSource.required) {
        for (const source of matched) sourceAccess.push(await client.validateSourceAccess(source))
      }
      results.push(evaluateQualityCase(testCase, {
        rawResponse,
        answer: assistant.content,
        sources,
        sourceAccess,
      }))
    } catch (error) {
      results.push({
        id: testCase.id,
        status: 'FAIL',
        score: 0,
        minimumScore: Number(testCase.expected?.minimumScore) || 85,
        components: { api: 0, retrievalIntegrity: 0, answerAccuracy: 0, traceability: 0 },
        checks: {},
        failures: [{ code: 'EXECUTION_ERROR', message: String(error?.message || error), hard: true }],
      })
    }
  }
  const passed = results.filter(result => result.status === 'PASS').length
  const averageScore = results.length > 0
    ? Math.round(results.reduce((sum, result) => sum + result.score, 0) / results.length)
    : 0
  return {
    schemaVersion: 1,
    suite: suite.name || '教材 RAG 验收',
    generatedAt: new Date().toISOString(),
    status: passed === results.length ? 'PASS' : 'FAIL',
    summary: {
      total: results.length,
      passed,
      failed: results.length - passed,
      averageScore,
    },
    results,
  }
}

module.exports = {
  evaluateQualityCase,
  runQualitySuite,
}
