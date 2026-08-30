import type { CoachActionProposal, LearningRoundPhase } from '../../public/v1'

/**
 * Private, deterministic coordinator for a round-aware non-streaming Ask.
 * It never writes round state or calls a model; the existing owner commands
 * remain the only paths which can cross an evidence gate.
 */
export type CoachingContext = {
  roundRef: string
  expectedRoundVersion: number
  actualRoundVersion: number
  state: 'active' | 'paused' | 'completed'
  phase: LearningRoundPhase
  hasPendingClaim: boolean
  intent: string
}

export type CoachingDecision = {
  proposal: CoachActionProposal
  /** Only these explanation actions may continue into the legacy Ask owner. */
  allowAsk: boolean
}

export class DeterministicCoachingPolicy {
  decide(context: CoachingContext): CoachingDecision {
    if (context.state !== 'active'
      || context.hasPendingClaim
      || context.expectedRoundVersion !== context.actualRoundVersion) {
      return this.retry(context)
    }

    if (context.phase === 'explanation') {
      if (context.intent === 'answer' || context.intent === 'hint' || context.intent === 'reteach') {
        return { proposal: this.proposal(context, context.intent), allowAsk: true }
      }
      if (context.intent === 'start_micro_assessment') {
        return { proposal: this.proposal(context, 'start_micro_assessment'), allowAsk: false }
      }
      return this.retry(context)
    }

    // A failed due retest is not an ordinary correction pool. It may continue
    // only through the same read-only explanation owner; no generic answer
    // writer or fresh selection can advance this source-specific phase.
    if (context.phase === 'spaced_retest_reteach') {
      if (context.intent === 'answer' || context.intent === 'hint' || context.intent === 'reteach') {
        return { proposal: this.proposal(context, context.intent), allowAsk: true }
      }
      return this.retry(context)
    }

    if (context.phase === 'micro_assessment' && context.intent === 'submit_micro_assessment') {
      return { proposal: this.proposal(context, 'submit_micro_assessment'), allowAsk: false }
    }
    if (context.phase === 'teachback' && context.intent === 'explain_reasoning') {
      return { proposal: this.proposal(context, 'explain_reasoning'), allowAsk: false }
    }
    return this.retry(context)
  }

  private retry(context: CoachingContext): CoachingDecision {
    return { proposal: this.proposal(context, 'retry_current_step'), allowAsk: false }
  }

  private proposal(
    context: CoachingContext,
    code: CoachActionProposal['code'],
  ): CoachActionProposal {
    return {
      contract: 'coach-action.v1',
      code,
      roundRef: context.roundRef,
      expectedRoundVersion: context.actualRoundVersion,
      phase: context.phase,
    }
  }
}
