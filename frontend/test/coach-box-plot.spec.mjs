import test from 'node:test'
import assert from 'node:assert/strict'
import { decodeCoachBoxPlot } from '../../backend/src/learning-core/public/v1/coach-agent-ui.ts'
import { renderRichMarkdown } from '../src/utils/richMarkdown.ts'

const render = plot => renderRichMarkdown(`\`\`\`math-diagram\n${JSON.stringify(plot)}\n\`\`\``)

test('box plot renders two groups with the same data in an accessible table', () => {
  const plot = { kind: 'box-plot', groups: [
    { label: '甲', values: [50, 65, 75, 85, 100] },
    { label: '乙', values: [55, 70, 80, 90, 100] },
  ] }
  assert.deepEqual(decodeCoachBoxPlot(plot), plot)
  const html = render(plot)
  assert.match(html, /<svg[^>]*role="img"/)
  assert.match(html, /<th scope="row">甲<\/th><td>50<\/td><td>65<\/td><td>75<\/td><td>85<\/td><td>100<\/td>/)
  assert.match(html, /<th scope="row">乙<\/th><td>55<\/td><td>70<\/td><td>80<\/td><td>90<\/td><td>100<\/td>/)
})

test('rejects invalid summaries and escapes labels, including equal values', () => {
  const invalid = { kind: 'box-plot', groups: [{ label: '甲', values: [1, 3, 2, 4, 5] }] }
  assert.equal(decodeCoachBoxPlot(invalid), null)
  assert.match(render(invalid), /图示数据暂时无法显示/)
  assert.equal(decodeCoachBoxPlot({ kind: 'box-plot', groups: [{ label: '甲', values: [1, 2, '3', 4, 5] }] }), null)
  for (const values of [[1, 2, 3, 4], [1, 2, 3, 4, Infinity], [1, 2, 3, 4, 1000001]]) {
    assert.equal(decodeCoachBoxPlot({ kind: 'box-plot', groups: [{ label: '甲', values }] }), null)
  }
  const fractional = { kind: 'box-plot', groups: [{ label: '甲', values: [-2.5, -1, 0, 1.5, 3] }] }
  assert.ok(decodeCoachBoxPlot(fractional))
  const fractionalHtml = render(fractional)
  assert.match(fractionalHtml, /<th scope="row">甲<\/th><td>-2\.5<\/td><td>-1<\/td><td>0<\/td><td>1\.5<\/td><td>3<\/td>/)
  assert.match(fractionalHtml, /class="box-whisker" x1="100"[^>]*x2="510"/)
  const fractionalMedian = Number(fractionalHtml.match(/class="box-median" x1="([\d.]+)"/)[1])
  assert.ok(Math.abs(fractionalMedian - (100 + 410 * 2.5 / 5.5)) < 1e-6)
  const html = render({ kind: 'box-plot', groups: [{ label: '<script>', values: [5, 5, 5, 5, 5] }] })
  assert.ok(!html.includes('<script>'))
  assert.match(html, /&lt;script&gt;/)
  assert.match(html, /5\.5/)
  assert.match(html, /class="box-median" x1="305"[^>]*y1="30"[^>]*y2="70"/)
  assert.match(html, /<td>5<\/td><td>5<\/td><td>5<\/td><td>5<\/td><td>5<\/td>/)
})
