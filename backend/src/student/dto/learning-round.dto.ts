import { BadRequestException, Injectable, type PipeTransform } from '@nestjs/common'
import { Type } from 'class-transformer'
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsInt, IsOptional, IsString, Matches, MaxLength, Min, ValidateNested } from 'class-validator'

const SHA256 = /^[a-f0-9]{64}$/

export class ConfirmLearningRoundSwitchDto {
  @IsBoolean()
  confirmed!: boolean

  @Type(() => Number)
  @IsInt()
  @Min(1)
  activeRoundId!: number

  @Type(() => Number)
  @IsInt()
  @Min(1)
  expectedRoundVersion!: number
}

export class StartLearningRoundDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  lessonId!: number

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  knowledgePointId?: number

  @IsString()
  @Matches(SHA256)
  expectedGoalVersion!: string

  @IsOptional()
  @ValidateNested()
  @Type(() => ConfirmLearningRoundSwitchDto)
  confirmSwitch?: ConfirmLearningRoundSwitchDto
}

/** Canonical lesson handoff never downgrades stable refs to legacy numeric IDs. */
export class ConfirmLearningRoundSwitchRefDto {
  @IsBoolean()
  confirmed!: boolean

  @IsString()
  @Matches(/^learning-round:[1-9]\d*$/)
  activeRoundRef!: string

  @Type(() => Number)
  @IsInt()
  @Min(1)
  expectedRoundVersion!: number
}

export class StartLearningRoundForLessonRefDto {
  @IsOptional()
  @IsString()
  @Matches(/^knowledge-point:[1-9]\d*$/)
  knowledgePointRef?: string

  @IsString()
  @Matches(SHA256)
  expectedGoalVersion!: string

  @IsOptional()
  @ValidateNested()
  @Type(() => ConfirmLearningRoundSwitchRefDto)
  confirmSwitch?: ConfirmLearningRoundSwitchRefDto
}

/** Task handoff intentionally carries no lesson, knowledge point, or task subtype. */
export class StartLearningRoundForTaskRefDto {
  @IsString()
  @Matches(SHA256)
  expectedGoalVersion!: string

  @IsOptional()
  @ValidateNested()
  @Type(() => ConfirmLearningRoundSwitchRefDto)
  confirmSwitch?: ConfirmLearningRoundSwitchRefDto
}

/** Wrong-question handoff only carries a server-verified primary knowledge point. */
export class StartLearningRoundForWrongQuestionRefDto {
  @IsOptional()
  @IsString()
  @Matches(/^knowledge-point:[1-9]\d*$/)
  knowledgePointRef?: string

  @IsString()
  @Matches(SHA256)
  expectedGoalVersion!: string

  @IsOptional()
  @ValidateNested()
  @Type(() => ConfirmLearningRoundSwitchRefDto)
  confirmSwitch?: ConfirmLearningRoundSwitchRefDto
}

export class ChangeLearningRoundDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  expectedRoundVersion!: number

  @IsOptional()
  @ValidateNested()
  @Type(() => ConfirmLearningRoundSwitchDto)
  confirmSwitch?: ConfirmLearningRoundSwitchDto
}

/** Task-only confirmation deliberately accepts no switch or target fields. */
export class CompleteTeacherTaskLearningRoundDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  expectedRoundVersion!: number
}

export class SubmitLearningRoundMicroAssessmentDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  expectedRoundVersion!: number

  @IsString()
  @Matches(/^learning-round-selection:[a-f0-9]{40}$/)
  selectionRef!: string

  @IsArray()
  @ArrayMinSize(3)
  @ArrayMaxSize(3)
  @IsString({ each: true })
  answers!: string[]
}

export class SubmitLearningRoundTeachbackDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  expectedRoundVersion!: number

  @IsString()
  @MaxLength(12000)
  explanation!: string
}

export class SubmitLearningRoundCorrectionDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  expectedRoundVersion!: number

  @IsString()
  @MaxLength(20000)
  answer!: string

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  durationSeconds?: number
}

export class SubmitLearningRoundVariantPracticeDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  expectedRoundVersion!: number

  @IsString()
  @MaxLength(20000)
  answer!: string
}

@Injectable()
export class PositiveIntegerPipe implements PipeTransform<unknown, number> {
  transform(value: unknown): number {
    const parsed = typeof value === 'number' ? value : (
      typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : Number.NaN
    )
    if (!Number.isSafeInteger(parsed) || parsed < 1) {
      throw new BadRequestException('参数必须是正整数')
    }
    return parsed
  }
}

@Injectable()
export class OptionalPositiveIntegerPipe implements PipeTransform<unknown, number | undefined> {
  transform(value: unknown): number | undefined {
    if (value === undefined || value === '') return undefined
    return new PositiveIntegerPipe().transform(value)
  }
}
