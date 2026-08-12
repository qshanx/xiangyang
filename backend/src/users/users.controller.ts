import { Controller, Get, Post, Patch, Delete, Param, Body, ParseIntPipe, Query, Req } from '@nestjs/common'
import { UsersService } from './users.service'
import { Public } from '../auth/decorators/public.decorator'
import { Permission } from '../auth/decorators/permission.decorator'
import { AssignRolesDto } from './dto/assign-roles.dto'
import { CreateUserDto, UpdateUserDto } from './dto/create-user.dto'

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get() @Permission('user:view')
  findAll(@Query('page') page?: number, @Query('pageSize') pageSize?: number, @Query('keyword') keyword?: string) {
    return this.usersService.findAll({ page: Number(page) || 1, pageSize: Number(pageSize) || 10, keyword })
  }

  @Get(':id') @Permission('user:view')
  findOne(@Param('id', ParseIntPipe) id: number) { return this.usersService.findOne(id) }

  @Post() @Permission('user:create')
  create(@Body() dto: CreateUserDto) { return this.usersService.create(dto) }

  @Patch(':id') @Permission('user:edit')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateUserDto) { return this.usersService.update(id, dto) }

  @Delete(':id') @Permission('user:delete')
  remove(@Param('id', ParseIntPipe) id: number) { return this.usersService.remove(id) }

  @Post(':id/roles') @Permission('user:edit')
  assignRoles(@Param('id', ParseIntPipe) id: number, @Body() dto: AssignRolesDto, @Req() req: any) {
    const ip = req.ip || req.socket?.remoteAddress || '127.0.0.1'
    return this.usersService.assignRoles(id, dto.roleIds, req.user.id, ip)
  }

  @Public()
  @Get('health') checkHealth() { return { module: 'users', status: 'operational' } }
}
