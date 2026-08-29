import { IsOptional, IsString, Matches, MaxLength } from 'class-validator'

export class ListPeriodicSummaryStudentNotificationsDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  cursor?: string
}

export class MarkPeriodicSummaryStudentNotificationReadParamsDto {
  @IsString()
  @Matches(/^periodic-summary-notification:[A-Za-z0-9-]{1,80}$/)
  notificationRef!: string
}
