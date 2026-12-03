import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator'
import { LearningCoreError, type CollaborationReminder, type CollaborationReminderType } from '../learning-core/public/v1'
import {
  learningCoreHttpContext,
  requiredLearningCoreCommandHttpContext,
  learningCoreHttpResponse,
} from './learning-core-http'

export class SendCollaborationReminderDto {
  @IsIn(['start', 'complete', 'need_help'])
  reminderType!: CollaborationReminderType

  @IsString()
  @MinLength(1)
  @MaxLength(300)
  body!: string
}

export class ListCollaborationRemindersDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  cursor?: string
}

export class CollaborationReminderSenderHttp {
  constructor(
    private readonly reminders: CollaborationReminder,
    private readonly role: 'parent' | 'teacher',
  ) {}

  send(learnerId: number, taskId: number, dto: SendCollaborationReminderDto, req: any) {
    return learningCoreHttpResponse(() => this.reminders.send({
      actor: this.actor(req),
      learnerRef: this.learnerRef(learnerId),
      taskRef: this.taskRef(taskId),
      reminderType: dto.reminderType,
      body: dto.body,
      context: requiredLearningCoreCommandHttpContext(req),
    }))
  }

  outbox(learnerId: number, query: ListCollaborationRemindersDto, req: any) {
    return learningCoreHttpResponse(() => this.reminders.listOwnOutbox(this.listInput(learnerId, query, req)))
  }

  timeline(learnerId: number, query: ListCollaborationRemindersDto, req: any) {
    return learningCoreHttpResponse(() => this.reminders.listTimeline(this.listInput(learnerId, query, req)))
  }

  private listInput(learnerId: number, query: ListCollaborationRemindersDto, req: any) {
    return {
      actor: this.actor(req),
      learnerRef: this.learnerRef(learnerId),
      ...(query.cursor === undefined ? {} : { cursor: query.cursor }),
      context: learningCoreHttpContext(req),
    }
  }

  private actor(req: any) {
    if (req?.user?.activeRole !== this.role || !Number.isSafeInteger(req.user.id) || req.user.id < 1) {
      const label = this.role === 'parent' ? '家长' : '教师'
      throw new LearningCoreError('forbidden', `仅当前${label}角色可访问协作提醒`)
    }
    return { actorId: `${this.role}:${req.user.id}`, role: this.role }
  }

  private learnerRef(id: number): `student:${number}` {
    if (!Number.isSafeInteger(id) || id < 1) throw new LearningCoreError('invalid_command', '学生引用无效')
    return `student:${id}`
  }

  private taskRef(id: number): `daily-task:${number}` {
    if (!Number.isSafeInteger(id) || id < 1) throw new LearningCoreError('invalid_command', '任务引用无效')
    return `daily-task:${id}`
  }
}
