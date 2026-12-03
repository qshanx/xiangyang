import { IsString, IsOptional, IsInt, IsIn, MinLength, MaxLength } from 'class-validator'
import { z } from 'zod'

export const updateClassSchoolSchema = z.object({
  schoolId: z.number().int().min(1).max(2_147_483_647).nullable(),
}).strict()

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

export class BindClassTeacherDto {
  @IsInt()
  teacherId!: number

  @IsIn(['head_teacher', 'subject'])
  role!: 'head_teacher' | 'subject'

  @IsOptional() @IsInt()
  subjectId?: number
}
