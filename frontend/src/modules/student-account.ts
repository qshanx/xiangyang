import { readonly, ref, type DeepReadonly, type Ref } from 'vue'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from './auth-session.ts'

export type StudentAccount = Readonly<{
  username: string
  name: string
  maskedPhone: string | null
  createdAt: string
  accountStateVersion: string
  avatarPreset: StudentAvatarPreset
  capabilities: Readonly<{ canEditDisplayName: true; canChangePassword: true; canEditPhone: false; canEditEnrollment: false }>
  enrollment: Readonly<
    | { status: 'available'; gradeRef: string | null; gradeName: string | null; schoolName: string | null; enrollmentDate: string | null; viewVersion: string }
    | { status: 'missing'; messageCode: 'student_profile_not_created'; viewVersion: string }
    | { status: 'unavailable'; reasonCode: 'grade_reference_invalid'; messageCode: 'student_enrollment_temporarily_unavailable'; viewVersion: string | null }
  >
}>
export type StudentAvatarPreset = 'sun' | 'book' | 'rocket' | 'pencil' | 'leaf' | 'star' | 'planet' | 'music' | 'ball'

export type StudentAccountState =
  | { status: 'loading' }
  | { status: 'loaded'; account: StudentAccount }
  | { status: 'failed'; message: string }

export type MutationState =
  | { status: 'idle' }
  | { status: 'saving' }
  | { status: 'succeeded'; message: string }
  | { status: 'failed'; message: string }

export type StudentDisplayNameUpdate = Readonly<{
  schemaVersion: 1
  displayName: string
  expectedAccountStateVersion: string
}>

export type StudentPasswordChange = Readonly<{
  schemaVersion: 1
  oldPassword: string
  newPassword: string
}>

export type StudentAccountClient = Readonly<{
  read: (signal: AbortSignal) => Promise<unknown>
  updateDisplayName: (input: StudentDisplayNameUpdate, idempotencyKey: string, signal: AbortSignal) => Promise<unknown>
  changePassword: (input: StudentPasswordChange, signal: AbortSignal) => Promise<unknown>
}>

type PendingNameUpdate = Readonly<{ displayName: string; accountStateVersion: string; idempotencyKey: string }>

export function decodeStudentAccount(value: unknown): StudentAccount {
  const body = unwrapData(value)
  if (!record(body) || !accountKeys(body)
    || !nonEmptyString(body.username) || !nonEmptyString(body.name) || !utc(body.createdAt)
    || !(body.maskedPhone === null || maskedPhone(body.maskedPhone))
    || !version(body.accountStateVersion) || !capabilities(body.capabilities)) {
    throw new Error('student_account_invalid_response')
  }
  return {
    username: body.username,
    name: body.name,
    maskedPhone: body.maskedPhone,
    createdAt: body.createdAt,
    accountStateVersion: body.accountStateVersion,
    avatarPreset: avatarPreset(body.avatarPreset),
    capabilities: body.capabilities,
    enrollment: decodeEnrollment(body.enrollment),
  }
}

