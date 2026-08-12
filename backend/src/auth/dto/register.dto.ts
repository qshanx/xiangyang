import { IsString, IsOptional, IsIn, MinLength, MaxLength, IsInt, Matches } from 'class-validator'

export class RegisterDto {
  @IsString({ message: '用户名必须是字符串' })
  @MinLength(2, { message: '用户名至少2位' })
  @MaxLength(50, { message: '用户名最多50位' })
  username!: string

  @IsString({ message: '密码必须是字符串' })
  @MinLength(8, { message: '密码至少8位' })
  @MaxLength(100, { message: '密码最多100位' })
  @Matches(/(?=.*[a-zA-Z])(?=.*\d)/, { message: '密码必须包含字母和数字' })
  password!: string

  @IsString({ message: '姓名必须是字符串' })
  @MinLength(1, { message: '姓名不能为空' })
  @MaxLength(100, { message: '姓名最多100位' })
  name!: string

  @IsString({ message: '手机号必须是字符串' })
  @Matches(/^1[3-9]\d{9}$/, { message: '手机号格式不正确，请输入11位中国大陆手机号' })
  phone!: string

  @IsString({ message: '角色标识必须是字符串' })
  @IsIn(['student', 'parent', 'teacher'], { message: '角色只能是 student/parent/teacher' })
  role!: 'student' | 'parent' | 'teacher'

  @IsOptional()
  @IsInt({ message: '年级ID必须是数字' })
  gradeId?: number

  @IsOptional()
  @IsString({ message: '家长关系必须是字符串' })
  relation?: string

  @IsOptional()
  teacherInfo?: {
    subjects?: string
    school?: string
    experience?: string
  }
}
