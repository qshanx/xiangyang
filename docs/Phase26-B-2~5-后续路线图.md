# Phase26-B-2~5：图片识题后续路线图

> 状态：规划方案 · 不修改代码
> 基于：Phase26-B-1 OCR 最小闭环已上线

---

## 当前状态

```
用户截图/上传图片 → 上传至 /uploads/chat/
  → AiRouterService.parseAttachments()
    → Tesseract.js OCR（chi_sim+eng, ~2s）
    → buildImageQuestionText() → 拼入 enrichedQuestion
  → DeepSeek → Seven 风格讲题
```

---

## P1：Ctrl+V 截图上传

### 现状调研

**前端已具备基础粘贴能力**（`AiTeacher.vue`）：

```typescript
// 已在 input-area 上有 @paste="handlePaste"
// handlePaste 会检测 clipboard 中的 image/ 类型的 item
// 调用 getAsFile() 获得 File 对象
// 调用 uploadFiles() 上传
```

链路：`Ctrl+V → ClipboardEvent.items → image/png → getAsFile() → uploadFile() → /uploads/chat/xxx.png`

### 存在的问题

| 问题 | 说明 |
|------|------|
| 粘贴后文件名固定 | Clipboard 图片文件名是 `image.png`，无法区分来源 |
| 无粘贴提示反馈 | 粘贴后用户看不到"正在上传粘贴的图片"的反馈 |
| 多图片顺序粘贴 | 连续粘贴多张截图，上传串行有延迟 |

### 修改方案

**前端修改（`AiTeacher.vue` + `types/index.ts`）：**

| 改动 | 位置 | 说明 |
|------|------|------|
| 粘贴时增加 Toast | `handlePaste()` | `ElMessage.info('检测到剪贴板图片，正在上传...')` |
| 粘贴后自动发送 | `handlePaste()` | 可选：粘贴后直接进入发送态（用户可再补充文字后回车） |
| 粘贴来源标记 | `uploadFiles()` | 可选：文件名加 `screenshot_` 前缀便于追踪 |

**不需要修改后端。**

### 影响范围

| 功能 | 影响 |
|------|------|
| Phase26-A 附件上传 | 不受影响 |
| 图片缩略图/点击大图 | 不受影响 |
| 历史会话附件回显 | 不受影响 |
| 普通文件上传 | 不受影响 |

### 回滚方案

```typescript
// 删除或注释 handlePaste 中的新增逻辑即可
```

### 修改文件清单

| 文件 | 操作 |
|------|------|
| `frontend/src/views/student/AiTeacher.vue` | 修改 `handlePaste()` |

---

## P2：OCR 缓存机制

### 现状

每张图片上传后，即使内容完全相同，OCR 都会重新跑一次（Tesseract.js 约 2-5 秒）。

### 方案：内存缓存 + 文件哈希

```
上传图片 → 计算 SHA-256 → 查缓存 MAP → 命中？→ 直接返回 OCR 结果
                                    → 未命中？→ OCR 执行 → 存入缓存
```

### 后端修改（`AiRouterService`）

```typescript
// 内存 LRU 缓存
private ocrCache = new Map<string, { text: string; confidence: number; cachedAt: number }>()
private readonly OCR_CACHE_MAX = 100          // 最多缓存 100 张
private readonly OCR_CACHE_TTL = 30 * 60 * 1000 // 30 分钟过期

private getImageHash(filePath: string): string {
  const buffer = fs.readFileSync(filePath)
  return crypto.createHash('sha256').update(buffer).digest('hex')
}

// analyzeImage 中增加：
// 1. 计算 hash
// 2. 查缓存
// 3. 缓存命中 → 直接返回
// 4. 缓存未命中 → OCR → 写入缓存 → 返回
```

### 影响范围

| 功能 | 影响 |
|------|------|
| OCR 性能 | ✅ 重复图片从 2-5s 降为 0ms |
| 内存占用 | 约 50MB（100 张 OCR 文本） |
| 首次识别 | 不受影响 |
| 其他功能 | 不受影响 |

### 回滚方案

```typescript
// 设置 ocrCache = null 或清空
this.ocrCache.clear()
```

### 修改文件清单

| 文件 | 操作 |
|------|------|
| `backend/src/ai/ai-router.service.ts` | 新增缓存 Map + hash 方法 + 缓存命中逻辑 |

---

## P3：OCR 结果确认机制

### 现状

