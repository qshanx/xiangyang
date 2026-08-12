# Phase28 — 教学项目 2.0 + 班级管理 前置诊断报告

> 日期：2026-06-25
> 状态：仅诊断，不改代码

---

## 一、诊断结论总表

| 维度 | 状态 | 说明 |
|------|------|------|
| 前端页面 | ❌ **占位页** | `Projects.vue` 和 `ProjectsAdmin.vue` 均为空壳 |
| 班级管理页面 | ❌ **占位页** | `/teacher/classes` 路由指向 `Dashboard.vue` 作为占位 |
| 后端 API | ❌ **不存在** | 无 `ProjectsModule`/`ClassesModule`，controller/service 均为空 |
| 数据表定义 | ✅ **完整** | Prisma schema 中 Project/Class 及关联表全部定义完备 |
| 权限数据 | ✅ **就绪** | Seed 已初始化 `project:view/create/edit/delete` 和 `class:view/create/edit/delete` |
| 学生端过滤 | ✅ **可用** | `student.service.getUserCourseIds()` 已正确使用 Project→Course 链路 |
| 知识库绑定 | ❌ **空** | 无后端 API，但 `ProjectKnowledgeBase` 表已存在 |
| AI 模型绑定 | ❌ **空** | 无后端 API，但 `ProjectModel` 表已存在 |
| 课程绑定 | ❌ **空** | 无后端 API，但 `ProjectCourse` 表已存在 |

---

## 二、当前项目管理状态

### 2.1 前端页面

| 文件 | 路径 | 当前内容 |
|------|------|---------|
| `Projects.vue` | `frontend/src/views/teacher/Projects.vue` | **占位页**：仅显示标题"📋 项目管理"和一段说明文字 |
| `ProjectsAdmin.vue` | `frontend/src/views/admin/ProjectsAdmin.vue` | **占位页**：仅显示标题"📋 项目管理"和"全局项目监控、配置审核" |

两个页面都是 3 行代码的 `<template> + <style>` 纯展示页，**没有任何功能。**

### 2.2 路由

```typescript
// router/index.ts 中已有的项目/班级路由：
{ path: 'projects', name: 'TeacherProjects', component: () => import('@/views/teacher/Projects.vue'), meta: { title: '教学项目' } },
{ path: 'classes', name: 'TeacherClasses', component: () => import('@/views/teacher/Dashboard.vue'), meta: { title: '班级管理' } },
```

- 班级管理路由指向的是 `Dashboard.vue`，**纯占位**
- 菜单中「教学项目」和「班级管理」均已可见

### 2.3 后端

**不存在任何 `ProjectsModule`、`ClassesModule`、`ProjectsController`、`ClassesService`。**

唯一使用 Project/Class 表的代码是 `student.service.ts` 第 1711-1744 行的 `getUserCourseIds()`：

```typescript
private async getUserCourseIds(userId: number): Promise<number[]> {
  // 1) 通过直接项目授权
  const projectIds = await this.prisma.projectStudent.findMany(...)
  // 2) 通过班级授权
  const classes = await this.prisma.classStudent.findMany(...)
  const classProjectIds = await this.prisma.projectClass.findMany(...)
  // 3) 查询项目关联课程
  const pcRows = await this.prisma.projectCourse.findMany(...)
  return courseIds
}
```

这条链路是**完整且正确的**，但当 `Project` 表和关联表都为空时，学生端看到的课程数为 0。

---

## 三、Prisma 数据表就绪情况

### 3.1 已就绪的表

| 表名 | 状态 | 关键字段 | 备注 |
|------|------|---------|------|
| `Project` | ✅ 已定义 | id, name, description, gradeId, subjectId, textbookId, status(0-3), createdById | 完整，含三要素+三级授权关联 |
| `ProjectCourse` | ✅ 已定义 | projectId, courseId, sortOrder | `UNIQUE(projectId, courseId)` |
| `ProjectKnowledgeBase` | ✅ 已定义 | projectId, knowledgeBaseId, isPrimary | `UNIQUE(projectId, knowledgeBaseId)` |
| `ProjectPrompt` | ✅ 已定义 | projectId, promptId, promptVersionId | `UNIQUE(projectId, promptId)` |
| `ProjectModel` | ✅ 已定义 | projectId, modelId, modelConfig, isActive | `UNIQUE(projectId, modelId)` |
| `ProjectClass` | ✅ 已定义 | projectId, classId, status(1/0) | 班级授权 |
| `ProjectStudent` | ✅ 已定义 | projectId, studentId, status, assignedById | 学生授权 |
| `ProjectTeacher` | ✅ 已定义 | projectId, teacherId, role | 教师授权 |
| `Class` | ✅ 已定义 | name, gradeId, subjectId, schoolYear | 班级基础信息 |
| `ClassStudent` | ✅ 已定义 | classId, studentId, seatNo, status | 班级-学生 |
| `ClassTeacher` | ✅ 已定义 | classId, teacherId, role | 班级-教师 |
| `Course` | ✅ 已定义 | — | 课程库已有 CRUD |
| `KnowledgeBase` | ✅ 已定义 | — | 知识库已有完整功能 |

