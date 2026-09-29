import { IsString, IsOptional, IsInt, MinLength, MaxLength, IsNumber, Min, Max, IsArray, ValidateNested, ArrayNotEmpty, IsIn } from 'class-validator'
import { Type } from 'class-transformer'

// ─── 创建/更新 DTO ───

export class CreateAiModelDto {
  @IsString() @MinLength(1) @MaxLength(100)
  name!: string

  @IsOptional() @IsString() @MaxLength(200)
  displayName?: string

  @IsString() @MinLength(1) @MaxLength(50)
  provider!: string

  @IsString() @MinLength(1) @MaxLength(100)
  modelCode!: string

  @IsOptional() @IsString() @MaxLength(500)
  apiKey?: string

  @IsOptional() @IsString() @MaxLength(500)
  apiBaseUrl?: string

  @IsOptional() @IsInt()
  maxTokens?: number

  @IsOptional() @IsInt()
  sortOrder?: number

  @IsOptional() @IsInt()
  isActive?: number

  @IsOptional() @IsString() @MaxLength(50)
  usageTag?: string

  @IsOptional() @IsIn(['chat', 'transcription'])
  capability?: 'chat' | 'transcription'

  @IsOptional() @IsNumber() @Min(0) @Max(2)
  temperature?: number

  @IsOptional() @IsNumber() @Min(0) @Max(1)
  topP?: number

  @IsOptional() @IsInt() @Min(1000) @Max(120000)
  timeoutMs?: number

  @IsOptional() @IsInt()
  allowStudentSelect?: number

  @IsOptional() @IsInt()
  isDefault?: number

  @IsOptional() @IsInt()
  fallbackModelId?: number

  @IsOptional() @IsString()
  systemPrompt?: string
}

export class UpdateAiModelDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(100)
  name?: string

  @IsOptional() @IsString() @MaxLength(200)
  displayName?: string

  @IsOptional() @IsString() @MinLength(1) @MaxLength(50)
  provider?: string

  @IsOptional() @IsString() @MinLength(1) @MaxLength(100)
  modelCode?: string

  @IsOptional() @IsString() @MaxLength(500)
  apiKey?: string

  @IsOptional() @IsString() @MaxLength(500)
  apiBaseUrl?: string

  @IsOptional() @IsInt()
  maxTokens?: number

  @IsOptional() @IsInt()
  sortOrder?: number

  @IsOptional() @IsInt()
  isActive?: number

  @IsOptional() @IsString() @MaxLength(50)
  usageTag?: string

  @IsOptional() @IsIn(['chat', 'transcription'])
  capability?: 'chat' | 'transcription'

  @IsOptional() @IsNumber() @Min(0) @Max(2)
  temperature?: number

  @IsOptional() @IsNumber() @Min(0) @Max(1)
  topP?: number

  @IsOptional() @IsInt() @Min(1000) @Max(120000)
  timeoutMs?: number

  @IsOptional() @IsInt()
  allowStudentSelect?: number

  @IsOptional() @IsInt()
  isDefault?: number

  @IsOptional() @IsInt()
  fallbackModelId?: number

  @IsOptional() @IsString()
  systemPrompt?: string
}

// ─── 批量排序 DTO ───

export class SortAiModelItemDto {
  @IsInt()
  id!: number

  @IsInt()
  @Min(1)
  sortOrder!: number
}

export class SortAiModelsDto {
  @IsArray()
  @ArrayNotEmpty({ message: '排序数据不能为空' })
  @ValidateNested({ each: true })
  @Type(() => SortAiModelItemDto)
  items!: SortAiModelItemDto[]
}
