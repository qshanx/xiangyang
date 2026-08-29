import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator'
import type { CollaborationReminderReceipt } from '../../learning-core/public/v1'

export class ListStudentCollaborationRemindersDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  cursor?: string
}

export class ReplyStudentCollaborationReminderDto {
  @IsIn(['acknowledged', 'starting_now', 'need_help'])
  receipt!: CollaborationReminderReceipt
}
