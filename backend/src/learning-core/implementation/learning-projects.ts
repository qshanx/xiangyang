import type { PrismaClient } from '@prisma/client'
import type { ContentCatalog } from '../content/public/v1/content-catalog.interface'
import type { LearningProjects } from '../public/v1/learning-projects'
import { LearningCoreError } from '../public/v1/errors'

const selection = { id: true, name: true, kbIds: true, requirements: true, version: true } as const
const textbookIdentity = { id: true, name: true, gradeId: true, subjectId: true, textbookId: true, version: true } as const
const historySuffix = '（历史资料）'
const historySource = /(?:^|\n)历史资料隔离库；来源知识库#([1-9]\d*)。仅保留旧版文件，当前教材请使用同名教材知识库。$/u

/** Owns private project defaults; only the conversation owner snapshots them. */
export class PrismaLearningProjects implements LearningProjects {
  constructor(private readonly prisma: PrismaClient, private readonly catalog: ContentCatalog) {}

  async list(userId: number) {
    const projects = await this.prisma.studentLearningProject.findMany({ where: { userId }, orderBy: { updatedAt: 'desc' }, select: selection })
    try {
      const replacements = await this.findTextbookReplacements(userId, projects.flatMap(project => project.kbIds))
      return projects.map(project => ({ ...project, kbIds: this.replaceTextbookIds(project.kbIds, replacements) }))
    } catch (error) {
      if (error instanceof LearningCoreError && error.code === 'dependency_unavailable') return projects
      throw error
    }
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

  async resolve(userId: number, id: number, version: number, selectedKbIds?: number[]) {
    const project = await this.prisma.studentLearningProject.findFirst({ where: { id, userId }, select: selection })
    if (!project) throw new LearningCoreError('not_found', '项目不存在')
    if (project.version !== version) throw new LearningCoreError('invalid_state', '项目教材已更新，请重新进入项目新建对话')
    const allowed = project.kbIds.length ? await this.availableTextbookIds(userId) : new Set<number>()
    const replacements = await this.findTextbookReplacements(userId, project.kbIds, allowed)
    const projectKbIds = this.replaceTextbookIds(project.kbIds, replacements)
    this.requireAvailableMaterials(projectKbIds, allowed)
    return { ...project, kbIds: selectedKbIds === undefined ? projectKbIds : this.replaceTextbookIds(selectedKbIds, replacements) }
  }

  private async findTextbookReplacements(userId: number, kbIds: number[], allowed?: Set<number>) {
    const replacements = new Map<number, number>()
    const candidates = [...new Set(kbIds)].filter(id => !allowed?.has(id))
    if (!candidates.length) return replacements
    // The isolation job records the original textbook identity on the historical copy.
    const histories = await this.prisma.knowledgeBase.findMany({
      where: { id: { in: candidates }, name: { endsWith: historySuffix }, isActive: 1, status: { not: 2 },
        description: { contains: '历史资料隔离库；来源知识库#' } },
      select: { ...textbookIdentity, description: true },
    })
    const links = histories.flatMap(history => {
      const sourceId = Number(historySource.exec(history.description ?? '')?.[1])
      return Number.isSafeInteger(sourceId) && sourceId !== history.id ? [{ history, sourceId }] : []
    })
    if (!links.length) return replacements
    const usable = allowed ?? await this.availableTextbookIds(userId)
    const sources = await this.prisma.knowledgeBase.findMany({
      where: { id: { in: [...new Set(links.map(link => link.sourceId))].filter(id => usable.has(id)) }, isActive: 1, status: 1 },
      select: textbookIdentity,
    })
    const sourcesById = new Map(sources.map(source => [source.id, source]))
    for (const { history, sourceId } of links) {
      const source = sourcesById.get(sourceId)
      if (usable.has(history.id) || !source) continue
      if (history.name === source.name.trim().slice(0, 200 - historySuffix.length) + historySuffix
        && history.gradeId === source.gradeId && history.subjectId === source.subjectId
        && history.textbookId === source.textbookId && history.version === source.version) {
        replacements.set(history.id, sourceId)
      }
    }
    return replacements
  }

  private replaceTextbookIds(kbIds: number[], replacements: Map<number, number>) {
    return [...new Set(kbIds.map(id => replacements.get(id) ?? id))]
  }

  private async availableTextbookIds(userId: number) {
    const { materials } = await this.catalog.listAvailableForLearner({ requesterRef: `student:${userId}` })
    return new Set(materials.map(item => Number(item.contentRef.split(':')[1])))
  }

  private async checkMaterials(userId: number, kbIds: number[]) {
    if (kbIds.length) this.requireAvailableMaterials(kbIds, await this.availableTextbookIds(userId))
  }

  private requireAvailableMaterials(kbIds: number[], allowed: Set<number>) {
    if (kbIds.some(id => !allowed.has(id))) throw new LearningCoreError('invalid_command', '部分教材已不可用，请重新选择')
  }
}
