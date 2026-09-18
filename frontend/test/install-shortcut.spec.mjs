import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createInstallShortcutController } from '../src/modules/install-shortcut.ts'

function createBrowser({ standalone = false, ios = false } = {}) {
  const listeners = new Map()
  const storage = new Map()
  const browser = {
    navigator: {
      userAgent: ios ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)' : 'Mozilla/5.0 (X11; Linux x86_64)',
      platform: ios ? 'iPhone' : 'Linux x86_64',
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
  const iphone = createInstallShortcutController(createBrowser({ ios: true }))

  assert.equal(desktop.canOfferManualEntry.value, false)
  assert.equal(installed.isStandalone.value, true)
  assert.equal(installed.canOfferManualEntry.value, false)
  assert.equal(iphone.canOfferManualEntry.value, true)
  assert.equal(iphone.installMethod.value, 'ios-guide')
})

test('浏览器安装事件出现后，首次退出可提示一次；展示后不再重复', () => {
  const browser = createBrowser()
  const controller = createInstallShortcutController(browser)
  let prevented = false

  browser.emit('beforeinstallprompt', { preventDefault: () => { prevented = true }, prompt: async () => {}, userChoice: Promise.resolve({ outcome: 'dismissed' }) })

  assert.equal(prevented, true)
  assert.equal(controller.canOfferManualEntry.value, true)
  assert.equal(controller.shouldPromptOnStudentLogout(), true)
  controller.markPromptSeen()
  assert.equal(controller.shouldPromptOnStudentLogout(), false)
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
