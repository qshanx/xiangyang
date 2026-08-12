import type { Router } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import type { UserRole } from '@/types'

/** 简化角色 → 后端实际角色 映射 */
const roleToBackendRoles: Record<UserRole, string[]> = {
  student: ['student'],
  parent: ['parent'],
  teacher: ['teacher'],
  admin: ['admin_super', 'admin_authorized', 'admin_regular'],
}

function hasRequiredRole(selectedRole: UserRole, routeRoles: string[]): boolean {
  const allowedRoles = roleToBackendRoles[selectedRole] || [selectedRole]
  return routeRoles.some(r => allowedRoles.includes(r))
}

/** 根据角色获取默认首页 */
function getDefaultRoute(role: UserRole): string {
  const map: Record<UserRole, string> = {
    student: '/student/dashboard',
    parent: '/parent/dashboard',
    teacher: '/teacher/dashboard',
    admin: '/teacher/dashboard',
  }
  return map[role] || '/'
}

export function setupGuards(router: Router) {
  router.beforeEach(async (to, _from, next) => {
    // 取最深匹配路由的 meta（用于 title）
    const route = to.matched?.[to.matched.length - 1] || to
    const title = route.meta?.title
    document.title = title ? `${title} - 向阳学力` : '向阳学力'

    // 判断是否公开（递归向上）
    const isPublic = to.matched.some((r) => r.meta?.isPublic)

    if (isPublic) {
      next()
      return
    }

    // ── 认证检查 ──
    const authStore = useAuthStore()

    if (!authStore.isLoggedIn) {
      next({ path: '/login', query: { redirect: to.fullPath } })
      return
    }

    // ── 角色校验：收集所有匹配路由 meta.roles（父路由和当前路由） ──
    const routeRoles = new Set<string>()
    for (const record of to.matched) {
      const roles = record.meta?.roles as string[] | undefined
      if (roles && roles.length > 0) {
        roles.forEach(r => routeRoles.add(r))
      }
    }

    if (routeRoles.size > 0) {
      const userRole = authStore.selectedRole
      if (!hasRequiredRole(userRole, [...routeRoles])) {
        // 无权限，重定向到该角色的首页
        next(getDefaultRoute(userRole))
        return
      }
    }

    next()
  })
}
