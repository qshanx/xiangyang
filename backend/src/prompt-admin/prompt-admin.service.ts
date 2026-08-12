import { Injectable, Inject, NotFoundException, BadRequestException, Logger } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'
import { CreatePromptDto, UpdatePromptDto } from './dto/prompt.dto'

@Injectable()
export class PromptAdminService {
  private readonly logger = new Logger(PromptAdminService.name)
  constructor(@Inject('PRISMA') private readonly prisma: PrismaClient) {}
  async findAll(query: { page?: number; pageSize?: number; keyword?: string; status?: string }) {
    const page = query.page || 1
    const pageSize = query.pageSize || 20
    const where: any = {}
    if (query.keyword) where.OR = [{ name: { contains: query.keyword } }]
    if (query.status === 'active') where.status = 1
    else if (query.status === 'inactive') where.status = 0

    const [list, total] = await Promise.all([
      this.prisma.knowledgePrompt.findMany({
        where, skip: (page - 1) * pageSize, take: pageSize,
        include: {
          kbBindings: {
            include: { knowledgeBase: { select: { id: true, name: true, subject: { select: { name: true } }, grade: { select: { name: true } } } } },
            orderBy: { sortOrder: 'asc' },
          },
        },
        orderBy: { sortOrder: 'asc' },
      }),
      this.prisma.knowledgePrompt.count({ where }),
    ])
    return { list, total, page, pageSize }
  }

  async findOne(id: number) {
    const p = await this.prisma.knowledgePrompt.findUnique({
      where: { id },
      include: {
        kbBindings: {
          include: { knowledgeBase: { include: { subject: true, grade: true, textbook: true } } },
        },
      },
    })
    if (!p) throw new NotFoundException('指令不存在')
    return p
  }

  async create(dto: CreatePromptDto, userId: number) {
    const data: any = {
      name: dto.name,
      systemPrompt: dto.systemPrompt,
      description: dto.description || null,
      status: dto.status ?? 1,
      createdById: userId,
    }

    // Collect KBs to bind
    let kbIds = dto.knowledgeBaseIds || []
    // Backward compat: if knowledgeBaseId is set and not in array, add it
    if (dto.knowledgeBaseId && !kbIds.includes(dto.knowledgeBaseId)) {
      kbIds.push(dto.knowledgeBaseId)
    }

    // Validate and check conflicts
    const conflictErrors = await this.validateBindings(kbIds, null)
    if (conflictErrors.length > 0) {
      throw new BadRequestException(conflictErrors.join('；'))
    }

    // Create the prompt (use N:N table, don't touch 1:1 knowledgeBaseId)
    // Don't set knowledgeBaseId — use N:N bindings only
    delete data.knowledgeBaseId
    data.sortOrder = 0
    const prompt = await this.prisma.knowledgePrompt.create({ data })
    await this.reorderKnowledgePrompts()

    // Create N:N bindings
    if (kbIds.length > 0) {
      await this.prisma.knowledgeBaseInstruction.createMany({
        data: kbIds.map((kbId, idx) => ({
          knowledgeBaseId: kbId,
          instructionId: prompt.id,
          sortOrder: idx,
          isDefault: 1,
        })),
      })
    }

    return this.findOne(prompt.id)
  }

  async update(id: number, dto: UpdatePromptDto) {
    const p = await this.prisma.knowledgePrompt.findUnique({
      where: { id },
      include: { kbBindings: true },
    })
    if (!p) throw new NotFoundException('指令不存在')

    const data: any = {}
    if (dto.name !== undefined) data.name = dto.name
    if (dto.systemPrompt !== undefined) data.systemPrompt = dto.systemPrompt
    if (dto.description !== undefined) data.description = dto.description
    if (dto.status !== undefined) data.status = dto.status

    // Determine KB list
    let kbIds: number[] | undefined = undefined
    if (dto.knowledgeBaseIds !== undefined) {
      kbIds = dto.knowledgeBaseIds
    } else if (dto.knowledgeBaseId !== undefined) {
      kbIds = dto.knowledgeBaseId ? [dto.knowledgeBaseId] : []
    }

    if (kbIds !== undefined) {
      // Only update N:N bindings, don't touch 1:1 knowledgeBaseId field
      delete data.knowledgeBaseId

      // Check conflicts
      const conflictErrors = await this.validateBindings(kbIds, id)
      if (conflictErrors.length > 0) {
        throw new BadRequestException(conflictErrors.join('；'))
      }

      // Replace all N:N bindings
      await this.prisma.knowledgeBaseInstruction.deleteMany({ where: { instructionId: id } })
      if (kbIds.length > 0) {
        await this.prisma.knowledgeBaseInstruction.createMany({
          data: kbIds.map((kbId, idx) => ({
            knowledgeBaseId: kbId,
            instructionId: id,
            sortOrder: idx,
            isDefault: 1, // All active bindings are default
          })),
        })
      }
    }

    const updated = await this.prisma.knowledgePrompt.update({
      where: { id }, data,
    })
    return this.findOne(updated.id)
  }

  async remove(id: number) {
    const p = await this.prisma.knowledgePrompt.findUnique({ where: { id } })
    if (!p) throw new NotFoundException('指令不存在')
    // Cascade will handle KnowledgeBaseInstruction deletion
    await this.prisma.knowledgePrompt.delete({ where: { id } })
    return { message: '删除成功' }
  }

  /**
   * Validate that the given KB IDs are not occupied by other default-active instructions.
   * Returns a list of error messages; empty = no conflicts.
   */
  private async validateBindings(kbIds: number[], excludeInstructionId: number | null): Promise<string[]> {
    if (!kbIds || kbIds.length === 0) return []

    const existingDefaults = await this.prisma.knowledgeBaseInstruction.findMany({
      where: {
        knowledgeBaseId: { in: kbIds },
        isDefault: 1,
        instructionId: excludeInstructionId ? { not: excludeInstructionId } : undefined,
      },
      include: {
        knowledgeBase: { select: { name: true } },
        instruction: { select: { name: true } },
      },
    })

    const errors: string[] = []
    for (const ed of existingDefaults) {
      errors.push(`知识库「${ed.knowledgeBase.name}」已有默认生效指令「${ed.instruction.name}」`)
    }
    return errors
  }

  /** 按关联年级排序(低→高)+名称自动重算 sortOrder */
  private async reorderKnowledgePrompts() {
    const prompts = await this.prisma.knowledgePrompt.findMany({
      include: { knowledgeBase: { include: { grade: true } } },
    })
    prompts.sort((a, b) => {
      const gA = a.knowledgeBase?.grade?.sortOrder ?? 999
      const gB = b.knowledgeBase?.grade?.sortOrder ?? 999
      if (gA !== gB) return gA - gB
      return a.name.localeCompare(b.name, 'zh-CN')
    })
    for (let i = 0; i < prompts.length; i++) {
      const newOrder = i + 1
      if (prompts[i].sortOrder !== newOrder) {
        await this.prisma.knowledgePrompt.update({ where: { id: prompts[i].id }, data: { sortOrder: newOrder } })
      }
    }
    this.logger.log(`[reorder] KnowledgePrompt ${prompts.length} 条排序完成`)
  }

  async reorder() {
    await this.reorderKnowledgePrompts()
    return { message: '排序完成' }
  }
}
