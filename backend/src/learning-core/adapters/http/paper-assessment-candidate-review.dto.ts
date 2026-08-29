import { Type } from 'class-transformer'
import { IsArray, IsInt, IsNotEmpty, IsOptional, IsString, Min, ValidateNested } from 'class-validator'

export class PaperAssessmentCandidateOptionDto {
  @IsString() @IsNotEmpty() label!: string
  @IsString() @IsNotEmpty() content!: string
}

/** This boundary intentionally excludes questionId, questionRef and correctAnswer. */
export class PaperAssessmentCandidateReviewDto {
  @IsInt() @Min(1) expectedCandidateVersion!: number
  @IsString() @IsNotEmpty() text!: string
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => PaperAssessmentCandidateOptionDto)
  options?: PaperAssessmentCandidateOptionDto[]
  @IsString() @IsNotEmpty() answer!: string
}
