import test from 'node:test'
import assert from 'node:assert/strict'
import { renderGeometryDiagram } from '../src/utils/geometryDiagram.ts'
import { renderRichMarkdown, renderStreamingMarkdown } from '../src/utils/richMarkdown.ts'
import { evaluate } from '../../backend/src/learning-core/coach-agent/diagram/geometry-dsl/index.ts'

const triangle = 'A = point(0,3)\nB = point(0,0)\nC = point(4,0)\nAB = line(A,B)\nBC = line(B,C)\nCA = line(C,A)\nM = along(B,C,0.5)\nAM = line(A,M,dashed=true)\nmark(right,A,B,C)'
const originalParallelogram = 'A=point(5,4)\nB=point(0,0)\nD=point(3,0)\nC=point(6,0)\nE=along(A,D,0.5)\nF=point(2,4)\nAB=line(A,B)\nBC=line(B,C)\nBD=line(B,D)\nDC=line(D,C)\nAD=line(A,D)\nAE=line(A,E)\nED=line(E,D)\nAF=line(A,F)\nBF=line(B,F)\nCE=line(C,E)\nEF=line(E,F,dashed=true)\nmark(equal,BD,DC)\nmark(equal,AE,ED)\nmark(parallel,AF,BC)'
const fence = source => '```geometry\n' + source + '\n```'

test('midpoints, projections and intersections are computed from geometry', () => {
  const scene = evaluate(triangle + '\nH = project(B, CA)\nL = line(A,M,kind=infinite)\nF = intersect(L,BC,pick=0)')
  const points = scene.objects.filter(o => o.type === 'Point')
  assert.ok(points.some(p => p.x === 2 && p.y === 0))
  assert.ok(points.some(p => Math.abs(p.x - 1.44) < 1e-8 && Math.abs(p.y - 1.92) < 1e-8))
  assert.match(renderGeometryDiagram(triangle), /data:image\/svg\+xml/)
})

