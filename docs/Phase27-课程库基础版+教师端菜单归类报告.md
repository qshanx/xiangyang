# Phase27 — 课程库基础版 + 教师端菜单归类报告

> 日期：2026-06-25
> 状态：✅ **开发完成**

---

## 一、修改文件清单

### 新增文件（5 个）

| 文件 | 说明 |
|------|------|
| `backend/src/courses-admin/courses-admin.module.ts` | 课程管理后端模块 |
| `backend/src/courses-admin/courses-admin.controller.ts` | 课程库 API 控制器（11 个接口） |
| `backend/src/courses-admin/courses-admin.service.ts` | 课程库业务逻辑 |
| `backend/src/courses-admin/dto/course.dto.ts` | 课程/章节/课时 DTO |
| `frontend/src/views/admin/CourseLibrary.vue` | 课程库前端页面（列表+详情+CRUD） |

### 修改文件（3 个）

| 文件 | 操作 | 说明 |
|------|------|------|
| `frontend/src/layout/TeacherLayout.vue` | **修改** | 菜单重新归类为 8 组 |
| `frontend/src/router/index.ts` | **修改** | 新增课程库路由 + 路由按新分组排列 |
| `backend/src/app.module.ts` | **修改** | 注册 `CoursesAdminModule` |

---

## 二、新增数据库迁移

**无。** 课程库直接复用现有 `Course` 表和 `Chapter` 表（Prisma schema 已有完整定义），无需任何数据库迁移。

---

## 三、课程库接口清单（11 个）

| 接口 | 方法 | 权限 | 说明 |
|------|------|------|------|
| `GET /api/courses-admin` | GET | course:view | 课程列表（支持 keyword/gradeId/subjectId/textbookId/status 筛选） |
| `GET /api/courses-admin/:id` | GET | course:view | 课程详情（含章节树+课时树） |
| `POST /api/courses-admin` | POST | course:create | 新建课程 |
| `PATCH /api/courses-admin/:id` | PATCH | course:edit | 编辑课程基础信息 |
| `PATCH /api/courses-admin/:id/status` | PATCH | course:edit | 更新课程状态（发布/禁用/恢复草稿） |
| `DELETE /api/courses-admin/:id` | DELETE | course:delete | 归档课程 |
| `POST /api/courses-admin/chapters` | POST | course:edit | 新增章节(unit)或课时(lesson) |
| `PATCH /api/courses-admin/chapters/:id` | PATCH | course:edit | 编辑章节或课时 |
| `DELETE /api/courses-admin/chapters/:id` | DELETE | course:edit | 删除章节或课时（含防误删保护） |
| `GET /api/courses-admin/lookups/grades` | GET | course:view | 年级选项列表 |
| `GET /api/courses-admin/lookups/subjects` | GET | course:view | 学科选项列表 |
| `GET /api/courses-admin/lookups/textbooks` | GET | course:view | 教材版本选项列表 |

---

## 四、菜单归类调整说明

### 旧结构（6 组）

```
🏠 教师工作台
🔐 用户与权限
  ├─ 用户管理
  └─ 角色权限
📚 基础数据
  ├─ 年级管理
  ├─ 学科管理
  └─ 教材版本
📋 教学管理
  ├─ 学生管理
  ├─ 班级管理
  ├─ 项目管理
  └─ 题库管理
📖 知识库中心
  ├─ 知识库管理
  └─ 指令管理
🤖 AI 配置
  └─ AI模型管理
📈 数据
  ├─ Token统计
  ├─ 登录日志
  └─ 审计日志
📊 数据分析
👤 个人中心
```

### 新结构（8 组）

```
🏠 教师工作台                           ← 未变化
🔐 系统管理
  ├─ 用户管理
  └─ 角色权限
📚 基础资料                             ← 改名
  ├─ 年级管理
  ├─ 学科管理
  └─ 教材版本
📖 教学资源                             ← 新增分组
  ├─ 课程库【新增】
  ├─ 知识库管理
  └─ 题库管理
📋 教学管理                             ← 重构
  ├─ 学生管理
  ├─ 班级管理
  └─ 教学项目（原「项目管理」改名）
🤖 AI 中心                              ← 新增分组
  ├─ AI 配置（原「数据分析」改名移入）
  ├─ AI 模型管理
  └─ 指令库管理（原「指令管理」改名）
📊 数据中心                             ← 新增分组
  ├─ Token 统计
  ├─ 登录日志
  └─ 审计日志
👤 个人中心                             ← 未变化
```

