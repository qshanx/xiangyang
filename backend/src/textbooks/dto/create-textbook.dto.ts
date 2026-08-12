import { IsString, IsOptional, IsInt, MinLength, MaxLength } from 'class-validator'

export class CreateTextbookDto {
  @IsString() @MinLength(1) @MaxLength(100)
  name!: string

  @IsOptional() @IsString() @MaxLength(100)
  publisher?: string

  @IsOptional() @IsString()
  description?: string

  @IsOptional() @IsInt()
  isActive?: number
}

export class UpdateTextbookDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(100)
  name?: string

  @IsOptional() @IsString() @MaxLength(100)
  publisher?: string

  @IsOptional() @IsString()
  description?: string

  @IsOptional() @IsInt()
  isActive?: number
}
