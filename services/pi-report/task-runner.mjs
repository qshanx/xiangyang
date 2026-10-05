import { readFile, writeFile, rename } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { runReportAgent } from './agent.mjs';
import { socketFetch } from './socket-fetch.mjs';
const require = createRequire(import.meta.url);
const { parseReportContent } = require('/app/backend/report-lib/implementation/report-content.js');
const { parseReportLayout } = require('/app/backend/report-lib/implementation/report-layout.js');
const { canonicalReportHash, reportBlockRefs } = require('/app/backend/report-lib/implementation/report-candidate.js');
const { renderReportDocx } = require('/app/backend/report-lib/adapters/report-docx-writer.js');
const { rules, shape } = require('/app/backend/report-lib/implementation/report-prompts.js');

try {
  const raw = await readFile('/input/request.json');
  if (raw.length > 8 * 1024 * 1024) throw new Error('input_too_large');
  const input = JSON.parse(raw), taskSecret = await readFile('/run/model/task-secret', 'utf8');
  const result = await runReportAgent({ phase: input.phase, input: input.phase === 'content' ? { instruction: input.instruction, context: input.context, materials: input.source, previous: input.previous ?? null } : { content: input.content, allowedPageBreakRefs: reportBlockRefs(input.content), layoutOptions: 'bodyFontPt 10..24; marginTwips 720..1800; tableWidthTwips 4000..9360且不超过页面可用宽度; imageMaxWidthPx 100..520; pageBreakBefore sectionId/itemId/blockIndex数组，不重复、不改顺序' },
    baseUrl: 'http://model-proxy/v1', taskSecret, fetch: socketFetch('/run/model/model.sock'), contentInstructions: `${rules}\n${shape}\n调用submit_report，在content参数中提交 {coveredMessageIds:全部材料消息ID,content:完整报告}。`,
    submitContent: async envelope => {
      if (!envelope || Object.keys(envelope).sort().join(',') !== 'content,coveredMessageIds' || !Array.isArray(envelope.coveredMessageIds)) throw new Error('report_coverage_invalid');
      const expected = new Set(input.source.messages.map(message => message.id));
      if (envelope.coveredMessageIds.length !== expected.size || new Set(envelope.coveredMessageIds).size !== expected.size || envelope.coveredMessageIds.some(id => !expected.has(id))) throw new Error('report_coverage_invalid');
      return { coveredMessageIds: envelope.coveredMessageIds, content: parseReportContent(envelope.content) };
    },
    renderLayout: async rawLayout => {
      const content = parseReportContent(input.content);
      if (canonicalReportHash(content) !== input.canonicalContentHash) throw new Error('content_hash_mismatch');
      const layout = parseReportLayout(rawLayout, content);
      const assets = new Map(input.assets.map(asset => {
        const bytes = Buffer.from(asset.base64, 'base64');
        if (createHash('sha256').update(bytes).digest('hex') !== asset.exportHash) throw new Error('asset_hash_mismatch');
        return [asset.assetId, bytes];
      }));
      const bytes = await renderReportDocx(content, assets, layout);
      if (bytes.length > 20 * 1024 * 1024) throw new Error('artifact_too_large');
      await writeFile('/output/report.docx', bytes, { flag: 'wx', mode: 0o600 });
      return { layout, canonicalContentHash: input.canonicalContentHash, docxHash: createHash('sha256').update(bytes).digest('hex') };
    },
  });
  await writeFile('/output/result.tmp', JSON.stringify(result), { flag: 'wx', mode: 0o600 });
  await rename('/output/result.tmp', '/output/result.json');
} catch (error) {
  const code = /^(report_|layout_|content_|asset_|unsupported_|execution_)[a-z_]+$/.test(error.message) ? error.message : 'report_execution_failed';
  await writeFile('/output/error.json', JSON.stringify({ code }), { flag: 'wx', mode: 0o600 }).catch(() => {});
  // No provider response, credential or private source in process logs.
  process.stderr.write('report_execution_failed\n'); process.exitCode = 1;
}
