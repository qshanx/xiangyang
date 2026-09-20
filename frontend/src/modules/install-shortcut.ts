import { computed, ref } from 'vue'

export const installReminderStorageKey = 'xy-install-shortcut-reminder'

type NativeInstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome?: string }>
}

type BrowserEnvironment = {
  navigator: Pick<Navigator, 'userAgent' | 'platform' | 'maxTouchPoints'> & { standalone?: boolean }
  matchMedia: (query: string) => Pick<MediaQueryList, 'matches'>
  addEventListener: (type: string, listener: EventListener) => void
  removeEventListener: (type: string, listener: EventListener) => void
  localStorage: Pick<Storage, 'getItem' | 'setItem'>
}

type InstallReminderPreference = {
  seen?: boolean
  visits?: number
  nextReminderAt?: number
  disabled?: boolean
}

function isIosBrowser(browser: BrowserEnvironment): boolean {
  const platform = browser.navigator.platform || ''
  return /iPad|iPhone|iPod/.test(platform)
    || (/Mac/.test(platform) && browser.navigator.maxTouchPoints > 1)
}

function isMacSafariBrowser(browser: BrowserEnvironment): boolean {
  const platform = browser.navigator.platform || ''
  const userAgent = browser.navigator.userAgent || ''
  return /Mac/.test(platform)
    && /Safari\//.test(userAgent)
    && !/(Chrome|Chromium|CriOS|Edg|OPR)\//.test(userAgent)
}

function isStandaloneBrowser(browser: BrowserEnvironment): boolean {
  return browser.matchMedia('(display-mode: standalone)').matches || browser.navigator.standalone === true
}

export function createInstallShortcutController(browser: BrowserEnvironment) {
  const isStandalone = ref(isStandaloneBrowser(browser))
  const isIos = ref(isIosBrowser(browser))
  const isMacSafari = ref(isMacSafariBrowser(browser))
  const nativePrompt = ref<NativeInstallPromptEvent | null>(null)
  const installedListeners = new Set<() => void>()
  const installMethod = computed<'native' | 'ios-guide' | 'mac-safari-guide' | null>(() => {
    if (isStandalone.value) return null
    if (nativePrompt.value) return 'native'
    if (isIos.value) return 'ios-guide'
    return isMacSafari.value ? 'mac-safari-guide' : null
  })
  const canOfferManualEntry = computed(() => installMethod.value !== null)

  const onBeforeInstallPrompt: EventListener = (event) => {
    const installEvent = event as NativeInstallPromptEvent
    if (typeof installEvent.prompt !== 'function') return
    installEvent.preventDefault()
    nativePrompt.value = installEvent
  }
  const onInstalled: EventListener = () => {
    nativePrompt.value = null
    isStandalone.value = true
    installedListeners.forEach(listener => listener())
  }

  browser.addEventListener('beforeinstallprompt', onBeforeInstallPrompt)
  browser.addEventListener('appinstalled', onInstalled)

  let promptSeenForSession = false

  function hasSeenInstallPrompt(): boolean {
    try {
      const stored = browser.localStorage.getItem(installReminderStorageKey)
      if (!stored) return false
      const parsed = JSON.parse(stored) as Partial<InstallReminderPreference>
      // The previous untracked reminder experiment displayed on the third
      // profile visit. Preserve its choices so those devices are not prompted again.
      return parsed.seen === true || parsed.disabled === true
        || (Number.isSafeInteger(parsed.visits) && parsed.visits! >= 3)
        || Number.isFinite(parsed.nextReminderAt)
    } catch {
      return false
    }
  }

  function shouldPromptOnStudentLogout(): boolean {
    return canOfferManualEntry.value && !promptSeenForSession && !hasSeenInstallPrompt()
  }

  function markPromptSeen() {
    promptSeenForSession = true
    try {
      browser.localStorage.setItem(installReminderStorageKey, JSON.stringify({ seen: true }))
    } catch {
      // 本地偏好不可写时，安装能力不能影响学习。
    }
  }

  async function requestNativeInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
    const prompt = nativePrompt.value
    if (!prompt) return 'unavailable'
    nativePrompt.value = null
    try {
      await prompt.prompt()
      const choice = await prompt.userChoice
      return choice?.outcome === 'accepted' ? 'accepted' : 'dismissed'
    } catch {
      return 'dismissed'
    }
  }

  function subscribeInstalled(listener: () => void): () => void {
    installedListeners.add(listener)
    return () => installedListeners.delete(listener)
  }

  function dispose() {
    browser.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt)
    browser.removeEventListener('appinstalled', onInstalled)
    installedListeners.clear()
  }

  return {
    isStandalone,
    installMethod,
    canOfferManualEntry,
    shouldPromptOnStudentLogout,
    markPromptSeen,
    requestNativeInstall,
    subscribeInstalled,
    dispose,
  }
}

function getBrowserEnvironment(): BrowserEnvironment | null {
  if (typeof window === 'undefined') return null
  return window
}

export const installShortcut = getBrowserEnvironment()
  ? createInstallShortcutController(getBrowserEnvironment()!)
  : null
