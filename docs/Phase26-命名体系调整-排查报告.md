# 学生端老师对话命名体系调整 — 引用排查报告

> 状态：排查完成，等待确认后修改
> 日期：2026-06-24

---

## 一、发现的引用位置

### 1. 「AI老师」— 共 4 处

| # | 文件路径 | 行号 | 当前文案 | 类型 |
|---|---------|------|---------|------|
| 1 | `frontend/src/layout/StudentLayout.vue` | 16 | `AI老师` | **展示文案** — 左侧导航菜单 |
| 2 | `frontend/src/router/index.ts` | 58 | `title: 'AI 老师'` | **路由字段** — 页面标题 |
| 3 | `frontend/src/views/student/Dashboard.vue` | 63 | `AI 老师` | **展示文案** — 快捷入口卡片 |
| 4 | `backend/src/student/student.service.ts` | 363, 364, 416, 417 | `'AI老师'` (fallback) | **业务逻辑** — 模型名兜底 |

### 2. 「AI学习教练」— 共 2 处

| # | 文件路径 | 行号 | 当前文案 | 类型 |
|---|---------|------|---------|------|
| 1 | `frontend/src/views/student/AiTeacher.vue` | 34 | `AI 学习教练` | **展示文案** — 聊天页标题 |
| 2 | `frontend/src/views/student/AiTeacher.vue` | 40 | `AI教练已启用` | **展示文案** — 状态标签 |

### 3. 「Seven老师」— 共 3 处（展示层）

| # | 文件路径 | 行号 | 当前文案 | 类型 |
|---|---------|------|---------|------|
| 1 | `frontend/src/views/student/AiTeacher.vue` | 35 | `Seven老师 · {{ currentSubject }}` | **展示文案** — 二级标题 |
| 2 | `frontend/src/views/student/AiTeacher.vue` | 60 | `Seven老师` | **展示文案** — 消息气泡用户名 |
| 3 | `frontend/src/views/student/AiTeacher.vue` | 91 | `你好！我是Seven老师` | **展示文案** — 欢迎语 |

### 4. 「Seven老师」— Prompt/系统配置（禁止修改区域）

| # | 文件路径 | 行号 | 说明 | 类型 |
|---|---------|------|------|------|
| 大量 | `backend/src/rag/llm.service.ts` | 30-815 | Seven 人格设定、输出规范、教学规则 | **Prompt 配置 — 禁止改** |
| 1 | `backend/src/rag/llm.service.ts` | 50 | `你的全称是"Seven老师"或"Seven"` | **Prompt 核心 — 禁止改** |
| 1 | `backend/src/ai/ai-router.service.ts` | 273 | `按Seven老师风格分析考点` | **Prompt 逻辑 — 禁止改** |

### 5. 「解题大师」— 来自数据库

| # | 来源 | 值 | 类型 |
|---|------|-----|------|
| 1 | `AiModel` 表 ID=10 | `displayName: '解题大师'` | **数据库字段** — 存储在 AI 模型配置中 |
| 2 | 前端页面 | `AiTeacher.vue:168` | 通过 API `getAvailableModels()` 返回的 `displayName` 渲染 |

### 6. 模型选择器文案

| # | 文件路径 | 行号 | 当前文案 | 类型 |
|---|---------|------|---------|------|
| 1 | `frontend/src/views/student/AiTeacher.vue` | 160 | `当前老师：` | **展示文案** |
| 2 | `frontend/src/views/student/AiTeacher.vue` | 165 | `选择老师` | **展示文案** |
| 3 | `frontend/src/views/student/AiTeacher.vue` | 171 | `暂无可用老师，请联系老师配置AI模型` | **展示文案** |
| 4 | `frontend/src/views/student/AiTeacher.vue` | 295 | `暂无可用老师` | **展示文案** — 计算属性兜底 |

---

## 二、是否允许修改

### ✅ 可以改（纯前端展示文案）

| 引用 | 理由 |
|------|------|
| `StudentLayout.vue:16` — `AI老师` | 左导航标签，纯展示 |
| `AiTeacher.vue:34` — `AI 学习教练` | 聊天页标题，纯展示 |
| `AiTeacher.vue:40` — `AI教练已启用` | 状态标签，纯展示 |
| `AiTeacher.vue:35` — `Seven老师 · 学科` | 二级标题，纯展示 |
| `AiTeacher.vue:60` — 消息气泡 `Seven老师` | 消息发送者名，纯展示 |
| `AiTeacher.vue:91` — `你好！我是Seven老师` | 欢迎语，纯展示 |
| `AiTeacher.vue:160` — `当前老师：` | 模型选择器标签，纯展示 |
| `AiTeacher.vue:165` — `选择老师` | 弹窗标题，纯展示 |
| `AiTeacher.vue:171` — `暂无可用老师...` | 空状态提示，纯展示 |
| `AiTeacher.vue:295-297` — `暂无可用老师` | 计算属性兜底，纯展示 |
| `Dashboard.vue:63` — `AI 老师` | 快捷入口卡片，纯展示 |

### ⚠️ 谨慎改（路由 meta title → 不影响业务逻辑）

| 引用 | 建议 |
|------|------|
| `router/index.ts:58` — `title: 'AI 老师'` | 路由页面标题（浏览器标签），可以直接改文案 |

### 🟢 不改（但也影响用户看到的内容）

| 引用 | 说明 |
|------|------|
| `backend/student.service.ts:363-364,416-417` — `'AI老师'` fallback | 当 `model.displayName` 为空时的兜底文案。建议将兜底改为 `'老师对话'`，不影响业务逻辑 |
| `AiModel` 表 `displayName: '解题大师'` | 数据库字段，由 AI 模型管理后台配置。可直接在数据库或后台管理页面修改 |