OCR 结果直接拼入 prompt 发给 DeepSeek，用户看不到识别结果。DeepSeek 虽然被要求在"回答前先确认识别结果"，但用户感知不到这个过程。

### 方案

#### 方案 A（推荐）：前端展示识别结果标签

```
用户上传图片 → OCR 完成
  → 前端在消息气泡中，图片下方显示 OCR 结果标签
  → “📝 识别到以下文字: xxxx”
  → Seven 接着讲解
```

#### 方案 B：Seven 口述确认（纯 prompt 方案，不改前端）

当前 prompt 已要求 Seven"先确认识别到的题目内容"，只需强化：

```
【回答要求】
第1步：先说“我看到你这道题是关于xxx的”，概括识别到的题目内容。
第2步：再分析考点和讲解。
```

### 推荐：先把方案 B 做扎实，方案 A 作为后续增强

方案 A 需要前端展示 OC R结果标签，涉及：

| 改动 | 位置 | 说明 |
|------|------|------|
| 后端 | `buildImageQuestionText()` | 强化 Seven 先确认再讲解的指令（当前已有，可加强） |
| 前端 | `AiTeacher.vue` | 在图片消息气泡中增加 OCR 结果展开/收起 |
| 前端类型 | `types/index.ts` | OCR 结果字段可选扩展 |

### 影响范围

| 功能 | 影响 |
|------|------|
| 纯 prompt 方案 | 无需修改前端，零影响 |
| 前端展示方案 | 仅修改图片消息的渲染逻辑 |

### 回滚方案

纯 prompt 方案 → 修改 prompt 文本即可回退。
前端展示方案 → 移除 OCR 结果标签的渲染代码。

### 修改文件清单

| 方案 | 文件 | 操作 |
|------|------|------|
| 纯 prompt | `backend/src/ai/ai-router.service.ts` | 强化 `buildImageQuestionText()` 中的确认指令 |
| 前端展示 | `frontend/src/views/student/AiTeacher.vue` | 消息气泡增加 OCR 结果展示 |

---

## P4：Vision 增强方案调研

### 背景

当前 OCR（Tesseract.js）能提取图片中的文字，但**不理解**图形、几何图、函数图的结构关系。

Vision 模型（视觉语言模型）能：
- 看懂几何图形中的线条、角度、标注
- 理解函数图像的走势
- 识别图表中的结构和数据关系
- 看懂手绘示意图

### 模型对比

| 维度 | Gemini 2.5 Flash | Qwen-VL (通义千问) | DeepSeek-VL |
|------|-----------------|-------------------|-------------|
| **图形题** | ⭐⭐⭐⭐⭐ 优秀 | ⭐⭐⭐⭐ 良好 | ⭐⭐⭐ 一般 |
| **几何题** | ⭐⭐⭐⭐⭐ 优秀（能识别角度、辅助线） | ⭐⭐⭐⭐ 良好 | ⭐⭐⭐ 有基础能力 |
| **数学题** | ⭐⭐⭐⭐⭐ 优秀 | ⭐⭐⭐⭐⭐ 优秀 | ⭐⭐⭐⭐ 良好 |
| **中文识别** | ⭐⭐⭐⭐ 良好 | ⭐⭐⭐⭐⭐ 最佳 | ⭐⭐⭐⭐ 良好 |
| **手写识别** | ⭐⭐⭐ 一般 | ⭐⭐⭐ 一般 | ⭐⭐ 较弱 |
| **接入方式** | REST API (Google) | REST API (阿里云) | REST API (DeepSeek) |
| **成本** | 💰 按 token 计费 | 💰 按 token 计费 | 💰 暂无公开定价 |
| **复杂度** | OpenAI 兼容端点 | DashScope 专用协议 | OpenAI 兼容端点 |
| **当前可用性** | 项目已有 `gemini-2.5-flash` 配置但 connectionStatus=2 | 未配置 | 未配置 |
| **流式支持** | ✅ | ✅ | ✅ |

### 接入路径建议

```
第一阶段（当前）：Tesseract.js OCR → DeepSeek 讲解
  └─ 纯文字提取，零成本，不依赖外部 API

第二阶段（可选）：Gemini Vision → OCR 增强
  └─ 在 Tesseract 结果基础上，用 Gemini Vision 验证/补充
  └─ 仅当用户选了"慧眼老师"模型时走此路径
  └─ 默认仍走 Tesseract + DeepSeek

第三阶段（远期）：直接 Vision → DeepSeek 讲解
  └─ Vision 模型提取结构化题目信息
  └─ DeepSeek 仍作为教学输出模型
```

