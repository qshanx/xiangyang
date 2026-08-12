#!/usr/bin/env node

const fs = require('node:fs');
const path = require('node:path');

const evidenceDir = path.resolve(
  __dirname,
  '../reports/evidence/all-book-ui-traceability',
);
const plan = JSON.parse(fs.readFileSync(path.join(evidenceDir, 'plan.json'), 'utf8'));
const resultFiles = [
  'results-00-20.json',
  'results-21-41.json',
  'results-42-62.json',
  'results-63-83.json',
];

const toNumber = (value) => Number(value);
const normalizeText = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();
const failures = [];

const fail = (scope, message) => failures.push({ scope, message });

const getBooks = (result) => result.books || result.results || [];
const getSessionId = (book) =>
  book.sessionId ?? book.conversationId ?? book.session?.sessionId ?? null;
const getModel = (book) => normalizeText(book.model || book.session?.model);
const getAnswerText = (testCase) =>
  normalizeText(
    typeof testCase.answer === 'string'
      ? testCase.answer
      : testCase.answer?.text || testCase.rawAnswer,
  );
const getSource = (testCase, assertion) => {
  if (testCase.source) return testCase.source;
  if (testCase.observed?.clickedSource) return testCase.observed.clickedSource;
  if (Array.isArray(testCase.sourceCards)) {
    return (
      testCase.sourceCards.find(
        (source) =>
          toNumber(source.documentId) === toNumber(assertion.sourceDocumentId) &&
          source.fileHash === assertion.sourceFileHash &&
          source.sectionCode === assertion.sourceSectionCode &&
          toNumber(source.pageStart) === toNumber(assertion.sourcePageStart),
      ) || null
    );
  }
  return null;
};
const getIframeUrl = (testCase) =>
  testCase.pdfIframeUrl ||
  testCase.observed?.pdfIframeSrc ||
  testCase.sourcePanel?.iframeUrl ||
  '';
const isAnswerComplete = (testCase, answer, target) => {
  const explicitChecks = [
    testCase.answerHasSection,
    testCase.checks?.answerContainsSectionTitle,
    testCase.answer?.sectionTitleHit,
    testCase.answer?.sectionCodeHit,
  ].filter((value) => value !== undefined);
  const sectionHit =
    explicitChecks.length > 0
      ? explicitChecks.every(Boolean)
      : answer.includes(target.sectionTitle) && answer.includes(target.sectionCode);
  const chapterHit =
    testCase.answerHasChapter ??
    testCase.checks?.answerContainsChapterOrSectionCode ??
    testCase.answer?.chapterHit ??
    answer.includes(target.chapterLabel || target.chapterTitle);
  const pageHit =
    testCase.answerHasPage ??
    testCase.checks?.answerContainsPhysicalPageStart ??
    testCase.answer?.physicalPageHit ??
    answer.includes(String(target.pageStart));
  return Boolean(sectionHit && chapterHit && pageHit);
};
const isExactSource = (testCase) =>
  testCase.exactSourceCount === 1 ||
  testCase.checks?.sourceCardExactMatch === true ||
  testCase.exactSourceCardHit === true;
const isSourcePanelVisible = (testCase) =>
  testCase.sourcePanelVisible === true ||
  testCase.checks?.sourcePanelOpened === true ||
  testCase.sourcePanel?.visible === true;
const isPdfPageMatched = (testCase) =>
  testCase.pdfPageMatch === true ||
  testCase.checks?.pdfIframePageMatched === true ||
  testCase.sourcePanel?.iframePageHit === true;