### 🔴 禁止改

| 引用 | 理由 |
|------|------|
| `Router path: /student/ai-teacher` | 路由 path，改后会 404 |
| `Component name: AiTeacher.vue` | 组件名，改后影响 import |
| `AiRouterService` | 不涉及展示文案 |
| `llm.service.ts` 中 Seven 人格 Prompt | 改 Prompt 影响 AI 输出人格 |
| `ai-router.service.ts` 中的 prompt 文本 | 改 Prompt 影响 OCR 结果输出格式 |
| 后端所有接口字段 (`displayName`, `modelName` 等) | API 契约，前端依赖 |
| `prisma/schema.prisma` | 数据库结构 |

---

## 三、建议修改方案

### 原则

- 只改展示文案，不改业务标识
- 不改路由 path
- 不改组件名 `AiTeacher.vue`
- 不改接口字段
- 不改数据库结构
- 不改 Prompt 核心逻辑

### 修改映射表

| 位置 | 当前文案 → 目标文案 |
|------|-------------------|
| `StudentLayout.vue:16` | `AI老师` → **`老师对话`** |
| `router/index.ts:58` | `title: 'AI 老师'` → **`title: '老师对话'`** |
| `Dashboard.vue:63` | `AI 老师` → **`老师对话`** |
| `AiTeacher.vue:34` | `AI 学习教练` → **`老师对话`** |
| `AiTeacher.vue:35` | `Seven老师 · {{ currentSubject }}` → **（保持，或改为`老师对话 · 学科`）** |
| `AiTeacher.vue:60` | `Seven老师` → **（保持，这是 AI 人格名字，符合用户预期）** |
| `AiTeacher.vue:91` | `你好！我是Seven老师` → **（保持）** |
| `AiTeacher.vue:40` | `AI教练已启用` → **`老师对话已启用`** |
| `AiTeacher.vue:160` | `当前老师：` → **`当前对话：`** |
| `AiTeacher.vue:165` | `选择老师` → **`切换老师`** |
| `AiTeacher.vue:171` | `暂无可用老师...` → **`当前暂无匹配老师，请联系管理员`** |
| `AiTeacher.vue:295,297` | `暂无可用老师` → **`暂无匹配老师`** |
| `backend/student.service.ts:363,416` | `'AI老师'` fallback → **`'老师对话'`** |

### 二级标题「Seven老师」+ 学科魅力文案

建议修改位置 `AiTeacher.vue:35`：

```html
<!-- 当前 -->
<div class="chat-header-sub">Seven老师 · {{ currentSubject }}</div>

<!-- 改为：保留 Seven老师 作为 AI 人格名，下方展示学科文案 -->
<div class="chat-header-sub">Seven老师</div>
```

学科魅力文案（新需求，需新增）：
```typescript
const subjectSlogans: Record<string, string> = {
  '数学': '万物皆有规律，数学负责发现它',
  '语文': '文字，是思想留下的痕迹',
  '英语': '学会一种语言，就多一种看世界的方式',
  '物理': '从苹果落地到星辰运行，都遵循同样的规律',
  '化学': '世界一直在变化，而化学解释为什么',
  '生物': '生命，是自然界最精妙的系统',
}
```

---

## 四、数据库配置说明

### 「解题大师」来源

`AiModel` 表 ID=10 的 `displayName` 字段值为 `'解题大师'`，`usageTag` 字段值为 `'理科竞赛教练'`。

在后台管理 → AI 模型管理中可以直接修改这两个字段的值。**不建议在代码中硬编码覆盖数据库字段。**

如果确认要修改，建议通过后台管理界面操作，或在数据库执行：
```sql
UPDATE ai_models SET display_name = 'Seven老师', usage_tag = '' WHERE id = 10;
```

修改后前端 `getAvailableModels()` 返回的值会同步更新，无需改前端代码。

---

## 五、建议修改文件清单

待确认后，只修改以下文件：

| # | 文件 | 修改内容 | 风险 |
|---|------|---------|------|
| 1 | `frontend/src/layout/StudentLayout.vue:16` | `AI老师` → `老师对话` | 无 |
| 2 | `frontend/src/views/student/Dashboard.vue:63` | `AI 老师` → `老师对话` | 无 |
| 3 | `frontend/src/router/index.ts:58` | `title: 'AI 老师'` → `title: '老师对话'` | 无 |
| 4 | `frontend/src/views/student/AiTeacher.vue:34` | `AI 学习教练` → `老师对话` | 无 |
| 5 | `frontend/src/views/student/AiTeacher.vue:40` | `AI教练已启用` → `老师对话已启用` | 无 |
| 6 | `frontend/src/views/student/AiTeacher.vue:35` | 新增学科魅力文案 | 无 |
| 7 | `frontend/src/views/student/AiTeacher.vue:160` | `当前老师：` → `当前对话：` | 无 |
| 8 | `frontend/src/views/student/AiTeacher.vue:165` | `选择老师` → `切换老师` | 无 |
| 9 | `frontend/src/views/student/AiTeacher.vue:171` | 空状态提示文案 | 无 |
| 10 | `frontend/src/views/student/AiTeacher.vue:295,297` | 计算属性兜底 | 无 |
| 11 | `backend/src/student/student.service.ts:363,416` | `'AI老师'` → `'老师对话'` | 低（兜底文案） |
| 12 | `AiModel` 表 `displayName` | `解题大师` → `Seven老师` | 低（通过后台或 SQL 改） |

**共修改 10 个前端展示文案 + 1 个后端兜底文案 + 1 个数据库字段（可选）。**

等待确认后开始修改代码。
