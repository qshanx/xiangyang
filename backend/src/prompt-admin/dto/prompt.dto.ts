import { IsString, IsOptional, IsInt, MinLength, MaxLength, IsArray, IsBoolean, IsIn } from 'class-validator'

export class CreatePromptDto {
  @IsString() @MinLength(1) @MaxLength(200)
  name!: string

  @IsString() @MinLength(1) @MaxLength(30000)
  systemPrompt!: string

  @IsOptional() @IsString() @MaxLength(1000)
  description?: string

  @IsOptional() @IsBoolean()
  coachEnabled?: boolean

  @IsOptional() @IsBoolean()
  requiresKnowledgeBase?: boolean

  @IsOptional() @IsInt()
  knowledgeBaseId?: number

  @IsOptional() @IsArray() @IsInt({ each: true })
  knowledgeBaseIds?: number[]

  @IsOptional() @IsInt() @IsIn([0, 1, 2])
  status?: number
}

export class UpdatePromptDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(200)
  name?: string

  @IsOptional() @IsString() @MinLength(1) @MaxLength(30000)
  systemPrompt?: string

  @IsOptional() @IsString() @MaxLength(1000)
  description?: string

  @IsOptional() @IsBoolean()
  coachEnabled?: boolean

  @IsOptional() @IsBoolean()
  requiresKnowledgeBase?: boolean

  @IsOptional() @IsInt()
  knowledgeBaseId?: number

  @IsOptional() @IsArray() @IsInt({ each: true })
  knowledgeBaseIds?: number[]

  @IsOptional() @IsInt() @IsIn([0, 1, 2])
  status?: number
}
