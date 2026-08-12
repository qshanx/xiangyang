# Phase28-B — 教学项目 2.0 设计文档

> 日期：2026-06-25
> 状态：仅设计，不改代码

---

## 第一条：数据库字段约束确认

**schema.prisma 中 Project 及相关关联表字段完整，无需新增字段。**

| 表 | 字段就绪 | 约束 |
|-----|---------|------|
| Project | id, name, description, gradeId, subjectId, textbookId, coverUrl, status(0-3), testedAt, publishedAt, createdById, createdAt, updatedAt | ✅ 完整 |
| ProjectCourse | projectId, courseId, sortOrder | ✅ 完整，UNIQUE(projectId, courseId) |
| ProjectKnowledgeBase | projectId, knowledgeBaseId, isPrimary | ✅ 完整，UNIQUE(projectId, knowledgeBaseId) |
| ProjectPrompt | projectId, promptId, promptVersionId | ✅ 完整，UNIQUE(projectId, promptId) |
| ProjectModel | projectId, modelId, modelConfig, isActive | ✅ 完整，UNIQUE(projectId, modelId) |
| ProjectClass | projectId, classId, status(1=生效 0=撤销) | ✅ 完整，UNIQUE(projectId, classId) |
| ProjectStudent | projectId, studentId, status, assignedById, assignedAt | ✅ 完整，UNIQUE(projectId, studentId) |
| ProjectTeacher | projectId, teacherId, role, assignedById, assignedAt | ✅ 完整，UNIQUE(projectId, teacherId) |

**结论：无需修改 schema.prisma，可直接开发。**

---

## 第二条：Project 页面最终结构

### 2.1 页面概览

教学项目管理页面采用 **"列表页 + 详情页（多 Tab）"** 结构：

```
项目列表（Projects.vue）
  ├── 筛选栏：关键词 / 年级 / 学科 / 状态
  ├── 表格：项目名称 / 年级 / 学科 / 课程数 / 知识库数 / 分配班级数 / 状态 / 操作
  ├── 操作：查看 / 编辑 / 发布 / 禁用
  └── 新建项目按钮

项目详情（详情页，多 Tab 切换）
  ├─ Tab 1: 基础信息
  ├─ Tab 2: 绑定课程
  ├─ Tab 3: 绑定知识库
  ├─ Tab 4: 绑定指令
  ├─ Tab 5: 绑定 AI 模型
  ├─ Tab 6: 分配班级
  ├─ Tab 7: 分配学生
  └─ Tab 8: 发布管理
```

### 2.2 各 Tab 详细设计

#### Tab 1: 基础信息

| 字段 | 类型 | 来源 |
|------|------|------|
| 项目名称 | 文本 | Project.name |
| 所属年级 | 下拉选择 | 复用 `GET /courses-admin/lookups/grades` |
| 所属学科 | 下拉选择 | 复用 `GET /courses-admin/lookups/subjects` |
| 教材版本 | 下拉选择 | 复用 `GET /courses-admin/lookups/textbooks` |
| 项目描述 | 富文本 | Project.description |
| 创建时间 | 只读 | Project.createdAt |
| 更新时间 | 只读 | Project.updatedAt |
| 创建人 | 只读 | User.name |
| 状态 | 标签 | Project.status |

#### Tab 2: 绑定课程

**UI 设计：**

```
已绑定课程列表（表格）
  ├── ID / 课程名称 / 年级 / 学科 / 课时数 / 状态 / 操作（解绑）
  └── [绑定课程] 按钮 → 打开弹窗从课程库选择

绑定课程弹窗：
  筛选：关键词 / 年级 / 学科
  课程列表（多选表格）：课程名 / 年级 / 学科 / 课时数
  [确认绑定]
```

**数据来源：** 课程列表复用 `GET /api/courses-admin` 接口。

**新增接口：**

| 接口 | 说明 |
|------|------|
| `GET /api/projects/:id/courses` | 获取项目已绑定的课程列表 |
| `POST /api/projects/:id/courses` | 绑定课程（body: { courseIds: number[] }） |
| `DELETE /api/projects/:id/courses/:courseId` | 解绑课程 |

#### Tab 3: 绑定知识库

**UI 设计：**

