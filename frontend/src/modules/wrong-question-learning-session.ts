import { questionSessionAdapter, type SessionTarget, type SessionSnapshot, type LearningPhase, type LearningAction } from './wrong-question-session-adapters.ts'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from './auth-session.ts'
import type { Rect } from './photo-study.ts'
export { questionLearningSteps } from './wrong-question-session-adapters.ts'
export type { LearningPhase, LearningAction } from './wrong-question-session-adapters.ts'
// Session completion is not a claim of correction or long-term mastery.
export const questionLearningCompletionMessage = '做得好，你完成了这次练习！下次先读清条件，独立作答后再检查答案和理由。'

type Pending = { requestId: string; message: string; stage: LearningPhase; imageId?: number; imagePending?: boolean }
export type LearningIntent = { path: string; body: any; stream: boolean; preserveComposer?: boolean; submittedAnswer?: { questionId: string; requestId: string; fromComposer?: true } }
export function isSamePhotoPracticeRequest(local: LearningIntent, remote: { requestId: string; action: string }): boolean {
  return local.path === '/action' && local.body?.requestId === remote.requestId && local.body?.action === remote.action
}
// Prepared transport bytes only; coaching state and assessment remain server-owned.
type IntentImages = { scope: string; files: Record<string, Blob> }
type IntentImageStore = { put(key: string, value: IntentImages): Promise<void>; get(key: string): Promise<IntentImages | undefined>; remove(key: string): Promise<void>; clearScope(scope: string): Promise<void> }

let imageDatabase: Promise<IDBDatabase> | undefined
function openImages() {
  return imageDatabase ||= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('xiangyang-question-intents', 1)
    request.onupgradeneeded = () => { const store = request.result.createObjectStore('images'); store.createIndex('scope', 'scope') }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => { imageDatabase = undefined; reject(request.error) }
  })
}
async function imagesTransaction<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore, result: (value: T) => void) => void): Promise<T> {
  const db = await openImages()
  return new Promise<T>((resolve, reject) => {
    const transaction = db.transaction('images', mode)
    let result: T
    transaction.oncomplete = () => resolve(result)
    transaction.onabort = transaction.onerror = () => reject(transaction.error || new Error('图片暂存事务未完成'))
    work(transaction.objectStore('images'), value => { result = value })
  })
}
const browserImages: IntentImageStore = {
  put: (key, value) => imagesTransaction<void>('readwrite', store => { store.put(value, key) }),
  get: key => imagesTransaction<IntentImages | undefined>('readonly', (store, result) => { const request = store.get(key); request.onsuccess = () => result(request.result) }),
  remove: key => imagesTransaction<void>('readwrite', store => { store.delete(key) }),
  clearScope: scope => imagesTransaction<void>('readwrite', store => {
    const request = store.index('scope').openCursor(IDBKeyRange.only(scope))
    request.onsuccess = () => { const cursor = request.result; if (cursor) { cursor.delete(); cursor.continue() } }
  }),
}
function localActor() {
  try {
    const token = globalThis.localStorage?.getItem('xy-token') || globalThis.localStorage?.getItem('token') || globalThis.sessionStorage?.getItem('xy-token') || globalThis.sessionStorage?.getItem('token') || ''
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
    return Number.isSafeInteger(payload.sub) && payload.sub > 0 ? `${payload.sub}:${payload.activeRole || ''}` : null
  } catch { return null }
}
export function captureImageTransferIdentity() {
  const actor = localActor(), epoch = captureSessionEpoch()
  return () => isSessionEpochCurrent(epoch) && actor === localActor()
}
const imageOwners = new Map<Storage, { scope: string; actor: string | null; active: boolean; store: IntentImageStore; keys: Set<string> }>()
subscribeSessionEpoch(() => {
  for (const [storage, owner] of imageOwners) {
    owner.active = false
    try { storage.removeItem('question-learning-intent-owner'); for (const key of owner.keys) { storage.removeItem(key + ':pending'); storage.removeItem(key + ':intent') } } catch {}
    void owner.store.clearScope(owner.scope).catch(() => undefined)
  }
  imageOwners.clear()
})
function imageOwner(storage: Storage, uuid: () => string, store: IntentImageStore) {
  const actor = localActor(), existing = imageOwners.get(storage)
  if (existing?.active && existing.actor === actor) return existing
  if (existing) existing.active = false
  let saved: any
  try { saved = JSON.parse(storage.getItem('question-learning-intent-owner') || 'null') } catch {}
  const sameActor = actor !== null && saved?.actor === actor
  if (saved?.scope && !sameActor) void store.clearScope(saved.scope).catch(() => undefined)
  const owner = { scope: saved?.scope && sameActor ? saved.scope : uuid(), actor, active: true, store, keys: new Set<string>() }
  try { storage.setItem('question-learning-intent-owner', JSON.stringify({ scope: owner.scope, actor })) } catch {}
  imageOwners.set(storage, owner)
  return owner
}

