import { LearningCoreError } from '../../public/v1/errors'
import type { AuthorizedQuestionContentScope, AuthorizedQuestionPlacementScope, QuestionAuthoringScopeGuard, QuestionContentAuthoringScopeCommand, QuestionPlacementScopeCommand } from '../implementation/question-authoring-scope'
import { validateContentScope, validatePlacementScope } from '../implementation/question-authoring-scope'

/** Private write guard. Queries run in stable user → class → binding → lesson → knowledge-point order. */
export class PrismaQuestionAuthoringScopeGuard implements QuestionAuthoringScopeGuard {
  constructor(private readonly prisma: any) {}

  async authorizeContentScope(command: QuestionContentAuthoringScopeCommand): Promise<AuthorizedQuestionContentScope> {
    try {
      return await this.prisma.$transaction((tx: any) => this.authorizeContentScopeInTransaction(tx, command))
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '教师题目发布授权暂不可用')
    }
  }
  async authorizeContentScopeInTransaction(tx: any, command: QuestionContentAuthoringScopeCommand): Promise<AuthorizedQuestionContentScope> {
    validateContentScope(command)
    return this.authorizeContentInTransaction(tx, command)
  }
  async authorizePlacementScope(command: QuestionPlacementScopeCommand): Promise<AuthorizedQuestionPlacementScope> {
    validatePlacementScope(command)
    try {
      return await this.prisma.$transaction(tx => this.authorizePlacementScopeInTransaction(tx, command))
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '教师题目发布授权暂不可用')
    }
  }

  /** Locks every mutable authorization fact, then rechecks immediately before the question writer mutates state. */
  async authorizePlacementScopeInTransaction(tx: any, command: QuestionPlacementScopeCommand): Promise<AuthorizedQuestionPlacementScope> {
    validatePlacementScope(command)
    await this.authorizePlacementInTransaction(tx, command)
    await this.lockPlacementAuthorization(tx, command)
    return this.authorizePlacementInTransaction(tx, command)
  }

  private async authorizePlacementInTransaction(tx: any, command: QuestionPlacementScopeCommand): Promise<AuthorizedQuestionPlacementScope> {
    const base = await this.authorizeContentInTransaction(tx, command)
    const lessonId = id(command.lessonRef, 'lesson')!
    const pointId = id(command.primaryKnowledgePointRef, 'knowledge-point')!
    const binding = await tx.courseContentScopeBinding.findUnique({ where: { bindingRef: command.bindingRef }, select: { status: true, lesson: { select: { id: true, courseId: true } } } })
    const point = await tx.knowledgePoint.findUnique({ where: { id: pointId }, select: { chapterId: true, chapter: { select: { courseId: true } } } })
    if (!binding || binding.status !== 'active' || binding.lesson.id !== lessonId || binding.lesson.courseId !== id(command.courseRef, 'course') || !point || point.chapterId !== lessonId || point.chapter.courseId !== id(command.courseRef, 'course')) {
      throw new LearningCoreError('not_found', '教师题目发布范围不存在')
    }
    return { ...base, lessonRef: command.lessonRef, primaryKnowledgePointRef: command.primaryKnowledgePointRef }
  }

  private async lockPlacementAuthorization(tx: any, command: QuestionPlacementScopeCommand) {
    if (typeof tx.$queryRawUnsafe !== 'function') throw new LearningCoreError('dependency_unavailable', '教师题目发布授权锁暂不可用')
    const teacherId = id(command.actor.actorId, 'teacher')!
    const classId = id(command.classRef, 'class')!
    const courseId = id(command.courseRef, 'course')!
    const lessonId = id(command.lessonRef, 'lesson')!
    const pointId = id(command.primaryKnowledgePointRef, 'knowledge-point')!
    await tx.$queryRawUnsafe('SELECT id FROM users WHERE id = $1 FOR UPDATE', teacherId)
    await tx.$queryRawUnsafe('SELECT id FROM classes WHERE id = $1 FOR UPDATE', classId)
    await tx.$queryRawUnsafe("SELECT id FROM class_teachers WHERE class_id = $1 AND teacher_id = $2 AND role IN ('head_teacher', 'subject') FOR UPDATE", classId, teacherId)
    await tx.$queryRawUnsafe('SELECT id FROM course_content_scope_bindings WHERE binding_ref = $1 AND lesson_id = $2 FOR UPDATE', command.bindingRef, lessonId)
    await tx.$queryRawUnsafe('SELECT id FROM chapters WHERE id = $1 AND course_id = $2 FOR UPDATE', lessonId, courseId)
    await tx.$queryRawUnsafe('SELECT id FROM knowledge_points WHERE id = $1 AND chapter_id = $2 FOR UPDATE', pointId, lessonId)
    await tx.$queryRawUnsafe('SELECT pc.id FROM project_courses pc JOIN projects p ON p.id = pc.project_id JOIN project_classes pcls ON pcls.project_id = p.id WHERE pc.course_id = $1 AND p.status = 1 AND pcls.class_id = $2 AND pcls.status = 1 FOR UPDATE OF pc, p, pcls', courseId, classId)
  }
  private async authorizeContentInTransaction(tx: any, command: QuestionContentAuthoringScopeCommand): Promise<AuthorizedQuestionContentScope> { const teacherId=id(command.actor.actorId,'teacher')!; const classId=id(command.classRef,'class')!; const courseId=id(command.courseRef,'course')!; const permissionCode=command.permission??'question:view'; const teacher=await tx.user.findUnique({where:{id:teacherId},select:{id:true,status:true,roles:{select:{role:{select:{name:true,permissions:{select:{permission:{select:{code:true}}}}}}}}}}); if(!teacher||teacher.status!==1||!teacher.roles.some((x:any)=>x.role.name==='teacher'&&x.role.permissions.some((permission:any)=>permission.permission.code===permissionCode))) throw new LearningCoreError('not_found','教师题目发布范围不存在'); const classroom=await tx.class.findUnique({where:{id:classId},select:{id:true,status:true,teachers:{where:{teacherId,role:{in:['head_teacher','subject']}},select:{id:true}}}}); if(!classroom||classroom.status!==1||classroom.teachers.length!==1) throw new LearningCoreError('access_revoked','教师题目发布授权已撤销'); const binding=await tx.courseContentScopeBinding.findUnique({where:{bindingRef:command.bindingRef},select:{status:true,lesson:{select:{type:true,courseId:true}}}}); if(!binding||binding.status!=='active'||binding.lesson.type!=='lesson'||binding.lesson.courseId!==courseId) throw new LearningCoreError('not_found','教师题目发布范围不存在'); const projectCourse=await tx.projectCourse.findFirst({where:{courseId,project:{status:1,classes:{some:{classId:classId,status:1}}}},select:{id:true}}); if(!projectCourse) throw new LearningCoreError('access_revoked','教师题目发布授权已撤销'); return {teacherRef:command.actor.actorId,classRef:command.classRef,bindingRef:command.bindingRef,courseRef:command.courseRef} }
}

function id(value: string, prefix: string) { const match = new RegExp(`^${prefix}:([1-9]\\d*)$`).exec(value); const parsed = match ? Number(match[1]) : NaN; return Number.isSafeInteger(parsed) ? parsed : null }
