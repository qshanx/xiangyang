import { IsString, MinLength, MaxLength, IsOptional, IsBoolean } from 'class-validator'

export class LoginDto {
  @IsString({ message: '用户名必须是字符串' })
  @MinLength(2, { message: '用户名至少2位' })
  @MaxLength(50, { message: '用户名最多50位' })
  username!: string

  @IsString({ message: '密码必须是字符串' })
  @MinLength(1, { message: '密码不能为空' })
  password!: string

  @IsOptional()
  @IsBoolean({ message: 'rememberMe 必须是布尔值' })
  rememberMe?: boolean

  @IsOptional()
  @IsString({ message: '角色标识必须是字符串' })
  @MaxLength(50, { message: '角色标识最多50位' })
  role?: string
}
