import type { InjectionKey, Ref } from 'vue'

// 移动端入口与桌面顶栏共用布局层的身份切换、退出及安装提醒流程。
export const accountActionsKey: InjectionKey<{
  switchingRole: Ref<boolean>
  roleLabel: (role: string) => string
  switchRole: (event: Event) => Promise<void>
  logout: () => void
}> = Symbol('layout-account-actions')
