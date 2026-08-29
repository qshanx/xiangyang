export type StudentAccount = Readonly<{
  username: string
  name: string
  maskedPhone: string | null
  enrollment: Readonly<
    | { status: 'available'; gradeName: string | null; schoolName: string | null }
    | { status: 'missing' }
  >
}>

export function decodeStudentAccount(value: unknown): StudentAccount {
  if (!record(value) || !exactKeys(value, ['username', 'name', 'maskedPhone', 'enrollment'])
    || !nonEmptyString(value.username) || !nonEmptyString(value.name)
    || !(value.maskedPhone === null || maskedPhone(value.maskedPhone))) {
    throw new Error('student_account_invalid_response')
  }
  return {
    username: value.username,
    name: value.name,
    maskedPhone: value.maskedPhone,
    enrollment: decodeEnrollment(value.enrollment),
  }
}

function decodeEnrollment(value: unknown): StudentAccount['enrollment'] {
  if (!record(value) || typeof value.status !== 'string') throw new Error('student_account_invalid_enrollment')
  if (value.status === 'missing' && exactKeys(value, ['status'])) return { status: 'missing' }
  if (value.status === 'available' && exactKeys(value, ['status', 'gradeName', 'schoolName'])
    && nullableString(value.gradeName) && nullableString(value.schoolName)) {
    return { status: 'available', gradeName: value.gradeName, schoolName: value.schoolName }
  }
  throw new Error('student_account_invalid_enrollment')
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
