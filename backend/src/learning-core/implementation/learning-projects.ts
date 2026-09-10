import type { PrismaClient } from '@prisma/client'
import type { ContentCatalog } from '../content/public/v1/content-catalog.interface'
import type { LearningProjects } from '../public/v1/learning-projects'
import { LearningCoreError } from '../public/v1/errors'

const selection = { id: true, name: true, kbIds: true, requirements: true, version: true } as const

/** Owns private project defaults; only the conversation owner snapshots them. */
export class PrismaLearningProjects implements LearningProjects {
  constructor(private readonly prisma: PrismaClient, private readonly catalog: ContentCatalog) {}

  list(userId: number) {
    return this.prisma.studentLearningProject.findMany({ where: { userId }, orderBy: { updatedAt: 'desc' }, select: selection })
  }

  async create(userId: number, name: string, requestKey: string) {
    name = name.trim()
    if (!name || name.length > 80 || !requestKey || requestKey.length > 100) throw new LearningCoreError('invalid_command', '项目名称或请求标识无效')
    const row = await this.prisma.studentLearningProject.upsert({
      where: { userId_requestKey: { userId, requestKey } }, update: {},
      create: { userId, name, requestKey }, select: selection,
    })
    if (row.name !== name) throw new LearningCoreError('invalid_command', '请重新提交新的项目名称')
    return row
  }

  async update(userId: number, id: number, input: { name: string; kbIds: number[]; requirements: string; version: number }) {
    const existing = await this.prisma.studentLearningProject.findFirst({ where: { id, userId }, select: selection })
    if (!existing) throw new LearningCoreError('not_found', '项目不存在')
    const name = input.name.trim()
    if (!name || name.length > 80 || input.requirements.length > 2000 || input.kbIds.length > 20
      || !input.kbIds.every(value => Number.isSafeInteger(value) && value > 0)) throw new LearningCoreError('invalid_command', '项目内容无效')
    const kbIds = [...new Set(input.kbIds)].sort((a, b) => a - b)
    await this.checkMaterials(userId, kbIds)
    const changed = await this.prisma.studentLearningProject.updateMany({ where: { id, userId, version: input.version },
      data: { name, kbIds, requirements: input.requirements.trim(), version: { increment: 1 } } })
    if (changed.count !== 1) throw new LearningCoreError('invalid_state', '项目已在其他页面更新，请刷新后重试')
    return (await this.prisma.studentLearningProject.findFirst({ where: { id, userId }, select: selection }))!
  }

  async resolve(userId: number, id: number, version: number) {
    const project = await this.prisma.studentLearningProject.findFirst({ where: { id, userId }, select: selection })
    if (!project) throw new LearningCoreError('not_found', '项目不存在')
    if (project.version !== version) throw new LearningCoreError('invalid_state', '项目教材已更新，请重新进入项目新建对话')
    await this.checkMaterials(userId, project.kbIds)
    return project
  }

  private async checkMaterials(userId: number, kbIds: number[]) {
    if (!kbIds.length) return
    const allowed = new Set((await this.catalog.listAvailableForLearner({ requesterRef: `student:${userId}` })).materials.map(item => Number(item.contentRef.split(':')[1])))
    if (kbIds.some(id => !allowed.has(id))) throw new LearningCoreError('invalid_command', '部分教材已不可用，请重新选择')
  }
}
