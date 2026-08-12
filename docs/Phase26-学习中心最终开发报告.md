# Phase26 — 学习中心最终开发报告

> 日期：2026-06-25
> 状态：✅ **已完成**
> 总工时：约 3 天

---

## 一、阶段概述

Phase26 的目标是将学生端学习中心从「前端 Mock 驱动」升级为「后端真实数据驱动」，并完成全部 6 个核心页面的开发与验收。

### 起点 → 终点

| 维度 | 起点 | 终点 |
|------|------|------|
| 真实数据比例 | 0%（全部 mock） | 100% API 驱动 |
| 可用页面 | 1 个（Dashboard 骨架） | 6 个完整功能页 |
| 后端接口 | 无 dashboard 聚合接口 | 7 个真实接口 |

---

## 二、交付物清单

### 2.1 核心页面（6 页）

| 页面 | 路由 | 组件 | 状态 |
|------|------|------|------|
| 学习中心 Dashboard | `/student/dashboard` | `Dashboard.vue` | ✅ 已验收 |
| 学习记录 | `/student/study-records` | `StudyRecords.vue` | ✅ 已验收 |
| 练习历史 | `/student/practice-history` | `PracticeHistory.vue` | ✅ 已验收 |
| 学习分析 | `/student/study-analysis` | `StudyAnalysis.vue` | ✅ 已验收 |
| 学习日历 | `/student/study-calendar` | `StudyCalendar.vue` | ✅ 已验收 |
| 错题本 | `/student/wrong-book` | `WrongBook.vue` | ✅ 已验收 |

### 2.2 后端接口（7 个）

| 接口 | 方法 | 服务方法 | 用途 |
|------|------|---------|------|
| `/student/dashboard` | GET | `getDashboard()` | 首页聚合数据 |
| `/student/study-records` | GET | `getStudyRecords()` | 学习记录查询 |
| `/student/practice-history` | GET | `getPracticeHistory()` | 练习历史查询 |
| `/student/study-analysis` | GET | `getStudyAnalysis()` | 学习分析 + 趋势 |
| `/student/study-calendar` | GET | `getStudyCalendar()` | 日历数据 |
| `/student/wrong-questions` | GET | `getWrongQuestions()` | 错题列表 |
| `/student/wrong-questions/:id/review` | POST | `reviewWrongQuestion()` | 错题重新练习 |
| `/student/questions/:id` | GET | `getQuestion()` | 题目详情（不含答案） |

### 2.3 联动模块

| 模块 | 说明 |
|------|------|
| 课程学习闭环 | `POST /student/study-records` → Dashboard 自动更新 |
| 课时练习 | `POST /student/practice/submit` → 错题自动入库 |
| 学习日历 | 从 `study_records` 表聚合按日统计 |

---

## 三、数据链路总览

```
┌──────────────────────────────────────────────────────────────┐
│                   关联数据表（6 张）                          │
├─────────┬──────────┬──────────┬──────────┬───────────────────┤
│  users  │ courses  │ chapters │ subjects │   student_profiles │
│  ▲      │  ▲       │  ▲       │  ▲       │   ▲               │
│  │      │  │       │  │       │  │       │   │               │
├─────────┴──────────┴──────────┴──────────┴───────────────────┤
│                     业务数据表（3 张）                        │
├──────────────────────────────────────────────────────────────┤
│  study_records  ← 课程学习 + 练习产生                        │
│  wrong_questions ← 练习错题自动写入                           │
│  questions       ← 题目/选项/答案解析                          │
└──────────────────────────────────────────────────────────────┘
```

---

## 四、技术要点

### Dashboard 聚合查询

`getDashboard()` 在一个方法内完成 6 项计算：
```
用户信息 → users + student_profiles
统计卡片 → study_records (weekly/practice/accuracy/streak)
阳光指数 → min(100, 50 + accuracy*0.3 + streakDays*3)
最近课程 → study_records → chapters → courses
薄弱知识 → wrong_questions → questions → subjects
```

### 错题本闭环

```
练习答错 → wrong_questions 自动写入
         → 错题本展示（按学科分组）
         → 点击「重新练习」→ GET /student/questions/:id
         → 答题提交 → POST /student/wrong-questions/:id/review
         → 后端判题：正确→wrongCount--，错误→wrongCount++
         → wrongCount≤0 → 自动标记已掌握
```

### 学习日历

```
GET /student/study-calendar?days=30
  → 从 study_records 按日聚合
  → 区分 lesson_complete / practice
  → 前端渲染月视图+每日详情
  → 支持月切换（往月/当月）
```

### 正确率趋势图

```
学习分析页面精度趋势图：
  X 轴：近 7 天日期
  Y 轴：正确率（0-100%）
  数据源：study_records WHERE activityType='practice'
  聚合：按日分组 total/correct → accuracy%
  渲染：SVG 折线图 + 数据标签 + 面积填充
  ⚠️ 数量级约束：数据来自 study_records 中的 result JSON
```

---

## 五、已修复问题

### 5.1 前端 TypeScript 错误（6 文件）

| 文件 | 问题 | 修复 |
|------|------|------|
| `tsconfig.node.json` | 缺少 `composite: true`, 有 `noEmit` | 添加 `composite`，移除 `noEmit` |
| `StudyAnalysis.vue` | 缺少 `hasValidAcc` 函数 | 新增辅助函数 |
| `Practice.vue` | `answeredCount` 未定义 | 添加 `computed` |
| `WrongBook.vue` | `groupedList.length` 类型不合 | 改为 `Object.keys(groupedList).length` |
| `KnowledgeBase.vue` | `promptOptions`/`selectedPromptId` 隐式类型 | 添加类型标注 |
| `AiTeacher.vue` | `catch` 中 `unknown` 类型 / `markdown-it` 无声明 | 类型断言 + 类型声明文件 |
| `stores/student.ts` | 回调参数隐式 `any` | 显式 `any` 标注 |

### 5.2 后端日志规范化

将所有 `console.log`/`console.warn`/`console.error` 替换为 NestJS `Logger` 调用，涉及：
- `ai-models.service.ts`
- `knowledge-admin.service.ts`（含 controller）
- `roles.service.ts`
- `users.service.ts`

### 5.3 Mock 数据清理

- 从 `student.ts` store 中移除未使用的 `mockLessonContent` 和 `getAllLessons` 导出
- `mock/data.ts` 保留（仍被 `Practice.vue` 等其他页面引用）

---

## 六、构建验证

| 检查项 | 结果 |
|--------|------|
| 后端 TypeScript 编译 | ✅ 0 错误 |
| 前端 TypeScript 编译 | ✅ 0 错误 |
| 前端 Vite 生产构建 | ✅ 15.73s 成功 |

---

## 七、遗留问题（非阻塞）

| 问题 | 影响 | 建议处理时机 |
|------|------|-------------|
| Dashboard 学习统计为空（无上游数据） | 练习/课程模块未产生足够数据 | 练习系统上线后自动解决 |
| `mock/data.ts` 仍有引用 | `Practice.vue` 仍依赖 mock | Phase27 替换为真实 API |
| `student.ts` store 的 mock 种子数据 | `Report.vue`/`Profile.vue` 仍使用 | 跟随各页面真实化清除 |
| Vue chunk 体积 >500kB | 首次加载性能 | 可考虑路由级 code-split |
