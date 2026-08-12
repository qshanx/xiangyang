import { IsString, IsOptional, IsInt } from 'class-validator'

export class UpdateProfileDto {
  @IsOptional() @IsString()
  name?: string

  @IsOptional() @IsInt()
  gradeId?: number

  @IsOptional() @IsString()
  school?: string

  @IsOptional() @IsString()
  learningGoal?: string

  @IsOptional()
  settings?: any
}
