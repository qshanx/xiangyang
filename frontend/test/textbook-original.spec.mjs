import { test } from 'node:test'
import assert from 'node:assert/strict'
import { renderTextbookOriginal } from '../src/utils/textbookOriginal.ts'

test('original textbook blanks and symbols remain literal while math is rendered safely', () => {
  const html = renderTextbookOriginal('a=______，b=______，c=______；\n△ABC ≅ △DEF，∠A=40°；$x_1=\\frac{1}{2}$')
  assert.equal((html.match(/______/g) || []).length, 3)
  assert.match(html, /△ABC ≅ △DEF，∠A=40°/)
  assert.match(html, /<br>/)
  assert.match(html, /katex/)
  assert.doesNotMatch(html, /<strong>|<em>/)
  assert.doesNotMatch(renderTextbookOriginal('<img src=x onerror=alert(1)>'), /<img/)
})
