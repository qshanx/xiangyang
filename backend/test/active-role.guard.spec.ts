import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { ForbiddenException } from '@nestjs/common'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { ActiveRoleGuard } from '../src/auth/guards/active-role.guard'

function context(user: unknown) {
  return {
    getHandler: () => 'handler',
    getClass: () => 'controller',
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as any
}

function reflector(requiredRole: string | undefined, isPublic = false) {
  return {
    getAllAndOverride: (key: string) => key === 'isPublic' ? isPublic : requiredRole,
  } as any
}

test('role controller accepts only the role bound to the current token', () => {
  const guard = new ActiveRoleGuard(reflector('parent'))

  assert.equal(guard.canActivate(context({
    activeRole: 'parent',
    availableRoles: ['student', 'parent'],
    roles: ['parent'],
  })), true)

  assert.throws(() => guard.canActivate(context({
    activeRole: 'student',
    availableRoles: ['student', 'parent'],
    roles: ['student'],
  })), ForbiddenException)
})

test('role controller fails closed when activeRole is missing even if roles contains the target role', () => {
  const guard = new ActiveRoleGuard(reflector('student'))

  assert.throws(() => guard.canActivate(context({ roles: ['student'] })), ForbiddenException)
})

test('public routes are not forced through active-role authorization', () => {
  const guard = new ActiveRoleGuard(reflector('student', true))
  assert.equal(guard.canActivate(context(undefined)), true)
})

test('every student and parent HTTP controller declares its required active role', () => {
  const controllers = [
    ['src/parent/parent-learning-projection.controller.ts', 'parent'],
    ['src/family-learning/family-learning.controller.ts', 'parent'],
    ['src/student-v2/student-v2.controller.ts', 'student'],
    ['src/student/student-paper-assessment.controller.ts', 'student'],
    ['src/student/student-learning-round.controller.ts', 'student'],
    ['src/student/student-learning-projection.controller.ts', 'student'],
    ['src/student/student-course-progress.controller.ts', 'student'],
    ['src/student/student-wrong-question-book.controller.ts', 'student'],
    ['src/student/student-wrong-question-lifecycle.controller.ts', 'student'],
    ['src/student/student-course-journey.controller.ts', 'student'],
    ['src/student/student-today-learning.controller.ts', 'student'],
    ['src/student/student.controller.ts', 'student'],
    ['src/student/student-wrong-question-legacy-mastery.controller.ts', 'student'],
  ] as const

  for (const [file, role] of controllers) {
    const source = readFileSync(resolve(process.cwd(), file), 'utf8')
    assert.match(source, new RegExp(`@ActiveRole\\('${role}'\\)`), file)
  }
  const familySource = readFileSync(resolve(process.cwd(), 'src/family-learning/family-learning.controller.ts'), 'utf8')
  assert.match(familySource, /@ActiveRole\('student'\)/)
})
