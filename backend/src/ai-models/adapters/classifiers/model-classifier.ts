/**
 * Unified Model Classifier
 *
 * 所有 Provider 的模型分类统一走此管道。
 * 规则驱动：每个规则包含 pattern（匹配模型 ID）、tags、group、exclude。
 */
import type { ModelListItem } from '../provider-adapter.interface'

export interface ClassificationRule {
  /** 模型 ID 匹配正则 */
  pattern: RegExp
  /** 能力标签列表 */
  tags: string[]
  /** 分组名称 */
  group: string
  /** 排除模式（命中的模型直接跳过） */
  exclude?: RegExp[]
}

export class UnifiedModelClassifier {
  private rules: ClassificationRule[] = []

  constructor(rules?: ClassificationRule[]) {
    if (rules) this.rules = rules
  }

  addRule(rule: ClassificationRule): this {
    this.rules.push(rule)
    return this
  }

  /**
   * 对单个模型 ID 进行分类
   * 流程：依次检查每条规则 → 若 pattern 匹配则检查 exclude →
   *       有 exclude 命中则排除，否则返回该规则的 tags/group
   * @returns { tags, group } 或 null（不应展示）
   */
  classify(modelId: string): { tags: string[]; group: string } | null {
    for (const rule of this.rules) {
      if (rule.pattern.test(modelId)) {
        // 规则匹配后，检查是否有排除模式命中
        if (rule.exclude?.some(e => e.test(modelId))) {
          return null
        }
        return { tags: [...rule.tags], group: rule.group }
      }
    }
    return null
  }

  /**
   * 对模型列表批量分类
   */
  classifyList(models: Array<{ id: string }>): ModelListItem[] {
    const result: ModelListItem[] = []
    for (const m of models) {
      const id = m.id || ''
      const code = id.includes('/') ? id.split('/').pop()! : id
      const classified = this.classify(id)
      if (classified) {
        result.push({
          value: code,
          label: code,
          tags: classified.tags,
          group: classified.group,
        })
      }
    }
    return result
  }
}

/**
 * 默认分类器：仅去除 embedding/whisper/TTS/legacy 等非聊天模型
 * 无分类的模型放到 other 组
 */
export function createDefaultClassifier(): UnifiedModelClassifier {
  return new UnifiedModelClassifier([
    // 排除规则（pattern 匹配后检查 exclude，命中则排除）
    { pattern: /^text-embedding-/, tags: [], group: '', exclude: [/.*/] },
    { pattern: /^(whisper-|tts-)/, tags: [], group: '', exclude: [/.*/] },
    { pattern: /^gpt-image-/, tags: [], group: '', exclude: [/.*/] },
    { pattern: /^omni-moderation-/, tags: [], group: '', exclude: [/.*/] },
    { pattern: /^(babbage|davinci)-/, tags: [], group: '', exclude: [/.*/] },
    { pattern: /0301|0314|0613|legacy|^ft:/, tags: [], group: '', exclude: [/.*/] },
    // 其余模型归入 other
    { pattern: /.*/, tags: [], group: 'other', exclude: [] },
  ])
}
