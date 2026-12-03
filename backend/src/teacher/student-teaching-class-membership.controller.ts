import { Controller, Get, Header, HttpCode, HttpStatus, Param, ParseIntPipe, Post, Req } from '@nestjs/common'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { TeacherClassSetupService } from './teacher-class-setup.service'

@ActiveRole('student')
@Controller('student/teaching-classes')
export class StudentTeachingClassMembershipController {
  constructor(private readonly service: TeacherClassSetupService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  list(@Req() req: { user: { id: number } }) {
    return this.service.listStudentClasses(req.user.id)
  }

  @Post(':classId/leave')
  @Header('Cache-Control', 'private, no-store')
  @HttpCode(HttpStatus.OK)
  leave(@Req() req: { user: { id: number } }, @Param('classId', ParseIntPipe) classId: number) {
    return this.service.leaveStudentClass(req.user.id, classId)
  }
}
