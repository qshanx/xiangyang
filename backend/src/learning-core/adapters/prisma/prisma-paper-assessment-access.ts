import type { PaperAssessmentAccess } from '../../implementation/ports'
import { requireCanonicalNumericLearningRef } from '../../implementation/require-command-learning-ref'
import { readLearnerCourseProjectAccess } from '../../implementation/learner-course-project-access'
import type { ContentCatalog } from '../../content/public/v1'

type Store = {
  user: { findMany(args: unknown): Promise<Array<{ id: number; status: number; roles: Array<{ role: { name: string } }> }>> }
  classTeacher: { findFirst(args: unknown): Promise<{ id: number } | null> }
  chapter: { findFirst(args: unknown): Promise<{ id: number } | null> }
  projectStudent: any
  classStudent: any
  projectClass: any
}

/** Narrow write authorization for teacher-collected papers; no role controller queries class tables. */
export class PrismaPaperAssessmentAccess implements PaperAssessmentAccess {
  constructor(private readonly store: Store, private readonly contentCatalog?: ContentCatalog) {}

  async authorize({ actorRef, learnerRef }: { actorRef: string; learnerRef: string }) {
    const teacherId = requireCanonicalNumericLearningRef(actorRef, 'teacher')
    const learnerId = requireCanonicalNumericLearningRef(learnerRef, 'student')
    const users = await this.store.user.findMany({
      where: { id: { in: [teacherId, learnerId] } },
      select: { id: true, status: true, roles: { select: { role: { select: { name: true } } } } },
    })
    const teacher = users.find(user => user.id === teacherId)
    const learner = users.find(user => user.id === learnerId)
    if (teacher?.status !== 1 || learner?.status !== 1
      || !teacher.roles.some(item => item.role.name === 'teacher')
      || !learner.roles.some(item => item.role.name === 'student')) return undefined
    const membership = await this.store.classTeacher.findFirst({
      where: {
        teacherId,
        role: 'head_teacher',
        class: { status: 1, students: { some: { studentId: learnerId, status: 1 } } },
      },
      select: { id: true },
    })
    return membership ? 'teacher_class' as const : undefined
  }

  async authorizeTeacher({ actorRef, learnerRef, unitRef, classRef, context }: Parameters<PaperAssessmentAccess['authorizeTeacher']>[0]) {
    if (!this.contentCatalog) return undefined
    const resolved = await this.contentCatalog.resolveTeacherPaperScope({ actor: { actorId: actorRef, role: 'teacher' }, learnerRef, lessonRef: unitRef, classRef, context })
    return { classRef: resolved.classRef, teachingScopeRef: resolved.teachingScopeRef, teachingScopeVersion: resolved.teachingScopeVersion }
  }

  async authorizeStudent({ actorRef, learnerRef, unitRef }: Parameters<PaperAssessmentAccess['authorizeStudent']>[0]) {
    if (actorRef !== learnerRef) return undefined
    const studentId = requireCanonicalNumericLearningRef(learnerRef, 'student')
    const lessonId = requireCanonicalNumericLearningRef(unitRef, 'lesson')
    const users = await this.store.user.findMany({ where: { id: { in: [studentId] } }, select: { id: true, status: true, roles: { select: { role: { select: { name: true } } } } } })
    const student = users[0]
    if (student?.status !== 1 || !student.roles.some(item => item.role.name === 'student')) return undefined
    const projectIds = (await readLearnerCourseProjectAccess(this.store as any, studentId)).map(entry => entry.projectId)
    if (projectIds.length === 0) return undefined
    const lesson = await this.store.chapter.findFirst({ where: { id: lessonId, type: 'lesson', course: { status: 1, projectCourses: { some: { projectId: { in: projectIds } } } } }, select: { id: true } })
    return lesson ? 'self' as const : undefined
  }
}
