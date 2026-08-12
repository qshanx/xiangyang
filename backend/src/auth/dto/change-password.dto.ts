import { IsString, MinLength, MaxLength } from 'class-validator'

export class ChangePasswordDto {
  @IsString()
  oldPassword!: string

  @IsString()
  @MinLength(8)
  @MaxLength(100)
  newPassword!: string
}
