import { IsOptional, IsString, IsNotEmpty, IsNumber, IsInt, Min, MinLength, MaxLength, IsIn, ValidateIf } from 'class-validator'

export class CreateSessionV2Dto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title?: string

  /** 学科 — 必填，创建后不可修改 */
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  subject: string
}

export class UpdateSessionV2Dto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title?: string
}

export class SendMessageV2Dto {
  @IsString()
  @MinLength(1)
  content: string

  @IsOptional()
  @IsNumber()
  modelId?: number

  /** 教材目录接口返回的稳定数字标识；Controller 转换为学习核心引用。 */
  @IsOptional()
  @IsNumber()
  documentId?: number

  @IsOptional()
  @IsNumber()
  chapterId?: number

  @IsOptional()
  @IsNumber()
  sectionId?: number

  /** 教师任务卡的稳定数字标识；LearningUnit 将其恢复为受信任学习上下文。 */
  @IsOptional()
  @IsNumber()
  taskId?: number
}

/** 选择知识库 */
export class SelectKnowledgeBaseV2Dto {
  @IsOptional()
  @IsNumber()
  knowledgeBaseId?: number | null
}

/** 知识库查询 */
export class QueryKnowledgeBaseV2Dto {
  @IsString()
  @MinLength(1)
  content: string
}

export const MESSAGE_FEEDBACK_RATINGS = ['HELPFUL', 'NOT_HELPFUL'] as const
export const MESSAGE_FEEDBACK_CATEGORIES = [
  'ANSWER_INCORRECT',
  'CHAPTER_PAGE_WRONG',
  'SOURCE_WRONG',
  'INCOMPLETE',
  'IRRELEVANT',
  'OTHER',
] as const

/** AI 回答反馈；不满意时必须标注问题类型。 */
export class SubmitMessageFeedbackV2Dto {
  @IsIn(MESSAGE_FEEDBACK_RATINGS)
  rating: typeof MESSAGE_FEEDBACK_RATINGS[number]

  @ValidateIf(dto => dto.rating === 'NOT_HELPFUL')
  @IsIn(MESSAGE_FEEDBACK_CATEGORIES)
  category?: typeof MESSAGE_FEEDBACK_CATEGORIES[number]

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  detail?: string

  /** 用户建议的正确内容；仅作为待审核纠正依据，不直接覆盖 benchmark。 */
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  correction?: string

  @IsOptional()
  @IsInt()
  @Min(1)
  expectedStateVersion?: number
}
