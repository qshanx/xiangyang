import { Body, Controller, Get, Header, Param, Post, Query, Req } from '@nestjs/common'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { LearningCoreError } from '../learning-core/public/v1'
import { throwLearningCoreHttpException } from '../common/learning-core-http'
import { StudentLessonAnimationService } from './student-lesson-animation.service'
import { validateAnimationCommand } from './animation/lesson-animation-progress'
@ActiveRole('student')
@Controller('student/learning-lessons/:lessonRef/animation')
export class StudentLessonAnimationController {
  constructor(private readonly service:StudentLessonAnimationService){}
  private input(req:any,lessonRef:string,query:unknown){
    if(req?.user?.activeRole!=='student'||!Number.isSafeInteger(req.user.id)||req.user.id<1)throw new LearningCoreError('forbidden','仅学生可访问本人动画课程')
    if(!/^lesson:[1-9]\d*$/.test(lessonRef)||!Number.isSafeInteger(Number(lessonRef.slice(7))))throw new LearningCoreError('invalid_command','课时编号无效')
    if(query && (typeof query!=='object'||Array.isArray(query)||Object.keys(query).length))throw new LearningCoreError('invalid_command','动画请求不能附加参数')
    return {learnerId:req.user.id,lessonId:Number(lessonRef.slice(7))}
  }
  @Get()
  @Header('Cache-Control','private, no-store')
  async read(@Req() req:any,@Param('lessonRef') ref:string,@Query() query:unknown){
    try{return await this.service.read(this.input(req,ref,query))}catch(e){throwLearningCoreHttpException(e)}
  }
  @Post('progress')
  @Header('Cache-Control','private, no-store')
  async progress(@Req() req:any,@Param('lessonRef') ref:string,@Query() query:unknown,@Body() body:unknown){
    return this.write(req,ref,query,body,'progress')
  }
  @Post('checkpoint')
  @Header('Cache-Control','private, no-store')
  async checkpoint(@Req() req:any,@Param('lessonRef') ref:string,@Query() query:unknown,@Body() body:unknown){
    return this.write(req,ref,query,body,'checkpoint')
  }
  private async write(req:any,ref:string,query:unknown,body:unknown,kind:string){
    try{
      const input=this.input(req,ref,query);validateAnimationCommand(body)
      if(body.kind!==kind)throw new LearningCoreError('invalid_command','保存类型无效')
      return await this.service.write({...input,command:body})
    }catch(e){throwLearningCoreHttpException(e)}
  }
}
