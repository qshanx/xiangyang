import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import type { LearningEvents } from '../../public/v1'
import { TeacherTaskFollowUpLifecycleReconciler } from '../../implementation/teacher-task-follow-up-lifecycle-reconciler'

export class TeacherTaskFollowUpLifecycleSubscriber implements OnModuleInit, OnModuleDestroy {
  private unsubscribe?: () => void
  constructor(private readonly events: LearningEvents, private readonly reconciler: TeacherTaskFollowUpLifecycleReconciler) {}
  onModuleInit() { this.unsubscribe = this.events.subscribe('teacher-task-follow-up.lifecycle.v1', event => this.reconciler.consume(event)) }
  onModuleDestroy() { this.unsubscribe?.() }
}
