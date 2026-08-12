import { IsString, IsOptional, MaxLength, MinLength, IsInt } from 'class-validator'

export class CreateRoleDto {
  @IsString()
  @MinLength(2)
  @MaxLength(50)
  name!: string

  @IsString()
  @MinLength(2)
  @MaxLength(100)
  displayName!: string

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string
}

export class UpdateRoleDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  displayName?: string

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string
}

export class AssignPermissionsDto {
  @IsInt({ each: true })
  permissionIds!: number[]
}
