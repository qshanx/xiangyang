import { readonly, ref, type DeepReadonly, type Ref } from 'vue'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from './auth-session.ts'

export type ParentSelfAccount = { name: string; phone: string | null; createdAt: string; accountStateVersion: string }
export type ParentSelfAccountState = { status: 'loading' } | { status: 'loaded'; account: ParentSelfAccount } | { status: 'failed' }

const keys = (value: object) => Object.keys(value).sort().join(',')
const isUtc = (value: unknown): value is string => typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(Date.parse(value)).toISOString() === value

export function decodeParentSelfAccount(value: unknown): ParentSelfAccount {
  const body = (value as { data?: unknown } | null)?.data ?? value
  if (!body || typeof body !== 'object' || keys(body) !== 'accountStateVersion,createdAt,name,phone,username') throw new Error('parent_self_account_invalid')
  const account = body as Record<string, unknown>
  if (typeof account.username !== 'string' || !account.username.trim() || typeof account.name !== 'string' || !account.name.trim() || !(account.phone === null || typeof account.phone === 'string') || !isUtc(account.createdAt) || typeof account.accountStateVersion !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(account.accountStateVersion)) throw new Error('parent_self_account_invalid')
  return { name: account.name, phone: account.phone, createdAt: account.createdAt, accountStateVersion: account.accountStateVersion }
}

export function createParentSelfAccountResource(load: (signal: AbortSignal) => Promise<unknown>) {
  const state = ref<ParentSelfAccountState>({ status: 'loading' }); let controller: AbortController | undefined; let run = 0
  const refresh = () => {
    controller?.abort(); controller = new AbortController(); const current = ++run; const epoch = captureSessionEpoch(); state.value = { status: 'loading' }
    void load(controller.signal).then(value => {
      if (current !== run || controller?.signal.aborted || !isSessionEpochCurrent(epoch)) return
      state.value = { status: 'loaded', account: decodeParentSelfAccount(value) }
    }).catch(() => { if (current === run && !controller?.signal.aborted && isSessionEpochCurrent(epoch)) state.value = { status: 'failed' } })
  }
  const unsubscribe = subscribeSessionEpoch(() => { ++run; controller?.abort(); state.value = { status: 'failed' } })
  return { state: readonly(state) as DeepReadonly<Ref<ParentSelfAccountState>>, refresh, dispose: () => { ++run; controller?.abort(); unsubscribe() } }
}