const loaded = resultFiles.map((file) => {
  const raw = fs.readFileSync(path.join(evidenceDir, file), 'utf8');
  if (/ticket=(?!REDACTED(?:#|&|\"))[^#\"\s]+/.test(raw) || /eyJ[a-zA-Z0-9_-]{20,}\./.test(raw)) {
    fail(file, '证据文件包含未脱敏 ticket/JWT');
  }
  return { file, result: JSON.parse(raw) };
});

const books = loaded.flatMap(({ file, result }) =>
  getBooks(result).map((book) => ({ ...book, evidenceFile: file })),
);
const planByDocumentId = new Map(plan.books.map((book) => [book.documentId, book]));
const resultByDocumentId = new Map();
const sessions = new Map();
let caseCount = 0;
let syntheticSourceCount = 0;
let bodySourceCount = 0;

for (const book of books) {
  const scope = `${book.evidenceFile}:doc${book.documentId}`;
  if (resultByDocumentId.has(book.documentId)) fail(scope, 'documentId 重复');
  resultByDocumentId.set(book.documentId, book);
  const plannedBook = planByDocumentId.get(book.documentId);
  if (!plannedBook) {
    fail(scope, '不在执行计划中');
    continue;
  }
  if (book.status !== 'BOOK_UI_SMOKE_PASS') fail(scope, `整本状态不是 PASS: ${book.status}`);
  if (!/Kimi/i.test(getModel(book))) fail(scope, `未使用 Kimi: ${getModel(book)}`);
  const sessionId = getSessionId(book);
  if (sessionId === null || sessionId === '') fail(scope, '缺少真实会话 ID');
  else if (sessions.has(String(sessionId))) fail(scope, `会话 ID 与 ${sessions.get(String(sessionId))} 重复`);
  else sessions.set(String(sessionId), scope);
  if (book.fileName !== plannedBook.fileName) fail(scope, '文件名与计划不一致');
  if (toNumber(book.knowledgeBaseId) !== plannedBook.knowledgeBaseId) fail(scope, '知识库 ID 与计划不一致');
  if (!Array.isArray(book.cases) || book.cases.length !== 3) {
    fail(scope, `题数不是 3: ${book.cases?.length}`);
    continue;
  }

  const plannedCases = new Map(plannedBook.cases.map((testCase) => [testCase.caseId, testCase]));
  for (const testCase of book.cases) {
    caseCount += 1;
    const caseScope = `${scope}:${testCase.caseId}`;
    const plannedCase = plannedCases.get(testCase.caseId);
    if (!plannedCase) {
      fail(caseScope, '不在执行计划中');
      continue;
    }
    if (!['PASS', 'CASE_PASS'].includes(testCase.status)) fail(caseScope, `状态不是 PASS: ${testCase.status}`);
    if (normalizeText(testCase.question) !== normalizeText(plannedCase.question)) fail(caseScope, '问题被修改');

    const target = testCase.target || plannedCase.target;
    for (const field of ['chapterLabel', 'chapterTitle', 'sectionNo', 'sectionTitle', 'sectionCode']) {
      if (normalizeText(target[field]) !== normalizeText(plannedCase.target[field])) fail(caseScope, `目标 ${field} 不一致`);
    }
    if (toNumber(target.pageStart) !== plannedCase.target.pageStart) fail(caseScope, '目标 PDF 起始页不一致');

    const assertion = plannedCase.assertions;
    const answer = getAnswerText(testCase);
    if (!answer) fail(caseScope, '缺少页面回答文本');
    if (!isAnswerComplete(testCase, answer, plannedCase.target)) fail(caseScope, '回答未同时命中章、节和物理页');
    if (!isExactSource(testCase)) fail(caseScope, '没有且仅有一个精确来源卡');
    const source = getSource(testCase, assertion);
    if (!source) {
      fail(caseScope, '缺少可重算的精确来源字段');
    } else {
      if (toNumber(source.documentId) !== assertion.sourceDocumentId) fail(caseScope, '来源 documentId 错误');
      if (source.fileHash !== assertion.sourceFileHash) fail(caseScope, '来源文件哈希错误');
      if (source.sectionCode !== assertion.sourceSectionCode) fail(caseScope, '来源 sectionCode 错误');
      if (toNumber(source.pageStart) !== assertion.sourcePageStart) fail(caseScope, '来源 PDF 起始页错误');
      if (toNumber(source.chunkId) < 0) syntheticSourceCount += 1;
      else bodySourceCount += 1;
    }
    if (!isSourcePanelVisible(testCase)) fail(caseScope, '来源侧栏未打开');
    if (!isPdfPageMatched(testCase)) fail(caseScope, 'PDF iframe 页码不匹配');
    const iframeUrl = getIframeUrl(testCase);
    if (!iframeUrl.includes(`/source-files/${assertion.sourceDocumentId}`)) fail(caseScope, 'PDF iframe 文档错误');
    if (!iframeUrl.includes(`#page=${assertion.sourcePageStart}`)) fail(caseScope, 'PDF iframe 物理页错误');
  }
}

for (const plannedBook of plan.books) {
  if (!resultByDocumentId.has(plannedBook.documentId)) fail(`plan:doc${plannedBook.documentId}`, '计划教材没有结果');
}

if (books.length !== 84) fail('suite', `教材总数不是 84: ${books.length}`);
if (caseCount !== 252) fail('suite', `问题总数不是 252: ${caseCount}`);
if (resultByDocumentId.size !== 84) fail('suite', `唯一教材数不是 84: ${resultByDocumentId.size}`);
if (sessions.size !== 84) fail('suite', `唯一会话数不是 84: ${sessions.size}`);

const report = {
  schemaVersion: 1,
  verifiedAt: new Date().toISOString(),
  planGeneratedAt: plan.generatedAt,
  resultFiles,
  summary: {
    plannedBooks: plan.books.length,
    verifiedBooks: books.length,
    uniqueBooks: resultByDocumentId.size,
    verifiedCases: caseCount,
    uniqueSessions: sessions.size,
    syntheticOutlineSources: syntheticSourceCount,
    bodyChunkSources: bodySourceCount,
    failures: failures.length,
    status: failures.length === 0 ? 'PASS' : 'FAIL',
  },
  failures,
};

const outputIndex = process.argv.indexOf('--output');
if (outputIndex >= 0) {
  const outputPath = path.resolve(process.cwd(), process.argv[outputIndex + 1]);
  fs.writeFileSync(outputPath, `${JSON.stringify(report, null, 2)}\n`);
}
process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
process.exitCode = failures.length === 0 ? 0 : 1;
