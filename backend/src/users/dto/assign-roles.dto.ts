import { IsInt } from 'class-validator'

export class AssignRolesDto {
  @IsInt({ each: true })
  roleIds!: number[]
}
