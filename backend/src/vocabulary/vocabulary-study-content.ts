import { BadRequestException } from '@nestjs/common'
export type VocabularyStudyContent = { schemaVersion: 1; mnemonic: string; example: string; translation: string; options: string[]; correctIndex: number; source: string; generationBatch?: string; templateVersion?: string }
export function validateStudyContent(input: any, meaning: string): VocabularyStudyContent | null {
  if (input == null) return null
  if (input.schemaVersion !== 1 || !['mnemonic', 'example', 'translation', 'source'].every(key => typeof input[key] === 'string' && input[key].trim() && input[key].length <= 1500)) throw new BadRequestException('提示内容缺少助记、例句、中文释义或来源')
  if (!Array.isArray(input.options) || input.options.length !== 4 || input.options.some((value: any) => typeof value !== 'string' || !value.trim() || value.length > 300) || new Set(input.options.map((value: string) => value.trim())).size !== 4 || !Number.isInteger(input.correctIndex) || input.correctIndex < 0 || input.correctIndex > 3) throw new BadRequestException('必须审核四个不同选项及唯一答案')
  if (input.options[input.correctIndex].trim() !== meaning.trim() || input.translation.trim() !== meaning.trim()) throw new BadRequestException('正确选项和第三层提示必须匹配词条已审核释义')
  return { schemaVersion: 1, mnemonic: input.mnemonic.trim(), example: input.example.trim(), translation: input.translation.trim(), source: input.source.trim(), options: input.options.map((value: string) => value.trim()), correctIndex: input.correctIndex, ...(typeof input.generationBatch === 'string' ? { generationBatch: input.generationBatch.slice(0, 100) } : {}), ...(typeof input.templateVersion === 'string' ? { templateVersion: input.templateVersion.slice(0, 100) } : {}) }
}
export function visibleStudyHints(content: VocabularyStudyContent, level: number) { return [content.mnemonic, content.example, content.translation].slice(0, Math.max(0, Math.min(level, 3))) }
