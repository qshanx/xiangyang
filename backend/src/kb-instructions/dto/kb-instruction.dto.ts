import { IsInt, IsOptional, IsArray, Min, Max } from 'class-validator'

export class BindInstructionsDto {
  @IsArray()
  instructionIds!: number[]

  @IsOptional() @IsInt()
  sortOrder?: number
}

export class SetDefaultDto {
  @IsInt()
  instructionId!: number
}

export class UpdateSortDto {
  @IsArray()
  items!: { instructionId: number; sortOrder: number }[]
}
