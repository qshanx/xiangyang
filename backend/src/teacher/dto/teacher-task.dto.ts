import { ArrayMaxSize, ArrayNotEmpty, IsArray, IsIn, IsInt, IsISO8601, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator'

export class PublishTeacherTaskDto {
  @IsOptional() @IsString() @Matches(/^course-content-binding:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i)
  bindingRef?: string

  @IsOptional() @IsString() @Matches(/^knowledge-point:[1-9]\d*$/)
  knowledgePointRef?: string

  @IsString() @MinLength(1) @MaxLength(200)
  title!: string

  @IsOptional() @IsString() @MaxLength(2000)
  description?: string

  @IsIn(['practice', 'review', 'lesson', 'daily'])
  taskType!: 'practice' | 'review' | 'lesson' | 'daily'

  @IsString() @MinLength(1) @MaxLength(500)
  reason!: string

  @IsInt() @Min(1) @Max(240)
  estimatedMinutes!: number

  @IsString() @MinLength(1) @MaxLength(500)
  completionCriteria!: string

  @IsString() @MinLength(1) @MaxLength(500)
  nextStep!: string

  @IsISO8601()
  scheduledFor!: string

  @IsOptional() @IsISO8601()
  dueAt?: string

  @IsOptional() @IsInt() @Min(1)
  documentId?: number

  @IsOptional() @IsInt() @Min(1)
  chapterId?: number

  @IsOptional() @IsInt() @Min(1)
  sectionId?: number

  @IsOptional() @IsArray() @ArrayNotEmpty() @ArrayMaxSize(200) @IsInt({ each: true }) @Min(1, { each: true })
  learnerIds?: number[]

  @IsOptional() @IsString() @Matches(/^teacher-task-question-preview:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i)
  questionPreviewRef?: string
}

export class PreviewTeacherTaskQuestionsDto {
  @IsString() @Matches(/^course-content-binding:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i)
  bindingRef!: string

  @IsString() @Matches(/^knowledge-point:[1-9]\d*$/)
  knowledgePointRef!: string

  @IsString() @Matches(/^question-import-batch:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i)
  importBatchRef!: string

  @IsOptional() @IsArray() @ArrayNotEmpty() @ArrayMaxSize(200) @IsInt({ each: true }) @Min(1, { each: true })
  learnerIds?: number[]
}

export class SendTeacherTaskFeedbackDto {
  @IsString() @MinLength(1) @MaxLength(1000)
  message!: string
}

export class CancelTeacherTaskPublicationDto {
  @IsString() @MinLength(1) @MaxLength(500)
  reason!: string
}

export class AddTeacherTaskPrivateNoteDto {
  @IsString() @MinLength(1) @MaxLength(2000)
  message!: string

  @IsOptional() @IsInt() @Min(1)
  learnerId?: number

  @IsOptional() @IsString() @MaxLength(160)
  supersedesNoteRef?: string
}
