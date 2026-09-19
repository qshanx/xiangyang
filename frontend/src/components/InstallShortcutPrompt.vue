<template>
  <section class="install-shortcut-prompt" role="dialog" aria-modal="true" aria-labelledby="install-shortcut-title">
    <div class="install-shortcut-copy">
      <p class="install-shortcut-eyebrow">向阳快捷入口</p>
      <h2 id="install-shortcut-title">{{ mode === 'reminder' ? '想把向阳添加到桌面吗？' : '按以下步骤添加向阳' }}</h2>
      <p v-if="method === 'ios-guide'" class="install-shortcut-guide">请在浏览器底部工具栏点“…”或“分享”，再选“添加到主屏幕”。</p>
      <p v-else-if="method === 'mac-safari-guide'" class="install-shortcut-guide">请在 Safari 菜单栏选择“文件”，再选“添加到程序坞”。</p>
      <p v-else class="install-shortcut-guide">点击后由浏览器确认添加，之后可从桌面直接打开。</p>
    </div>
    <div class="install-shortcut-actions">
      <template v-if="mode === 'reminder'">
        <button class="install-shortcut-primary" type="button" @click="$emit('install')">{{ method === 'native' ? '现在添加' : '查看添加步骤' }}</button>
        <button class="install-shortcut-dismiss" type="button" @click="$emit('remind-later')">7 天后提醒</button>
        <button class="install-shortcut-dismiss" type="button" @click="$emit('never-remind')">此设备不再提醒</button>
      </template>
      <button v-else class="install-shortcut-primary" type="button" @click="$emit('dismiss')">知道了</button>
    </div>
  </section>
</template>

<script setup lang="ts">
withDefaults(defineProps<{
  method: 'native' | 'ios-guide' | 'mac-safari-guide'
  mode?: 'reminder' | 'guide'
}>(), {
  mode: 'guide',
})
defineEmits<{ install: []; dismiss: []; 'remind-later': []; 'never-remind': [] }>()
</script>

<style scoped>
.install-shortcut-prompt { position: fixed; z-index: 2100; right: max(20px, env(safe-area-inset-right)); bottom: max(20px, env(safe-area-inset-bottom)); display: grid; width: min(420px, calc(100vw - 32px)); gap: 16px; padding: 18px 20px; box-sizing: border-box; border: 1px solid var(--color-border-light); border-radius: 16px; background: var(--color-bg-card); box-shadow: 0 16px 42px rgba(30, 54, 34, 0.18); }.install-shortcut-copy { min-width: 0; }.install-shortcut-eyebrow { margin: 0 0 5px; color: var(--color-primary); font-size: 12px; font-weight: 700; letter-spacing: .06em; }.install-shortcut-copy h2 { margin: 0; color: var(--color-text-primary); font-size: 17px; line-height: 1.45; }.install-shortcut-guide { margin: 8px 0 0; color: var(--color-text-secondary); font-size: 14px; line-height: 1.55; }.install-shortcut-actions { display: flex; align-items: center; gap: 18px; }.install-shortcut-primary, .install-shortcut-dismiss { padding: 0; border: 0; background: transparent; font: inherit; cursor: pointer; }.install-shortcut-primary { color: var(--color-primary); font-weight: 700; }.install-shortcut-primary:hover, .install-shortcut-primary:focus-visible { text-decoration: underline; }.install-shortcut-dismiss { color: var(--color-text-secondary); }.install-shortcut-dismiss:hover, .install-shortcut-dismiss:focus-visible { color: var(--color-text-primary); text-decoration: underline; } @media (max-width: 640px) { .install-shortcut-prompt { right: 16px; bottom: max(16px, env(safe-area-inset-bottom)); left: 16px; width: auto; border-radius: 14px; } }
</style>
