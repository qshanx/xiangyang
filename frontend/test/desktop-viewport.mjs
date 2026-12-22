// Preload only in Node test workers. Check both implicit launch defaults and
// later resizes before Chrome applies them, then record the accepted viewport.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { basename } from 'node:path'
import { desktopWidth } from './desktop-cases.mjs'

if (process.env.NODE_TEST_CONTEXT && (process.argv[1].includes('.browser.')
  || readFileSync(process.argv[1], 'utf8').includes('puppeteer-core'))) {
  // The backend uses --require so its CommonJS TypeScript loader owns the entry.
  const { CdpPage } = createRequire(import.meta.url)('puppeteer-core')
  const original = CdpPage.prototype.setViewport
  const seen = new Set()
  const desktop = view => desktopWidth(view?.width) && !view.isMobile && !view.hasTouch
  CdpPage.prototype.setViewport = async function (view) {
    if (!desktop(view)) {
      console.error('XY_VIEWPORT ' + JSON.stringify({ target: 'desktop', actual: 'blocked' }))
      throw Error('非电脑端视口，已阻止执行')
    }
    const result = await original.call(this, view)
    const actual = this.viewport()
    if (!desktop(actual)) throw Error('实际视口与电脑端范围不符')
    if (!seen.has(actual.width)) {
      seen.add(actual.width)
      console.log('XY_VIEWPORT ' + JSON.stringify({
        file: basename(process.argv[1]), target: 'desktop', actual: 'desktop',
        width: actual.width, isMobile: Boolean(actual.isMobile), hasTouch: Boolean(actual.hasTouch),
      }))
    }
    return result
  }
}
