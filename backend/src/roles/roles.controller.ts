import { Controller, Get, Post, Put, Delete, Param, Body, ParseIntPipe, Req } from '@nestjs/common'
import { RolesService } from './roles.service'
import { Public } from '../auth/decorators/public.decorator'
import { Permission } from '../auth/decorators/permission.decorator'
import { CreateRoleDto, UpdateRoleDto, AssignPermissionsDto } from './dto/create-role.dto'
import { Request } from 'express'

@Controller('roles')
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Get()
  @Permission('role:view')
  findAll() {
    return this.rolesService.findAll()
  }

  @Get(':id')
  @Permission('role:view')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.rolesService.findOne(id)
  }

  @Post()
  @Permission('role:create')
  create(@Body() dto: CreateRoleDto, @Req() req: any) {
    const ip = req.ip || req.socket?.remoteAddress || '127.0.0.1'
    return this.rolesService.create(dto, req.user.id, ip)
  }

  @Put(':id')
  @Permission('role:edit')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateRoleDto, @Req() req: any) {
    const ip = req.ip || req.socket?.remoteAddress || '127.0.0.1'
    return this.rolesService.update(id, dto, req.user.id, ip)
  }

  @Delete(':id')
  @Permission('role:delete')
  remove(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    const ip = req.ip || req.socket?.remoteAddress || '127.0.0.1'
    return this.rolesService.remove(id, req.user.id, ip)
  }

  @Post(':id/permissions')
  @Permission('role:edit')
  assignPermissions(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AssignPermissionsDto,
    @Req() req: any,
  ) {
    const ip = req.ip || req.socket?.remoteAddress || '127.0.0.1'
    return this.rolesService.assignPermissions(id, dto.permissionIds, req.user.id, ip)
  }

  @Public()
  @Get('health')
  checkHealth() {
    return { module: 'roles', status: 'operational' }
  }
}
