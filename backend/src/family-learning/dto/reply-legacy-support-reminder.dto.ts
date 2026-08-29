import { IsIn, IsInt, Min } from 'class-validator'
import type { ParentSupportReply } from '../../learning-core/public/v1'

export class ReplyLegacySupportReminderDto {
  @IsIn(['知道了', '马上开始', '需要帮助'])
  reply!: ParentSupportReply

  @IsInt()
  @Min(1)
  expectedStateVersion!: number
}