export type PhotoCaptureUpload = { file: File; requestId: string; cameraRect?: Rect }
/** Capture uses the same identity/Blob owner, but has a batch of page receipts. */
export function createPhotoCaptureUploads(batchId: string, storage: Storage = sessionStorage, uuid = () => crypto.randomUUID(), images: IntentImageStore = browserImages) {
  const owner = imageOwner(storage, uuid, images), key = `photo-capture-upload:${batchId}`, createdEpoch = captureSessionEpoch()
  owner.keys.add(key)
  let generation = 0, disposed = false
  const current = (epoch: number, revision: number) => !disposed && owner.active && generation === revision && isSessionEpochCurrent(epoch) && owner.actor === localActor()
  const read = () => JSON.parse(storage.getItem(key + ':pending') || 'null')
  async function clear() {
    generation++
    let value: any
    try { value = read() } catch {}
    storage.removeItem(key + ':pending')
    if (value?.imageKey) await images.remove(value.imageKey).catch(() => undefined)
  }
  return {
    isCurrent: () => !disposed && owner.active && isSessionEpochCurrent(createdEpoch) && owner.actor === localActor(),
    async save(uploads: PhotoCaptureUpload[]) {
      if (!uploads.length) { await clear(); return }
      const epoch = captureSessionEpoch(), revision = ++generation, previous = read(), imageKey = `${owner.scope}:${key}:${uuid()}`
      const records = uploads.map(({ file, requestId, cameraRect }) => ({ requestId, cameraRect, name: file.name, type: file.type, size: file.size, lastModified: file.lastModified }))
      const metadata = { owner: owner.scope, imageKey, records }
      try {
        if (!current(epoch, revision)) throw new Error('拍题登录身份已变化，已停止上传。')
        storage.setItem('question-learning-intent-owner', JSON.stringify({ scope: owner.scope, actor: owner.actor }))
        await images.put(imageKey, { scope: owner.scope, files: Object.fromEntries(uploads.map(item => [item.requestId, item.file])) })
        if (!current(epoch, revision)) throw new Error('拍题登录身份已变化，已停止上传。')
        storage.setItem(key + ':pending', JSON.stringify(metadata))
        if (previous?.imageKey && previous.imageKey !== imageKey) await images.remove(previous.imageKey).catch(() => undefined)
        if (!current(epoch, revision)) throw new Error('拍题登录身份已变化，已停止上传。')
      } catch (cause) {
        await images.remove(imageKey).catch(() => undefined)
        // Persist a blocking marker when bytes could not commit. Refresh must
        // not present this selection as saved or silently create a new request.
        if (!previous && current(epoch, revision)) {
          try { storage.setItem(key + ':pending', JSON.stringify({ ...metadata, imageKey: null })) } catch {}
        }
        throw cause
      }
    },
    async restore(): Promise<PhotoCaptureUpload[]> {
      const epoch = captureSessionEpoch(), revision = generation
      let value: any
      try { value = read() } catch { throw new Error('待上传图片记录损坏，已停止重试。请明确移除后重新选择图片。') }
      if (!value) return []
      const blocked = () => new Error('待上传图片或登录身份无法恢复，已停止重试。请恢复本地存储后刷新，或明确移除后重新选择图片。')
      if (value.owner !== owner.scope || !value.imageKey || !Array.isArray(value.records) || !value.records.length || value.records.length > 3) throw blocked()
      const saved = await images.get(value.imageKey).catch(() => { throw blocked() })
      if (!current(epoch, revision)) throw blocked()
      if (!saved || saved.scope !== owner.scope || !saved.files || typeof saved.files !== 'object') throw blocked()
      const uploads: PhotoCaptureUpload[] = []
      for (const item of value.records) {
        if (!item || typeof item !== 'object') throw blocked()
        const blob = saved.files[item.requestId]
        if (typeof item.requestId !== 'string' || !item.requestId || uploads.some(upload => upload.requestId === item.requestId) || !(blob instanceof Blob) || blob.size !== item.size || blob.type !== item.type || typeof item.name !== 'string' || !Number.isFinite(item.lastModified)) throw blocked()
        if (item.cameraRect && !['x', 'y', 'width', 'height'].every(field => Number.isFinite(item.cameraRect[field]) && item.cameraRect[field] >= 0 && item.cameraRect[field] <= 1)) throw blocked()
        uploads.push({ requestId: item.requestId, file: new File([blob], item.name, { type: item.type, lastModified: item.lastModified }), cameraRect: item.cameraRect })
      }
      return uploads
    },
    clear,
    dispose() { disposed = true; generation++ },
  }
}