### 变化说明

| 操作 | 具体调整 |
|------|---------|
| **新增** | 课程库入口（`📚` 教学资源组） |
| **改名** | 「基础数据」→「基础资料」、「指令管理」→「指令库管理」、「项目管理」→「教学项目」 |
| **迁移** | 「数据分析」→ AI 中心组（作为 AI 配置入口）、「题库管理」→ 教学资源组 |
| **新增分组** | 「教学资源」「AI 中心」「数据中心」为新增归类组 |
| **保留** | 所有已有路由和页面均不变，仅调整菜单显示位置和名称 |

---

## 五、已验收模块是否被修改

| 模块 | 状态 | 说明 |
|------|------|------|
| Dashboard | ✅ 未修改 | 文件完整 |
| LessonView | ✅ 未修改 | 文件完整 |
| LessonPractice | ✅ 未修改 | 文件完整 |
| StudyRecords | ✅ 未修改 | 文件完整 |
| PracticeHistory | ✅ 未修改 | 文件完整 |
| StudyAnalysis | ✅ 未修改 | 文件完整 |
| StudyCalendar | ✅ 未修改 | 文件完整 |
| WrongBook | ✅ 未修改 | 文件完整 |
| AiTeacher | ✅ 未修改 | 文件完整 |
| Courses.vue | ✅ 未修改 | 文件完整 |
| CourseDetail.vue | ✅ 未修改 | 文件完整 |
| 年级/学科/教材管理 | ✅ 未修改 | 页面功能不变 |
| 知识库/指令/AI模型 | ✅ 未修改 | 页面功能不变 |
| 学生端 API（31个） | ✅ 未修改 | 接口完整 |

---

## 六、回归测试结果

```
✅ 后端 TypeScript 编译      → PASS（0 错误）
✅ 前端 TypeScript 编译      → PASS（0 错误）
✅ 前端 Vite 生产构建         → PASS（14.01s）
✅ 学生端 12 个页面文件完整    → PASS
✅ 学生端 31 个 API 接口完整   → PASS
✅ 教师端路由 17 + 1 条完整   → PASS（所有原有路由保留）
✅ 年级管理路由保留            → PASS
✅ 学科管理路由保留            → PASS
✅ 教材版本路由保留            → PASS
✅ 知识库管理路由保留          → PASS
✅ 指令库管理路由保留          → PASS
✅ AI 模型管理路由保留         → PASS
✅ 学生管理路由保留            → PASS
✅ 班级管理路由保留            → PASS
✅ 教学项目路由保留            → PASS
✅ 题库管理路由保留            → PASS
✅ 用户/角色管理路由保留        → PASS
✅ 数据分析路由保留            → PASS
✅ Token 统计路由保留          → PASS
✅ 登录/审计日志路由保留        → PASS
✅ 个人中心路由保留            → PASS
✅ 课程库新增路由存在          → PASS
✅ 课程库后端 API（11 个）     → PASS
✅ 教师端菜单 8 组             → PASS
```

---

## 七、下一阶段建议：教学项目 2.0 绑定课程

课程库已完成，教学项目下一步可：

1. **项目选择课程**：Project → ProjectCourse 关联
2. **项目分配班级/学生**：ProjectClass / ProjectStudent
3. **学生端「我的课程」**：从 ProjectCourse 链路展示已分配课程

建议路线：
```
Phase 28: 教学项目 2.0
  ├── 项目绑定课程（从课程库选择）
  ├── 项目绑定知识库（已有）
  ├── 项目绑定AI模型（已有）
  ├── 项目分配班级/学生
  └── 项目发布工作流

Phase 29: 学生端「我的课程」V1 改造
  ├── nextLessonId 字段
  ├── 继续学习按钮
  ├── 未开始/进行中/已完成筛选
  └── 顶部统计
```
