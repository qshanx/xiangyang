import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'
import { createInstallShortcutController } from '../src/modules/install-shortcut.ts'
import { teachingClassLoginReturn } from '../src/modules/teaching-class-invitation.ts'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

function createBrowser({ standalone = false, macSafari = false } = {}) {
  const listeners = new Map()
  const storage = new Map()
  const browser = {
    navigator: {
      userAgent: macSafari
        ? 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15'
        : 'Mozilla/5.0 (X11; Linux x86_64)',
      platform: macSafari ? 'MacIntel' : 'Linux x86_64',
      maxTouchPoints: 0,
      standalone,
    },
    matchMedia: (query) => ({ matches: standalone && query === '(display-mode: standalone)' }),
    addEventListener: (name, listener) => listeners.set(name, listener),
    removeEventListener: (name) => listeners.delete(name),
    localStorage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
    },
    emit: (name, event) => listeners.get(name)?.(event),
  }
  return browser
}

test('桌面快捷入口只在可安装且非 standalone 的环境提供', () => {
  const desktop = createInstallShortcutController(createBrowser())
  const installed = createInstallShortcutController(createBrowser({ standalone: true }))

  assert.equal(desktop.canOfferManualEntry.value, false)
  assert.equal(installed.isStandalone.value, true)
  assert.equal(installed.canOfferManualEntry.value, false)
})

test('macOS Safari 在非 standalone 时提供添加到程序坞指引', () => {
  const safari = createInstallShortcutController(createBrowser({ macSafari: true }))
  const installedSafari = createInstallShortcutController(createBrowser({ macSafari: true, standalone: true }))

  assert.equal(safari.installMethod.value, 'mac-safari-guide')
  assert.equal(safari.canOfferManualEntry.value, true)
  assert.equal(installedSafari.installMethod.value, null)
})



test('不支持安装的浏览器不显示无效入口，standalone 优先于原生安装事件', async () => {
  const unsupported = createInstallShortcutController(createBrowser())
  const standaloneBrowser = createBrowser({ standalone: true })
  const standalone = createInstallShortcutController(standaloneBrowser)

  standaloneBrowser.emit('beforeinstallprompt', { preventDefault: () => {}, prompt: async () => {}, userChoice: Promise.resolve({ outcome: 'accepted' }) })
  assert.equal(await standalone.requestNativeInstall(), 'unavailable')
  assert.equal(unsupported.installMethod.value, null)
  assert.equal(unsupported.canOfferManualEntry.value, false)
  assert.equal(standalone.installMethod.value, null)
  assert.equal(standalone.guideMethod.value, null)
  assert.equal(standalone.shouldOfferMobileReminder.value, false)
})

test('浏览器提供原生安装事件后才显示可直接安装的入口', () => {
  const browser = createBrowser()
  const controller = createInstallShortcutController(browser)
  let prevented = false

  browser.emit('beforeinstallprompt', { preventDefault: () => { prevented = true }, prompt: async () => {}, userChoice: Promise.resolve({ outcome: 'dismissed' }) })

  assert.equal(prevented, true)
  assert.equal(controller.canOfferManualEntry.value, true)
  assert.equal(controller.installMethod.value, 'native')
})

test('调用原生安装流程后不会遗留失效的安装操作', async () => {
  const browser = createBrowser()
  const controller = createInstallShortcutController(browser)
  let prompted = 0
  browser.emit('beforeinstallprompt', {
    preventDefault: () => {},
    prompt: async () => { prompted += 1 },
    userChoice: Promise.resolve({ outcome: 'accepted' }),
  })

  assert.equal(await controller.requestNativeInstall(), 'accepted')
  assert.equal(prompted, 1)
  assert.equal(controller.canOfferManualEntry.value, false)
})



test('添加操作立即调用浏览器且等待确认时拒绝重复点击', async () => {
  const browser = createBrowser()
  const controller = createInstallShortcutController(browser)
  let calls = 0
  let confirm
  browser.emit('beforeinstallprompt', {
    preventDefault: () => {},
    prompt: async () => { calls += 1 },
    userChoice: new Promise(resolve => { confirm = resolve }),
  })
  const pending = controller.requestNativeInstall()
  assert.equal(calls, 1, '不能推迟到下一个异步任务才调用浏览器，避免丢失点击授权')
  assert.equal(controller.isInstalling.value, true)
  assert.equal(await controller.requestNativeInstall(), 'busy')
  confirm({ outcome: 'dismissed' })
  assert.equal(await pending, 'dismissed')
  assert.equal(controller.isInstalling.value, false)
  assert.equal(calls, 1)
})









test('只有收到浏览器安装报告才通知订阅者，用户同意不伪造报告', async () => {
  const browser = createBrowser()
  const controller = createInstallShortcutController(browser)
  let installed = 0
  const unsubscribe = controller.subscribeInstalled(() => { installed += 1 })

  browser.emit('beforeinstallprompt', { preventDefault: () => {}, prompt: async () => {}, userChoice: Promise.resolve({ outcome: 'accepted' }) })
  await controller.requestNativeInstall()
  assert.equal(installed, 0)

  browser.emit('appinstalled')
  assert.equal(installed, 1)
  unsubscribe()
  browser.emit('appinstalled')
  assert.equal(installed, 1)
})

test('安装后的启动入口会进入受保护的学生首页，并保留登录回跳', async () => {
  const manifest = JSON.parse(read('../public/manifest.webmanifest'))
  const login = read('../src/views/auth/login.vue')
  const { outputText } = ts.transpileModule(read('../src/router/guard.ts'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  })
  const modules = {
    '@/modules/product-analytics': { canViewProductAnalytics: () => false },
    '@/stores/auth': { useAuthStore: () => ({ isLoggedIn: false }) },
    '@/config/teacher-workspace': { teacherWorkspaceV2Enabled: true },
    '@/modules/teaching-class-invitation': { teachingClassLoginReturn },
  }
  const exports = {}
  vm.runInNewContext(outputText, { exports, require: id => modules[id], document: {} })
  let guard
  exports.setupGuards({ beforeEach: callback => { guard = callback } })
  const path = manifest.start_url
  const redirects = []
  await guard({ path, fullPath: path, hash: '', matched: [{ meta: { roles: ['student'] } }] }, {}, value => redirects.push(value))
  assert.equal(redirects.length, 1)
  const [location] = redirects

  assert.equal(manifest.start_url, '/student/dashboard')
  assert.equal(location.path, '/login')
  assert.equal(location.query.redirect, manifest.start_url)
  assert.match(login, /return redirect/)
})

test('退出提醒只提供添加和暂不，并保留 Safari 系统步骤', () => {
  const prompt = read('../src/components/InstallShortcutPrompt.vue')
  const layout = read('../src/layout/AppMainLayout.vue')

  assert.match(prompt, /底部工具栏点“…”或“分享”/)
  assert.match(prompt, /Safari 菜单栏选择“文件”/)
  assert.match(prompt, /下次可以从桌面直接打开向阳/)
  assert.match(prompt, /添加到桌面/)
  assert.match(prompt, /暂不/)
  assert.doesNotMatch(prompt, /7 天后提醒|此设备不再提醒/)
  assert.match(layout, /shouldPromptOnStudentLogout/)
  assert.match(layout, /markPromptSeen/)
  assert.doesNotMatch(layout, /recordStudentVisit/)
})
