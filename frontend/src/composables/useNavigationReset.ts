import { readonly, ref } from 'vue'
import { useRouter } from 'vue-router'

/**
 * 左侧导航的重置版本。布局以它作为 router-view key，保证重复点击
 * 当前入口时重新挂载页面，而不把实现细节泄漏到地址栏。
 */
const navigationResetVersion = ref(0)

/**
 * 导航归位工具
 *
 * 所有左侧菜单点击都应调用 navigateTo()，确保：
 * 1. 二级/三级/四级页面能回到一级入口
 * 2. 同一路由点击也能触发内部状态重置
 * 3. 不污染浏览器地址或历史记录
 */
export function useNavigationReset() {
  const router = useRouter()

  function navigateTo(path: string) {
    navigationResetVersion.value += 1
    void router.push(path)
  }

  return { navigateTo, navigationResetVersion: readonly(navigationResetVersion) }
}
