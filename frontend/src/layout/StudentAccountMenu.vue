<template>
  <el-dropdown ref="dropdown" trigger="click" placement="bottom-end" :persistent="false" :show-arrow="false"
    popper-class="student-account-popover" @visible-change="open = $event" @command="router.push($event)">
    <button class="student-account-trigger" type="button" aria-label="教学班和个人中心" :aria-expanded="open"
      @keydown.esc="dropdown?.handleClose()">
      <slot />
      <ArrowDown class="account-chevron" aria-hidden="true" />
    </button>
    <template #dropdown>
      <el-dropdown-menu class="student-account-menu" data-student-garden :data-student-style="studentStyleTheme">
        <el-dropdown-item class="account-join" command="/student/join-class" :icon="Plus">加入教学班</el-dropdown-item>
        <el-dropdown-item class="account-classes" command="/student/my-classes" :icon="School">我的教学班</el-dropdown-item>
        <el-dropdown-item class="account-profile" command="/student/profile" :icon="User" divided>个人中心</el-dropdown-item>
      </el-dropdown-menu>
    </template>
  </el-dropdown>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElDropdown, ElDropdownItem, ElDropdownMenu, type DropdownInstance } from 'element-plus'
import { ArrowDown, Plus, School, User } from '@element-plus/icons-vue'
import { useStudentStyleTheme } from '@/modules/student-style-theme'

const router = useRouter()
const { studentStyleTheme } = useStudentStyleTheme()
const dropdown = ref<DropdownInstance>()
const open = ref(false)
</script>

<style scoped>
.student-account-trigger {
  display:inline-flex; align-items:center; gap:8px; min-height:44px; padding:4px 8px;
  background:transparent; color:var(--color-text-primary); border:0; border-radius:10px;
  font:inherit; white-space:nowrap; cursor:pointer;
}
.student-account-trigger:hover, .student-account-trigger[aria-expanded="true"] { background:var(--color-primary-bg); }
.student-account-trigger:focus-visible { outline:2px solid var(--color-focus-ring); outline-offset:2px; }
.account-chevron { width:14px; height:14px; color:var(--color-text-secondary); }
.student-account-trigger[aria-expanded="true"] .account-chevron { transform:rotate(180deg); color:var(--color-primary); }
:global(.el-popper.is-light.student-account-popover) { border:0; border-radius:14px; box-shadow:0 8px 28px rgb(21 49 85 / 12%); transition-duration:120ms; }
@media (prefers-reduced-motion:reduce) {
  :global(.el-popper.student-account-popover) { transition:none; }
}
.student-account-menu {
  --el-border-color-lighter:var(--color-border-light);
  min-width:186px; padding:6px; border:1px solid var(--color-border); border-radius:14px;
}
.student-account-menu :deep(.el-dropdown-menu__item) {
  min-height:44px; padding:0 14px; border-radius:8px; color:var(--color-text-primary); font-size:14px;
}
.student-account-menu :deep(.el-dropdown-menu__item:focus) { background:var(--color-primary-bg); color:var(--color-primary-dark); }
.student-account-menu :deep(.el-icon) { margin-right:10px; font-size:18px; color:var(--color-primary); }
</style>
