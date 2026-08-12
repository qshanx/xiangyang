import { IsString, IsOptional, IsInt, MinLength, MaxLength } from 'class-validator'

export class CreateGradeDto {
  @IsString()
  @MinLength(2) @MaxLength(20)
  code!: string

  @IsString()
  @MinLength(1) @MaxLength(50)
  name!: string

  @IsOptional() @IsInt()
  sortOrder?: number

  @IsOptional() @IsInt()
  isActive?: number
}

export class UpdateGradeDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(50)
  name?: string

  @IsOptional() @IsInt()
  sortOrder?: number

  @IsOptional() @IsInt()
  isActive?: number
}
