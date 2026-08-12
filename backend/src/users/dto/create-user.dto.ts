import { IsString, IsOptional, IsInt, MinLength, MaxLength } from 'class-validator'

export class CreateUserDto {
  @IsString() @MinLength(2) @MaxLength(50)
  username!: string

  @IsString() @MinLength(6) @MaxLength(100)
  password!: string

  @IsString() @MinLength(1) @MaxLength(100)
  name!: string

  @IsOptional() @IsString()
  phone?: string

  @IsOptional() @IsInt()
  status?: number
}

export class UpdateUserDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(100)
  name?: string

  @IsOptional() @IsString()
  phone?: string

  @IsOptional() @IsInt()
  status?: number

  @IsOptional() @IsInt()
  classId?: number | null

  @IsOptional() @IsString() @MinLength(6) @MaxLength(100)
  newPassword?: string
}
