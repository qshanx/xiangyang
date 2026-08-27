import { Type } from 'class-transformer'
import { IsArray, IsInt, IsNotEmpty, IsString, ValidateNested } from 'class-validator'

export class PaperAssessmentAnswerDto {
  @IsInt() questionId!: number
  @IsString() @IsNotEmpty() answer!: string
}

export class PaperAssessmentConfirmDto {
  @IsArray() @ValidateNested({ each: true }) @Type(() => PaperAssessmentAnswerDto)
  answers!: PaperAssessmentAnswerDto[]
}
