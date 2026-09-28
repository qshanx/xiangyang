import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { createInstallShortcutController, installReminderStorageKey } from '../src/modules/install-shortcut.ts'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

function createBrowser({ standalone = false, ios = false, macSafari = false, androidBrand = '' } = {}) {
  const listeners = new Map()
  const storage = new Map()
  const browser = {
    navigator: {
      userAgent: ios
        ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1'
        : macSafari
          ? 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15'
          : androidBrand
            ? `Mozilla/5.0 (Linux; Android 14; ${androidBrand}) AppleWebKit/537.36 Mobile Safari/537.36`
            : 'Mozilla/5.0 (X11; Linux x86_64)',
      platform: ios ? 'iPhone' : macSafari ? 'MacIntel' : 'Linux x86_64',
      maxTouchPoints: ios ? 5 : 0,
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
  const installedIphone = createInstallShortcutController(createBrowser({ ios: true, standalone: true }))
  const iphone = createInstallShortcutController(createBrowser({ ios: true }))

  assert.equal(desktop.canOfferManualEntry.value, false)
  assert.equal(installed.isStandalone.value, true)
  assert.equal(installed.canOfferManualEntry.value, false)
  assert.equal(installedIphone.installMethod.value, null)
  assert.equal(iphone.canOfferManualEntry.value, true)
  assert.equal(iphone.installMethod.value, 'ios-guide')
})

test('macOS Safari 在非 standalone 时提供添加到程序坞指引', () => {
  const safari = createInstallShortcutController(createBrowser({ macSafari: true }))
  const installedSafari = createInstallShortcutController(createBrowser({ macSafari: true, standalone: true }))

  assert.equal(safari.installMethod.value, 'mac-safari-guide')
  assert.equal(safari.canOfferManualEntry.value, true)
  assert.equal(installedSafari.installMethod.value, null)
})

test('安卓没有原生安装接口时保留手动指引，原生事件到达后优先直接添加', async () => {
  for (const androidBrand of ['Xiaomi', 'HUAWEI', 'HONOR', 'OPPO', 'vivo', 'SM-S9280']) {
    const browser = createBrowser({ androidBrand })
    const controller = createInstallShortcutController(browser)
    assert.equal(controller.guideMethod.value, 'android-guide')
    assert.equal(controller.installMethod.value, 'android-guide')
    assert.equal(controller.canOfferManualEntry.value, true)
    browser.emit('beforeinstallprompt', {
      preventDefault: () => {}, prompt: async () => {}, userChoice: Promise.resolve({ outcome: 'dismissed' }),
    })
    assert.equal(controller.installMethod.value, 'native')
    assert.equal(await controller.requestNativeInstall(), 'dismissed')
    assert.equal(controller.installMethod.value, 'android-guide')
  }
})

test('不支持安装的浏览器不显示无效入口，standalone 优先于原生安装事件', async () => {
  const unsupported = createInstallShortcutController(createBrowser())
  const standaloneBrowser = createBrowser({ androidBrand: 'Xiaomi', standalone: true })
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

test('原生安装调用失败与取消区分，失败后仍可查看安卓手动添加步骤', async () => {
  for (const failureAt of ['prompt', 'choice']) {
    const browser = createBrowser({ androidBrand: 'HUAWEI' })
    const controller = createInstallShortcutController(browser)
    browser.emit('beforeinstallprompt', {
      preventDefault: () => {},
      prompt: () => {
        if (failureAt === 'prompt') throw new Error('browser denied')
        return Promise.resolve()
      },
      userChoice: failureAt === 'choice' ? Promise.reject(new Error('choice unavailable')) : Promise.resolve({ outcome: 'accepted' }),
    })
    assert.equal(await controller.requestNativeInstall(), 'failed')
    assert.equal(controller.isInstalling.value, false)
    assert.equal(controller.shouldOfferMobileReminder.value, true)
    assert.equal(controller.installMethod.value, 'android-guide')
    assert.equal(await controller.requestNativeInstall(), 'unavailable')
  }
})

test('添加操作立即调用浏览器且等待确认时拒绝重复点击', async () => {
  const browser = createBrowser({ androidBrand: 'Xiaomi' })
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

test('学生第一次主动退出时提示一次，并兼容已经看过旧提醒的设备', () => {
  const browser = createBrowser({ ios: true })
  const controller = createInstallShortcutController(browser)

  assert.equal(controller.shouldPromptOnStudentLogout(), true)
  controller.markPromptSeen()
  assert.equal(controller.shouldPromptOnStudentLogout(), false)
  assert.match(browser.localStorage.getItem(installReminderStorageKey), /"seen":true/)

  const migratedBrowser = createBrowser({ ios: true })
  migratedBrowser.localStorage.setItem(installReminderStorageKey, JSON.stringify({ visits: 3 }))
  assert.equal(createInstallShortcutController(migratedBrowser).shouldPromptOnStudentLogout(), false)
  assert.equal(createInstallShortcutController(createBrowser()).shouldPromptOnStudentLogout(), false)
  assert.equal(createInstallShortcutController(createBrowser({ ios: true, standalone: true })).shouldPromptOnStudentLogout(), false)
})

test('同意浏览器安装后隐藏首页邀请，但不声称已安装或处于桌面模式', async () => {
  const browser = createBrowser({ androidBrand: 'vivo' })
  const controller = createInstallShortcutController(browser)
  assert.equal(controller.shouldOfferMobileReminder.value, true)
  browser.emit('beforeinstallprompt', { preventDefault: () => {}, prompt: async () => {}, userChoice: Promise.resolve({ outcome: 'accepted' }) })
  assert.equal(await controller.requestNativeInstall(), 'accepted')
  assert.equal(controller.shouldOfferMobileReminder.value, false)
  assert.equal(controller.shouldPromptOnStudentLogout(), false)
  assert.equal(controller.isStandalone.value, false)
  assert.equal(controller.installationReported.value, false)
  assert.equal(controller.guideMethod.value, 'android-guide')
  assert.equal(browser.localStorage.getItem(installReminderStorageKey), null)
})

test('首页邀请关闭立即生效、跨会话记住，存储被禁用也不影响手动添加', () => {
  const browser = createBrowser({ androidBrand: 'HONOR' })
  const controller = createInstallShortcutController(browser)
  assert.equal(controller.shouldOfferMobileReminder.value, true)
  controller.markPromptSeen()
  assert.equal(controller.shouldOfferMobileReminder.value, false)
  assert.equal(controller.canOfferManualEntry.value, true)
  assert.equal(createInstallShortcutController(browser).shouldOfferMobileReminder.value, false)

  const privateBrowser = createBrowser({ androidBrand: 'HUAWEI' })
  privateBrowser.localStorage.getItem = () => { throw new Error('storage denied') }
  privateBrowser.localStorage.setItem = () => { throw new Error('storage denied') }
  const privateController = createInstallShortcutController(privateBrowser)
  assert.equal(privateController.shouldOfferMobileReminder.value, true)
  privateController.markPromptSeen()
  assert.equal(privateController.shouldOfferMobileReminder.value, false)
  assert.equal(privateController.installMethod.value, 'android-guide')

  for (const preference of [{ visits: 3 }, { disabled: true }, { nextReminderAt: 0 }]) {
    const previousBrowser = createBrowser({ androidBrand: 'OPPO' })
    previousBrowser.localStorage.setItem(installReminderStorageKey, JSON.stringify(preference))
    assert.equal(createInstallShortcutController(previousBrowser).shouldOfferMobileReminder.value, false)
  }
})

test('浏览器报告安装仅隐藏推广，不把普通网页伪报为桌面运行，安卓手动帮助仍保留', () => {
  const browser = createBrowser({ androidBrand: 'OPPO' })
  const controller = createInstallShortcutController(browser)

  browser.emit('beforeinstallprompt', { preventDefault: () => {}, prompt: async () => {}, userChoice: Promise.resolve({ outcome: 'accepted' }) })
  assert.equal(controller.installMethod.value, 'native')
  browser.emit('appinstalled')
  assert.equal(controller.isStandalone.value, false)
  assert.equal(controller.installationReported.value, true)
  assert.equal(controller.shouldOfferMobileReminder.value, false)
  assert.equal(controller.installMethod.value, 'android-guide')
  assert.equal(controller.canOfferManualEntry.value, true)
  browser.emit('beforeinstallprompt', { preventDefault: () => {}, prompt: async () => {}, userChoice: Promise.resolve({ outcome: 'accepted' }) })
  assert.equal(controller.installMethod.value, 'android-guide')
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

test('安装后的启动入口会进入受保护的学生首页，并保留登录回跳', () => {
  const manifest = JSON.parse(read('../public/manifest.webmanifest'))
  const guard = read('../src/router/guard.ts')
  const login = read('../src/views/auth/login.vue')

  assert.equal(manifest.start_url, '/student/dashboard')
  assert.match(guard, /path: '\/login', query: \{ redirect: to\.fullPath \}/)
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
