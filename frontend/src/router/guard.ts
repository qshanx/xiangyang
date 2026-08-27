import type { Router } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

function getDefaultRoute(role: string): string {
  if (role === 'student') return '/student/dashboard'
  if (role === 'parent') return '/parent/dashboard'
  if (role === 'teacher' || role.startsWith('admin_')) return '/teacher/dashboard'
  return '/login'
}

export function setupGuards(router: Router) {
  router.beforeEach(async (to, _from, next) => {
    const route = to.matched?.[to.matched.length - 1] || to
    const title = route.meta?.title
    document.title = title ? `${title} - 向阳学力` : '向阳学力'

    const isPublic = to.matched.some((r) => r.meta?.isPublic)

    if (isPublic) {
      next()
      return
    }

    const authStore = useAuthStore()

    if (!authStore.isLoggedIn) {
      next({ path: '/login', query: { redirect: to.fullPath } })
      return
    }

    try {
      await authStore.restoreSession()
    } catch {
      next({ path: '/login', query: { redirect: to.fullPath } })
      return
    }

    if (!authStore.activeRole) {
      authStore.logout()
      next({ path: '/login', query: { redirect: to.fullPath } })
      return
    }

    const routeRoles = new Set<string>()
    for (const record of to.matched) {
      const roles = record.meta?.roles as string[] | undefined
      if (roles && roles.length > 0) {
        roles.forEach(r => routeRoles.add(r))
      }
    }

    if (routeRoles.size > 0 && !routeRoles.has(authStore.activeRole)) {
      next(getDefaultRoute(authStore.activeRole))
      return
    }

    next()
  })
}
