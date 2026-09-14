import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export async function captureCoreFailure(browser, label) {
  const directory = process.env.CORE_CI_ARTIFACTS
  if (!directory) return
  mkdirSync(directory, { recursive: true })
  for (const [index, page] of (await browser.pages()).entries()) {
    const prefix = join(directory, `${label}-${process.pid}-${index}`)
    await page.screenshot({ path: `${prefix}.png`, fullPage: true }).catch(() => {})
    writeFileSync(`${prefix}.html`, await page.content().catch(() => 'page unavailable'))
  }
}