### 3.2 数据量

| 表 | 种子数据 | 说明 |
|-----|---------|------|
| `projects` | **0 条** | 从未初始化 |
| `project_courses` | **0 条** | 从未初始化 |
| `project_knowledge_bases` | **0 条** | 从未初始化 |
| `project_models` | **0 条** | 从未初始化 |
| `classes` | **0 条** | 从未初始化 |
| `class_students` | **0 条** | 从未初始化 |

**所有 Project 和 Class 相关表数据均为空。**

### 3.3 权限就绪情况

Seed 中已有（项目第 107-110 行）：

```
{ mod: 'class', name: '班级管理' }   → 对应权限: class:view/create/edit/delete
{ mod: 'project', name: '项目管理' }  → 对应权限: project:view/create/edit/delete
```

权限已就绪，可直接使用 `@Permission('project:view')` 等装饰器。

---

## 四、当前缺失功能

| # | 缺失功能 | 影响 |
|---|---------|------|
| 1 | **班级管理 CRUD** | 无法创建/编辑/删除班级，无法管理班级学生列表 |
| 2 | **项目 CRUD** | 无法创建教学项目 |
| 3 | **项目绑定课程** | 无法从课程库选择课程绑定到项目 |
| 4 | **项目绑定知识库** | 无后端 API 但表已存在 |
| 5 | **项目绑定 AI 模型** | 无后端 API 但表已存在 |
| 6 | **项目绑定指令** | 无后端 API 但表已存在 |
| 7 | **项目授权班级** | 无法将项目分配给班级 |
| 8 | **项目授权学生** | 无法将项目直接分配给单个学生 |
| 9 | **项目发布工作流** | 无状态变更（草稿→发布→下架）流程 |
| 10 | **学生端课程列表为空** | 因为 Project→ProjectCourse 链路无数据 |

---

## 五、教学项目绑定课程的最小实现方案

### 5.1 数据流

```
课程库 (CourseLibrary)
  └── 教师创建课程（已完成 Phase27）
       ↓
教学项目 (Project 2.0)
  ├── 基本信息（name/grade/subject/textbook）
  ├── 绑定课程 → ProjectCourse（本阶段实现）
  ├── 绑定知识库 → ProjectKnowledgeBase（已有表，后续实现）
  ├── 绑定 AI 模型 → ProjectModel（已有表，后续实现）
  └── 绑定指令 → ProjectPrompt（已有表，后续实现）
       ↓
授权
  ├── 授权班级 → ProjectClass
  └── 授权学生 → ProjectStudent
       ↓
学生端「我的课程」
  └── getUserCourseIds() → 自动获取被分配课程
```

### 5.2 最小可行范围

只做项目基本信息 + 绑定课程，可以实现完整的「课程库 → 项目 → 学生」链路。后续再补知识库/模型/指令绑定。

**前端页面：** 重写 `Projects.vue`（教师端项目管理页面）

**页面功能：**

```
项目列表
  ├── 筛选：关键词、年级、学科、状态
  ├── 每行：项目名称、年级、学科、绑定课程数、状态、操作
  ├── 操作：查看 / 编辑 / 发布 / 禁用
  └── 新建项目对话框

项目详情
  ├── 项目基础信息（名称、年级、学科、教材、描述）
  ├── 已绑定课程列表（从课程库选择）
  │   ├── 显示：课程名、年级、学科、课时数
  │   └── 操作：解绑
  ├── 绑定新课程（弹窗从课程库选择）
  └── 状态管理（草稿/发布/禁用）
```

### 5.3 后端接口

| 接口 | 方法 | 说明 |
|------|------|------|
| `GET /api/projects` | 新增 | 项目列表（支持 keyword/gradeId/subjectId/status 筛选） |
| `GET /api/projects/:id` | 新增 | 项目详情（含绑定的课程列表） |
| `POST /api/projects` | 新增 | 新建项目 |
| `PATCH /api/projects/:id` | 新增 | 编辑项目基础信息 |
| `PATCH /api/projects/:id/status` | 新增 | 项目状态变更 |
| `DELETE /api/projects/:id` | 新增 | 归档项目 |
| `POST /api/projects/:id/courses` | 新增 | 绑定课程（body: { courseIds: number[] }） |
| `DELETE /api/projects/:id/courses/:courseId` | 新增 | 解绑课程 |

---

## 六、教学项目分配班级/学生的最小实现方案

### 6.1 前置依赖

分配班级/学生**依赖班级管理先做好**。因此推荐分两步走：

```
Phase A: 班级管理
  ├── Class CRUD（增删改查）
  └── 班级学生管理（从用户列表选择学生添加到班级）

Phase B: 项目授权
  ├── 项目分配班级
  ├── 项目分配学生（直接授权）
  └── 学生端自动获取课程
```

### 6.2 班级管理接口

