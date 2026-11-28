const placeholder = /^(?:待确认|待补充|未识别|无法识别|无法辨认|无法确定|未知|未填写|暂无解析|unknown|unreadable|n\/a)[\s。.!！?？]*$|^无法判断(?:[，,：:\s].*)?$/i

export function readablePhotoText(value: unknown): boolean {
  return typeof value === 'string' && !!value.trim() && !placeholder.test(value.trim())
}
