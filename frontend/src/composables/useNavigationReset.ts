import { watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'

/**
 * PARAM — 用于在 URL 中携带导航归位标记
 * 左侧菜单点击时添加此参数，页面内部状态检测到后执行 reset
 * 注意：reset 完成后会自动清除此参数，防止刷新时误触发
 */
const NAV_RESET_PARAM = '_navReset'

/**
 * 导航归位工具
 *
 * 所有左侧菜单点击都应调用 navigateTo()，确保：
 * 1. 二级/三级/四级页面能回到一级入口
 * 2. 同一路由点击也能触发内部状态重置
 * 3. 携带 _navReset 参数强制 Vue Router 触发导航
 */
export function useNavigationReset() {
  const router = useRouter()

  function navigateTo(path: string) {
    const resetParam = NAV_RESET_PARAM + '=' + Date.now()
    const separator = path.includes('?') ? '&' : '?'
    const target = path + separator + resetParam
    router.push(target)
  }

  return { navigateTo }
}

/**
 * 在需要内部状态重置的一级页面中调用此函数
 *
 * 例如 KnowledgeBase.vue 等
 * 在 setup 中调用即可监听 _navReset 参数并执行 reset 回调
 *
 * ⚠️ reset 执行后会自动从 URL 中清除 _navReset 参数，
 *    确保浏览器刷新时不会误触发重置。
 */
export function useRouteReset(onReset: () => void) {
  const route = useRoute()
  const router = useRouter()

  watch(
    () => route.query[NAV_RESET_PARAM],
    (val) => {
      if (val) {
        onReset()
        // 清除 _navReset 参数，防止刷新时残留导致误触发
        const query = { ...route.query }
        delete query[NAV_RESET_PARAM]
        router.replace({ query })
      }
    },
  )
}
