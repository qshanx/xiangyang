import { canViewProductAnalytics } from '@/modules/product-analytics'
import type { Router } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { teacherWorkspaceV2Enabled } from '@/config/teacher-workspace'
import { teachingClassLoginReturn } from '@/modules/teaching-class-invitation'

const managementRoles = new Set(['admin_super', 'admin_authorized', 'admin_regular'])

function getDefaultRoute(role: string): string {
  if (role === 'student') return '/student/dashboard'
  if (role === 'parent') return '/parent/dashboard'
  if (role === 'teacher') return '/teacher/dashboard'
  if (role === 'admin_quality_reviewer') return '/quality-review'
  if (managementRoles.has(role)) return teacherWorkspaceV2Enabled ? '/teacher/management' : '/teacher/dashboard'
  return '/login'
}

export function setupGuards(router: Router) {
  router.beforeEach(async (to, _from, next) => {
    const route = to.matched?.[to.matched.length - 1] || to
    const title = route.meta?.title
    document.title = title ? `${title} - 向阳学力` : '向阳学力'

    const isPublic = to.matched.some((r) => r.meta?.isPublic)
    const authStore = useAuthStore()
    const redirectToLogin = () => next({
      path: '/login',
      query: { redirect: teachingClassLoginReturn(to.path, to.hash, to.fullPath) },
    })

    if (to.path === '/' && authStore.isLoggedIn) {
      try {
        await authStore.restoreSession()
      } catch {
        next()
        return
      }
      if (authStore.activeRole) {
        next({ path: getDefaultRoute(authStore.activeRole), replace: true })
        return
      }
      authStore.logout()
    }

    if (isPublic) {
      next()
      return
    }

    if (!authStore.isLoggedIn) {
      redirectToLogin()
      return
    }

    try {
      await authStore.restoreSession()
    } catch {
      redirectToLogin()
      return
    }

    if (!authStore.activeRole) {
      authStore.logout()
      redirectToLogin()
      return
    }

    if (to.path === '/teacher/product-analytics' && !canViewProductAnalytics(authStore.activeRole, authStore.permissions)) {
      next(getDefaultRoute(authStore.activeRole))
      return
    }

    if (to.path === '/teacher') {
      next(getDefaultRoute(authStore.activeRole))
      return
    }

    if (teacherWorkspaceV2Enabled) {
      const workspace = [...to.matched]
        .reverse()
        .map(record => record.meta?.workspace)
        .find((value): value is 'teaching' | 'management' => value === 'teaching' || value === 'management')
      if (
        (workspace === 'teaching' && authStore.activeRole !== 'teacher')
        || (workspace === 'management' && !managementRoles.has(authStore.activeRole))
      ) {
        next(getDefaultRoute(authStore.activeRole))
        return
      }
    }

    // Every matched route may narrow its parent's roles; a child cannot widen them.
    if (!to.matched.every((record) => {
      const roles = record.meta?.roles as string[] | undefined
      return !roles?.length || roles.includes(authStore.activeRole)
    })) {
      next(getDefaultRoute(authStore.activeRole))
      return
    }

    if (authStore.activeRole === 'student') {
      const mobile = window.matchMedia('(max-width: 768px)').matches
      if (mobile && to.path === '/student/dashboard' && to.hash !== '#today-learning') {
        next({ path: '/student/ai-teacher', query: to.query, replace: true })
        return
      }
      if (!mobile && to.path === '/student/mobile-tools') {
        next({ path: '/student/dashboard', query: to.query, replace: true })
        return
      }
    }
    next()
  })
}
