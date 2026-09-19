import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluate } from '../scripts/check-page-evidence.mjs';

test('缺失独立金标不能通过', () => {
  assert.equal(evaluate({ sourceHash: 'book', units: [] }, { sourceHash: 'book', units: [] }).status, 'REVIEW_REQUIRED');
});

test('跨页分块允许完整拼接，但不能漏页、串册或更改公式', () => {
  const gold = { sourceHash: 'a'.repeat(64), evidence: 'original PDF visually reviewed', units: [
    { id: 'climate', text: '空气稀薄，日照充足。', pages: [100, 101] },
    { id: 'formula', text: '8×7=56', pages: [102] }
  ] };
  const candidate = { sourceHash: gold.sourceHash, units: [
    { id: 'climate', parts: [{ page: 100, text: '空气稀薄，日' }, { page: 101, text: '照充足。' }] },
    { id: 'formula', parts: [{ page: 102, text: '8×7=56' }] }
  ] };
  assert.equal(evaluate(gold, candidate).status, 'SAMPLE_PASS');
  for (const mutate of [
    c => c.units.pop(),
    c => c.units[0].parts.pop(),
    c => c.units[0].parts.reverse(),
    c => { c.sourceHash = 'b'.repeat(64); },
    c => { c.units[1].parts[0].text = '8×7=36'; },
    c => { c.units[1].parts[0].text = '8+7=56'; },
    c => { c.units[0].parts[1].page = 110; },
    c => c.units.push(c.units[0])
  ]) {
    const changed = structuredClone(candidate); mutate(changed);
    assert.equal(evaluate(gold, changed).status, 'FAIL');
  }
});