test('known lengths, auxiliary lines and equal midpoint marks render safely together', () => {
  const source = triangle + '\nBM=line(B,M)\nMC=line(M,C)\nmark(equal,BM,MC)\nL= text(-0.35,1.5,"3")\nK=text(2,-0.4,"4")'
  const html = renderGeometryDiagram(source)
  const svg = decodeURIComponent(html.match(/src="data:image\/svg\+xml,([^"]+)"/)[1])
  assert.match(svg, />3<\/text>/)
  assert.match(svg, />4<\/text>/)
  assert.match(svg, /data-kind="equal"/)
  assert.match(svg, /stroke-dasharray/)
  const escaped = renderGeometryDiagram('A=point(0,0)\nT=text(1,1,"<script>alert(1)</script>")')
  assert.match(escaped, /data:image/)
  assert.doesNotMatch(decodeURIComponent(escaped.match(/src="data:image\/svg\+xml,([^"]+)"/)[1]), /<script>/)
})

test('saved Agent triangle with point-anchored text renders visible labels on replay', () => {
  const source = 'A=point(0,3)\nB=point(0,0)\nC=point(4,0)\nAB=line(A,B)\nBC=line(B,C)\nCA=line(C,A)\ntext(A,"A")\ntext(B,"B")\ntext(C,"C")'
  const html = renderGeometryDiagram(source)
  const svg = decodeURIComponent(html.match(/src="data:image\/svg\+xml,([^"]+)"/)[1])
  for (const label of ['A', 'B', 'C']) assert.match(svg, new RegExp(`>${label}</text>`))
  assert.equal(html, renderGeometryDiagram(source))
  const collision = renderGeometryDiagram('coach_label_0=point(2,1)\nA=point(0,0)\ntext(A,"起点")\nT=text(coach_label_0,"终点")\nL=line(A,coach_label_0)')
  const labels = decodeURIComponent(collision.match(/src="data:image\/svg\+xml,([^"]+)"/)[1])
  assert.match(labels, />起点<\/text>/)
  assert.match(labels, />终点<\/text>/)
})

test('model labels placed beside vertices do not duplicate automatic point labels', () => {
  const source = 'A=point(0,4)\nB=point(6,0)\nC=point(0,0)\nAC=line(A,C)\nBC=line(B,C)\nAB=line(A,B)\nmark(right,A,C,B)\nT1=text(-0.9,4.2,"A")\nT2=text(6.3,-0.4,"B")\nT3=text(-0.9,-0.5,"C")\nT4=text(-1.5,2.2,"4")\nT5=text(3,-0.9,"6")'
  const html = renderGeometryDiagram(source)
  const svg = decodeURIComponent(html.match(/src="data:image\/svg\+xml,([^"]+)"/)[1])
  for (const label of ['A', 'B', 'C', '4', '6']) assert.equal((svg.match(new RegExp(`>${label}</text>`, 'g')) || []).length, 1)
})

test('point text compatibility preserves type, label and executable-input rejection', () => {
  for (const source of [
    'text(A,"未定义")',
    'A=point(0,0)\nB=point(1,0)\nL=line(A,B)\ntext(L,"不是点")',
    'A=point(0,0)\ntext(A,"' + '字'.repeat(41) + '")',
    'A=point(0,0)\ntext(A,"A");fetch("https://example.com")',
  ]) assert.match(renderGeometryDiagram(source), /未通过校验/)
  const html = renderGeometryDiagram('A=point(0,0)\ntext(A,"<script>alert(1)</script>")')
  assert.match(html, /data:image/)
  assert.doesNotMatch(decodeURIComponent(html.match(/src="data:image\/svg\+xml,([^"]+)"/)[1]), /<script>/)
})

test('the original midpoint and extension-line parallelogram scene renders as a diagram', () => {
  const scene = evaluate(originalParallelogram)
  assert.equal(scene.objects.filter(object => object.type === 'Point').length, 6)
  const html = renderGeometryDiagram(originalParallelogram)
  const svg = decodeURIComponent(html.match(/src="data:image\/svg\+xml,([^"]+)"/)[1])
  assert.match(svg, /data-kind="equal"/)
  assert.match(svg, /data-kind="parallel"/)
  assert.match(svg, /stroke-dasharray/)
})

test('model-generated midpoint marks repair only their omitted segment declarations', () => {
  const omittedSegments = originalParallelogram
    .replace('AE=line(A,E)\n', '')
    .replace('ED=line(E,D)\n', '')
  const html = renderGeometryDiagram(omittedSegments)
  const svg = decodeURIComponent(html.match(/src="data:image\/svg\+xml,([^"]+)"/)[1])
  assert.match(svg, /data-kind="equal"/)
})

test('mixed answer renders SVG image, formula and following explanation; replay is stable', () => {
  const source = '中点满足 $BM=MC$。\n\n' + fence(triangle) + '\n\n接下来观察辅助线。'
  const html = renderRichMarkdown(source)
  assert.match(html, /class="katex"/)
  assert.match(html, /geometry-diagram/)
  assert.match(html, /接下来观察辅助线/)
  assert.doesNotMatch(html, /language-geometry|A = point/)
  assert.equal(html, renderRichMarkdown(source))
  const svg = decodeURIComponent(html.match(/src="data:image\/svg\+xml,([^"]+)"/)[1])
  assert.match(svg, /data-kind="right"/)
  assert.match(svg, /stroke-dasharray/)
})

test('invalid marks are omitted while invalid point and line constructions fail closed', () => {
  for (const source of [triangle.replace('mark(right,A,B,C)', 'mark(right,B,A,C)'), triangle + '\nmark(parallel,AB,BC)', triangle + '\nmark(equal,AB,BC)']) {
    const html = renderGeometryDiagram(source)
    assert.match(html, /<img/)
    assert.doesNotMatch(decodeURIComponent(html.match(/src="data:image\/svg\+xml,([^"]+)"/)[1]), /data-type="Mark"/)
  }
  for (const source of ['A=point(0,0)\nL=line(A,A)']) {
    assert.doesNotMatch(renderGeometryDiagram(source), /<img/)
    assert.match(renderGeometryDiagram(source), /未通过校验/)
  }
})

test('unfinished streaming geometry never exposes its source, final failure is explicit', () => {
  assert.match(renderStreamingMarkdown('先看图。\n```geometry\nA=point(0,'), /正在绘制图示/)
  assert.doesNotMatch(renderStreamingMarkdown('```geometry\nA=point(0,'), /A=point/)
  assert.match(renderRichMarkdown('```geometry\nA=point(0,'), /图示未完成/)
  assert.match(renderStreamingMarkdown(fence(triangle)), /data:image\/svg\+xml/)
  const failed = renderRichMarkdown('图前讲解仍可读。\n\n' + fence('A=point(0,0)\nL=line(A,A)') + '\n\n图后讲解仍可读。')
  assert.match(failed, /图前讲解仍可读/)
  assert.match(failed, /未通过校验/)
  assert.match(failed, /图后讲解仍可读/)
  assert.doesNotMatch(failed, /<img/)
})

test('rejects executable input, unsafe colors, deep or oversized input', () => {
  for (const source of ['fetch("https://example.com")', 'A=point(0,0,color="url(https://example.com)")', 'A=point(' + '('.repeat(20) + '1' + ')'.repeat(20) + ',0)', 'x'.repeat(8001), 'A=point(1e300,0)']) {
    assert.doesNotMatch(renderGeometryDiagram(source), /<img/)
  }
  const html = renderGeometryDiagram('A=point(0,0,label="<script>alert(1)</script>")')
  assert.doesNotMatch(html, /<script/)
  assert.doesNotMatch(renderRichMarkdown('<svg onload="alert(1)"></svg>'), /<svg/)
})
