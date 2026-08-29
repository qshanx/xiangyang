import { IsDateString } from 'class-validator'

/** The global ValidationPipe rejects unknown fields before this reaches LearningCore. */
export class RequestStagePeriodicLearningSummaryDto {
  @IsDateString()
  startDate!: string

  @IsDateString()
  endDate!: string
}