export function createStudentAccountResource(client: StudentAccountClient, createIdempotencyKey = newRequestId) {
  const state = ref<StudentAccountState>({ status: 'loading' })
  const displayNameState = ref<MutationState>({ status: 'idle' })
  const passwordState = ref<MutationState>({ status: 'idle' })
  let readController: AbortController | undefined
  let writeController: AbortController | undefined
  let readSequence = 0
  let writeSequence = 0
  let renderedAccount: StudentAccount | undefined
  let pendingNameUpdate: PendingNameUpdate | undefined

  const refresh = async () => {
    readController?.abort()
    readController = new AbortController()
    const controller = readController
    const sequence = ++readSequence
    const epoch = captureSessionEpoch()
    const observedAccountStateVersion = renderedAccount?.accountStateVersion
    const observedEnrollmentViewVersion = enrollmentViewVersion(renderedAccount)
    state.value = { status: 'loading' }
    try {
      const account = decodeStudentAccount(await client.read(controller.signal))
      if (sequence !== readSequence || controller.signal.aborted || !isSessionEpochCurrent(epoch)) return
      if (observedAccountStateVersion && renderedAccount?.accountStateVersion !== observedAccountStateVersion) return
      if (observedEnrollmentViewVersion !== undefined && enrollmentViewVersion(renderedAccount) !== observedEnrollmentViewVersion) return
      renderedAccount = account
      state.value = { status: 'loaded', account }
    } catch {
      if (sequence === readSequence && !controller.signal.aborted && isSessionEpochCurrent(epoch)) {
        state.value = { status: 'failed', message: '账户资料暂时不可用，请稍后重试。' }
      }
    }
  }

  const updateDisplayName = async (rawDisplayName: string): Promise<boolean> => {
    const account = state.value.status === 'loaded' ? state.value.account : undefined
    const displayName = rawDisplayName.normalize('NFC').trim()
    if (!account || !displayName) {
      displayNameState.value = { status: 'failed', message: '请填写显示姓名。' }
      return false
    }
    const request = pendingNameUpdate
      && pendingNameUpdate.displayName === displayName
      && pendingNameUpdate.accountStateVersion === account.accountStateVersion
      ? pendingNameUpdate
      : { displayName, accountStateVersion: account.accountStateVersion, idempotencyKey: createIdempotencyKey() }
    pendingNameUpdate = request
    writeController?.abort()
    writeController = new AbortController()
    const controller = writeController
    const sequence = ++writeSequence
    const epoch = captureSessionEpoch()
    displayNameState.value = { status: 'saving' }
    try {
      decodeDisplayNameUpdate(await client.updateDisplayName({
        schemaVersion: 1,
        displayName: request.displayName,
        expectedAccountStateVersion: request.accountStateVersion,
      }, request.idempotencyKey, controller.signal))
      if (sequence !== writeSequence || controller.signal.aborted || !isSessionEpochCurrent(epoch)) return false
      pendingNameUpdate = undefined
      displayNameState.value = { status: 'succeeded', message: '显示姓名已保存。' }
      await refresh()
      return true
    } catch (error) {
      if (sequence !== writeSequence || controller.signal.aborted || !isSessionEpochCurrent(epoch)) return false
      const code = responseErrorCode(error)
      if (code === 'account_version_conflict') {
        pendingNameUpdate = undefined
        displayNameState.value = { status: 'failed', message: '资料已在其他会话中更新，请重新确认后再保存。' }
        await refresh()
      } else if (code === 'idempotency_conflict') {
        pendingNameUpdate = undefined
        displayNameState.value = { status: 'failed', message: '本次保存请求冲突，请重新确认姓名后再试。' }
      } else {
        displayNameState.value = { status: 'failed', message: '显示姓名保存失败，请重试。' }
      }
      return false
    }
  }

  const changePassword = async (oldPassword: string, newPassword: string): Promise<boolean> => {
    if (!oldPassword || !newPassword) {
      passwordState.value = { status: 'failed', message: '请填写原密码和新密码。' }
      return false
    }
    writeController?.abort()
    writeController = new AbortController()
    const controller = writeController
    const sequence = ++writeSequence
    const epoch = captureSessionEpoch()
    passwordState.value = { status: 'saving' }
    try {
      await client.changePassword({ schemaVersion: 1, oldPassword, newPassword }, controller.signal)
      if (sequence !== writeSequence || controller.signal.aborted || !isSessionEpochCurrent(epoch)) return false
      passwordState.value = { status: 'succeeded', message: '密码已修改，请重新登录。' }
      return true
    } catch (error) {
      if (sequence !== writeSequence || controller.signal.aborted || !isSessionEpochCurrent(epoch)) return false
      passwordState.value = { status: 'failed', message: passwordError(responseErrorCode(error)) }
      return false
    }
  }

  const clear = () => {
    ++readSequence
    ++writeSequence
    readController?.abort()
    writeController?.abort()
    renderedAccount = undefined
    pendingNameUpdate = undefined
    state.value = { status: 'failed', message: '登录状态已失效，请重新登录。' }
    displayNameState.value = { status: 'idle' }
    passwordState.value = { status: 'idle' }
  }
  const unsubscribe = subscribeSessionEpoch(clear)

  return {
    state: readonly(state) as DeepReadonly<Ref<StudentAccountState>>,
    displayNameState: readonly(displayNameState) as DeepReadonly<Ref<MutationState>>,
    passwordState: readonly(passwordState) as DeepReadonly<Ref<MutationState>>,
    refresh,
    updateDisplayName,
    changePassword,
    clear,
    dispose: () => { clear(); unsubscribe() },
  }
}

