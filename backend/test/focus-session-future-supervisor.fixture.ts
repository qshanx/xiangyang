import type {
  ActorContext,
  CommandContext,
  FocusDevice,
  FocusSession,
  FocusSessionOutcome,
  Intervention,
  LearningFocus,
} from '../src/learning-core/public/v1'

/** Simulates a future trusted module: it only knows the root public contracts. */
export class FutureFocusSupervisor {
  constructor(
    private readonly intervention: Intervention,
    private readonly focus: LearningFocus,
  ) {}

  async startAndObserve(
    actor: ActorContext,
    context: CommandContext,
    taskRef: string,
    device: FocusDevice,
  ): Promise<FocusSessionOutcome> {
    await this.intervention.progress({ view: 'learner_today_tasks', actor, context })
    return this.focus.start({ type: 'start_focus_session', actor, context, taskRef, device, timeoutSeconds: 60 })
  }

  observe(actor: ActorContext, context: Omit<CommandContext, 'idempotencyKey'>, focusSessionRef: string): Promise<FocusSession> {
    return this.focus.read({ actor, context, focusSessionRef })
  }
}
