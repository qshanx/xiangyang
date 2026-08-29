import { ClassReviewAutomationEligibilityPager, type ClassReviewAutomationEligibility } from '../../implementation/class-review-automation-eligibility-source'
import { LearningCoreError } from '../../../public/v1/errors'

const MAX_ELIGIBLE_CLASSES = 1_000

/** DB-authoritative discovery for the single PeriodicSummary automation owner. */
export class PrismaClassReviewAutomationEligibilitySource extends ClassReviewAutomationEligibilityPager {
  constructor(private readonly prisma: any) { super() }

  protected async eligibleClasses(): Promise<Array<Omit<ClassReviewAutomationEligibility, 'sourceVersion'>>> {
    const rows = await this.prisma.class.findMany({
      where: {
        status: 1,
        teachers: { some: { role: 'head_teacher', teacher: { status: 1, roles: { some: { role: { name: 'teacher' } } } } } },
      },
      select: {
        id: true,
        teachers: {
          where: { role: 'head_teacher', teacher: { status: 1, roles: { some: { role: { name: 'teacher' } } } } },
          select: { teacherId: true },
          orderBy: { teacherId: 'asc' },
        },
      },
      orderBy: { id: 'asc' },
      take: MAX_ELIGIBLE_CLASSES + 1,
    })
    if (rows.length > MAX_ELIGIBLE_CLASSES) throw new LearningCoreError('dependency_unavailable', '班级复盘自动化资格扫描超出上限')
    return rows.map((row: any) => ({
      classRef: `class:${row.id}` as `class:${number}`,
      eligibility: true as const,
      authorizedHeadTeacherRefs: row.teachers.map((teacher: { teacherId: number }) => `teacher:${teacher.teacherId}` as `teacher:${number}`),
    }))
  }
}
