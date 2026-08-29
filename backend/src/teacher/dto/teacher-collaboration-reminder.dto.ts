import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator'
import type { CollaborationReminderType } from '../../learning-core/public/v1'

export class SendTeacherCollaborationReminderDto {
  @IsIn(['start', 'complete', 'need_help'])
  reminderType!: CollaborationReminderType

  @IsString()
  @MinLength(1)
  @MaxLength(300)
  body!: string
}

export class ListTeacherCollaborationRemindersDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  cursor?: string
}
