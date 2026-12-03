import { IsString, IsOptional, IsInt, Min, MinLength, MaxLength, IsArray, ValidateNested, IsIn, IsObject } from 'class-validator'
import { Type } from 'class-transformer'
import type { CoachUiSubmission } from '../../learning-core/public/v1/coach-agent-ui'

export class CreateChatSessionDto {
  @IsOptional() @IsInt() @Min(1)
  learningProjectId?: number

  @IsOptional() @IsInt() @Min(1)
  learningProjectVersion?: number

  @IsOptional() @IsString() @MaxLength(200)
  title?: string

  @IsString()
  subject!: string

  @IsString()
  grade!: string

  @IsOptional() @IsArray() @IsInt({ each: true })
  kbIds?: number[]

  @IsOptional() @IsString() @MaxLength(500)
  initialTextbookQuestion?: string

  @IsOptional() @IsInt()
  modelId?: number

  @IsOptional() @IsString() @MaxLength(2000)
  learningRequirements?: string | null
}

export class UpdateChatSessionDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(200)
  title?: string

  @IsOptional() @IsArray() @IsInt({ each: true })
  kbIds?: number[]

  @IsOptional() @IsString() @MaxLength(2000)
  learningRequirements?: string | null
}

export class AttachmentDto {
  @IsString() @IsIn(['image', 'pdf', 'word', 'excel', 'csv', 'txt'])
  type!: string

  @IsString()
  url!: string

  @IsString()
  fileName!: string

  @IsString()
  mimeType!: string

  @IsOptional() @IsInt()
  size?: number
}

export class SendMessageDto {
  @IsOptional() @IsIn([1, 2])
  agentUiVersion?: 1 | 2

  @IsOptional() @IsObject()
  agentSubmission?: CoachUiSubmission

  @IsString()
  content!: string

  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => AttachmentDto)
  attachments?: AttachmentDto[]

  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  kbIds?: number[]

  /** 教材目录接口返回的稳定数字标识；Controller 转换为学习核心引用。 */
  @IsOptional() @IsInt()
  documentId?: number

  @IsOptional() @IsInt()
  chapterId?: number

  @IsOptional() @IsInt()
  sectionId?: number

  /** 教师任务卡的稳定数字标识；LearningUnit 将其恢复为受信任学习上下文。 */
  @IsOptional() @IsInt()
  taskId?: number

  /** Non-streaming AI coach requests are bound to a server-owned learning round. */
  @IsOptional() @IsInt() @Min(1)
  roundId?: number

  @IsOptional() @IsInt() @Min(1)
  expectedRoundVersion?: number

  @IsOptional()
  @IsString() @MaxLength(64)
  coachIntent?: string

  /** 仅由学习轮次的讲解阶段传入，普通问答不改变原有行为。 */
  @IsOptional()
  @IsIn(['socratic_guidance'])
  learningMode?: 'socratic_guidance'

  /** 学习轮次预览返回的知识点标题，仅用于约束本轮检索与教学表达。 */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  learningTarget?: string
}

export class SetSessionModelDto {
  @IsInt()
  modelId!: number
}
