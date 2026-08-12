# 教学项目（Teaching Project） — 第一阶段设计方案

> 日期：2026-06-27
> 状态：历史设计文档；任课老师接口和多 Tab 页面现已实现（2026-07-17 复核）

---

## 一、现有完成度梳理

### 后端已实现

| 功能 | 状态 | 文件 |
|------|------|------|
| Project CRUD（列表/详情/创建/编辑/归档） | ✅ 完整 | `projects.service.ts` |
| 状态管理（草稿→发布→下架→归档） | ✅ 完整 | `updateStatus()` |
| 课程绑定（bind/unbind/list） | ✅ 完整 | `bindCourses()` / `unbindCourse()` |
| 班级绑定（bind/unbind/list） | ✅ 完整 | `bindClasses()` / `unbindClass()` |
| 新建时自动继承课程模板 AI 配置 | ✅ 完整 | `create()` → KB/Prompt/Model 继承 |
| 年级一致性校验（班级年级=模板年级） | ✅ 完整 | `create()` + `update()` |

### 前端已实现

| 功能 | 状态 | 文件 |
|------|------|------|
| 项目列表（搜索+分页+状态筛选） | ✅ 完整 | `Projects.vue:1-42` |
| 新建项目弹窗（选模板+选班级+日期） | ✅ 完整 | `Projects.vue:117-175` |
| 编辑项目弹窗 | ✅ 完整 | `Projects.vue:397-428` |
| 详情页（头+班级+课程+AI配置） | ✅ 完整 | `Projects.vue:44-114` |
| 发布/结束/恢复操作 | ✅ 完整 | `publishProject()` / `endProject()` / `restoreProject()` |

### 数据库已就绪但仍需接口/页面

| 表 | 字段 | 现状 |
|----|------|------|
| `ProjectTeacher` | projectId, teacherId, role, assignedById | 表存在，**后端无接口**，前端无页面 |
| `ProjectStudent` | projectId, studentId, status | 表存在，**后端无接口**，前端无页面 |
| `Project` | startDate, endDate, testedAt, publishedAt | 字段就绪，详情页已显示 |

---

## 二、第一阶段建设范围

仅做 **教学项目基础能力**，不做 AI 备课/课时生成/学生学习。

### 2.1 需要新增

| # | 功能 | 说明 | 优先级 |
|---|------|------|--------|
| 1 | **任课老师管理** | 项目详情中管理授课老师（添加/移除/列表） | P0 |
| 2 | **列表筛选增强** | 增加年级、学科筛选；增加课程模板名称列 | P0 |
| 3 | **详情页重构为多 Tab** | 改为 Tab 切换（基本信息/课程/班级/老师/学生/配置） | P1 |

### 2.2 不需要做

- ❌ AI 备课功能
- ❌ 课时内容生成
- ❌ 学生学习/练习/考试
- ❌ 教学项目菜单结构调整
- ❌ 教学项目统计/分析

---

## 三、数据库设计

### 3.1 现有表（无需变更）

```
Project            ← 项目主表（字段完整）
ProjectCourse      ← 项目-课程绑定
ProjectClass       ← 项目-班级分配
ProjectKnowledgeBase
ProjectPrompt
ProjectModel
ProjectTeacher     ← 项目-教师（已有表，缺接口）
ProjectStudent     ← 项目-学生（已有表，缺接口）
```

### 3.2 ProjectTeacher 表结构（已存在，无需新增）

```prisma
model ProjectTeacher {
  id           Int
  projectId    Int     ← 关联 Project
  teacherId    Int     ← 关联 User
  role         String  ← editor / head_teacher / assistant
  assignedById Int     ← 分配人
  assignedAt   DateTime
  @@unique([projectId, teacherId])
}
```

### 3.3 无需 Schema 变更

第一阶段所有功能均基于已有表和已有字段，**不需要 prisma db push**。

---

## 四、接口设计