```
已绑定知识库列表（表格）
  ├── 知识库名称 / 学科 / 年级 / 文档数 / 状态 / 是否主知识库 / 操作（解绑/设为主库）
  └── [绑定知识库] 按钮 → 打开弹窗

绑定知识库弹窗：
  筛选：关键词 / 年级 / 学科
  知识库列表（多选）：名称 / 学科 / 年级 / 文档数
  [确认绑定]
```

**数据来源：** 知识库列表复用 `GET /api/knowledge-admin`。

**新增接口：**

| 接口 | 说明 |
|------|------|
| `GET /api/projects/:id/knowledge-bases` | 获取项目已绑定的知识库列表 |
| `POST /api/projects/:id/knowledge-bases` | 绑定知识库（body: { knowledgeBaseIds: number[] }） |
| `PATCH /api/projects/:id/knowledge-bases/:kbId` | 设为主知识库或更新配置 |
| `DELETE /api/projects/:id/knowledge-bases/:kbId` | 解绑知识库 |

#### Tab 4: 绑定指令

**UI 设计：**

```
已绑定指令列表（表格）
  ├── 指令名称 / 版本 / 状态 / 操作（解绑/切换版本）
  └── [绑定指令] 按钮 → 打开弹窗

绑定指令弹窗：
  指令列表（单选或复选）：名称 / 状态
  [确认绑定]
```

**数据来源：** 指令列表复用 `GET /api/prompt-admin`。

**新增接口：**

| 接口 | 说明 |
|------|------|
| `GET /api/projects/:id/prompts` | 获取项目已绑定的指令列表 |
| `POST /api/projects/:id/prompts` | 绑定指令（body: { promptIds: number[], versionIds?: number[] }） |
| `DELETE /api/projects/:id/prompts/:promptId` | 解绑指令 |

#### Tab 5: 绑定 AI 模型

**UI 设计：**

```
已绑定模型列表（表格）
  ├── 模型名称 / 供应商 / 模型编码 / 状态 / 操作（解绑）
  └── [绑定模型] 按钮 → 打开弹窗

绑定模型弹窗：
  模型列表（多选）：名称 / 供应商 / 编码
  [确认绑定]
```

**数据来源：** AI 模型列表复用 `GET /api/ai-models` 或 `GET /api/ai-models/active`。

**新增接口：**

| 接口 | 说明 |
|------|------|
| `GET /api/projects/:id/models` | 获取项目已绑定的 AI 模型列表 |
| `POST /api/projects/:id/models` | 绑定 AI 模型（body: { modelIds: number[] }） |
| `DELETE /api/projects/:id/models/:modelId` | 解绑 AI 模型 |

#### Tab 6: 分配班级

**UI 设计：**

```
已分配班级列表（表格）
  ├── 班级名称 / 年级 / 学科 / 学生数 / 状态（生效/已撤销）/ 操作（撤销）
  └── [分配班级] 按钮 → 打开弹窗

分配班级弹窗：
  筛选：关键词 / 年级 / 学科
  班级列表（多选）：名称 / 年级 / 学科 / 学生数
  [确认分配]
```

**数据来源：** 班级列表复用 `GET /api/classes`（Phase28-A 已完成）。

**新增接口：**

| 接口 | 说明 |
|------|------|
| `GET /api/projects/:id/classes` | 获取项目已分配的班级列表 |
| `POST /api/projects/:id/classes` | 分配班级（body: { classIds: number[] }） |
| `DELETE /api/projects/:id/classes/:classId` | 撤销班级分配 |

#### Tab 7: 分配学生

**UI 设计：**

```
已分配学生列表（表格）
  ├── 学生姓名 / 用户名 / 分配时间 / 操作（移除）
  └── [分配学生] 按钮 → 打开弹窗

分配学生弹窗：
  搜索学生（复用用户管理接口）
  学生列表（多选）：姓名 / 用户名
  [确认分配]
```

**数据来源：** 学生搜索可复用 `GET /api/users?keyword=xxx`（需过滤学生角色）。

**新增接口：**

| 接口 | 说明 |
|------|------|
| `GET /api/projects/:id/students` | 获取项目已直接分配的学生列表 |
| `POST /api/projects/:id/students` | 分配学生（body: { studentIds: number[] }） |
| `DELETE /api/projects/:id/students/:studentId` | 移除学生分配 |

