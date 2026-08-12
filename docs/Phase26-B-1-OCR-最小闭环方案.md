# Phase26-B-1：图片 OCR 最小闭环开发

## 1. 根因

当前 `deepseek-chat` 是纯文本模型，不支持多模态输入。`AiRouterService.parseAttachments()` 中 `case 'image'` 只插入文本占位符 `"用户上传了一张图片"`，没有对图片做任何 OCR 识别。因此图片中的文字内容无法被提取并传给 DeepSeek，导致：

- 只传图片不发文字时，DeepSeek 不知道图片内容，无法回复
- 传图片+文字时，DeepSeek 也看不到图片内容，只能回复文字相关内容

## 2. 修改文件清单

| 文件 | 操作 | 说明 |
|------|------|------|
| `backend/package.json` | 修改 | 新增 `tesseract.js` 依赖 |
| `backend/src/ai/ai-router.service.ts` | 修改 | 新增图片分析方法，修改 `parseAttachments` 的 image 分支 |

**不修改：** 前端代码、数据库、Prisma Schema、Controller、其他 Service。

## 3. 影响范围评估

| 功能 | 影响 |
|------|------|
| Phase26-A 附件上传 | 不受影响 |
| 图片缩略图/点击大图 | 不受影响 |
| TXT/DOCX/PDF 预览 | 不受影响 |
| 中文文件名 | 不受影响 |
| 历史会话附件回显 | 不受影响 |
| Streaming | 不受影响（OCR 在 streaming 开始前同步完成） |
| RAG | 不受影响 |
| Seven 人格 | 不受影响 |
| Markdown 渲染 | 不受影响 |
| Smart Scroll | 不受影响 |
| 普通文字聊天 | 不受影响（仅图片时触发 OCR） |
| 后端启动时间 | 首次启动需下载语言包（~15MB） |
| OCR 延迟 | 2-10 秒，取决于图片大小和内容复杂度 |

## 4. 回滚方案

```bash
# 回滚 package.json
git checkout -- package.json
npm install

# 或者直接卸载依赖
npm uninstall tesseract.js
```

如果 OCR 导致严重问题，将 `parseAttachments` 中 `case 'image'` 的逻辑恢复为原占位符即可。

## 5. 验收方案

### A. 清晰中文数学题截图
- 上传一张清晰的数学题图片（如二次函数题）
- ⚡ Seven 正确识别题目文字并讲解

### B. 含英文/数字的截图
- 上传含英文和数字的图片
- ⚡ 能识别主要数字和文字

### C. 低清/模糊图片
- 上传模糊图片
- ⚡ 不崩溃，给出友好兜底文字

### D. 原有附件功能回归
- 图片缩略图正常
- 点击大图正常
- TXT 预览正常
- DOCX 预览正常
- PDF 打开正常
- 历史附件回显正常

### E. 聊天功能回归
- 普通文字聊天正常
- Streaming 正常
- RAG 不受影响
- Seven 人格正常
- Smart Scroll 正常
- 只传图片不发文字能正常回复
- 传图片+文字正常回复
