import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runReportAgent } from './agent.mjs';

test('real Pi SDK exposes only the phase tool and stops after accepted content', async () => {
  let body;
  const fetch = async (_url, options) => {
    body = JSON.parse(options.body);
    const delta = { tool_calls: [{ index: 0, id: 'call1', type: 'function', function: { name: 'submit_report', arguments: JSON.stringify({ content: { title: '正文' } }) } }] };
    const event = (delta, finish_reason) => `data: ${JSON.stringify({ id: 'response1', object: 'chat.completion.chunk', created: 1, model: 'pi-report-deepseek', choices: [{ index: 0, delta, finish_reason }] })}\n\n`;
    return new Response(event(delta, null) + event({}, 'tool_calls') + 'data: [DONE]\n\n', { headers: { 'content-type': 'text/event-stream' } });
  };
  const result = await runReportAgent({ phase: 'content', input: { instruction: '整理' }, baseUrl: 'http://test.invalid/v1', taskSecret: 'local-test', contentInstructions: '调用submit_report', fetch,
    submitContent: async content => { assert.equal(content.title, '正文'); return content; } });
  assert.deepEqual(body.tools.map(tool => tool.function.name), ['submit_report']);
  assert.equal(result.toolCalls, 1); assert.equal(result.result.title, '正文');
});


test('hung tool cannot hold the phase past its deadline or publish a late result', async () => {
  let toolSignal;
  const fetch = async () => new Response('data: ' + JSON.stringify({ id: 'r', object: 'chat.completion.chunk', created: 1, model: 'pi-report-deepseek', choices: [{ index: 0, delta: { tool_calls: [{ index: 0, id: 'c', type: 'function', function: { name: 'submit_report', arguments: '{"content":{}}' } }] }, finish_reason: 'tool_calls' }] }) + '\n\ndata: [DONE]\n\n', { headers: { 'content-type': 'text/event-stream' } });
  await assert.rejects(runReportAgent({ phase: 'content', input: {}, baseUrl: 'http://test.invalid/v1', taskSecret: 'test', contentInstructions: 'test', fetch, timeoutMs: 100,
    submitContent: async (_content, signal) => { toolSignal = signal; return new Promise(() => {}); } }), /execution_timeout/);
  assert.equal(toolSignal.aborted, true);
});
