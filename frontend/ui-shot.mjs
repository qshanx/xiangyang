// UI 截图自评脚本：登录三端账号 → 截图关键页面
// 用法: node ui-shot.mjs <outDir> [pageKey...]
import puppeteer from 'puppeteer-core'
import fs from 'node:fs'

const BASE = 'http://localhost:5199'
const API = 'http://localhost:3001/api'
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

const PAGES = {
  'teacher-projects': { user: 'admin', role: 'teacher', path: '/teacher/projects' },
  'teacher-dashboard-admin': { user: 'admin', role: 'teacher', path: '/teacher/dashboard' },
  'teacher-dashboard': { user: 'tea2', role: 'teacher', path: '/teacher/dashboard' },
  'student-dashboard': { user: 'teststudent', role: 'student', path: '/student/dashboard' },
  'student-practice': { user: 'teststudent', role: 'student', path: '/student/practice' },
  'parent-dashboard': { user: 'testparent', role: 'parent', path: '/parent/dashboard' },
}

async function login(username, role) {
  const res = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password: '123456wa', rememberMe: true }),
  })
  const json = await res.json()
  const data = json?.data || {}
  if (!data.accessToken) throw new Error(`login failed for ${username}: ${JSON.stringify(json).slice(0, 200)}`)
  return { token: data.accessToken, roles: Array.isArray(data.roles) ? data.roles : [role] }
}

const outDir = process.argv[2] || '/tmp/ui-shots'
const keys = process.argv.slice(3).length ? process.argv.slice(3) : Object.keys(PAGES)
fs.mkdirSync(outDir, { recursive: true })

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--window-size=1440,900'],
})

for (const key of keys) {
  const cfg = PAGES[key]
  const { token, roles } = await login(cfg.user, cfg.role)
  const page = await browser.newPage()
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 })
  await page.goto(BASE, { waitUntil: 'domcontentloaded' })
  await page.evaluate((t, r, rs) => {
    localStorage.setItem('xy-token', t)
    localStorage.setItem('xy-role', r)
    localStorage.setItem('xy-authenticated-roles', JSON.stringify(rs))
  }, token, cfg.role, roles)
  await page.goto(BASE + cfg.path, { waitUntil: 'networkidle2', timeout: 30000 }).catch(() => {})
  await new Promise(r => setTimeout(r, 2500))
  await page.screenshot({ path: `${outDir}/${key}.png` })
  console.log(`✓ ${key}.png`)
  await page.close()
}

await browser.close()
