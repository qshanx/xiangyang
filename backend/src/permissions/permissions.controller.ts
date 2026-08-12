import { Controller, Get } from '@nestjs/common'
import { PermissionsService } from './permissions.service'
import { Public } from '../auth/decorators/public.decorator'
import { Permission } from '../auth/decorators/permission.decorator'

@Controller('permissions')
export class PermissionsController {
  constructor(private readonly permissionsService: PermissionsService) {}

  @Get()
  @Permission('permission:view')
  findAll() {
    return this.permissionsService.findAll()
  }

  @Get('tree')
  @Permission('permission:view')
  getTree() {
    return this.permissionsService.getTree()
  }

  @Public()
  @Get('health')
  checkHealth() {
    return { module: 'permissions', status: 'operational' }
  }
}
