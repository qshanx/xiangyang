import { createHash } from 'node:crypto'
import type { TeacherTaskFollowUpLifecycleEvent } from '../public/v1'

const PROJECTOR_VERSION = 'teacher-task-follow-up.lifecycle.v1'

/** Durable consumer receipt/checkpoint. It deliberately stores only lifecycle refs and versions. */
export class TeacherTaskFollowUpLifecycleReconciler {
  constructor(private readonly prisma: any, private readonly now: () => Date = () => new Date()) {}

  async consume(event: TeacherTaskFollowUpLifecycleEvent): Promise<void> {
    await this.prisma.$transaction(async (tx: any) => {
      const accepted = await tx.teacherTaskFollowUpInbox.createMany({
        data: [{ eventId: event.eventId, projectorVersion: PROJECTOR_VERSION, aggregateRef: event.aggregateRef, sourceStateVersion: event.stateVersion, processedAt: this.now() }],
        skipDuplicates: true,
      })
      if (accepted.count !== 1) return
      const cycleRef = event.payload.cycleRef
      const checkpoint = await tx.teacherTaskFollowUpCheckpoint.findUnique({ where: { cycleRef_projectorVersion: { cycleRef, projectorVersion: PROJECTOR_VERSION } } })
      const expectedStateVersion = (checkpoint?.lastSourceStateVersion ?? 0) + 1
      if (event.stateVersion > expectedStateVersion) {
        const jobRef = `teacher-task-follow-up-reconcile:${createHash('sha256').update(`${cycleRef}:${PROJECTOR_VERSION}:${expectedStateVersion}:${event.stateVersion}`).digest('hex')}`
        await tx.teacherTaskFollowUpReconcileJob.createMany({
          data: [{ jobRef, cycleRef, projectorVersion: PROJECTOR_VERSION, expectedStateVersion, observedStateVersion: event.stateVersion, status: 'pending', attempts: 0, availableAt: this.now() }],
          skipDuplicates: true,
        })
        return
      }
      if (event.stateVersion < expectedStateVersion) return
      await tx.teacherTaskFollowUpCheckpoint.upsert({
        where: { cycleRef_projectorVersion: { cycleRef, projectorVersion: PROJECTOR_VERSION } },
        create: { cycleRef, projectorVersion: PROJECTOR_VERSION, lastSourceStateVersion: event.stateVersion, lastEventId: event.eventId },
        update: { lastSourceStateVersion: event.stateVersion, lastEventId: event.eventId },
      })
    })
  }
}
