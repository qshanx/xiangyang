import { BadRequestException, Injectable, type PipeTransform } from '@nestjs/common'
import { Type } from 'class-transformer'
import { IsBoolean, IsInt, IsOptional, IsString, Matches, Min, ValidateNested } from 'class-validator'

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
