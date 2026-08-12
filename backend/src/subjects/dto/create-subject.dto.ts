import { IsString, IsOptional, IsInt, MinLength, MaxLength } from 'class-validator'

export class CreateSubjectDto {
  @IsString() @MinLength(2) @MaxLength(20)
  code!: string

  @IsString() @MinLength(1) @MaxLength(50)
  name!: string

  @IsOptional() @IsString() @MaxLength(100)
  icon?: string

  @IsOptional() @IsInt()
  sortOrder?: number

  @IsOptional() @IsInt()
  isActive?: number
}

export class UpdateSubjectDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(50)
  name?: string

  @IsOptional() @IsString() @MaxLength(100)
  icon?: string

  @IsOptional() @IsInt()
  sortOrder?: number

  @IsOptional() @IsInt()
  isActive?: number
}
