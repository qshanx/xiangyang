import * as assert from 'node:assert/strict'
import { test } from 'node:test'

type Recovery = 'reopen-receipt' | 'reclaim-generation'
type Generation = { status: 'building' | 'failed' | 'ready'; hasArtifacts: boolean }
type Receipt =
  | { status: 'accepted' }
  | { status: 'building'; generation: number; lease: 'live' | 'crashed' | 'expired'; wroteOnThisClaim: boolean }
  | { status: 'ready'; generation: number }
type State = {
  receipt: Receipt
  generations: Generation[]
  claims: number
  currentReadyGeneration: number
}
type Transition = { action: string; next: State } | { action: 'writeArtifacts'; violation: string }

const maxClaims = 3
const initial: State = { receipt: { status: 'accepted' }, generations: [], claims: 0, currentReadyGeneration: 0 }

function* transitions(state: State, recovery: Recovery): Generator<Transition> {
  const { receipt, claims } = state
  if (receipt.status === 'accepted') {
    yield {
      action: 'beginReceiptBound',
      next: {
        ...state,
        receipt: { status: 'building', generation: state.generations.length + 1, lease: 'live', wroteOnThisClaim: false },
        generations: [...state.generations, { status: 'building', hasArtifacts: false }],
        claims: claims + 1,
      },
    }
    return
  }
  if (receipt.status === 'ready') return

  const index = receipt.generation - 1
  const generation = state.generations[index]
  if (receipt.lease === 'live') {
    if (claims < maxClaims) {
      yield { action: 'worker中断', next: { ...state, receipt: { ...receipt, lease: 'crashed' } } }
    }
    if (!receipt.wroteOnThisClaim) {
      if (generation.hasArtifacts) {
        yield { action: 'writeArtifacts', violation: '重试复写同一 generation 的不可变产物' }
      } else {
        yield {
          action: 'writeArtifacts',
          next: {
            ...state,
            receipt: { ...receipt, wroteOnThisClaim: true },
            generations: [...state.generations.slice(0, index), { ...generation, hasArtifacts: true }],
          },
        }
      }
    } else {
      yield {
        action: 'promoteDocument',
        next: {
          ...state,
          receipt: { status: 'ready', generation: receipt.generation },
          generations: [...state.generations.slice(0, index), { ...generation, status: 'ready' }],
          currentReadyGeneration: receipt.generation,
        },
      }
    }
  } else if (receipt.lease === 'crashed') {
    yield { action: '租约到期', next: { ...state, receipt: { ...receipt, lease: 'expired' } } }
  } else if (recovery === 'reclaim-generation') {
    yield {
      action: 'reclaimReceiptBound',
      next: { ...state, claims: claims + 1, receipt: { ...receipt, lease: 'live', wroteOnThisClaim: false } },
    }
  } else {
    yield {
      action: 'recoverExpiredReceiptBound',
      next: {
        ...state,
        receipt: { status: 'accepted' },
        generations: [...state.generations.slice(0, index), { ...generation, status: 'failed' }],
      },
    }
  }
}

function check(recovery: Recovery) {
  const queue = [{ state: initial, actions: [] as string[] }]
  const visited = new Set([JSON.stringify(initial)])
  let publishedAfterTwoInterruptions = false
  for (const { state, actions } of queue) {
    if (state.receipt.status === 'ready' && state.currentReadyGeneration === 3
      && state.generations.slice(0, 2).every(generation => generation.status === 'failed' && generation.hasArtifacts)) {
      publishedAfterTwoInterruptions = true
    }
    for (const transition of transitions(state, recovery)) {
      const trace = [...actions, transition.action]
      if ('violation' in transition) return { visited: visited.size, trace, violation: transition.violation }
      const key = JSON.stringify(transition.next)
      if (visited.has(key)) continue
      visited.add(key)
      queue.push({ state: transition.next, actions: trace })
    }
  }
  return { visited: visited.size, publishedAfterTwoInterruptions }
}

test('expired textbook lease recovery never reinserts a committed immutable artifact', t => {
  const result = check('reopen-receipt')
  assert.ok(!result.violation, result.trace?.join(' → ') + ' → ' + result.violation)
  assert.equal(result.publishedAfterTwoInterruptions, true, '两个中断版本的产物保留，第三个版本可以发布')
  t.diagnostic(`穷举了 ${result.visited} 个持久化状态`)
})

test('the pre-e93bda59 reclaim rule fails after the original worker commits artifacts', t => {
  const result = check('reclaim-generation')
  assert.equal(result.violation, '重试复写同一 generation 的不可变产物')
  assert.deepEqual(result.trace, [
    'beginReceiptBound', 'writeArtifacts', 'worker中断', '租约到期', 'reclaimReceiptBound', 'writeArtifacts',
  ])
  t.diagnostic(result.trace?.join(' → ') ?? '')
})
