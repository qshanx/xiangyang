import { IsString, IsOptional, IsInt, IsIn, MinLength, MaxLength } from 'class-validator'

const TEMPLATE_TYPES = ['unit_course', 'topic_course', 'whole_book', 'custom']
const CATEGORIES = ['course_type', 'subject_rule', 'output_format']
const GRADE_STAGES = ['primary', 'middle', 'high']

export class CreateCourseGenPromptDto {
  @IsString() @MinLength(2) @MaxLength(200)
  name!: string

  @IsString() @MinLength(2) @MaxLength(50)
  code!: string

  @IsOptional() @IsString() @IsIn(TEMPLATE_TYPES)
  templateType?: string

  @IsOptional() @IsInt()
  subjectId?: number

  @IsOptional() @IsString() @IsIn(GRADE_STAGES)
  gradeStage?: string

  @IsString() @IsIn(CATEGORIES)
  category!: string

  @IsOptional() @IsString()
  version?: string

  @IsString()
  promptContent!: string

  @IsOptional() @IsInt()
  isActive?: number

  @IsOptional() @IsString()
  description?: string

  @IsOptional() @IsInt()
  sortOrder?: number
}

export class UpdateCourseGenPromptDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(200)
  name?: string

  @IsOptional() @IsString() @MinLength(2) @MaxLength(50)
  code?: string

  @IsOptional() @IsString() @IsIn(TEMPLATE_TYPES)
  templateType?: string

  @IsOptional() @IsInt()
  subjectId?: number | null

  @IsOptional() @IsString() @IsIn(GRADE_STAGES)
  gradeStage?: string

  @IsOptional() @IsString()
  category?: string

  @IsOptional() @IsString()
  version?: string

  @IsOptional() @IsString()
  promptContent?: string

  @IsOptional() @IsInt()
  isActive?: number

  @IsOptional() @IsString()
  description?: string

  @IsOptional() @IsInt()
  sortOrder?: number
}
