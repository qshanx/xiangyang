<template>
  <section v-if="visible" class="install-entry" :class="reminder ? 'mobile-install-entry' : 'profile-card'" aria-label="桌面快捷入口">
    <div class="install-entry-row">
      <header class="card-heading">
        <h2>{{ reminder ? '向阳桌面入口' : '桌面快捷入口' }}</h2>
        <p v-if="!reminder" class="install-entry-explanation">{{ controller?.installMethod.value === 'native' ? '点击后由浏览器确认添加，之后可从桌面直接打开。' : '按浏览器步骤添加到桌面或主屏幕，之后可直接打开。' }}</p>
      </header>
      <button v-if="controller?.canOfferManualEntry.value || controller?.isInstalling.value" class="install-entry-action" type="button" :disabled="controller?.isInstalling.value" @click="addShortcut">
        {{ controller?.isInstalling.value ? '正在打开…' : controller?.installMethod.value === 'native' ? '添加向阳到桌面' : '查看添加步骤' }}
      </button>
      <button v-if="reminder" class="install-entry-close" type="button" aria-label="暂不添加到桌面" @click="dismiss">×</button>
    </div>
    <p v-if="feedback" class="install-entry-feedback" role="status">{{ feedback }}</p>
  </section>
  <InstallShortcutPrompt v-if="openGuide" :method="openGuide" @dismiss="openGuide = null" />
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import InstallShortcutPrompt from './InstallShortcutPrompt.vue'
import { installShortcut as controller, type InstallMethod } from '@/modules/install-shortcut'
import { captureSessionEpoch, isSessionEpochCurrent } from '@/modules/auth-session'

const props = withDefaults(defineProps<{ reminder?: boolean }>(), { reminder: false })
const feedback = ref('')
const dismissed = ref(false)
const engaged = ref(false)
const openGuide = ref<Exclude<InstallMethod, 'native'> | null>(null)
const visible = computed(() => !dismissed.value && !controller?.isStandalone.value && (
  props.reminder
    ? controller?.shouldOfferMobileReminder.value || engaged.value
    : controller?.canOfferManualEntry.value || controller?.isInstalling.value || feedback.value
))
let mounted = true
onBeforeUnmount(() => { mounted = false })

function dismiss() {
  controller?.markPromptSeen()
  dismissed.value = true
}

async function addShortcut() {
  if (!controller || controller.isInstalling.value) return
  engaged.value = true
  feedback.value = ''
  if (controller.installMethod.value !== 'native') {
    openGuide.value = controller.guideMethod.value
    return
  }
  const epoch = captureSessionEpoch()
  // Invoke while still in the user's click; do not insert a preliminary dialog or await.
  const result = await controller.requestNativeInstall()
  if (!mounted || !isSessionEpochCurrent(epoch)) return
  if (result === 'accepted') {
    controller.markPromptSeen()
    feedback.value = controller.guideMethod.value
      ? '已提交添加请求，请返回桌面查看；未出现图标可查看添加步骤。'
      : '已提交添加请求，请查看系统应用列表；未出现时请检查浏览器安装菜单。'
  } else if (result === 'dismissed') {
    controller.markPromptSeen()
    feedback.value = controller.guideMethod.value
      ? '已取消添加，可随时从“我的”再次查看添加方式。'
      : '已取消添加；需要时可刷新页面重试，或使用浏览器安装菜单。'
  } else if (result === 'failed') {
    feedback.value = controller.guideMethod.value
      ? '未能打开安装确认，请查看添加步骤。'
      : '未能打开安装确认，请刷新页面重试，或使用浏览器菜单添加。'
  } else if (result === 'unavailable') {
    feedback.value = '当前无法直接添加，请查看浏览器菜单中的添加选项。'
    openGuide.value = controller.guideMethod.value
  }
}
</script>

<style scoped>
.install-entry { padding: 28px; background: var(--color-bg-card); border: 1px solid var(--color-border-light); border-radius: 14px; }
.install-entry-row { display: flex; align-items: center; justify-content: space-between; gap: 16px; min-width: 0; }
.install-entry .card-heading { flex: 1; min-width: 0; margin: 0; }
.install-entry h2 { margin: 0; color: var(--color-text-primary); }
.install-entry-explanation { margin: 6px 0 0; color: var(--color-text-secondary); font-size: 14px; }
.install-entry-action, .install-entry-close { min-height: 44px; border: 0; background: transparent; font: inherit; cursor: pointer; }
.install-entry-action { flex-shrink: 0; padding: 8px 0; color: var(--color-focus-ring); font-size: 14px; font-weight: 700; }
.install-entry-action:disabled { color: var(--color-text-secondary); cursor: wait; }
.install-entry-close { flex-shrink: 0; width: 44px; color: var(--color-text-secondary); font-size: 24px; }
.install-entry button:focus-visible { outline: 2px solid var(--color-focus-ring); outline-offset: 2px; border-radius: var(--radius-md); }
.install-entry-feedback { margin: 0; color: var(--color-text-secondary); font-size: 13px; line-height: 1.5; overflow-wrap: anywhere; }
.mobile-install-entry { flex: 0 0 auto; padding: 0 4px 0 12px; border-radius: 0; border-width: 0 0 1px; }
.mobile-install-entry h2 { font-size: 13px; font-weight: 500; }
.mobile-install-entry .install-entry-row { gap: 4px; }
.mobile-install-entry .install-entry-action { font-size: 13px; }
.mobile-install-entry .install-entry-feedback { padding: 0 8px 8px 0; }
@media (max-width: 768px) {
  .install-entry h2 { font-size: 16px; }
  .mobile-install-entry h2 { font-size: 13px; }
  .install-entry-explanation { display: none; }
  .install-entry:not(.mobile-install-entry) { padding: 8px 16px; }
  .install-entry:not(.mobile-install-entry) .install-entry-action { font-size: 13px; }
}
</style>
