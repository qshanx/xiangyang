import { Body, Controller, Get, Header, HttpCode, HttpStatus, Param, ParseIntPipe, Post, Query, Req } from '@nestjs/common'
import { ArrayNotEmpty, IsArray, IsInt, IsOptional, IsString, MaxLength, MinLength } from 'class-validator'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { TeacherClassSetupService } from './teacher-class-setup.service'

class CreateTeacherClassDto {
  @IsString() @MinLength(1) @MaxLength(100)
  name!: string

  @IsInt()
  gradeId!: number

  @IsOptional() @IsString() @MaxLength(20)
  schoolYear?: string
}

class AddTeacherClassStudentsDto {
  @IsArray()
  @ArrayNotEmpty()
  @IsInt({ each: true })
  studentIds!: number[]
}

@ActiveRole('teacher')
@Controller('teacher/class-setup')
export class TeacherClassSetupController {
  constructor(private readonly service: TeacherClassSetupService) {}

  @Get('grades')
  listGrades() { return this.service.listGrades() }

  @Get('classes')
  listClasses(@Req() req: any) { return this.service.listClasses(req.user.id) }

  @Post('classes')
  createClass(@Req() req: any, @Body() dto: CreateTeacherClassDto) { return this.service.createClass(req.user.id, dto) }

  @Get('classes/:classId/invitation')
  @Header('Cache-Control', 'private, no-store')
  readInvitation(@Req() req: any, @Param('classId', ParseIntPipe) classId: number) {
    return this.service.readInvitation(req.user.id, classId)
  }

  @Get('students')
  searchStudents(@Query('keyword') keyword?: string) { return this.service.searchStudents(keyword || '') }

  @Post('classes/:classId/students')
  addStudents(@Req() req: any, @Param('classId', ParseIntPipe) classId: number, @Body() dto: AddTeacherClassStudentsDto) {
    return this.service.addStudents(req.user.id, classId, dto)
  }

  @Post('classes/:classId/students/:studentId/remove')
  @Header('Cache-Control', 'private, no-store')
  @HttpCode(HttpStatus.OK)
  removeStudent(
    @Req() req: { user: { id: number } },
    @Param('classId', ParseIntPipe) classId: number,
    @Param('studentId', ParseIntPipe) studentId: number,
  ) {
    return this.service.removeStudent(req.user.id, classId, studentId)
  }
}
