// 类型统一导出
export * from './user'

/**
 * Phase26-A: 附件类型定义
 * 统一附件结构，禁止使用 imageUrl/pdfUrl/fileUrl 等分散字段。
 * 所有附件统一使用 Attachment 接口。
 */
export interface Attachment {
  type: 'image' | 'pdf' | 'word' | 'excel' | 'csv' | 'txt'
  url: string
  fileName: string
  mimeType: string
  size: number
}