| 接口 | 方法 | 说明 |
|------|------|------|
| `GET /api/classes` | 新增 | 班级列表（支持 keyword/gradeId 筛选） |
| `GET /api/classes/:id` | 新增 | 班级详情（含学生列表） |
| `POST /api/classes` | 新增 | 新建班级 |
| `PATCH /api/classes/:id` | 新增 | 编辑班级 |
| `DELETE /api/classes/:id` | 新增 | 删除班级 |
| `POST /api/classes/:id/students` | 新增 | 批量添加学生 |
| `DELETE /api/classes/:id/students/:userId` | 新增 | 从班级移除学生 |

### 6.3 项目授权接口

| 接口 | 方法 | 说明 |
|------|------|------|
| `POST /api/projects/:id/classes` | 新增 | 分配班级（body: { classIds: number[] }） |
| `DELETE /api/projects/:id/classes/:classId` | 新增 | 撤销班级授权 |
| `POST /api/projects/:id/students` | 新增 | 直接分配学生 |
| `DELETE /api/projects/:id/students/:userId` | 新增 | 撤销学生授权 |

---

## 七、预计需要修改的文件

### 后端（4 个模块）

| 文件 | 操作 | 说明 |
|------|------|------|
| `backend/src/projects/projects.module.ts` | **新增** | 项目管理模块 |
| `backend/src/projects/projects.controller.ts` | **新增** | 项目 API（约 8 个接口） |
| `backend/src/projects/projects.service.ts` | **新增** | 项目+绑定业务逻辑 |
| `backend/src/projects/dto/project.dto.ts` | **新增** | Project DTO |
| `backend/src/classes/classes.module.ts` | **新增** | 班级管理模块 |
| `backend/src/classes/classes.controller.ts` | **新增** | 班级 API（约 7 个接口） |
| `backend/src/classes/classes.service.ts` | **新增** | 班级业务逻辑 |
| `backend/src/classes/dto/class.dto.ts` | **新增** | Class DTO |
| `backend/src/app.module.ts` | **修改** | 注册 ProjectsModule + ClassesModule |

### 前端（3-4 个页面）

| 文件 | 操作 | 说明 |
|------|------|------|
| `frontend/src/views/teacher/Projects.vue` | **重写** | 从占位页→完整项目管理 |
| `frontend/src/views/admin/ProjectsAdmin.vue` | 可选 | 可保留或合并 |
| `frontend/src/views/teacher/classes/*.vue` | **新增** | 班级管理页面 |
| `frontend/src/router/index.ts` | **不修改** | 路由已存在，无需新增 |

---

## 八、推荐开发顺序

```
Phase A: 班级管理 CRUD（1 天）
  ├── 后端：Class CRUD API（7 个接口）
  ├── 后端：班级-学生管理（批量添加/移除）
  ├── 前端：班级列表 + 新建/编辑
  └── 前端：班级详情 + 学生列表管理

Phase B: 教学项目 CRUD + 课程绑定（1.5 天）
  ├── 后端：Project CRUD（6 个接口）
  ├── 后端：ProjectCourse 绑定/解绑（2 个接口）
  ├── 前端：项目列表（筛选/分页）
  ├── 前端：项目详情（基本信息 + 已绑定课程列表）
  └── 前端：从课程库选择课程绑定（复用课程库接口）

Phase C: 项目授权（1 天）
  ├── 后端：ProjectClass 分配/撤销
  ├── 后端：ProjectStudent 直接分配
  ├── 前端：项目详情中分配班级
  └── 前端：项目详情中直接分配学生

Phase D: 验收与回归（0.5 天）
  ├── 课程库不受影响
  ├── 学生端课程权限链路验证
  └── 全量构建
```

**总计：约 4 天**

---

## 九、已验收模块保护清单

以下模块在本阶段**绝对不动**：

```
✅ CourseLibrary.vue           ✅ 知识库管理（全部页面+接口）
✅ 题库管理（全部页面+接口）     ✅ AI 模型管理（全部页面+接口）
✅ 指令库管理（全部页面+接口）    ✅ 学科/教材/年级管理（全部页面+接口）
✅ 学生端 Dashboard            ✅ LessonView / LessonPractice
✅ StudyRecords                ✅ PracticeHistory
✅ StudyAnalysis               ✅ StudyCalendar
✅ WrongBook                   ✅ AiTeacher
✅ 学生端 Courses / CourseDetail  ✅ 课前课后练习提交逻辑
✅ study_records 写入逻辑        ✅ Streaming / OCR / 图片上传 / RAG
✅ Markdown / Seven 老师人格     ✅ 登录权限 / 菜单权限
```

---

## 十、风险点

| 序号 | 风险 | 影响 | 缓解措施 |
|------|------|------|---------|
| 1 | 现有学生端 `getUserCourseIds()` 依赖 Project→Course 链路 | 学生端课程为空 | Phase B 绑定课程后自动解决 |
| 2 | 无测试数据 | 开发后无法端到端验证 | 开发完成后在 seed 或手动添加测试项目+分配 |
| 3 | 班级管理 Phase A 做完后暂无用途 | 纯管理功能 | Phase C 项目授权班级后才生效 |
| 4 | 知识库/模型/指令绑定本次不做 | 项目"三要素"不完整 | 项目中预留绑定位置，后续追加 |
