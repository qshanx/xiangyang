import { computed, ref } from 'vue'

export const installReminderStorageKey = 'xy-install-shortcut-reminder'
const minimumVisitsBeforeReminder = 3
const reminderDelayMs = 7 * 24 * 60 * 60 * 1000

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
  visits: number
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

export function createInstallShortcutController(browser: BrowserEnvironment, now = () => Date.now()) {
  const isStandalone = ref(isStandaloneBrowser(browser))
  const isIos = ref(isIosBrowser(browser))
  const isMacSafari = ref(isMacSafariBrowser(browser))
  const nativePrompt = ref<NativeInstallPromptEvent | null>(null)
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
  }

  browser.addEventListener('beforeinstallprompt', onBeforeInstallPrompt)
  browser.addEventListener('appinstalled', onInstalled)

  function readReminderPreference(): InstallReminderPreference {
    try {
      const stored = browser.localStorage.getItem(installReminderStorageKey)
      if (!stored) return { visits: 0 }
      const parsed = JSON.parse(stored) as Partial<InstallReminderPreference>
      return {
        visits: Number.isSafeInteger(parsed.visits) && parsed.visits! > 0 ? parsed.visits! : 0,
        nextReminderAt: Number.isFinite(parsed.nextReminderAt) ? parsed.nextReminderAt : undefined,
        disabled: parsed.disabled === true,
      }
    } catch {
      return { visits: 0 }
    }
  }

  function saveReminderPreference(preference: InstallReminderPreference) {
    try {
      browser.localStorage.setItem(installReminderStorageKey, JSON.stringify(preference))
    } catch {
      // 本地偏好不可写时，安装能力不能影响学习。
    }
  }

  function recordStudentVisit(): boolean {
    if (!canOfferManualEntry.value) return false
    const preference = readReminderPreference()
    if (preference.disabled) return false
    const nextPreference = { ...preference, visits: preference.visits + 1 }
    saveReminderPreference(nextPreference)
    return nextPreference.visits >= minimumVisitsBeforeReminder
      && (nextPreference.nextReminderAt === undefined || now() >= nextPreference.nextReminderAt)
  }

  function remindLater() {
    const preference = readReminderPreference()
    saveReminderPreference({ ...preference, nextReminderAt: now() + reminderDelayMs })
  }

  function stopReminding() {
    const preference = readReminderPreference()
    saveReminderPreference({ ...preference, disabled: true })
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

  function dispose() {
    browser.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt)
    browser.removeEventListener('appinstalled', onInstalled)
  }

  return {
    isStandalone,
    installMethod,
    canOfferManualEntry,
    recordStudentVisit,
    remindLater,
    stopReminding,
    requestNativeInstall,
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
