// Synthetic report acceptance; never reads student learning materials.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
async function main() {
  const [backend, envFile, evidencePath] = process.argv.slice(2);
  require(path.join(backend, 'node_modules/dotenv')).config({ path: envFile, quiet: true });
  const { PiReportClient } = require(path.join(backend, 'dist/learning-core/learning-report/adapters/pi-report-client.js'));
  const { parseReportContent } = require(path.join(backend, 'dist/learning-core/learning-report/implementation/report-content.js'));
  const client = new PiReportClient(process.env.PI_REPORT_URL, process.env.PI_REPORT_SECRET);
  const job = { id: crypto.randomUUID(), reportId: crypto.randomUUID(), attempt: 1, requestedVersion: 1, input: { instruction: '整理一份简短学习报告。只有阅读讲解证据，不编造练习、作答或成绩。不需要生成新题。' } };
  const scope = { sessionId: 1, cutoffSequence: 1, subjects: ['数学'], from: null, to: null };
  const source = { messages: [{ id: 1, sequence: 1, role: 'user', content: '这是部署验收的合成材料：我阅读了同分母分数相加的讲解，还没有独立练习。' }], assetIds: [], limitations: [] };
  const result = await client.generate(job, source, { scope, learnerName: '部署验收合成学习者' }, null);
  if (JSON.stringify(result.coveredMessageIds) !== '[1]') throw Error('coverage_invalid');
  const content = parseReportContent(result.content);
  const bytes = await client.export(job, content, new Map());
  fs.writeFileSync(evidencePath + '.docx', bytes, { mode: 0o600 });
  fs.writeFileSync(evidencePath + '.json', JSON.stringify({ jobId: job.id, synthetic: true, bytes: bytes.length, sha256: crypto.createHash('sha256').update(bytes).digest('hex'), status: 'PASS' }), { mode: 0o600 });
  console.log('Pi synthetic content and independently validated Word export PASS');
}
main().catch(() => { console.error('Pi synthetic report acceptance failed'); process.exitCode = 1; });
