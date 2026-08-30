import { LearningCoreError } from '../../public/v1/errors'
import type { AuthorizedQuestionContentScope, AuthorizedQuestionPlacementScope, QuestionAuthoringScopeGuard, QuestionContentAuthoringScopeCommand, QuestionPlacementScopeCommand } from '../implementation/question-authoring-scope'
import { validateContentScope, validatePlacementScope } from '../implementation/question-authoring-scope'

/** Private write guard. Queries run in stable user → class → binding → lesson → knowledge-point order. */
export class PrismaQuestionAuthoringScopeGuard implements QuestionAuthoringScopeGuard {
  constructor(private readonly prisma: any) {}

  async authorizeContentScope(command: QuestionContentAuthoringScopeCommand): Promise<AuthorizedQuestionContentScope> {
    validateContentScope(command)
    const teacherId = id(command.actor.actorId, 'teacher')!; const classId = id(command.classRef, 'class')!; const courseId = id(command.courseRef, 'course')!
    try {
      return await this.prisma.$transaction(async (tx: any) => {
        const teacher = await tx.user.findUnique({ where: { id: teacherId }, select: { id: true, status: true, roles: { select: { role: { select: { name: true } } } } } })
        if (!teacher || teacher.status !== 1 || !teacher.roles.some((item: any) => item.role.name === 'teacher')) throw new LearningCoreError('not_found', '教师题目发布范围不存在')
        const classroom = await tx.class.findUnique({ where: { id: classId }, select: { id: true, status: true, teachers: { where: { teacherId, role: { in: ['head_teacher', 'subject'] } }, select: { id: true } } } })
        if (!classroom || classroom.status !== 1 || classroom.teachers.length !== 1) throw new LearningCoreError('access_revoked', '教师题目发布授权已撤销')
        const binding = await tx.courseContentScopeBinding.findUnique({ where: { bindingRef: command.bindingRef }, select: { bindingRef: true, status: true, lesson: { select: { id: true, type: true, courseId: true } } } })
        if (!binding || binding.status !== 'active' || binding.lesson.type !== 'lesson' || binding.lesson.courseId !== courseId) throw new LearningCoreError('not_found', '教师题目发布范围不存在')
        const projectCourse = await tx.projectCourse.findFirst({ where: { courseId, project: { status: 1, classes: { some: { classId, status: 1 } } } }, select: { id: true } })
        if (!projectCourse) throw new LearningCoreError('access_revoked', '教师题目发布授权已撤销')
        return { teacherRef: command.actor.actorId, classRef: command.classRef, bindingRef: command.bindingRef, courseRef: command.courseRef }
      })
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '教师题目发布授权暂不可用')
    }
  }
  async authorizePlacementScope(command: QuestionPlacementScopeCommand): Promise<AuthorizedQuestionPlacementScope> { validatePlacementScope(command); try { return await this.prisma.$transaction(async (tx: any) => { const base = await this.authorizeContentInTransaction(tx, command); const lessonId = id(command.lessonRef, 'lesson')!; const pointId = id(command.primaryKnowledgePointRef, 'knowledge-point')!; const binding = await tx.courseContentScopeBinding.findUnique({ where: { bindingRef: command.bindingRef }, select: { status: true, lesson: { select: { id: true, courseId: true } } } }); const point = await tx.knowledgePoint.findUnique({ where: { id: pointId }, select: { chapterId: true, chapter: { select: { courseId: true } } } }); if (!binding || binding.status !== 'active' || binding.lesson.id !== lessonId || binding.lesson.courseId !== id(command.courseRef, 'course') || !point || point.chapterId !== lessonId || point.chapter.courseId !== id(command.courseRef, 'course')) throw new LearningCoreError('not_found', '教师题目发布范围不存在'); return { ...base, lessonRef: command.lessonRef, primaryKnowledgePointRef: command.primaryKnowledgePointRef } }) } catch (error) { if (error instanceof LearningCoreError) throw error; throw new LearningCoreError('dependency_unavailable', '教师题目发布授权暂不可用') } }
  private async authorizeContentInTransaction(tx: any, command: QuestionContentAuthoringScopeCommand): Promise<AuthorizedQuestionContentScope> { const teacherId=id(command.actor.actorId,'teacher')!; const classId=id(command.classRef,'class')!; const courseId=id(command.courseRef,'course')!; const teacher=await tx.user.findUnique({where:{id:teacherId},select:{id:true,status:true,roles:{select:{role:{select:{name:true}}}}}}); if(!teacher||teacher.status!==1||!teacher.roles.some((x:any)=>x.role.name==='teacher')) throw new LearningCoreError('not_found','教师题目发布范围不存在'); const classroom=await tx.class.findUnique({where:{id:classId},select:{id:true,status:true,teachers:{where:{teacherId,role:{in:['head_teacher','subject']}},select:{id:true}}}}); if(!classroom||classroom.status!==1||classroom.teachers.length!==1) throw new LearningCoreError('access_revoked','教师题目发布授权已撤销'); const binding=await tx.courseContentScopeBinding.findUnique({where:{bindingRef:command.bindingRef},select:{status:true,lesson:{select:{type:true,courseId:true}}}}); if(!binding||binding.status!=='active'||binding.lesson.type!=='lesson'||binding.lesson.courseId!==courseId) throw new LearningCoreError('not_found','教师题目发布范围不存在'); const projectCourse=await tx.projectCourse.findFirst({where:{courseId,project:{status:1,classes:{some:{classId,status:1}}}},select:{id:true}}); if(!projectCourse) throw new LearningCoreError('access_revoked','教师题目发布授权已撤销'); return {teacherRef:command.actor.actorId,classRef:command.classRef,bindingRef:command.bindingRef,courseRef:command.courseRef} }
}

function id(value: string, prefix: string) { const match = new RegExp(`^${prefix}:([1-9]\\d*)$`).exec(value); const parsed = match ? Number(match[1]) : NaN; return Number.isSafeInteger(parsed) ? parsed : null }
