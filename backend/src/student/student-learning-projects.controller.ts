import { Body, Controller, Get, Header, Headers, Inject, Param, ParseIntPipe, Patch, Post, Req } from '@nestjs/common'
import { ArrayMaxSize, IsArray, IsInt, IsString, MaxLength, Min } from 'class-validator'
import { LEARNING_PROJECTS, type LearningProjects } from '../learning-core/public/v1'
import { throwLearningCoreHttpException } from '../common/learning-core-http'
import { ActiveRole } from '../auth/decorators/active-role.decorator'

class CreateProjectDto {
  @IsString() @MaxLength(80) name!: string
}
class UpdateProjectDto extends CreateProjectDto {
  @IsArray() @ArrayMaxSize(20) @IsInt({ each: true }) @Min(1, { each: true }) kbIds!: number[]
  @IsString() @MaxLength(2000) requirements!: string
  @IsInt() @Min(1) version!: number
}

@Controller('student/learning-projects')
@ActiveRole('student')
export class StudentLearningProjectsController {
  constructor(@Inject(LEARNING_PROJECTS) private readonly projects: LearningProjects) {}
  @Get()
  @Header('Cache-Control', 'private, no-store')
  async list(@Req() req: any) {
    try { return await this.projects.list(req.user.id) } catch (error) { throwLearningCoreHttpException(error) }
  }
  @Post()
  async create(@Req() req: any, @Body() dto: CreateProjectDto, @Headers('idempotency-key') key: string) {
    try { return await this.projects.create(req.user.id, dto.name, key) } catch (error) { throwLearningCoreHttpException(error) }
  }
  @Patch(':id')
  async update(@Req() req: any, @Param('id', ParseIntPipe) id: number, @Body() dto: UpdateProjectDto) {
    try { return await this.projects.update(req.user.id, id, dto) } catch (error) { throwLearningCoreHttpException(error) }
  }
}