#### Tab 8: 发布管理

**UI 设计：**

```
当前状态：[草稿/已发布/已下架/已归档]

操作按钮：
  ┌─────────────────────────────────┐
  │  状态流转图：                     │
  │                                 │
  │  草稿 ──→ 已发布 ──→ 已下架      │
  │    ↑          │          │       │
  │    └──────────┴──────────┘       │
  │         可恢复为草稿              │
  └─────────────────────────────────┘

测试信息（发布后显示）：
  ├── 发布时间
  ├── 测试时间
  └── 发布人
```

**新增接口：** 复用 `PATCH /api/projects/:id/status`（body: { status: number }）。

---

## 第三条：完整接口清单

### 3.1 新增接口（项目模块内部）

| # | 接口 | 方法 | 权限 | 说明 |
|---|------|------|------|------|
| 1 | `/api/projects` | GET | project:view | 项目列表（keyword/gradeId/subjectId/status 筛选+分页） |
| 2 | `/api/projects/:id` | GET | project:view | 项目详情（含所有关联资源计数） |
| 3 | `/api/projects` | POST | project:create | 新建项目 |
| 4 | `/api/projects/:id` | PATCH | project:edit | 编辑项目基础信息 |
| 5 | `/api/projects/:id/status` | PATCH | project:edit | 项目状态变更（0=草稿 1=发布 2=下架 3=归档） |
| 6 | `/api/projects/:id` | DELETE | project:delete | 归档项目 |
| 7 | `/api/projects/:id/courses` | GET | project:view | 项目已绑定课程列表 |
| 8 | `/api/projects/:id/courses` | POST | project:edit | 绑定课程 |
| 9 | `/api/projects/:id/courses/:courseId` | DELETE | project:edit | 解绑课程 |
| 10 | `/api/projects/:id/knowledge-bases` | GET | project:view | 项目已绑定知识库列表 |
| 11 | `/api/projects/:id/knowledge-bases` | POST | project:edit | 绑定知识库 |
| 12 | `/api/projects/:id/knowledge-bases/:kbId` | DELETE | project:edit | 解绑知识库 |
| 13 | `/api/projects/:id/prompts` | GET | project:view | 项目已绑定指令列表 |
| 14 | `/api/projects/:id/prompts` | POST | project:edit | 绑定指令 |
| 15 | `/api/projects/:id/prompts/:promptId` | DELETE | project:edit | 解绑指令 |
| 16 | `/api/projects/:id/models` | GET | project:view | 项目已绑定 AI 模型列表 |
| 17 | `/api/projects/:id/models` | POST | project:edit | 绑定 AI 模型 |
| 18 | `/api/projects/:id/models/:modelId` | DELETE | project:edit | 解绑 AI 模型 |
| 19 | `/api/projects/:id/classes` | GET | project:view | 项目已分配班级列表 |
| 20 | `/api/projects/:id/classes` | POST | project:edit | 分配班级 |
| 21 | `/api/projects/:id/classes/:classId` | DELETE | project:edit | 撤销班级分配 |
| 22 | `/api/projects/:id/students` | GET | project:view | 项目已分配学生列表 |
| 23 | `/api/projects/:id/students` | POST | project:edit | 分配学生（直接授权） |
| 24 | `/api/projects/:id/students/:studentId` | DELETE | project:edit | 移除学生分配 |

**共计：24 个新增接口**

### 3.2 可复用的已有接口

| 已有接口 | 用途 | 在项目中使用场景 |
|----------|------|----------------|
| `GET /api/courses-admin` | 课程列表（含筛选） | 绑定课程弹窗中展示可选课程 |
| `GET /api/courses-admin/:id` | 课程详情 | 查看已绑定课程详情 |
| `GET /api/courses-admin/lookups/grades` | 年级选项 | Tab1 基础信息-年级下拉 |
| `GET /api/courses-admin/lookups/subjects` | 学科选项 | Tab1 基础信息-学科下拉 |
| `GET /api/courses-admin/lookups/textbooks` | 教材版本选项 | Tab1 基础信息-教材下拉 |
| `GET /api/knowledge-admin` | 知识库列表（含筛选） | 绑定知识库弹窗 |
| `GET /api/prompt-admin` | 指令列表 | 绑定指令弹窗 |
| `GET /api/ai-models` | AI 模型列表 | 绑定 AI 模型弹窗 |
| `GET /api/ai-models/active` | 活跃 AI 模型列表 | 绑定 AI 模型（仅显示可用） |
| `GET /api/classes` | 班级列表（含筛选） | 分配班级弹窗 |
| `GET /api/classes/:id` | 班级详情（含学生数） | 分配班级确认 |
| `GET /api/users?keyword=xxx` | 搜索学生用户 | 分配学生弹窗搜索 |

