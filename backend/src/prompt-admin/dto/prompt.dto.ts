import { Type } from 'class-transformer'
import { IsString, IsOptional, IsInt, Min, MinLength, MaxLength, IsArray, IsBoolean, IsIn, IsObject, ValidateIf, ValidateNested } from 'class-validator'

class CoachScopeDto {
  @ValidateIf((_scope, value) => value !== null) @IsInt() @Min(1)
  subjectId!: number | null

  @ValidateIf((_scope, value) => value !== null) @IsInt() @Min(1)
  materialId!: number | null
}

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

  @ValidateIf((_prompt, value) => value !== undefined) @IsObject() @ValidateNested() @Type(() => CoachScopeDto)
  coachScope?: CoachScopeDto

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

  @ValidateIf((_prompt, value) => value !== undefined) @IsObject() @ValidateNested() @Type(() => CoachScopeDto)
  coachScope?: CoachScopeDto

  @IsOptional() @IsInt() @IsIn([0, 1, 2])
  status?: number
}
