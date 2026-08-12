import { Injectable, Inject, NotFoundException, BadRequestException, Logger } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'
import { BindInstructionsDto, UpdateSortDto } from './dto/kb-instruction.dto'

@Injectable()
export class KbInstructionsService {
  private readonly logger = new Logger(KbInstructionsService.name)
  constructor(@Inject('PRISMA') private readonly prisma: PrismaClient) {}

  async getInstructions(kbId: number) {
    const kb = await this.prisma.knowledgeBase.findUnique({ where: { id: kbId } })
    if (!kb) throw new NotFoundException('知识库不存在')

    const bindings = await this.prisma.knowledgeBaseInstruction.findMany({
      where: { knowledgeBaseId: kbId },
      orderBy: { sortOrder: 'asc' },
      include: {
        instruction: {
          include: {
            creator: { select: { name: true } },
            versions: { orderBy: { createdAt: 'desc' }, take: 1, select: { version: true } },
          },
        },
      },
    })

    return bindings.map(b => ({
      id: b.id,
      knowledgeBaseId: b.knowledgeBaseId,
      instructionId: b.instructionId,
      sortOrder: b.sortOrder,
      isDefault: b.isDefault === 1,
      createdAt: b.createdAt,
      updatedAt: b.updatedAt,
      instruction: {
        id: b.instruction.id,
        name: b.instruction.name,
        description: b.instruction.description,
        systemPrompt: b.instruction.systemPrompt,
        status: b.instruction.status,
        createdByName: b.instruction.creator?.name || null,
        latestVersion: b.instruction.versions[0]?.version || null,
      },
    }))
  }

  async bindInstructions(kbId: number, dto: BindInstructionsDto) {
    const kb = await this.prisma.knowledgeBase.findUnique({ where: { id: kbId } })
    if (!kb) throw new NotFoundException('知识库不存在')

    const existing = await this.prisma.knowledgeBaseInstruction.findMany({
      where: { knowledgeBaseId: kbId },
      select: { instructionId: true },
    })
    const existingIds = new Set(existing.map(e => e.instructionId))

    // 过滤已绑定的指令
    const newIds = dto.instructionIds.filter(id => !existingIds.has(id))
    if (newIds.length === 0) {
      throw new BadRequestException('所选指令均已绑定，无需重复添加')
    }

    // 验证指令存在
    const existingInstructions = await this.prisma.knowledgePrompt.findMany({
      where: { id: { in: newIds } },
    })
    if (existingInstructions.length !== newIds.length) {
      throw new BadRequestException('部分指令不存在')
    }

    // 获取当前最大排序
    const maxSort = await this.prisma.knowledgeBaseInstruction.aggregate({
      where: { knowledgeBaseId: kbId },
      _max: { sortOrder: true },
    })
    let nextSort = (maxSort._max.sortOrder ?? -1) + 1

    // 批量创建绑定
    await this.prisma.$transaction(
      newIds.map(id =>
        this.prisma.knowledgeBaseInstruction.create({
          data: { knowledgeBaseId: kbId, instructionId: id, sortOrder: nextSort++ },
        })
      )
    )

    this.logger.log(`✅ 知识库 ${kbId} 绑定 ${newIds.length} 个指令`)
    return { message: `成功绑定 ${newIds.length} 个指令` }
  }

  async unbindInstruction(kbId: number, instructionId: number) {
    const binding = await this.prisma.knowledgeBaseInstruction.findUnique({
      where: { knowledgeBaseId_instructionId: { knowledgeBaseId: kbId, instructionId } },
    })
    if (!binding) throw new NotFoundException('绑定关系不存在')

    await this.prisma.knowledgeBaseInstruction.delete({
      where: { id: binding.id },
    })

    this.logger.log(`✅ 知识库 ${kbId} 解除指令 ${instructionId} 绑定`)
    return { message: '已解除绑定' }
  }

  async setDefault(kbId: number, instructionId: number) {
    const kb = await this.prisma.knowledgeBase.findUnique({ where: { id: kbId } })
    if (!kb) throw new NotFoundException('知识库不存在')

    const binding = await this.prisma.knowledgeBaseInstruction.findUnique({
      where: { knowledgeBaseId_instructionId: { knowledgeBaseId: kbId, instructionId } },
    })
    if (!binding) throw new NotFoundException('该指令未绑定到此知识库')

    // 事务：先清除所有默认，再设置新的默认
    await this.prisma.$transaction([
      this.prisma.knowledgeBaseInstruction.updateMany({
        where: { knowledgeBaseId: kbId, isDefault: 1 },
        data: { isDefault: 0 },
      }),
      this.prisma.knowledgeBaseInstruction.update({
        where: { id: binding.id },
        data: { isDefault: 1 },
      }),
    ])

    this.logger.log(`✅ 知识库 ${kbId} 默认指令设为 ${instructionId}`)
    return { message: '已设置为默认指令' }
  }

  async updateSort(kbId: number, dto: UpdateSortDto) {
    await this.prisma.$transaction(
      dto.items.map(item =>
        this.prisma.knowledgeBaseInstruction.updateMany({
          where: { knowledgeBaseId: kbId, instructionId: item.instructionId },
          data: { sortOrder: item.sortOrder },
        })
      )
    )
    return { message: '排序已更新' }
  }
}