### 3.3 复用接口的权限对照

| 已有接口 | 所需权限 | 当前权限体系 |
|----------|---------|-------------|
| courses-admin | course:view | ✅ 有 seed 数据 |
| knowledge-admin | knowledge_base:view | ✅ 有 seed 数据 |
| prompt-admin | prompt:view | ✅ 有 seed 数据 |
| ai-models | ai_model:view | ✅ 有 seed 数据 |
| classes | class:view | ✅ 有 seed 数据 |
| users | user:view | ✅ 有 seed 数据 |

**结论：所有可复用接口的权限均在 seed 中已就绪。**

---

## 第四条：新增接口返回字段设计

### GET /api/projects

```json
{
  "list": [
    {
      "id": 1,
      "name": "2026 春·五年级数学",
      "description": "...",
      "gradeId": 3,
      "gradeName": "五年级",
      "subjectId": 1,
      "subjectName": "数学",
      "textbookId": 1,
      "textbookName": "人教版",
      "status": 0,
      "courseCount": 2,
      "knowledgeBaseCount": 1,
      "promptCount": 1,
      "modelCount": 1,
      "classCount": 2,
      "studentCount": 15,
      "createdById": 1,
      "createdAt": "2026-06-25T...",
      "updatedAt": "2026-06-25T..."
    }
  ],
  "total": 10,
  "page": 1,
  "pageSize": 20
}
```

### GET /api/projects/:id

```json
{
  "id": 1,
  "name": "2026 春·五年级数学",
  "description": "...",
  "gradeId": 3,
  "gradeName": "五年级",
  "subjectId": 1,
  "subjectName": "数学",
  "textbookId": 1,
  "textbookName": "人教版",
  "status": 0,
  "coverUrl": null,
  "testedAt": null,
  "publishedAt": null,
  "createdById": 1,
  "creatorName": "管理员",
  "createdAt": "2026-06-25T...",
  "updatedAt": "2026-06-25T..."
}
```

### GET /api/projects/:id/courses

```json
{
  "list": [
    {
      "courseId": 1,
      "courseName": "数学·分数乘除法",
      "gradeName": "五年级",
      "subjectName": "数学",
      "lessonCount": 8,
      "sortOrder": 1,
      "boundAt": "2026-06-25T..."
    }
  ]
}
```

### GET /api/projects/:id/knowledge-bases

```json
{
  "list": [
    {
      "kbId": 1,
      "kbName": "分数乘除法知识库",
      "isPrimary": 1,
      "documentCount": 5,
      "boundAt": "2026-06-25T..."
    }
  ]
}
```

### GET /api/projects/:id/prompts

```json
{
  "list": [
    {
      "promptId": 1,
      "promptName": "Seven 老师教学",
      "version": "v1.0",
      "status": 1,
      "boundAt": "2026-06-25T..."
    }
  ]
}
```

### GET /api/projects/:id/models

```json
{
  "list": [
    {
      "modelId": 1,
      "modelName": "DeepSeek-V3",
      "provider": "deepseek",
      "modelCode": "deepseek-chat",
      "isActive": 1,
      "boundAt": "2026-06-25T..."
    }
  ]
}
```

### GET /api/projects/:id/classes

```json
{
  "list": [
    {
      "classId": 1,
      "className": "五年级1班",
      "gradeName": "五年级",
      "studentCount": 35,
      "status": 1,
      "assignedAt": "2026-06-25T..."
    }
  ]
}
```

### GET /api/projects/:id/students

```json
{
  "list": [
    {
      "studentId": 10,
      "studentName": "小明",
      "username": "xiaoming",
      "assignedAt": "2026-06-25T..."
    }
  ]
}
```

