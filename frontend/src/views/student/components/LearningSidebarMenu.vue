<template>
  <el-dropdown trigger="click" placement="bottom-end" :disabled="disabled" :class="{ 'menu-open': open }" @visible-change="open = $event" @command="emit('choose', $event)">
    <button type="button" class="sidebar-menu-trigger" :aria-label="label" :aria-expanded="open" :disabled="disabled"><MoreFilled aria-hidden="true" /></button>
    <template #dropdown>
      <el-dropdown-menu>
        <el-dropdown-item v-for="item in items" :key="item.command" :command="item.command" :class="{ 'danger-action': item.danger }">{{item.label}}</el-dropdown-item>
      </el-dropdown-menu>
    </template>
  </el-dropdown>
</template>
<script setup lang="ts">
import { ElDropdown, ElDropdownMenu, ElDropdownItem } from 'element-plus'
import { ref } from 'vue'
import { MoreFilled } from '@element-plus/icons-vue'
const open = ref(false)
defineProps<{ label: string; disabled?: boolean; items: { label: string; command: string; danger?: boolean }[] }>()
const emit = defineEmits<{ choose: [command: string] }>()
</script>
<style scoped>
.sidebar-menu-trigger { display:grid; place-items:center; width:32px; height:32px; border:0; border-radius:var(--radius-sm); padding:0; background:transparent; color:var(--color-text-secondary); cursor:pointer; transition:background-color var(--transition-fast); }
.sidebar-menu-trigger svg { width:16px; height:16px; }
.sidebar-menu-trigger:hover, .menu-open .sidebar-menu-trigger { background:var(--color-bg-secondary); color:var(--color-text-primary); }
.sidebar-menu-trigger:focus-visible { outline:2px solid var(--color-focus-ring); outline-offset:2px; }
.sidebar-menu-trigger:disabled { opacity:.45; cursor:default; }
.danger-action { color:#b42318; }
@media(max-width:768px) { .sidebar-menu-trigger { width:44px; height:44px; } }
@media(prefers-reduced-motion:reduce) { .sidebar-menu-trigger { transition:none; } }
</style>
