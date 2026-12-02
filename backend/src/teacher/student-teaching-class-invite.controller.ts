import { Body, Controller, Header, HttpCode, HttpStatus, Post, Req } from '@nestjs/common'
import { IsInt, IsString, Max, MaxLength, Min } from 'class-validator'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { TeacherClassSetupService } from './teacher-class-setup.service'

class PreviewTeachingClassInviteDto {
  @IsString() @MaxLength(64)
  code!: string
}

class JoinTeachingClassInviteDto extends PreviewTeachingClassInviteDto {
  @IsInt() @Min(1) @Max(2_147_483_647)
  classId!: number
}

@ActiveRole('student')
@Controller('student/teaching-classes/invitation')
export class StudentTeachingClassInviteController {
  constructor(private readonly service: TeacherClassSetupService) {}

  @Post('preview')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'private, no-store')
  preview(@Req() req: { user: { id: number } }, @Body() dto: PreviewTeachingClassInviteDto) {
    return this.service.previewInvitation(req.user.id, dto.code)
  }

  @Post('join')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'private, no-store')
  join(@Req() req: { user: { id: number } }, @Body() dto: JoinTeachingClassInviteDto) {
    return this.service.joinByInvitation(req.user.id, dto.code, dto.classId)
  }
}