---

## 第五条：开发顺序建议

```
Phase A: 项目 CRUD（基础能力）
  后端：
    1. 新建 projects 后端模块（controller/service/module/dto）
    2. 实现 GET /api/projects（列表+筛选+分页）
    3. 实现 GET /api/projects/:id（详情）
    4. 实现 POST /api/projects（新建）
    5. 实现 PATCH /api/projects/:id（编辑）
    6. 实现 PATCH /api/projects/:id/status（状态变更）
    7. 注册到 app.module.ts
  前端：
    1. 重写 Projects.vue（列表页 + 基础信息 Tab）
    2. 实现新建/编辑项目弹窗
    3. 实现状态变更操作
  预计：1 天

Phase B: 绑定课程（核心链路）
  后端：
    1. 实现 POST /api/projects/:id/courses（批量绑定）
    2. 实现 DELETE /api/projects/:id/courses/:courseId（解绑）
    3. 实现 GET /api/projects/:id/courses（已绑定列表）
  前端：
    1. 详情页新增「绑定课程」Tab
    2. 课程选择弹窗（复用 courses-admin API）
  预计：0.5 天

Phase C: 绑定知识库 / 指令 / AI 模型
  后端：
    1. 实现 KnowledgeBase 绑定/解绑/列表（3 个接口）
    2. 实现 Prompt 绑定/解绑/列表（3 个接口）
    3. 实现 Model 绑定/解绑/列表（3 个接口）
  前端：
    1. 详情页新增 3 个 Tab
    2. 各选择弹窗复用已有 API
  预计：1 天

Phase D: 分配班级 + 分配学生（打通学生端链路）
  后端：
    1. 实现 Class 分配/撤销/列表（3 个接口）
    2. 实现 Student 分配/移除/列表（3 个接口）
  前端：
    1. 详情页新增 2 个 Tab
    2. 班级选择弹窗（复用 classes API）
    3. 学生搜索弹窗（复用 users API）
  预计：0.5 天

Phase E: 验收与回归
  预计：0.5 天

总计：约 3.5 天
```

---

## 第六条：第一阶段最小优先范围

如果希望快速看到效果（先打通学生端链路），可以做最小集：

```
Phase A（必须）：项目 CRUD + 绑定课程 + 分配班级
  → 学生端 getUserCourseIds() 返回真实课程
  → 「我的课程」不再为空

Phase B（后续）：绑定知识库/指令/模型
  → 完善项目三要素配置
  
Phase C（后续）：分配学生（直接授权）
  → 补充班级分配之外的直接授权方式
```

---

## 第七条：已验收保护清单

```
禁止修改：
✅ schema.prisma                  ✅ CourseLibrary.vue
✅ courses-admin 后端模块         ✅ 知识库/题库/AI模型/指令库所有功能
✅ 学科/教材/年级管理             ✅ 学生端所有页面（11 个）
✅ 班级管理（Classes.vue）        ✅ 已有路由和菜单
✅ 学生端 31 个 API               ✅ 学生端 getUserCourseIds() 链路
```

---

## 第八条：项目文件预计

### 新增文件

| 文件 | 说明 |
|------|------|
| `backend/src/projects/projects.module.ts` | 项目模块 |
| `backend/src/projects/projects.controller.ts` | 项目 API 控制器（11+ 接口） |
| `backend/src/projects/projects.service.ts` | 项目业务逻辑 |
| `backend/src/projects/dto/project.dto.ts` | Project/绑定 DTO |

### 修改文件

| 文件 | 操作 |
|------|------|
| `backend/src/app.module.ts` | 注册 ProjectsModule |
| `frontend/src/views/teacher/Projects.vue` | 从占位页重写为完整项目管理 |

### 不动文件

```
frontend/src/views/teacher/Classes.vue        ❌ 不动（上一阶段已完成）
frontend/src/views/admin/CourseLibrary.vue    ❌ 不动
frontend/src/views/admin/KnowledgeBase.vue     ❌ 不动
frontend/src/views/teacher/Prompts.vue         ❌ 不动
frontend/src/views/admin/AiModelManage.vue    ❌ 不动
所有学生端页面                                  ❌ 不动
```
