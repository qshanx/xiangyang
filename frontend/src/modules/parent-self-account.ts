import { readonly, ref, type DeepReadonly, type Ref } from 'vue'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from './auth-session.ts'

export type ParentSelfAccount = Readonly<{ name: string; phone: string | null; createdAt: string; accountStateVersion: string }>
export type ParentSelfAccountState = { status: 'loading' } | { status: 'loaded'; account: ParentSelfAccount } | { status: 'failed'; message: string }
export type MutationState = { status: 'idle' } | { status: 'saving'; message?: string } | { status: 'succeeded'; message: string } | { status: 'failed'; message: string }
type Field = 'name' | 'phone'
type Update = Readonly<{ name?: string; phone?: string; expectedAccountStateVersion: string }>
type PendingUpdate = Readonly<{ value: string; accountStateVersion: string; idempotencyKey: string }>
export type ParentSelfAccountClient = Readonly<{
  read: (signal: AbortSignal) => Promise<unknown>
  update: (input: Update, idempotencyKey: string, signal: AbortSignal) => Promise<unknown>
  changePassword: (input: { oldPassword: string; newPassword: string }, signal: AbortSignal) => Promise<unknown>
}>

const keys = (value: object) => Object.keys(value).sort().join(',')
const isUtc = (value: unknown): value is string => typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(Date.parse(value)).toISOString() === value
const isVersion = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value)

export function decodeParentSelfAccount(value: unknown): ParentSelfAccount {
  const body = unwrap(value)
  if (!record(body) || keys(body) !== 'accountStateVersion,createdAt,name,phone,username') throw new Error('parent_self_account_invalid')
  if (typeof body.username !== 'string' || !body.username.trim() || typeof body.name !== 'string' || !body.name.trim() || !(body.phone === null || typeof body.phone === 'string') || !isUtc(body.createdAt) || !isVersion(body.accountStateVersion)) throw new Error('parent_self_account_invalid')
  return { name: body.name, phone: body.phone, createdAt: body.createdAt, accountStateVersion: body.accountStateVersion }
}

