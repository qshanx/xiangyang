import { createRequire } from 'node:module'

const require = createRequire(new URL('../frontend/package.json', import.meta.url))
const { default: puppeteer } = await import(require.resolve('puppeteer-core'))

// Puppeteer owns a fresh temporary profile and process for each attempt.
for (let attempt = 1; attempt <= 2; attempt++) {
  let browser
  try {
    browser = await puppeteer.launch({
      executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true,
      timeout: 15_000, protocolTimeout: 15_000,
    })
    const page = await browser.newPage()
    if (await page.evaluate(() => document.readyState) !== 'complete') throw Error('Chrome 空白页未就绪')
    console.log('Chrome 已通过 Puppeteer 启动、打开页面并执行脚本。')
    break
  } catch (error) {
    console.error('Chrome 预检第 %d 次失败', attempt, error)
    if (attempt === 2 || (browser && browser.connected && !/Connection closed/.test(error.message))) {
      console.error('请检查 Chrome 安装、chrome-path 或 CHROME_EXECUTABLE_PATH，再重跑原 CI 命令。')
      process.exitCode = 1
      break
    }
  } finally {
    await browser?.close()
  }
}
