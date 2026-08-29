import { Type } from 'class-transformer'
import { IsArray, IsNotEmpty, IsString, ValidateNested } from 'class-validator'

export class PaperAssessmentReviewedChoiceDto {
  @IsString() @IsNotEmpty() candidateRef!: string
  @IsString() @IsNotEmpty() suggestionRef!: string
  @IsString() @IsNotEmpty() answer!: string
}

/** Deliberately has no client-visible question id or selection id. */
export class PaperAssessmentReviewedSelectionDto {
  @IsArray() @ValidateNested({ each: true }) @Type(() => PaperAssessmentReviewedChoiceDto)
  choices!: PaperAssessmentReviewedChoiceDto[]
}
