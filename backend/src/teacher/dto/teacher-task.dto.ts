import { IsIn, IsInt, IsISO8601, IsOptional, IsString, MaxLength, MinLength } from 'class-validator'

export class PublishTeacherTaskDto {
  @IsString() @MinLength(1) @MaxLength(200)
  title!: string

  @IsOptional() @IsString() @MaxLength(2000)
  description?: string

  @IsIn(['practice', 'review', 'lesson', 'daily'])
  taskType!: 'practice' | 'review' | 'lesson' | 'daily'

  @IsISO8601()
  scheduledFor!: string

  @IsOptional() @IsISO8601()
  dueAt?: string

  @IsOptional() @IsInt()
  documentId?: number

  @IsOptional() @IsInt()
  chapterId?: number

  @IsOptional() @IsInt()
  sectionId?: number
}
