import { IsString, IsOptional, IsInt, MinLength, MaxLength, IsArray } from 'class-validator'

export class CreatePromptDto {
  @IsString() @MinLength(1) @MaxLength(200)
  name!: string

  @IsString()
  systemPrompt!: string

  @IsOptional() @IsString()
  description?: string

  @IsOptional() @IsInt()
  knowledgeBaseId?: number

  @IsOptional() @IsArray()
  knowledgeBaseIds?: number[]

  @IsOptional() @IsInt()
  status?: number
}

export class UpdatePromptDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(200)
  name?: string

  @IsOptional() @IsString()
  systemPrompt?: string

  @IsOptional() @IsString()
  description?: string

  @IsOptional() @IsInt()
  knowledgeBaseId?: number

  @IsOptional() @IsArray()
  knowledgeBaseIds?: number[]

  @IsOptional() @IsInt()
  status?: number
}
