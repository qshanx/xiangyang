import { IsString, MaxLength, MinLength } from 'class-validator'

export class ActiveRoleDto {
  @IsString({ message: '角色标识必须是字符串' })
  @MinLength(1, { message: '角色标识不能为空' })
  @MaxLength(50, { message: '角色标识最多50位' })
  role!: string
}
