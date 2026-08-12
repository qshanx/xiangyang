import { IsString, IsOptional, IsInt, MinLength, MaxLength, IsArray, IsDateString } from 'class-validator'

export class CreateProjectDto {
  @IsString() @MinLength(2) @MaxLength(50)
  name!: string

  @IsInt()
  courseTemplateId!: number

  @IsOptional() @IsString()
  description?: string

  @IsOptional() @IsDateString()
  startDate?: string

  @IsOptional() @IsDateString()
  endDate?: string

  @IsOptional() @IsArray()
  @IsInt({ each: true })
  classIds?: number[]

  @IsOptional() @IsArray()
  @IsInt({ each: true })
  gradeIds?: number[]

  @IsOptional() @IsInt()
  status?: number
}

export class UpdateProjectDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(50)
  name?: string

  @IsOptional() @IsString()
  description?: string

  @IsOptional() @IsDateString()
  startDate?: string

  @IsOptional() @IsDateString()
  endDate?: string

  @IsOptional() @IsArray()
  @IsInt({ each: true })
  classIds?: number[]
}

export class UpdateProjectStatusDto {
  @IsInt()
  status!: number
}

export class BindCoursesDto {
  @IsArray()
  @IsInt({ each: true })
  courseIds!: number[]
}

export class BindProjectClassesDto {
  @IsArray()
  @IsInt({ each: true })
  classIds!: number[]
}

export class BindTeachersDto {
  @IsArray()
  @IsInt({ each: true })
  teacherIds!: number[]

  @IsOptional() @IsString()
  role?: string
}