/** Durable local intent and wire protocol are owned here, not by the two layouts. */
export function createQuestionLearningSession(target: SessionTarget, storage: Storage = sessionStorage, uuid = () => crypto.randomUUID(), images: IntentImageStore = browserImages) {
  const adapter = questionSessionAdapter(target)
  let draftSession: string | null = null
  try { if (target.kind === 'wrong-question') draftSession = storage.getItem('wrong-question-draft-session') } catch {}
  if (target.kind === 'wrong-question' && !draftSession) { draftSession = uuid(); try { storage.setItem('wrong-question-draft-session', draftSession) } catch {} }
  const key = target.kind === 'wrong-question' ? `wrong-question-draft:${draftSession}:${target.id}` : `photo-coach-draft:${target.id}`
  // Legacy wrong-question PendingSend is not a transport intent. Keep the
  // two wire shapes separate while sharing this one identity/Blob owner.
  const intentSuffix = target.kind === 'wrong-question' ? ':intent' : ':pending'
  const owner = imageOwner(storage, uuid, images)
  owner.keys.add(key)
  const drafts: Partial<Record<LearningPhase, string>> = {}
  let snapshot: SessionSnapshot | undefined, pending: Pending | null = null, disposed = false, generation = 0, intentGeneration = 0
  const read = (suffix = '') => { try { return JSON.parse(storage.getItem(key + suffix) || 'null') } catch { return null } }
  Object.assign(drafts, read() || {})
  if (target.kind === 'wrong-question') pending = read(':pending')
  const write = (suffix: string, value: unknown) => { if (value === null) storage.removeItem(key + suffix); else storage.setItem(key + suffix, JSON.stringify(value)) }
  function remember(phase: LearningPhase, text: string) { if (disposed) return; drafts[phase] = text; try { write('', drafts) } catch {} }
  function keepPending(value: Pending | null) { if (disposed) return; pending = value; try { write(':pending', value) } catch {} }
  function accept<T extends SessionSnapshot>(value: T): T | undefined {
    adapter.validate(value)
    if (snapshot && adapter.revision(value) < adapter.revision(snapshot)) return undefined
    snapshot = value
    return value
  }
  function command(action: LearningAction, message: string, options: { stage?: LearningPhase; targetStage?: LearningPhase; requestId?: string; imageId?: number; questionId?: string } = {}) {
    const stage = options.stage || (snapshot ? adapter.phase(snapshot) : 'guide')
    const requestId = options.requestId || (action === 'send' && pending?.stage === stage && pending.message === message ? pending.requestId : uuid())
    return adapter.command(action, { ...options, stage, requestId, message }, snapshot)
  }
  function completionCommand(targetStage?: LearningPhase) {
    const saved = read(':completion')
    if (saved?.action === (target.kind === 'wrong-question' ? 'conversation_complete' : 'complete')) return saved
    const body = targetStage ? command('complete', '', { targetStage }) : command('complete', '')
    write(':completion', body)
    return body
  }
  async function persistIntent(intent: LearningIntent) {
    const ticket = capture(), revision = ++intentGeneration, fields: Record<string, unknown> = {}, files: Record<string, Blob> = {}
    const valid = () => current(ticket) && owner.active && revision === intentGeneration
    const previous = read(intentSuffix)
    const multipart = intent.body instanceof FormData
    const imageKey = multipart ? `${owner.scope}:${key}:${uuid()}` : undefined
    try {
      if (!valid()) return false
      if (multipart) {
        // A transient constructor storage failure must not make a later image
        // save claim refresh recovery without its stable owner metadata.
        storage.setItem('question-learning-intent-owner', JSON.stringify({ scope: owner.scope, actor: owner.actor }))
        for (const [name, value] of intent.body.entries()) {
          if (typeof value === 'string') fields[name] = value
          else { files[name] = value; fields[name] = { name: value.name, type: value.type, size: value.size, lastModified: value.lastModified } }
        }
        // A successful IndexedDB transaction, not an in-memory Blob, gates upload.
        await images.put(imageKey!, { scope: owner.scope, files })
      }
      if (!valid()) { if (imageKey) await images.remove(imageKey); return false }
      write(intentSuffix, { ...intent, body: multipart ? fields : intent.body, multipart, owner: owner.scope, imageKey })
      if (previous?.imageKey && previous.imageKey !== imageKey) void images.remove(previous.imageKey).catch(() => undefined)
      return true
    } catch (error) {
      if (imageKey) await images.remove(imageKey).catch(() => undefined)
      // Failed Blob persistence must not turn its saved caption into a text
      // request after refresh. This marker is not an uploadable intent.
      if (target.kind === 'photo-session' && multipart && valid()) {
        try {
          write(intentSuffix, { ...intent, body: fields, multipart: true, owner: owner.scope, imageKey: null, imageUnavailable: true })
          if (previous?.imageKey) await images.remove(previous.imageKey).catch(() => undefined)
        } catch {}
      }
      throw error
    }
  }
  async function restoreIntent(): Promise<LearningIntent | null> {
    const ticket = capture(), revision = intentGeneration
    const value = read(intentSuffix)
    if (!value || !['/action', '/image', '/reflection'].includes(value.path)) return null
    if (value.owner && value.owner !== owner.scope) {
      // An attachment caption must remain blocked on later refreshes too;
      // only explicit discard/reselection may abandon its missing attachment.
      if (target.kind !== 'wrong-question' && !value.multipart) write(intentSuffix, null)
      if (value.multipart || target.kind === 'wrong-question' && value.body?.imageId) throw new Error('待发送图片的登录身份已变化或无法确认，已停止重试。请明确重新选择图片。')
      return null
    }
    if (value.multipart) {
      if (value.imageUnavailable) throw new Error('待发送图片尚未保存，已停止重试。请明确放弃后继续，或重新选择图片。')
      let saved: IntentImages | undefined
      if (value.imageKey) {
        try { saved = await images.get(value.imageKey) } catch { throw new Error('无法读取待发送图片，已停止重试。请恢复浏览器本地存储后刷新，或明确重新选择图片。') }
        if (!current(ticket) || !owner.active || revision !== intentGeneration) return null
        if (!saved || saved.scope !== owner.scope) throw new Error('待发送图片记录不完整，已停止重试。请恢复浏览器本地存储后刷新，或明确重新选择图片。')
      }
      const form = new FormData()
      for (const [name, item] of Object.entries(value.body) as Array<[string, any]>) {
        if (typeof item === 'string') form.set(name, item)
        else if (value.imageKey) {
          const blob = saved?.files[name]
          if (!blob || blob.size !== item.size || blob.type !== item.type) throw new Error('待发送图片记录不完整，已停止重试；未替换原图。')
          form.set(name, new File([blob], item.name, { type: item.type, lastModified: item.lastModified }))
        } else { // Read-only compatibility for previously saved small data-URL intents.
          const bytes = Uint8Array.from(atob(item.data.split(',')[1]), char => char.charCodeAt(0)); form.set(name, new File([bytes], item.name, { type: item.type }))
        }
      }
      value.body = form
    }
    if (!current(ticket) || !owner.active || revision !== intentGeneration) return null
    return { path: value.path, body: value.body, stream: value.stream === true, ...(typeof value.preserveComposer === 'boolean' ? { preserveComposer: value.preserveComposer } : {}), ...(typeof value.submittedAnswer?.questionId === 'string' && typeof value.submittedAnswer.requestId === 'string' ? { submittedAnswer: { questionId: value.submittedAnswer.questionId, requestId: value.submittedAnswer.requestId, ...(value.submittedAnswer.fromComposer === true ? { fromComposer: true } : {}) } } : {}) }
  }
  function clearIntent() {
    intentGeneration++
    const value = read(intentSuffix)
    write(intentSuffix, null)
    return value?.imageKey ? images.remove(value.imageKey).catch(() => undefined) : Promise.resolve()
  }
  function capture() { return { epoch: captureSessionEpoch(), generation } }
  function current(ticket: ReturnType<typeof capture>) { return !disposed && ticket.generation === generation && isSessionEpochCurrent(ticket.epoch) && owner.actor === localActor() }
  const operations = new Set<AbortController>()
  function stop() { generation++; for (const operation of operations) operation.abort(); operations.clear() }
  /** A response/progress callback only runs while its conversation identity is current. */
  async function perform<T, P = never>(task: (signal: AbortSignal, publish: (progress: P) => void) => Promise<T>, hooks: {
    complete: (value: T) => void | Promise<void>; progress?: (value: P) => void
    failed?: (error: any) => void | Promise<void>; settled?: () => void | Promise<void>; replace?: boolean
  }) {
    if (disposed) return false
    if (hooks.replace) stop()
    const ticket = capture(), controller = new AbortController()
    operations.add(controller)
    try {
      const value = await task(controller.signal, progress => { if (current(ticket) && !controller.signal.aborted) hooks.progress?.(progress) })
      if (!current(ticket) || controller.signal.aborted) return false
      await hooks.complete(value)
      return true
    } catch (error) {
      if (current(ticket) && !controller.signal.aborted) await hooks.failed?.(error)
      return false
    } finally {
      operations.delete(controller)
      if (current(ticket) && !controller.signal.aborted) await hooks.settled?.()
    }
  }
  function clear() { stop(); void clearIntent(); if (target.kind === 'wrong-question') { try { storage.removeItem('wrong-question-draft-session') } catch {} } snapshot = undefined; pending = null; for (const phase of Object.keys(drafts)) delete drafts[phase as LearningPhase]; for (const suffix of ['', ':pending', ':intent', ':cards', ':completion', ':map-reading']) { try { storage.removeItem(key + suffix) } catch {} } }
  return {
    key, accept, command, completionCommand, clearCompletion: () => write(':completion', null), perform, capture, current, stop,
    begin: () => { stop(); return capture() },
    draft: (phase: LearningPhase, fallback = '') => drafts[phase] ?? fallback, remember,
    pending: () => pending, keepPending,
    entryMessage: (phase: LearningPhase) => snapshot ? adapter.entryMessage(phase, snapshot) : '',
    persistIntent, restoreIntent, clearIntent,
    readCards: () => read(':cards') || {}, saveCards: (cards: Record<string, string>) => { try { write(':cards', cards) } catch {} },
    clear, dispose() { stop(); disposed = true },
  }
}
