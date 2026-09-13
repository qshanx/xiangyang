import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import { CourseContentBindingService } from './course-content-binding.service'
import { Grade8MathCourseBootstrap } from './grade8-math-course-bootstrap'
import { Grade8MathLegacyRagCourseBootstrap } from './grade8-math-legacy-rag-course-bootstrap'

type KnowledgeBaseSource = {
  name?: string | null
  grade?: { name?: string | null } | null
  subject?: { name?: string | null } | null
  documents?: Array<{ currentReadyVersion?: { versionRef?: string | null, status?: string | null, outlines?: Array<unknown> } | null }>
}

export function studentTextbookReadySourceRefs(source: KnowledgeBaseSource): string[] {
  if (isGrade8MathUpperReference(source)) throw new Error('STUDENT_TEXTBOOK_COURSE_REFERENCE_ONLY')
  if (!['七年级', '八年级'].includes(String(source.grade?.name)) || !['数学', '英语'].includes(String(source.subject?.name))) {
    throw new Error('STUDENT_TEXTBOOK_COURSE_KNOWLEDGE_BASE_INVALID')
  }
  const refs = [...new Set((source.documents || []).flatMap(document => {
    const version = document.currentReadyVersion
    return version?.status === 'ready' && typeof version.versionRef === 'string' && version.outlines?.length
      ? [version.versionRef]
      : []
  }))]
  if (refs.length < 1 || refs.length > 2) throw new Error('STUDENT_TEXTBOOK_COURSE_SOURCE_SET_INVALID')
  return refs
}

function isGrade8MathUpperReference(source: KnowledgeBaseSource): boolean {
  return source.grade?.name === '八年级' && source.subject?.name === '数学' && String(source.name || '').includes('八年级上册数学')
}

export function grade8MathReadySourceRefs(source: KnowledgeBaseSource): string[] {
  if (source.grade?.name !== '八年级' || source.subject?.name !== '数学') throw new Error('GRADE8_MATH_COURSE_KNOWLEDGE_BASE_INVALID')
  try {
    return studentTextbookReadySourceRefs(source)
  } catch (error) {
    if ((error as Error).message === 'STUDENT_TEXTBOOK_COURSE_SOURCE_SET_INVALID') throw new Error('GRADE8_MATH_COURSE_SOURCE_SET_INVALID')
    throw error
  }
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
        name: true,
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
      if ((error as Error).message === 'STUDENT_TEXTBOOK_COURSE_REFERENCE_ONLY') throw new BadRequestException('八年级上册数学仅作教材格式参照，不建立或改写课程')
      if ((error as Error).message === 'GRADE8_MATH_COURSE_KNOWLEDGE_BASE_INVALID') throw new BadRequestException('仅支持八年级数学教材建课')
      throw new ConflictException('知识库缺少已就绪且已提取目录的教材版本')
    }
    return new Grade8MathCourseBootstrap(this.prisma as any, this.contentBindings).run({ knowledgeBaseId, documentVersionRefs, courseName, actorId })
  }
}

/**
 * Creates a student-visible whole-book course for the supported junior-high
 * textbook catalog. It only reads already published RAG sources and never
 * reimports or rewrites the textbook document.
 */
@Injectable()
export class StudentTextbookCourseBootstrapService {
  constructor(
    @Inject('PRISMA') private readonly prisma: PrismaClient,
    private readonly contentBindings: CourseContentBindingService,
  ) {}

  async run(knowledgeBaseId: number, courseName: string, actorId: number) {
    if (!Number.isSafeInteger(knowledgeBaseId) || knowledgeBaseId < 1 || !Number.isSafeInteger(actorId) || actorId < 1) {
      throw new BadRequestException('建课参数非法')
    }
    const source = await (this.prisma as any).knowledgeBase.findUnique({
      where: { id: knowledgeBaseId },
      select: {
        name: true,
        grade: { select: { name: true } },
        subject: { select: { name: true } },
        documents: { select: { currentReadyVersion: { select: { versionRef: true, status: true, outlines: { select: { id: true }, take: 1 } } } } },
      },
    }) as KnowledgeBaseSource | null
    if (!source) throw new NotFoundException('知识库不存在')

    let documentVersionRefs: string[]
    try {
      documentVersionRefs = studentTextbookReadySourceRefs(source)
    } catch (error) {
      const code = (error as Error).message
      if (code === 'STUDENT_TEXTBOOK_COURSE_REFERENCE_ONLY') {
        throw new BadRequestException('八年级上册数学仅作教材格式参照，不建立或改写课程')
      }
      if (code === 'STUDENT_TEXTBOOK_COURSE_KNOWLEDGE_BASE_INVALID') {
        throw new BadRequestException('仅支持七、八年级数学或英语教材建课')
      }
      const readySourceCount = (source.documents || []).filter(document => {
        const version = document.currentReadyVersion
        return version?.status === 'ready' && typeof version.versionRef === 'string' && version.outlines?.length
      }).length
      if (readySourceCount > 0) throw new ConflictException('知识库的就绪教材版本数量异常，不能建立课程')
      try {
        return await new Grade8MathLegacyRagCourseBootstrap(this.prisma as any).run(knowledgeBaseId, courseName)
      } catch (legacyError) {
        const legacyCode = (legacyError as Error).message
        if (legacyCode === 'STUDENT_TEXTBOOK_COURSE_LEGACY_SOURCE_SET_INVALID') {
          throw new ConflictException('知识库尚未形成可建课的教材目录，请等待教材识别完成')
        }
        throw legacyError
      }
    }
    return new Grade8MathCourseBootstrap(this.prisma as any, this.contentBindings).run({ knowledgeBaseId, documentVersionRefs, courseName, actorId })
  }
}
