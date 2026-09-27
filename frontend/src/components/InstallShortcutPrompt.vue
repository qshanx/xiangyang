<template>
  <ElDialog class="install-shortcut-prompt" :model-value="true" :title="mode === 'reminder' ? '下次可以从桌面直接打开向阳' : '添加向阳到桌面'" width="min(420px, calc(100vw - 32px))" align-center append-to-body @close="$emit('dismiss')">
      <p v-if="mode === 'guide' && method === 'ios-guide'" class="install-shortcut-guide">请在浏览器底部工具栏点“…”或“分享”，再选“添加到主屏幕”。</p>
      <p v-else-if="mode === 'guide' && method === 'mac-safari-guide'" class="install-shortcut-guide">请在 Safari 菜单栏选择“文件”，再选“添加到程序坞”。</p>
      <template v-else-if="mode === 'guide' && method === 'android-guide'">
        <p class="install-shortcut-guide">{{ embeddedBrowser ? '请先在右上角菜单选择“在浏览器中打开”，再添加桌面入口。' : '此浏览器未提供一键添加，请使用浏览器菜单。' }}</p>
        <ol class="install-shortcut-steps">
          <li>打开浏览器菜单，找到“添加到桌面”“添加到主屏幕”或“安装应用”。</li>
          <li>按系统提示确认，再返回桌面查看“向阳”图标。</li>
        </ol>
        <p class="install-shortcut-guide">没有这些选项时，当前浏览器无法通过网页添加；请换用支持添加桌面入口的浏览器。</p>
      </template>
      <p v-else-if="mode === 'guide'" class="install-shortcut-guide">点击后由浏览器确认添加，之后可从桌面直接打开。</p>
    <template #footer><div class="install-shortcut-actions">
      <template v-if="mode === 'reminder'">
        <button class="install-shortcut-primary" type="button" @click="$emit('install')">添加到桌面</button>
        <button class="install-shortcut-dismiss" type="button" @click="$emit('dismiss')">暂不</button>
      </template>
      <button v-else class="install-shortcut-primary" type="button" @click="$emit('dismiss')">知道了</button>
    </div></template>
  </ElDialog>
</template>

<script setup lang="ts">
import { ElDialog } from 'element-plus'
import type { InstallMethod } from '@/modules/install-shortcut'
withDefaults(defineProps<{
  method: InstallMethod
  mode?: 'reminder' | 'guide'
}>(), {
  mode: 'guide',
})
defineEmits<{ install: []; dismiss: [] }>()
const embeddedBrowser = /MicroMessenger|\bQQ\//i.test(navigator.userAgent)
</script>

<style scoped>
.install-shortcut-guide, .install-shortcut-steps { margin: 0 0 12px; color: var(--color-text-secondary); font-size: 14px; line-height: 1.6; overflow-wrap: anywhere; }
.install-shortcut-steps { padding-left: 22px; list-style: decimal; }
.install-shortcut-steps li + li { margin-top: 8px; }
.install-shortcut-actions { display: flex; align-items: center; justify-content: flex-end; gap: 12px; }
.install-shortcut-primary, .install-shortcut-dismiss { min-height: 44px; min-width: 64px; padding: 8px 12px; border: 0; border-radius: var(--radius-md); background: transparent; font: inherit; cursor: pointer; }
.install-shortcut-primary { color: var(--color-focus-ring); background: var(--color-primary-bg); font-weight: 700; }
.install-shortcut-dismiss { color: var(--color-text-secondary); }
.install-shortcut-actions button:focus-visible { outline: 2px solid var(--color-focus-ring); outline-offset: 2px; }
</style>
