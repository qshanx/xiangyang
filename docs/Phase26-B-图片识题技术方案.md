# Phase26-B：图片识题能力建设 — 技术方案

> 版本：v1.0
> 日期：2026-06-24
> 状态：待评审

---

## 目录

1. [现状分析](#1-现状分析)
2. [整体架构](#2-整体架构)
3. [OCR 技术选型](#3-ocr-技术选型)
4. [新增/修改方法](#4-新增修改方法)
5. [数据流详解](#5-数据流详解)
6. [降级策略](#6-降级策略)
7. [结构化输出](#7-结构化输出)
8. [Seven 讲题规则](#8-seven-讲题规则)
9. [修改文件清单](#9-修改文件清单)
10. [影响范围评估](#10-影响范围评估)
11. [回滚方案](#11-回滚方案)
12. [验收标准](#12-验收标准)
13. [未解决问题](#13-未解决问题)

---

## 1. 现状分析

### 1.1 Phase26-A 附件上传链路（已完成）

```
用户拖拽/粘贴/选择文件
  → POST /student/upload (multipart/form-data)
    → Multer 保存至 uploads/chat/{timestamp}-{random}.{ext}
      → 返回 { url, fileName, mimeType, size, type }
        → 前端推入 pendingAttachments[]

用户输入文字 + 点击发送 (SSE流式)
  → POST /student/chat-sessions/:id/messages/stream
    body: { content, attachments: [{ type, url, fileName, mimeType, size }] }
    → StudentService.sendMessageStream()
      → AiRouterService.parseAttachments()    ← 当前 image 为占位符
      → AiRouterService.buildEnrichedQuestion() 
      → RetrievalService.retrieve()
      → LlmService.answerWithModelStream() → DeepSeek → SSE tokens

消息保存:
  → ChatMessage 表: attachments 以 JSON 存储
  → role='user', content=用户文字, attachments=[{type,url,...}]

历史回显:
  → GET /student/chat-sessions/:id/messages
  → 前端渲染: image 类型显示 120x120 缩略图，点击可预览大图
  → 非图片类型显示文件卡片（图标 + 名称 + 大小）
```

### 1.2 当前 image 处理（占位符）

**文件：** `backend/src/ai/ai-router.service.ts` 第 77-83 行

```typescript
case 'image': {
  // 图片识别 — 视觉模型可选，当前降级为文字引导
  parsed.push({ type: 'image', content: '', name: att.fileName })
  textSections.push(`用户上传了一张图片（${att.fileName}）。`)
  break
}
```

**现状：** 图片仅作文本占位，不执行任何 OCR / Vision 调用。当用户只发了图片没有文字时，`buildEnrichedQuestion()` 会生成一条默认提示 `"请你看看这张图片，识别其中的内容并给我讲解。"`，但此提示发给的是**纯文本 DeepSeek** — 它看不到图片。

### 1.3 现有依赖

| 依赖 | 用途 | 是否已安装 |
|------|------|-----------|
| mammoth | DOCX 文本提取 | ✅ |
| iconv-lite / TextDecoder | TXT 编码检测(UTF-8/GBK) | ✅ (内置) |
| **Tesseract.js** | OCR | ❌ 未安装 |
| **Gemini Vision API** | 视觉识别 | ❌ 未配置 |

---

## 2. 整体架构

### 2.1 核心原则

```
图片
  ↓
OCR / Vision          ← 只负责把图片转换成结构化文本
  ↓
AiRouterService       ← 统一路由，不暴露模型名称
  ↓
buildEnrichedQuestion → 含图片识别结果的增强问题
  ↓
LlmService.answerWithModelStream()
  ↓
DeepSeek              ← 最终教学输出模型
  ↓
Seven 老师输出         ← 统一人格，不暴露底层技术
```

### 2.2 禁止事项

| 禁止行为 | 说明 |
|---------|------|
| 业务代码直接调用 OCR / Gemini / DeepSeek | 必须通过 AiRouterService 统一入口 |
| 前端直接调用模型 | 前端不感知任何模型存在 |
| 向学生暴露技术错误 | 禁止显示"模型不可用""Gemini未配置""OCR失败" |
| 在学生端显示模型名称 | 不出现 DeepSeek、Gemini、OCR 等字样 |

### 2.3 新增数据流

```
StudentService.sendMessageStream()
  → 检测 attachments 中有 type='image'
    → AiRouterService.analyzeImage(attachment)         ← NEW
      → try Gemini Vision API (if configured)
        → extractImageText() → 结构化文本
      → catch → try Tesseract.js (chi_sim+eng)
        → extractImageText() → 结构化文本 + 低置信度警告
      → catch → 友好降级提示
    → AiRouterService.buildImageQuestionPrompt(result)  ← NEW
      → 返回 enrichedQuestion 含识别结果 + Seven讲题指令
  → 合并到 buildEnrichedQuestion()
  → 正常走 LLM 流式输出
```

---

## 3. OCR 技术选型

### 3.1 方案对比

| 方案 | 质量 | 外部依赖 | API Key | 延迟 | 费用 | 中文识别 | 手写识别 |
|------|------|---------|---------|------|------|---------|---------|
| **Tesseract.js** (v5) | ⭐⭐⭐ | ❌ Node 包 | ❌ 无需 | 慢(1-5s) | 免费 | 一般 | 差 |
| **Gemini 2.5 Flash Vision** | ⭐⭐⭐⭐⭐ | ✅ 网络请求 | ✅ 需配置 | 快(<1s) | 按量付费 | 优秀 | 良好 |
| **OCR.space API** | ⭐⭐⭐ | ✅ 网络请求 | ✅ 免费Key | 中(1-2s) | 免费层 | 良好 | 一般 |
| **PaddleOCR (Python)** | ⭐⭐⭐⭐⭐ | ❌ Python环境 | ❌ 无需 | 中 | 免费 | 最佳 | 良好 |

### 3.2 推荐方案：双引擎 + 可插拔

采用 **Tesseract.js + Gemini Vision** 双引擎，通过策略模式切换：

```
strategy: analyzeImage(attachment)
  ├── tier1: Gemini Vision API (if apiKey configured)
  │     → 最佳识别效果
  │     → 支持复杂排版、手写
  │     → 支持公式描述
  │
  ├── tier2: Tesseract.js (always available)
  │     → 无外部依赖
  │     → 适合清晰截图文字识别
  │     → chi_sim + eng 语言包
  │
  └── fallback: 友好提示
        → 不暴露技术细节
```

#### 为什么要保留 Tesseract.js？

- Gemini API Key 是可选的，允许部署者在无外部网络的环境下运行
- Tesseract.js 是对接 Gemini 之前的兜底，确保基本"拍照讲题"可用
- 用户可在管理后台配置 Gemini Key 后自动升级识别效果，无需改代码

#### Gemini Vision API 配置方式

复用现有 `AiModels` 表中的 provider 机制，新增一个**独立于聊天模型**的 OCR 视觉配置：

**方式一（推荐）：环境变量 + DB 配置**
- `.env` 中新增 `GEMINI_VISION_API_KEY` 或 `OCR_VISION_API_KEY`
- AiRouterService 启动时读取，作为 Tier1 引擎凭证
- 不存在时自动降级到 Tier2 Tesseract.js

**方式二：复用 AiModel 表**
- 在 AiModel 表中新增一条 OCR 专用模型记录（provider=google, modelCode=gemini-2.5-flash）
- AiRouterService 通过 `AiModelsService` 查找该专用模型
- 但视觉 API (generateContent) 与文本 API (chat/completions) 接口不同，需单独处理

**推荐方式一**，理由：
- OCR 是预处理层，不应混入聊天模型表
- 接口不同（Gemini Vision 使用 `generateContent`，非 `chat/completions`）
- 独立配置更清晰，便于运维

### 3.3 Gemini Vision API 调用示例

```
POST https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={API_KEY}

{
  "contents": [{
    "parts": [
      {
        "text": "请完整识别这张图片中的所有文字内容，包括：题目、选项、已知条件、问题要求。按原文结构输出，不要添加解释。"
      },
      {
        "inline_data": {
          "mime_type": "image/jpeg",
          "data": "/9j/4AAQ..."   // base64 编码
        }
      }
    ]
  }]
}
```

返回结果：

```json
{
  "candidates": [{
    "content": {
      "parts": [{
        "text": "已知二次函数 y = ax² + bx + c 的图像经过点 (1,0) 和 (0,3)，对称轴为 x = 2。\n(1) 求这个二次函数的解析式。\n(2) 求该函数的最大值或最小值。"
      }]
    }
  }]
}
```

---

## 4. 新增/修改方法

### 4.1 AiRouterService 新增方法

#### `analyzeImage(attachment: AttachmentInfo): Promise<ImageAnalysisResult>`

**职责：** 编排图片识别流程，按优先级尝试引擎，返回结构化结果。

```
analyzeImage(att)
  1. 读取图片文件 → buffer
  2. tier1: Gemini Vision (if configured)
     → 成功 → 构造 ImageAnalysisResult
     → 失败 → 记录警告，进入 tier2
  3. tier2: Tesseract.js
     → 成功 → 构造 ImageAnalysisResult (confidence 加权)
     → 失败 → 返回空结果 + 降级警告
  4. 返回 ImageAnalysisResult
```

#### `extractImageText(buffer: Buffer, mimeType: string, engine: 'gemini' | 'tesseract'): Promise<ExtractResult>`

**职责：** 执行实际的 OCR/视觉调用，返回原始识别文本和置信度。

```typescript
interface ExtractResult {
  text: string
  confidence: number
  engine: 'gemini' | 'tesseract'
  warnings: string[]
}
```

#### `buildImageQuestionPrompt(analysis: ImageAnalysisResult, userQuestion: string): string`

**职责：** 根据图片分析结果，构建发给 DeepSeek 的增强问题文本。

包含：
1. 识别到的题目内容（extractedText）
2. Seven 讲解图片题的专用规则（内置，不依赖外部 prompt）
3. 用户原始问题（如果有）

**不包含：**
- OCR 引擎名称
- 置信度数字
- 任何技术细节

#### `guessSubjectFromText(text: string): string`

**职责：** 基于识别文本的简单关键词匹配，猜测学科。
- 数学关键词：`x+y`、`方程`、`三角形`、`函数`、`sin`、`cos`、`公式`
- 语文关键词：`阅读`、`作文`、`古诗`、`文言文`
- 英语关键词：`word`、`grammar`、`reading comprehension`
- 默认返回 `"未知"`，用于结构化输出的 `subjectGuess` 字段

#### `guessQuestionType(text: string): '选择题' | '填空题' | '解答题' | '判断题' | '其他'`

**职责：** 基于简单规则判断题目类型。
- 存在`A.` `B.` `C.` `D.` → 选择题
- 存在`（ ）` `____` → 填空题
- 存在`判断`、`√`、`×` → 判断题
- 存在`解答`、`证明`、`求` → 解答题
- 默认 → 其他

### 4.2 需修改的现有方法

#### `parseAttachments()` — 修改 `case 'image'`

```typescript
case 'image': {
  // Phase26-B: 用 OCR/Vision 提取图片文字
  const analysis = await this.analyzeImage(att)
  if (analysis.extractedText) {
    const imagePrompt = this.buildImageQuestionPrompt(analysis, '')
    parsed.push({ type: 'image', content: imagePrompt, name: att.fileName })
    textSections.push(imagePrompt)
  } else {
    // 完全识别失败，降级
    parsed.push({ type: 'image', content: '（图片内容未能识别）', name: att.fileName })
    textSections.push(`用户上传了一张图片（${att.fileName}），但未能识别出图片中的文字内容。`)
  }
  break
}
```

#### `buildEnrichedQuestion()` — 保持原有逻辑

`buildEnrichedQuestion()` 本身不需要大改，因为 `parseAttachments()` 返回的 `textSections` 中已经包含了图片识别后的增强文本。`buildEnrichedQuestion()` 继续做它原本的工作：拼接 textSections + 用户问题。

唯一微调：当只有图片且识别成功时，不再使用旧的默认提示 `"请你看看这张图片，识别其中的内容并给我讲解。"`，因为识别已经完成了。

### 4.3 ImageAnalysisResult 接口

```typescript
// Phase26-B: 图片识别结果
interface ImageAnalysisResult {
  sourceType: 'image'
  extractedText: string           // 识别到的文字内容
  subjectGuess: string            // 学科猜测（"数学"、"语文"等）
  questionType: string            // 题型猜测（"选择题"、"填空题"、"解答题"等）
  confidence: number              // 0-1 置信度
  warnings: string[]              // 识别警告（不暴露技术细节）
  // 内部字段，不暴露给学生：
  _engine?: 'gemini' | 'tesseract' | null
  _rawConfidence?: number
}
```

---

## 5. 数据流详解

### 5.1 完整链路

```
用户发消息 (含图片附件)
  │
  ├─ 步骤1: 前端 SSE POST → StudentController.sendMessageStream()
  │
  ├─ 步骤2: StudentService.sendMessageStream()
  │     └─ aiRouter.parseAttachments(dto.attachments)
  │           └─ for each attachment:
  │                ├─ type='word'  → parseDocx()            (已有)
  │                ├─ type='txt'   → parseTxt()             (已有)
  │                ├─ type='image' → analyzeImage()         ← NEW
  │                │     ├─ readImageBuffer(url)             ← NEW
  │                │     ├─ tryGeminiVision(buffer)          ← NEW
  │                │     │   └─ extractImageText() → text
  │                │     └─ tryTesseract(buffer)             ← NEW
  │                │         └─ extractImageText() → text
  │                └─ type='pdf'   → placeholder            (已有)
  │
  ├─ 步骤3: aiRouter.buildImageQuestionPrompt(analysis, question)  ← NEW
  │     返回含识别结果的增强 prompt
  │
  ├─ 步骤4: aiRouter.buildEnrichedQuestion()
  │     拼接 textSections（含图片识别结果）+ 用户问题
  │
  ├─ 步骤5: 保存用户消息 → DB (含 attachments JSON)
  │
  ├─ 步骤6: RAG retrieval (if KB selected)
  │
  ├─ 步骤7: LlmService.answerWithModelStream(llmQuestion, chunks, modelId, options)
  │     └─ buildSystemPrompt() → 含 Seven 人格
  │     └─ callDeepSeekStream() → SSE tokens
  │
  ├─ 步骤8: SSE 流式返回 → 前端渲染
  │
  └─ 步骤9: 保存助手消息 → DB
```

### 5.2 关键设计决策

**决策1：图片识别前置（同步），不影响流式**

`analyzeImage()` 在 `parseAttachments()` 中同步执行（await），在 SSE 流式输出开始之前完成。这样：
- DeepSeek 收到的已经是含图片文本的增强 prompt
- Streaming 本身不受影响（流式的是 DeepSeek 输出）
- 用户发送消息到收到第一个 token 可能会有额外延迟（取决于 OCR 耗时）

**决策2：Tesseract.js 用 worker 模式，不阻塞主线程**

```typescript
import { createWorker } from 'tesseract.js'

private async recognizeWithTesseract(buffer: Buffer): Promise<ExtractResult> {
  const worker = await createWorker('chi_sim+eng')
  try {
    const { data } = await worker.recognize(buffer)
    return {
      text: data.text,
      confidence: data.confidence / 100,
      engine: 'tesseract',
      warnings: data.confidence < 80 ? ['图片文字识别完整性有限'] : [],
    }
  } finally {
    await worker.terminate()
  }
}
```

**决策3：Gemini Vision 调用直接使用 fetch，不引入额外 SDK**

减少依赖，复用项目已有的 fetch 调用模式。

**决策4：原始图片数据不在 LLM prompt 中传递**

DeepSeek 是文本模型，不支持多模态。图片只在 OCR/Vision 阶段处理，转为文本后送入 DeepSeek。不存在将图片 base64 传给 DeepSeek 的情况。

---

## 6. 降级策略

### 6.1 降级层级

```
层级0: 正常
  Gemini Vision 或 Tesseract 成功提取文字
  → 结构化文本 → DeepSeek → Seven 正常讲解

层级1: 部分识别（低置信度）
  识别到的文字不完整或置信度 < 0.8
  → 将警告传入 buildImageQuestionPrompt
  → Seven 回答时先友好说明"部分文字不太清晰"
  → 仍尝试讲解

层级2: 完全识别失败
  OCR / Vision 均失败，无文本输出
  → Seven 回答：
    "这张图片里的内容我暂时没看太清楚，你可以再拍一张更清晰的照片。或者直接
     把题目用文字发给我，我来帮你讲解！"
  → 不上报技术错误

层级3: 系统级异常（文件读取失败、磁盘满等）
  → 日志记录真实错误
  → 学生端：
    "图片处理遇到了点小问题，请重新上传或改用文字描述题目。"
```

### 6.2 错误信息映射（禁止/允许对照）

| 技术真实错误 | 禁止显示 | 允许显示 |
|-------------|---------|---------|
| Gemini API key 未配置 | "Gemini未配置" | （降级到 Tesseract，静默处理） |
| Tesseract 识别失败 | "OCR服务异常" | "这张图里有些内容不太清晰" |
| DeepSeek API 超时 | "模型不可用" | "我暂时回答不了这个问题" |
| 图片格式不支持 | "不支持的文件格式" |（已在上传阶段过滤） |

### 6.3 Seven 降级话术模板（内置在 buildImageQuestionPrompt）

场景1：低置信度

```
图片识别结果（部分文字可能不准确）：
{extractedText}

注意：以上文字是从图片中提取的，部分内容可能不准确。
请按照以下要求回答：
1. 先向学生说明："这张图里有些内容不太清晰，我先根据能识别到的信息帮你分析。
   你也可以再拍一张更清楚的图片。"
2. 识别到的内容中如果有明显异常（如乱码），请尝试根据上下文推测正确内容。
3. 然后正常讲题。
4. 不要提及"图片识别""OCR""模型"等技术词汇。
```

场景2：完全识别失败

```
用户上传了一张图片，但未能从图片中提取到有效文字内容。
请用友好的语气告诉学生：
"这张图片里的内容我暂时没看太清楚，你可以再拍一张更清晰的照片。
或者直接把题目用文字发给我，我来帮你讲解！"
不要提及技术原因。
```

---

## 7. 结构化输出

### 7.1 内部数据结构

```typescript
// Phase26-B: 图片识别内部结果
interface ImageAnalysisResult {
  sourceType: 'image'
  extractedText: string           // 识别到的文字内容
  subjectGuess: string            // "数学" | "语文" | "英语" | "物理" | "化学" | "未知"
  questionType: string            // "选择题" | "填空题" | "解答题" | "判断题" | "其他"
  confidence: number              // 0-1, 整体置信度
  warnings: string[]              // 人性化警告，如 ["部分文字可能不准确"]
}
```

### 7.2 字段生成规则

| 字段 | 来源 | 规则 |
|------|------|------|
| sourceType | 固定 | `"image"` |
| extractedText | OCR/Vision 输出 | Gemini 或 Tesseract 的原始识别文本 |
| subjectGuess | `guessSubjectFromText()` | 关键词匹配规则 |
| questionType | `guessQuestionType()` | 正则规则 |
| confidence | OCR 引擎返回 | Gemini: 0.9 (固定，gemini不返回per-word confidence)；Tesseract: `data.confidence / 100`；混合: 取小值 |
| warnings | 规则判断 | 低置信度→`["部分文字可能不准确"]`；识别为空→`["未能识别图片文字"]` |

### 7.3 日志记录

```typescript
this.logger.log(`[Phase26-B] 图片识别: subjectGuess=${analysis.subjectGuess}, ` +
  `questionType=${analysis.questionType}, confidence=${analysis.confidence}, ` +
  `engine=${analysis._engine}, warnings=${JSON.stringify(analysis.warnings)}`)
```

不包含 extractedText 全文（可能很长，会刷日志），前 100 字符摘要即可。

---

## 8. Seven 讲题规则

### 8.1 图片题回答规范

当用户通过图片上传题目时，`buildImageQuestionPrompt()` 会在发给 DeepSeek 的 prompt 中嵌入以下规则：

```
【图片题回答规则】
用户通过图片上传了一道题。请遵循以下步骤回答：
1. 【确认识别结果】先说"我看到你这道题是关于..."，简要概括识别到的题目内容。
2. 【分析考点】指出这道题考察什么知识点。
3. 【分步讲解】按步骤讲解解题思路，每步简短清晰。
4. 【给出答案】最后给出答案。
5. 【简洁】整体回答不要过长，控制在适读长度。
6. 【不暴露技术】不要提及"图片""上传""OCR""识别""模型""AI"等技术词汇。
   就当学生是用文字把题目发给你的一样自然。
7. 【识别错误处理】如果识别到的文字中有明显矛盾或乱码，根据上下文做合理推测，
   不要强调"这里可能识别错了"。
```

### 8.2 回答示例

用户上传了一张数学题图片：

> **Seven 回答：**
>
> 我看到你这道题是关于二次函数图像性质的。已知抛物线经过点 (1,0) 和 (0,3)，对称轴是 x=2，要求解析式和最值。
>
> **考点分析：** 这道题考察待定系数法求二次函数解析式，以及利用顶点式判断最值。
>
> **解题步骤：**
> 第一步：设解析式为 y = ax² + bx + c。代入已知点...
>
> **答案：** (1) y = x² - 4x + 3；(2) 最小值为 -1。

---

## 9. 修改文件清单

### 9.1 后端文件

| 文件 | 修改类型 | 说明 |
|------|---------|------|
| `backend/package.json` | 🔧 修改 | 新增 `tesseract.js` 依赖 |
| `backend/src/ai/ai-router.service.ts` | 🔧 修改 | 新增图片处理方法，修改 parseAttachments image case |
| `backend/src/rag/llm.service.ts` | 🔧 修改 | 可选：在 buildSystemPrompt 中增加图片题回答规则 |
| `backend/.env.example` | 📝 新增 | 增加 `GEMINI_VISION_API_KEY` 说明 |

### 9.2 不需要修改的文件

| 文件 | 原因 |
|------|------|
| `frontend/` (任何文件) | 图片上传、渲染、历史回显已在 Phase26-A 完成 |
| `backend/src/student/student.controller.ts` | 上传接口不变 |
| `backend/src/student/student.service.ts` | 数据流不变，aiRouter.parseAttachments 内部增强 |
| `backend/prisma/schema.prisma` | 数据模型不变，attachments JSON 结构不变 |
| `backend/src/student/dto/chat-session.dto.ts` | AttachmentDto 不变 |
| `frontend/src/types/index.ts` | Attachment 类型不变 |
| `backend/src/rag/llm.service.ts` (可不改) | 图片识别规则可以通过 prompt 注入，不一定改 system prompt |

### 9.3 修改详情

#### 1. `backend/package.json`

```json
{
  "dependencies": {
    "tesseract.js": "^5.1.0"
  }
}
```

#### 2. `backend/src/ai/ai-router.service.ts`

新增以下方法：

| 方法 | 访问级别 | 说明 |
|------|---------|------|
| `analyzeImage(att: AttachmentInfo): Promise<ImageAnalysisResult>` | public | 编排 OCR/Vision 流程 |
| `extractImageText(buffer: Buffer, mimeType: string, engine: string): Promise<ExtractResult>` | private | 执行具体识别 |
| `buildImageQuestionPrompt(analysis: ImageAnalysisResult, userQuestion: string): string` | public | 构建图片题增强 prompt |
| `guessSubjectFromText(text: string): string` | private | 猜测学科 |
| `guessQuestionType(text: string): string` | private | 猜测题型 |
| `readImageBuffer(url: string): Buffer` | private | 读取图片文件 |
| `tryGeminiVision(buffer: Buffer): Promise<ExtractResult | null>` | private | Gemini Vision 调用 |
| `tryTesseract(buffer: Buffer): Promise<ExtractResult | null>` | private | Tesseract.js 调用 |

修改现有方法：

| 方法 | 修改内容 |
|------|---------|
| `parseAttachments()` | `case 'image'` 从占位符改为调用 `analyzeImage()` |
| `buildEnrichedQuestion()` | 微调：有图片识别结果时不使用旧的默认提示 |
| `previewFile()` | 考虑支持图片预览（返回"预览不支持"即可，非必须） |

**可插拔设计：** Gemini Vision 的 API Key 通过 `process.env.GEMINI_VISION_API_KEY` 读取。不存在时静默跳过 tier1，走 tier2 Tesseract.js。

```typescript
@Injectable()
export class AiRouterService {
  // Phase26-B: 是否启用 Gemini Vision 增强 OCR
  private readonly geminiVisionKey = process.env.GEMINI_VISION_API_KEY || ''
  private readonly useGeminiVision = !!this.geminiVisionKey
```

Gemini 调用方式：通过 fetch 直接调用 Google API，不引入额外 SDK。API Key 来自环境变量或 AiModel 配置表中标记为 OCR 专用模型的密钥。

#### 3. `backend/src/rag/llm.service.ts`（可选）

在 `buildSystemPrompt()` 的「输出格式规范」之后，或直接在 `buildImageQuestionPrompt()` 中注入图片题回答规则。

推荐做法：将图片题回答规则放在 `buildImageQuestionPrompt()` 返回的 prompt 文本中，而非修改 system prompt。原因：
- 图片题规则是**临时指令**，只在用户发了图片时才需要
- 放在 user message 中，不影响普通文字对话的 system prompt
- system prompt 已很长（10层），不宜再增加固定内容

**结论：不修改 llm.service.ts。**

---

## 10. 影响范围评估

### 10.1 Streaming

| 项目 | 评估 |
|------|------|
| 是否影响 | **不影响** |
| 说明 | 图片识别在 SSE 流式开始前完成（`parseAttachments()` 内 await）。DeepSeek 流式输出逻辑不变。用户感知到的唯一变化是消息发送后到第一个 token 之间可能增加 1-5 秒（OCR 耗时）。|

### 10.2 RAG

| 项目 | 评估 |
|------|------|
| 是否影响 | **不影响** |
| 说明 | RAG retrieval 基于用户原始 `dto.content` 执行，不受图片识别影响。如果用户只发了图片没发文字，RAG 检索内容为空，但 `hasAttachments=true` 仍会触发 LLM 调用（现有逻辑已支持）。|

### 10.3 Seven人格

| 项目 | 评估 |
|------|------|
| 是否影响 | **不影响** |
| 说明 | Seven 人格定义在 system prompt 中。图片题规则以 user message 指令形式注入，不改变 system prompt。DeepSeek 仍然以 Seven 人格输出。|

### 10.4 Markdown

| 项目 | 评估 |
|------|------|
| 是否影响 | **不影响** |
| 说明 | DeepSeek 输出内容不变，前端 Markdown 渲染逻辑不变。|

### 10.5 Smart Scroll

| 项目 | 评估 |
|------|------|
| 是否影响 | **不影响** |
| 说明 | 前端无任何修改。|

### 10.6 历史会话

| 项目 | 评估 |
|------|------|
| 是否影响 | **不影响** |
| 说明 | 图片消息保存和加载方式不变（ChatMessage.attachments JSON）。历史会话中已有的图片消息正常回显。|

### 10.7 附件上传

| 项目 | 评估 |
|------|------|
| 是否影响 | **不影响** |
| 说明 | 上传接口不受影响。image 类型不变。|

### 10.8 纯文字聊天

| 项目 | 评估 |
|------|------|
| 是否影响 | **不影响** |
| 说明 | `analyzeImage()` 仅在 `attachments` 包含 `type='image'` 时触发。纯文字消息走原有逻辑。|

### 10.9 TXT/DOCX/PDF 附件

| 项目 | 评估 |
|------|------|
| 是否影响 | **不影响** |
| 说明 | 仅 image case 修改，其他附件类型逻辑不变。|

---

## 11. 回滚方案

### 11.1 代码回滚

如果 Phase26-B 上线后出现严重问题，可回退到 Phase26-A 状态：

**步骤1：保留图片上传**
- `POST /student/upload` 接口不改动
- 前端图片上传入口不改动
- 图片附件在消息中的保存和回显不改动

**步骤2：关闭图片识别入口**
- 通过 Feature Flag 控制：在 `AiRouterService` 中新增 `enableImageRecognition` 标志
- 默认为 true，异常时设置为 false

```typescript
// Phase26-B Feature Flag
private enableImageRecognition = true  // 可通过环境变量或 DB 配置关闭

async parseAttachments(attachments: AttachmentInfo[]): Promise<...> {
  for (const att of attachments) {
    switch (att.type) {
      case 'image': {
        if (this.enableImageRecognition) {
          // Phase26-B 逻辑
          const analysis = await this.analyzeImage(att)
          // ...
        } else {
          // 回退到 Phase26-A 占位符
          parsed.push({ type: 'image', content: '', name: att.fileName })
          textSections.push(`用户上传了一张图片（${att.fileName}）。`)
        }
        break
      }
      // ... 其他类型不变
    }
  }
}
```

**步骤3：回退提示**
- 当 `enableImageRecognition = false` 时，`buildImageQuestionPrompt()` 返回：
  ```typescript
  "请用文字描述题目内容，我来帮你讲解。"
  ```

**步骤4：不影响 Phase26-A**
- word/txt/pdf 解析逻辑不变
- 所有前端逻辑不变
- 消息保存和回显不变

### 11.2 运维回滚命令

```bash
# 关闭图片识别（无需重启，通过环境变量）
export ENABLE_IMAGE_RECOGNITION=false

# 或者通过 DB 配置表（如果实现）
UPDATE system_config SET value = 'false' WHERE key = 'enableImageRecognition';
```

---

## 12. 验收标准

### 12.1 验收用例

| # | 用例 | 输入 | 预期结果 |
|---|------|------|---------|
| TC1 | 清晰题目截图 | 上传一张清晰的数学选择题截图（含 A/B/C/D 选项） | Seven 准确识别题目文字，先确认识别结果，再讲考点和步骤，给出答案 |
| TC2 | 数学解答题图片 | 上传一道有公式的数学解答题（如二次函数） | Seven 正确识别公式符号（如 x²、ax²+bx+c），结构清晰讲解 |
| TC3 | 低清/模糊图片 | 上传一张模糊不清的图片 | Seven 友好提示"不太清晰"，根据部分识别内容尽量讲解，或建议重拍 |
| TC4 | 纯文字聊天 | 直接输入文字"今天学什么？"不带附件 | 完全不受影响，正常 Seven 风格回答 |
| TC5 | TXT 附件 | 上传 .txt 问"这篇课文讲了什么" | 不受影响，正常 TXT 解析 + Seven 讲解 |
| TC6 | DOCX 附件 | 上传 .docx 问"帮我总结下重点" | 不受影响，正常 DOCX 解析 + Seven 讲解 |
| TC7 | PDF 附件 | 上传 PDF | 不受影响，保持现有 PDF "暂不支持"提示 |
| TC8 | 图片 + 文字混合 | 上传图片同时输入"这道题怎么做" | 图片识别 + 用户文字合并，Seven 正常讲解 |
| TC9 | Streaming 正常 | 所有带图片的对话 | SSE 流式正常输出，token 逐字渲染 |
| TC10 | 学生端无技术术语 | 在任何场景下检查前端 | 页面不出现"OCR""Gemini""DeepSeek""模型不可用"等字样 |
| TC11 | 历史会话回显 | 查看历史中带图片的消息 | 图片缩略图正常显示，点击可预览 |
| TC12 | 多次上传图片 | 连续发送多张图片题 | 每张分别识别，正常讲解 |

### 12.2 性能验收

| 指标 | 目标 | 说明 |
|------|------|------|
| OCR 延迟 (Tesseract) | < 5s | 标准 A4 文字截图 |
| OCR 延迟 (Gemini Vision) | < 2s | 同上 |
| 消息发送到首 token (Tesseract) | < 8s | 含 OCR + LLM 首 token |
| 消息发送到首 token (Gemini) | < 4s | 含 Vision + LLM 首 token |
| 纯文字消息延迟增量 | 0 | 不受影响 |

---

## 13. 未解决问题

以下问题需在方案评审中确认：

1. **Gemini Vision API Key 管理**
   - 走环境变量还是复用 AiModel 表？
   - 如果走 AiModel 表，如何标记某个模型为"OCR 专用"？
   - 建议：环境变量 `GEMINI_VISION_API_KEY`，简单直接。

2. **Tesseract.js 语言包大小**
   - `chi_sim+eng` 语言包约 15MB，首次加载需下载
   - 是否在服务启动时预加载？还是按需下载？
   - 建议：服务启动时通过 `createWorker('chi_sim+eng')` 预初始化，缓存 worker。

3. **图片尺寸限制**
   - 当前文件上传限制 10MB
   - OCR 对过大图片需压缩（如 resize 到 2048px 宽）
   - 建议：在 `analyzeImage()` 中增加 `sharp` 或 canvas 压缩逻辑，或者用 Tesseract 的 `--psm` 参数控制。

4. **用户只传图片不发文字的场景**
   - 当前逻辑：`buildEnrichedQuestion()` 会在无用户文字时生成默认 prompt
   - Phase26-B 中：用 `buildImageQuestionPrompt()` 替代旧的默认 prompt
   - 需确认是否允许用户只发图片不发文字。

5. **是否需要在管理后台增加 OCR 开关？**
   - 建议 MVP 阶段不用，通过环境变量控制 Feature Flag
   - 后续如果需要，可加到系统配置模块
