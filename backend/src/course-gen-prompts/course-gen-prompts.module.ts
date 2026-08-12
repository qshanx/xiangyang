import { Module } from '@nestjs/common'
import { CourseGenPromptsController } from './course-gen-prompts.controller'
import { CourseGenPromptsService } from './course-gen-prompts.service'

@Module({ controllers: [CourseGenPromptsController], providers: [CourseGenPromptsService], exports: [CourseGenPromptsService] })
export class CourseGenPromptsModule {}
