import { Inject, Injectable } from '@nestjs/common'
import { Prisma, type PrismaClient } from '@prisma/client'
import { LEARNING_ACCESS, type LearningAccess, type LearningAccessContext } from '../../access/public/v1'
import { LearningCoreError } from '../../public/v1/errors'
import type { StudentTeachingTask, TeachingClassTaskLifecycle as TaskLifecycle } from '../public/v1/teaching-class-task-lifecycle'

const studentTaskPageSize = 50

@Injectable()
export class TeachingClassTaskLifecycle implements TaskLifecycle {
  constructor(
    @Inject('PRISMA') private readonly prisma: PrismaClient,
    @Inject(LEARNING_ACCESS) private readonly access: LearningAccess,
  ) {}

  async listDepartedTasks(teacherId: number, publicationId: number, context: LearningAccessContext) {
    const classId = await this.authorizePublication(teacherId, publicationId, context)
    return this.prisma.$transaction(async tx => {
      await this.requireCurrentTeacher(tx, classId, teacherId)
      const tasks = await tx.studyTasksDaily.findMany({
        where: {
          ...this.departedTasks(publicationId, classId),
          OR: [{ status: 'pending' }, { status: 'skipped', teacherClosedAt: { not: null } }],
        },
        orderBy: { id: 'asc' },
        select: { id: true, status: true, user: { select: { name: true } } },
      })
      return { tasks: tasks.map(task => ({
        taskId: task.id,
        learnerName: task.user.name,
        status: task.status === 'pending' ? 'pending' as const : 'closed' as const,
      })) }
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead })
  }

  async closeDepartedTask(teacherId: number, publicationId: number, taskId: number, context: LearningAccessContext) {
    const classId = await this.authorizePublication(teacherId, publicationId, context)
    return this.prisma.$transaction(async tx => {
      // Membership changes take a shared lock on this row before writing.
      const [classRow] = await tx.$queryRaw<{ id: number }[]>`
        SELECT id FROM "public"."classes" WHERE id = ${classId} FOR NO KEY UPDATE
      `
      if (!classRow) throw new LearningCoreError('forbidden', '只能管理自己负责且启用的教学班')
      await this.requireCurrentTeacher(tx, classId, teacherId)

      const where = { ...this.departedTasks(publicationId, classId), id: taskId }
      const change = await tx.studyTasksDaily.updateMany({
        where: { ...where, status: 'pending' },
        data: { status: 'skipped', teacherClosedAt: new Date() },
      })
      if (change.count === 0) {
        const current = await tx.studyTasksDaily.findFirst({
          where,
          select: { status: true, teacherClosedAt: true },
        })
        if (!current) throw new LearningCoreError('not_found', '当前发布没有该退出成员的任务')
        if (current.status !== 'skipped' || !current.teacherClosedAt) {
          throw new LearningCoreError('invalid_state', '只能关闭退出成员的未完成任务')
        }
      }
      return { status: 'closed' as const }
    })
  }

  async listStudentTasks(studentId: number, beforeId?: number) {
    // Publication and task rows retain the recipient snapshot after membership ends.
    // Legacy assignments from administrative classes stay in their existing surfaces.
    const rows = await this.prisma.$queryRaw<StudentTeachingTask[]>`
      SELECT task.id AS "taskId", task.title, task.task_date AS "scheduledFor",
             CASE WHEN task.status = 'skipped' THEN 'closed' ELSE task.status END AS status,
             (task.status = 'pending' AND publication.cancelled_at IS NULL
              AND publication.publication_status IS DISTINCT FROM 'cancelled' AND EXISTS (
                SELECT 1 FROM "public"."teacher_task_targets" target
                WHERE target.publication_id = publication.id AND target.daily_task_id = task.id
                  AND target.learner_id = task.user_id
              )) AS "canContinue"
      FROM "public"."study_tasks_daily" task
      JOIN "public"."teacher_task_publications" publication ON publication.id = task.source_id
      JOIN "public"."classes" teaching_class ON teaching_class.id = publication.class_id
      WHERE task.user_id = ${studentId}
        AND task.source_type = 'teacher_assignment'
        AND teaching_class.teaching_owner_id IS NOT NULL
        AND (task.status IN ('pending', 'completed') OR
             (task.status = 'skipped' AND task.teacher_closed_at IS NOT NULL))
        ${beforeId === undefined ? Prisma.empty : Prisma.sql`AND task.id < ${beforeId}`}
      ORDER BY task.id DESC
      LIMIT ${studentTaskPageSize + 1}
    `
    const tasks = rows.slice(0, studentTaskPageSize)
    return {
      tasks,
      nextBeforeId: rows.length > studentTaskPageSize ? tasks.at(-1)!.taskId : null,
    }
  }

  private async authorizePublication(teacherId: number, publicationId: number, context: LearningAccessContext) {
    const publication = await this.prisma.teacherTaskPublication.findUnique({
      where: { id: publicationId },
      select: { classId: true, teacherId: true },
    })
    if (!publication) throw new LearningCoreError('not_found', '教师任务发布不存在')
    if (publication.teacherId !== teacherId) {
      throw new LearningCoreError('forbidden', '仅发布教师可管理遗留任务')
    }
    const authorized = await this.access.listAuthorizedClasses({
      actor: { actorId: `teacher:${teacherId}`, role: 'teacher' },
      capability: 'teacher_class_context.read',
      context,
    })
    if (!authorized.classes.some(item =>
      item.classRef === `class:${publication.classId}` && item.accessScope.role === 'head_teacher'
    )) {
      throw new LearningCoreError('forbidden', '只能管理自己负责且启用的教学班')
    }
    return publication.classId
  }

  private async requireCurrentTeacher(tx: Prisma.TransactionClient, classId: number, teacherId: number) {
    const teachingClass = await tx.class.findFirst({
      where: {
        id: classId,
        status: 1,
        teachingOwnerId: teacherId,
        teachingOwner: { is: { status: 1, roles: { some: { role: { name: 'teacher' } } } } },
        teachers: { some: { teacherId, role: 'head_teacher' } },
      },
      select: { id: true },
    })
    if (!teachingClass) throw new LearningCoreError('forbidden', '只能管理自己负责且启用的教学班')
  }

  private departedTasks(publicationId: number, classId: number): Prisma.StudyTasksDailyWhereInput {
    return {
      sourceType: 'teacher_assignment',
      sourceId: publicationId,
      user: { classStudentEntries: { some: { classId, status: 0 } } },
    }
  }
}
