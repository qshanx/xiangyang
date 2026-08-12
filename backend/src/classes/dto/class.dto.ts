import { IsString, IsOptional, IsInt, MinLength, MaxLength } from 'class-validator'

export class CreateClassDto {
  @IsString() @MinLength(1) @MaxLength(100)
  name!: string

  @IsInt()
  gradeId!: number

  @IsOptional() @IsString() @MaxLength(20)
  schoolYear?: string

  @IsOptional() @IsString() @MaxLength(500)
  description?: string

  @IsOptional() @IsInt()
  status?: number
}

export class UpdateClassDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(100)
  name?: string

  @IsOptional() @IsInt()
  gradeId?: number

  @IsOptional() @IsString() @MaxLength(20)
  schoolYear?: string

  @IsOptional() @IsString() @MaxLength(500)
  description?: string
}

export class AddStudentsDto {
  @IsInt({ each: true })
  studentIds!: number[]
}

export class BindProjectDto {
  @IsInt()
  projectId!: number
}
