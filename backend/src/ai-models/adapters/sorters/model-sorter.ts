/**
 * Unified Model Sorter
 *
 * 所有 Provider 的模型排序统一走此管道。
 * 分组顺序 + 版本号降序。
 */
import type { ModelListItem } from '../provider-adapter.interface'

export interface SortableModel extends ModelListItem {
  version: number[]
}

export class UnifiedModelSorter {
  /** 分组默认顺序 */
  static readonly DEFAULT_GROUP_ORDER: Record<string, number> = {
    'gpt-latest': 0,
    'reasoning': 1,
    'gpt-classic': 2,
    'realtime': 3,
    'audio': 4,
    'search': 5,
    'codex': 6,
    'embedding': 7,
    'other': 9,
  }

  constructor(private groupOrder: Record<string, number> = UnifiedModelSorter.DEFAULT_GROUP_ORDER) {}

  /**
   * 从模型 ID 解析版本号
   * gpt-5.1 → [5, 1, 0]
   * gpt-5 → [5, 0, 0]
   * o3 → [3, 0, 0]
   */
  parseVersion(modelId: string): number[] {
    const match = modelId.match(/(?:gpt-|^)(\d+)(?:\.(\d+))?(?:\.(\d+))?/)
    if (match) {
      return [parseInt(match[1]), parseInt(match[2] || '0'), parseInt(match[3] || '0')]
    }
    const oMatch = modelId.match(/^o(\d+)/)
    if (oMatch) return [parseInt(oMatch[1]), 0, 0]
    return [0, 0, 0]
  }

  /**
   * 对模型列表排序（返回新数组，不修改原数组）
   */
  sort(models: ModelListItem[]): ModelListItem[] {
    const withVersion: SortableModel[] = models.map(m => ({
      ...m,
      version: this.parseVersion(m.value),
    }))

    return withVersion.sort((a, b) => {
      const ga = this.groupOrder[a.group ?? 'other'] ?? 9
      const gb = this.groupOrder[b.group ?? 'other'] ?? 9
      if (ga !== gb) return ga - gb

      // 同组：版本号降序（最新在前）
      const maxLen = Math.max(a.version.length, b.version.length)
      for (let i = 0; i < maxLen; i++) {
        const va = a.version[i] ?? 0
        const vb = b.version[i] ?? 0
        if (va !== vb) return vb - va
      }

      // 同版本：chat-latest 优先
      if (a.value.includes('chat-latest') && !b.value.includes('chat-latest')) return -1
      if (!a.value.includes('chat-latest') && b.value.includes('chat-latest')) return 1

      // 同版本：无日期优先于有日期
      const aHasDate = /\d{4}-\d{2}-\d{2}$/.test(a.value)
      const bHasDate = /\d{4}-\d{2}-\d{2}$/.test(b.value)
      if (!aHasDate && bHasDate) return -1
      if (aHasDate && !bHasDate) return 1

      return a.value.localeCompare(b.value)
    })
  }
}