### 4.1 新增接口

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| `GET` | `/api/projects/:id/teachers` | 获取项目已分配教师列表 | project:view |
| `POST` | `/api/projects/:id/teachers` | 分配教师（body: { teacherIds: number[], role?: string }） | project:edit |
| `DELETE` | `/api/projects/:id/teachers/:teacherId` | 移除教师分配 | project:edit |

### 4.2 已有接口（直接复用）

| 方法 | 路径 | 已在 Projects.vue 中使用 |
|------|------|-------------------------|
| `GET` | `/api/projects` | 列表页 |
| `GET` | `/api/projects/:id` | 详情页 |
| `POST` | `/api/projects` | 新建 |
| `PATCH` | `/api/projects/:id` | 编辑 |
| `PATCH` | `/api/projects/:id/status` | 状态变更 |
| `GET` | `/api/projects/:id/courses` | 课程列表 |
| `POST` | `/api/projects/:id/courses` | 绑定课程 |
| `DELETE` | `/api/projects/:id/courses/:courseId` | 解绑课程 |
| `GET` | `/api/projects/:id/classes` | 班级列表 |
| `POST` | `/api/projects/:id/classes` | 分配班级 |
| `DELETE` | `/api/projects/:id/classes/:classId` | 撤销班级 |

### 4.3 需增加的 DTO

```typescript
// BindTeachersDto
class BindTeachersDto {
  teacherIds: number[]    // 教师用户 ID 列表
  role?: string           // 角色：head_teacher / editor / assistant
}
```

---

## 五、页面设计

### 5.1 列表页改动

```
当前：
  筛选：关键词、状态
  表格：ID / 名称 / 课程模板/ 年级 / 学科 / 班级数 / 状态 / 创建时间 / 操作

改为：
  筛选：关键词、年级、学科、状态（4个筛选项）
  表格：ID / 名称 / 课程模板 / 年级 / 学科 / 班级数 / 教师数 / 状态 / 操作
                                  ↑新增    ↑新增       ↑新增教师数
```

### 5.2 详情页改为多 Tab

```
当前：
  单页面卡片模式（班级→课程→AI配置）

改为：
  📋 基本信息  → 项目名称/课程模板/年级/学科/状态/创建人/时间/周期
  📚 绑定课程  → 已绑定课程列表 + 绑定/解绑操作
  🏫 分配班级  → 已分配班级列表 + 分配/撤销操作
  👨‍🏫 任课老师  → 已分配教师列表 + 添加/移除操作
  🤖 AI 配置   → 知识库/模型/指令/课程生成策略（复用当前）
```

### 5.3 新增：任课老师管理

```
老师列表（表格）：
  姓名 / 用户名 / 角色 / 分配时间 / 操作（移除）

添加老师弹窗：
  搜索用户（关键字）
  结果列表（多选）
  角色选择（班主任/授课老师/助教）
  [确认分配]
```

---

## 六、开发计划

```
第一阶段（3-4 天）：
  Day 1: 后端教师管理 API（3 个接口）+ 列表筛选增强
  Day 2: 前端详情页多 Tab 重构
  Day 3: 前端教师管理页面 + 课程/班级管理 Tab
  Day 4: 验收 + 修复
```

---

## 七、不受影响模块

```
✅ 课程模板 CourseLibrary.vue        — 不动
✅ 学生端 11 个页面                  — 不动
✅ 教师端菜单                        — 不动
✅ 班级管理                          — 不动
✅ 知识库/题库/AI模型/指令库         — 不动
✅ 课程生成 Prompt 体系              — 不动
✅ RAG 检索                          — 不动
✅ schema.prisma                     — 不动（无需迁移）
```

---

## 八、待确认问题

1. **界面优先级**：详情页的 Tab 顺序是否按：基本信息 → 绑定课程 → 分配班级 → 任课老师 → AI 配置？
2. **教师角色**：`role` 字段用 `head_teacher` / `editor` / `assistant` 还是用中文 `班主任` / `授课老师` / `助教`？
3. **学生管理**：第一阶段是否需要做 `ProjectStudent` 的接口和页面？还是只做教师，学生留后面？

---

*设计文档结束，请确认后进入开发。*
