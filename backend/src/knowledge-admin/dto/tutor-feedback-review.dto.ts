import { Type } from 'class-transformer'
import { IsIn, IsInt, IsString, Matches, Min } from 'class-validator'

export class ReviewTutorFeedbackDto {
  @IsString()
  @Matches(/^tutor-quality-feedback-revision:[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i)
  revisionRef!: string

  @IsIn(['accepted', 'dismissed'])
  decision!: 'accepted' | 'dismissed'

  @Type(() => Number)
  @IsInt()
  @Min(1)
  expectedStateVersion!: number
}
