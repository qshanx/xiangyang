import { IsString, IsOptional, IsInt, MinLength, MaxLength } from 'class-validator'

export class CreateKnowledgeBaseDto {
  @IsString() @MinLength(1) @MaxLength(200)
  name!: string

  @IsOptional() @IsString()
  description?: string

  @IsOptional() @IsInt()
  gradeId?: number

  @IsOptional() @IsInt()
  subjectId?: number

  @IsOptional() @IsInt()
  textbookId?: number

  @IsOptional() @IsString()
  promptName?: string

  @IsOptional() @IsString()
  systemPrompt?: string

  @IsOptional() @IsInt()
  isActive?: number
}

export class UpdateKnowledgeBaseDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(200)
  name?: string

  @IsOptional() @IsString()
  description?: string

  @IsOptional() @IsInt()
  gradeId?: number

  @IsOptional() @IsInt()
  subjectId?: number

  @IsOptional() @IsInt()
  textbookId?: number

  @IsOptional() @IsString()
  promptName?: string

  @IsOptional() @IsString()
  systemPrompt?: string

  @IsOptional() @IsInt()
  isActive?: number

  @IsOptional() @IsInt()
  status?: number

  @IsOptional() @IsInt()
  promptId?: number | null
}