export function createParentSelfAccountResource(client: ParentSelfAccountClient | ((signal: AbortSignal) => Promise<unknown>), createIdempotencyKey = requestId) {
  const normalizedClient: ParentSelfAccountClient = typeof client === 'function' ? { read: client, update: async () => { throw new Error('parent_self_account_write_unconfigured') }, changePassword: async () => { throw new Error('parent_self_account_write_unconfigured') } } : client
  const state = ref<ParentSelfAccountState>({ status: 'loading' })
  const nameState = ref<MutationState>({ status: 'idle' })
  const phoneState = ref<MutationState>({ status: 'idle' })
  const passwordState = ref<MutationState>({ status: 'idle' })
  let readController: AbortController | undefined
  let writeController: AbortController | undefined
  let readSequence = 0
  let writeSequence = 0
  const pending: Partial<Record<Field, PendingUpdate>> = {}

  const refresh = async () => {
    readController?.abort(); readController = new AbortController()
    const controller = readController; const sequence = ++readSequence; const epoch = captureSessionEpoch()
    state.value = { status: 'loading' }
    try {
      const account = decodeParentSelfAccount(await normalizedClient.read(controller.signal))
      if (sequence === readSequence && !controller.signal.aborted && isSessionEpochCurrent(epoch)) state.value = { status: 'loaded', account }
    } catch {
      if (sequence === readSequence && !controller.signal.aborted && isSessionEpochCurrent(epoch)) state.value = { status: 'failed', message: '账户信息暂不可用。' }
    }
  }

  const updateField = async (field: Field, value: string): Promise<boolean> => {
    const account = state.value.status === 'loaded' ? state.value.account : undefined
    const fieldState = field === 'name' ? nameState : phoneState
    if (!account) { fieldState.value = { status: 'failed', message: '请先重新加载账户信息。' }; return false }
    const current = field === 'name' ? account.name : account.phone
    if (value === (current ?? '')) { fieldState.value = { status: 'succeeded', message: '没有需要保存的更改。' }; return true }
    const prior = pending[field]
    const request = prior && prior.value === value && prior.accountStateVersion === account.accountStateVersion ? prior : { value, accountStateVersion: account.accountStateVersion, idempotencyKey: createIdempotencyKey() }
    pending[field] = request
    writeController?.abort(); writeController = new AbortController()
    const controller = writeController; const sequence = ++writeSequence; const epoch = captureSessionEpoch()
    fieldState.value = { status: 'saving' }
    try {
      decodeUpdate(await normalizedClient.update({ [field]: value, expectedAccountStateVersion: request.accountStateVersion }, request.idempotencyKey, controller.signal))
      if (sequence !== writeSequence || controller.signal.aborted || !isSessionEpochCurrent(epoch)) return false
      delete pending[field]
      fieldState.value = { status: 'succeeded', message: '已保存。' }
      await refresh()
      return true
    } catch (error) {
      if (sequence !== writeSequence || controller.signal.aborted || !isSessionEpochCurrent(epoch)) return false
      if (errorCode(error) === 'account_version_conflict' || errorCode(error) === 'idempotency_conflict') {
        delete pending[field]
        fieldState.value = { status: 'failed', message: '资料已变化，请确认最新内容后再保存。' }
        await refresh()
      } else fieldState.value = { status: 'failed', message: '保存失败，请重试。' }
      return false
    }
  }

  const changePassword = async (oldPassword: string, newPassword: string): Promise<boolean> => {
    if (!oldPassword || !newPassword) { passwordState.value = { status: 'failed', message: '请填写原密码和新密码。' }; return false }
    writeController?.abort(); writeController = new AbortController()
    const controller = writeController; const sequence = ++writeSequence; const epoch = captureSessionEpoch()
    passwordState.value = { status: 'saving' }
    try {
      decodePassword(await normalizedClient.changePassword({ oldPassword, newPassword }, controller.signal))
      if (sequence === writeSequence && !controller.signal.aborted && isSessionEpochCurrent(epoch)) passwordState.value = { status: 'succeeded', message: '密码已修改，请重新登录。' }
      return true
    } catch (error) {
      if (sequence === writeSequence && !controller.signal.aborted && isSessionEpochCurrent(epoch)) passwordState.value = { status: 'failed', message: errorCode(error) === 'account_invalid_credentials' ? '原密码不正确，请重新输入。' : '密码修改失败，请稍后重试。' }
      return false
    }
  }

  const clear = () => {
    ++readSequence; ++writeSequence; readController?.abort(); writeController?.abort()
    delete pending.name; delete pending.phone
    state.value = { status: 'failed', message: '登录状态已失效，请重新登录。' }; nameState.value = { status: 'idle' }; phoneState.value = { status: 'idle' }; passwordState.value = { status: 'idle' }
  }
  const unsubscribe = subscribeSessionEpoch(clear)
  return { state: readonly(state) as DeepReadonly<Ref<ParentSelfAccountState>>, nameState: readonly(nameState) as DeepReadonly<Ref<MutationState>>, phoneState: readonly(phoneState) as DeepReadonly<Ref<MutationState>>, passwordState: readonly(passwordState) as DeepReadonly<Ref<MutationState>>, refresh, updateName: (value: string) => updateField('name', value), updatePhone: (value: string) => updateField('phone', value), changePassword, clear, dispose: () => { clear(); unsubscribe() } }
}

function decodeUpdate(value: unknown) { const body = unwrap(value); if (!record(body) || keys(body) !== 'accountStateVersion' || !isVersion(body.accountStateVersion)) throw new Error('parent_self_account_invalid_update') }
function decodePassword(value: unknown) { const body = unwrap(value); if (!record(body) || keys(body) !== 'changed' || body.changed !== true) throw new Error('parent_self_account_invalid_password') }
function unwrap(value: unknown): unknown { return record(value) && Object.prototype.hasOwnProperty.call(value, 'data') ? value.data : value }
function record(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype }
function errorCode(error: unknown): string | undefined { return record(error) && record(error.response) && record(error.response.data) ? typeof error.response.data.code === 'string' ? error.response.data.code : typeof error.response.data.errorCode === 'string' ? error.response.data.errorCode : undefined : undefined }
function requestId() { return globalThis.crypto?.randomUUID?.() || `parent-account-${Date.now()}-${Math.random().toString(36).slice(2)}` }
