import { IsIn, IsString, IsUUID, MaxLength, MinLength, Matches } from 'class-validator'

export class HomeCoachDto {
  @IsString() @MinLength(1) @MaxLength(1200) @Matches(/\S/) question: string
  @IsUUID() requestId: string
  @IsIn(['student', 'teacher']) role: 'student' | 'teacher'
  @IsString() @MaxLength(30) grade: string
  @IsString() @MaxLength(30) subject: string
}
