// Sample-scoped evidence checks, NOT official OmniDocBench metrics.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
const normalize = value => value.replace(/\s+/gu, '');
export function evaluate(gold, candidate) {
  const invalidGold = !gold.evidence || !/^[a-f0-9]{64}$/.test(gold.sourceHash ?? '') ||
    !Array.isArray(gold.units) || !gold.units.length || gold.units.some(u =>
      !u.id || typeof u.text !== 'string' || !normalize(u.text) || !u.pages?.length ||
      u.pages.some(p => !Number.isInteger(p) || p < 1)) ||
    new Set(gold.units?.map(u => u.id)).size !== gold.units?.length;
  if (invalidGold) return { status: 'REVIEW_REQUIRED', wholeBook: 'NOT_EVALUATED' };
  const failures = [];
  if (candidate.sourceHash !== gold.sourceHash) failures.push('SOURCE_MISMATCH');
  const units = Array.isArray(candidate.units) ? candidate.units : [];
  if (new Set(units.map(u => u.id)).size !== units.length) failures.push('DUPLICATE_UNIT');
  for (const expected of gold.units) {
    const actual = units.find(u => u.id === expected.id);
    if (!actual?.parts?.length) { failures.push(`${expected.id}:MISSING`); continue; }
    if (actual.parts.some(p => typeof p.text !== 'string')) {
      failures.push(`${expected.id}:INVALID_TEXT`); continue;
    }
    if (normalize(actual.parts.map(p => p.text).join('')) !== normalize(expected.text))
      failures.push(`${expected.id}:CONTENT_MISMATCH`);
    const pages = [...new Set(actual.parts.map(p => p.page))];
    if (JSON.stringify(pages) !== JSON.stringify(expected.pages) ||
        actual.parts.some((p, i, a) => i && p.page < a[i - 1].page))
      failures.push(`${expected.id}:PAGE_ORDER_MISMATCH`);
  }
  return { status: failures.length ? 'FAIL' : 'SAMPLE_PASS', checkedUnits: gold.units.length,
    failures, wholeBook: 'NOT_EVALUATED', officialOmniDocBench: 'NOT_RUN' };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [gold, candidate, output] = process.argv.slice(2);
    if (!gold || !candidate || !output) throw new Error('Usage: check-page-evidence.mjs gold.json candidate.json output.json');
    const result = evaluate(JSON.parse(fs.readFileSync(gold)), JSON.parse(fs.readFileSync(candidate)));
    fs.writeFileSync(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
    console.log(JSON.stringify(result));
    process.exitCode = result.status === 'SAMPLE_PASS' ? 0 : 1;
  } catch (error) { console.error(error.message); process.exitCode = 2; }
}
