import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import { CourseContentBindingService } from './course-content-binding.service'
import { Grade8MathCourseBootstrap } from './grade8-math-course-bootstrap'

type KnowledgeBaseSource = {
  grade?: { name?: string | null } | null
  subject?: { name?: string | null } | null
  documents?: Array<{ currentReadyVersion?: { versionRef?: string | null, status?: string | null, outlines?: Array<unknown> } | null }>
}

export function grade8MathReadySourceRefs(source: KnowledgeBaseSource): string[] {
  if (source.grade?.name !== '八年级' || source.subject?.name !== '数学') throw new Error('GRADE8_MATH_COURSE_KNOWLEDGE_BASE_INVALID')
  const refs = [...new Set((source.documents || []).flatMap(document => {
    const version = document.currentReadyVersion
    return version?.status === 'ready' && typeof version.versionRef === 'string' && version.outlines?.length
      ? [version.versionRef]
      : []
  }))]
  if (refs.length < 1 || refs.length > 2) throw new Error('GRADE8_MATH_COURSE_SOURCE_SET_INVALID')
  return refs
}

@Injectable()
export class Grade8MathCourseBootstrapService {
  constructor(
    @Inject('PRISMA') private readonly prisma: PrismaClient,
    private readonly contentBindings: CourseContentBindingService,
  ) {}

  async run(knowledgeBaseId: number, courseName: string, actorId: number) {
    if (!Number.isSafeInteger(knowledgeBaseId) || knowledgeBaseId < 1 || !Number.isSafeInteger(actorId) || actorId < 1) throw new BadRequestException('建课参数非法')
    const source = await (this.prisma as any).knowledgeBase.findUnique({
      where: { id: knowledgeBaseId },
      select: {
        grade: { select: { name: true } },
        subject: { select: { name: true } },
        documents: { select: { currentReadyVersion: { select: { versionRef: true, status: true, outlines: { select: { id: true }, take: 1 } } } } },
      },
    }) as KnowledgeBaseSource | null
    if (!source) throw new NotFoundException('知识库不存在')
    let documentVersionRefs: string[]
    try {
      documentVersionRefs = grade8MathReadySourceRefs(source)
    } catch (error) {
      if ((error as Error).message === 'GRADE8_MATH_COURSE_KNOWLEDGE_BASE_INVALID') throw new BadRequestException('仅支持八年级数学教材建课')
      throw new ConflictException('知识库缺少已就绪且已提取目录的教材版本')
    }
    return new Grade8MathCourseBootstrap(this.prisma as any, this.contentBindings).run({ knowledgeBaseId, documentVersionRefs, courseName, actorId })
  }
}