### 当前项目已有的 Vision 配置

```typescript
// ai-models.service.ts 中已有
ID 15: Gemini（测试）: provider=custom, modelCode=gemini-3.1-flash-image, endpoint=https://ai.yxkl.cloud/v1
ID 11: Gemini（慧眼老师）: provider=google, modelCode=gemini-2.5-flash, endpoint=https://ai.yxkl.cloud
```

两个模型均通过 `ai.yxkl.cloud` 中转，**不需要额外申请 Google API Key**。但当前 `connectionStatus=2` 表示连接测试未通过，需要先排查中转服务状态。

### 成本估算

以每次识别一张 1080p 图片为例：

| 模型 | 输入量 | 每次成本估算 |
|------|--------|------------|
| Tesseract.js | 0 | **免费** |
| Gemini 2.5 Flash | ~258 token（图片）+ 文本 | ~¥0.0003/次 |
| Qwen-VL | 按图片分辨率计费 | ~¥0.003/次 |
| DeepSeek-VL | 暂无公开定价 | 待定 |

### Vision 接入风险

| 风险 | 说明 |
|------|------|
| 外部依赖 | Gemini/Qwen-VL 需要联网，无法离线运行 |
| 延迟增加 | Vision API 调用增加 1-3 秒 |
| 成本 | 虽然单价低，但高频使用成本累积 |
| 降级复杂 | Vision 失败后需降级到 Tesseract |
| 学生端模型名称暴露 | 需要前端隐藏"慧眼老师"等称呼 |

---

## 路线图总结

### 优先级建议

```
P1 (Ctrl+V) ───────── 高 ─── 用户体验，改动小，立即可做
P2 (OCR 缓存) ─────── 中 ─── 性能优化，改动小
P3 (结果确认) ─────── 中 ─── 用户体验，可先做纯prompt方案
P4 (Vision) ───────── 低 ─── 先确认 ai.yxkl.cloud 中转服务可用性后再评估
```

### 建议执行顺序

```
Phase26-B-2: Ctrl+V 截图上传（P1）
  └─ 1-2 天

Phase26-B-3: OCR 缓存 + 结果确认（P2 + P3）
  └─ 2-3 天

Phase26-B-4: Vision 调研验证（P4 前置）
  └─ 修复 ai.yxkl.cloud 连接 → 测试 Gemini Vision
  └─ 对比 Tesseract vs Vision 实际效果
  └─ 输出是否接入 Vision 的正式结论

Phase26-B-5: Vision 接入（如果 P4 结论为"是"）
  └─ 3-5 天
```

---

## 完整修改文件清单（汇总）

| Phase | 文件 | 操作 |
|-------|------|------|
| P1 | `frontend/src/views/student/AiTeacher.vue` | 增强 `handlePaste()` |
| P2 | `backend/src/ai/ai-router.service.ts` | 新增 OCR 缓存 Map + hash 方法 |
| P3（prompt） | `backend/src/ai/ai-router.service.ts` | 强化确认指令 |
| P3（前端） | `frontend/src/views/student/AiTeacher.vue` | 图片消息气泡增加 OCR 结果 |
| P4 | `backend/src/ai-models/ai-models.service.ts` | 修复 Gemini 连接测试 |
| P4 | `backend/src/ai/ai-router.service.ts` | 新增 Vision 调用方法 |
| P4 | `backend/src/student/student.service.ts` | 模型选择时走 Vision 或 OCR 分支 |

---

## 回滚总方案

| 阶段 | 回滚方式 |
|------|---------|
| P1 | 注释/删除 `handlePaste` 中的增强逻辑 |
| P2 | `ocrCache.clear()` 或删除缓存代码 |
| P3 | 恢复 prompt 文本 / 删除前端 OCR 结果渲染 |
| P4 | 降级到 Tesseract OCR + DeepSeek 路径，Vision 改为选项而非默认 |

---

## 不做的范围（明确排除）

| 功能 | 原因 |
|------|------|
| 几何图结构识别 | Vision 模型能做但 Tesseract 不能，P4 调研后决定 |
| 手写识别承诺 | Vision 模型对手写支持有限，Tesseract 更差 |
| 函数图理解 | 同上，属于 Vision 能力范畴 |
| 多模型智能调度 | 复杂度高，收益不明确，先不做 |
| 前端大改版 | 保持最小改动原则 |
| 移动端适配 | 当前聚焦桌面端截图场景 |