function decodeDisplayNameUpdate(value: unknown) {
  const body = unwrapData(value)
  if (!record(body) || !exactKeys(body, ['accountStateVersion']) || !version(body.accountStateVersion)) {
    throw new Error('student_account_invalid_update_response')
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

function enrollmentViewVersion(account: StudentAccount | undefined): string | null | undefined { return account?.enrollment.viewVersion }
function avatarPreset(value: unknown): StudentAvatarPreset {
  return value === 'book' || value === 'rocket' || value === 'pencil' || value === 'leaf' || value === 'star' || value === 'planet' || value === 'music' || value === 'ball' || value === 'sun' ? value : 'sun'
}
function passwordError(code: string | undefined): string {
  if (code === 'current_password_invalid') return '原密码不正确，请重新输入。'
  if (code === 'password_state_conflict') return '密码状态已变化，请重新登录后再试。'
  if (code === 'password_policy_failed' || code === 'account_invalid_request') return '新密码不符合要求，请使用至少 8 位且包含字母和数字的密码。'
  return '密码修改失败，请稍后重试。'
}
function responseErrorCode(error: unknown): string | undefined {
  if (!record(error) || !record(error.response) || !record(error.response.data)) return undefined
  if (typeof error.response.data.code === 'string') return error.response.data.code
  return typeof error.response.data.errorCode === 'string' ? error.response.data.errorCode : undefined
}
function unwrapData(value: unknown): unknown { return record(value) && Object.prototype.hasOwnProperty.call(value, 'data') ? value.data : value }
function capabilities(value: unknown): value is StudentAccount['capabilities'] {
  return record(value) && exactKeys(value, ['canEditDisplayName', 'canChangePassword', 'canEditPhone', 'canEditEnrollment'])
    && value.canEditDisplayName === true && value.canChangePassword === true && value.canEditPhone === false && value.canEditEnrollment === false
}
function record(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype }
function exactKeys(value: Record<string, unknown>, keys: string[]) {
  const actual = Object.keys(value).sort()
  return actual.length === keys.length && actual.every((key, index) => key === [...keys].sort()[index])
}
function accountKeys(value: Record<string, unknown>) {
  const required = ['username', 'name', 'maskedPhone', 'createdAt', 'accountStateVersion', 'capabilities', 'enrollment']
  const actual = Object.keys(value)
  return required.every(key => actual.includes(key))
    && actual.every(key => required.includes(key) || key === 'avatarPreset')
}
function nonEmptyString(value: unknown): value is string { return typeof value === 'string' && value.trim().length > 0 }
function nullableString(value: unknown): value is string | null { return value === null || (typeof value === 'string' && value.trim().length > 0) }
function maskedPhone(value: unknown): value is string { return typeof value === 'string' && /^1[3-9]\d\*{4}\d{4}$/.test(value) }
function nullableGradeRef(value: unknown): value is string | null { return value === null || (typeof value === 'string' && /^grade:[1-9]\d*$/.test(value)) }
function nullableUtc(value: unknown): value is string | null { return value === null || utc(value) }
function utc(value: unknown): value is string { return typeof value === 'string' && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString() === value }
function version(value: unknown): value is string { return typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value) }
function newRequestId(): string { return globalThis.crypto?.randomUUID?.() || `student-account-${Date.now()}-${Math.random().toString(36).slice(2)}` }
