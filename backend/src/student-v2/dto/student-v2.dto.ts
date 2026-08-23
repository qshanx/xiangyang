import { IsOptional, IsString, IsNotEmpty, IsNumber, MinLength, MaxLength } from 'class-validator'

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
