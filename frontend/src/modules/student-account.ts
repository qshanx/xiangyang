export type StudentAccount = Readonly<{
  username: string
  name: string
  maskedPhone: string | null
  accountStateVersion: string
  capabilities: Readonly<{ canEditDisplayName: true; canChangePassword: true; canEditPhone: false; canEditEnrollment: false }>
  enrollment: Readonly<
    | { status: 'available'; gradeRef: string | null; gradeName: string | null; schoolName: string | null; enrollmentDate: string | null; viewVersion: string }
    | { status: 'missing'; messageCode: 'student_profile_not_created'; viewVersion: string }
    | { status: 'unavailable'; reasonCode: 'grade_reference_invalid'; messageCode: 'student_enrollment_temporarily_unavailable'; viewVersion: string | null }
  >
}>

export function decodeStudentAccount(value: unknown): StudentAccount {
  if (!record(value) || !exactKeys(value, ['username', 'name', 'maskedPhone', 'accountStateVersion', 'capabilities', 'enrollment'])
    || !nonEmptyString(value.username) || !nonEmptyString(value.name)
    || !(value.maskedPhone === null || maskedPhone(value.maskedPhone))
    || !version(value.accountStateVersion) || !capabilities(value.capabilities)) {
    throw new Error('student_account_invalid_response')
  }
  return {
    username: value.username,
    name: value.name,
    maskedPhone: value.maskedPhone,
    accountStateVersion: value.accountStateVersion,
    capabilities: value.capabilities,
    enrollment: decodeEnrollment(value.enrollment),
  }
}

function decodeEnrollment(value: unknown): StudentAccount['enrollment'] {
  if (!record(value) || typeof value.status !== 'string') throw new Error('student_account_invalid_enrollment')
  if (value.status === 'missing' && exactKeys(value, ['status', 'messageCode', 'viewVersion'])
    && value.messageCode === 'student_profile_not_created' && version(value.viewVersion)) {
    return { status: 'missing', messageCode: value.messageCode, viewVersion: value.viewVersion }
  }
  if (value.status === 'unavailable' && exactKeys(value, ['status', 'reasonCode', 'messageCode', 'viewVersion'])
    && value.reasonCode === 'grade_reference_invalid' && value.messageCode === 'student_enrollment_temporarily_unavailable'
    && (value.viewVersion === null || version(value.viewVersion))) {
    return { status: 'unavailable', reasonCode: value.reasonCode, messageCode: value.messageCode, viewVersion: value.viewVersion }
  }
  if (value.status === 'available' && exactKeys(value, ['status', 'gradeRef', 'gradeName', 'schoolName', 'enrollmentDate', 'viewVersion'])
    && nullableGradeRef(value.gradeRef) && nullableString(value.gradeName) && nullableString(value.schoolName)
    && nullableUtc(value.enrollmentDate) && version(value.viewVersion)) {
    return { status: 'available', gradeRef: value.gradeRef, gradeName: value.gradeName, schoolName: value.schoolName, enrollmentDate: value.enrollmentDate, viewVersion: value.viewVersion }
  }
  throw new Error('student_account_invalid_enrollment')
}

function capabilities(value: unknown): value is StudentAccount['capabilities'] {
  return record(value) && exactKeys(value, ['canEditDisplayName', 'canChangePassword', 'canEditPhone', 'canEditEnrollment'])
    && value.canEditDisplayName === true && value.canChangePassword === true && value.canEditPhone === false && value.canEditEnrollment === false
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype
}

function exactKeys(value: Record<string, unknown>, keys: string[]) {
  const actual = Object.keys(value).sort()
  return actual.length === keys.length && actual.every((key, index) => key === [...keys].sort()[index])
}

function nonEmptyString(value: unknown): value is string { return typeof value === 'string' && value.trim().length > 0 }
function nullableString(value: unknown): value is string | null { return value === null || (typeof value === 'string' && value.trim().length > 0) }
function maskedPhone(value: unknown): value is string { return typeof value === 'string' && /^1[3-9]\d\*{4}\d{4}$/.test(value) }
function nullableGradeRef(value: unknown): value is string | null { return value === null || (typeof value === 'string' && /^grade:[1-9]\d*$/.test(value)) }
function nullableUtc(value: unknown): value is string | null { return value === null || (typeof value === 'string' && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString() === value) }
function version(value: unknown): value is string { return typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value) }
