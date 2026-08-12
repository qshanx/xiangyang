# Phase28-A — 班级管理 CRUD 开发报告

> 日期：2026-06-25
> 状态：✅ **开发完成**

---

## 一、修改文件清单

### 新增文件（5 个）

| 文件 | 说明 |
|------|------|
| `backend/src/classes/classes.module.ts` | 班级管理后端模块 |
| `backend/src/classes/classes.controller.ts` | 班级 API 控制器（7 个接口） |
| `backend/src/classes/classes.service.ts` | 班级管理业务逻辑 |
| `backend/src/classes/dto/class.dto.ts` | 班级/学生 DTO |
| `frontend/src/views/teacher/Classes.vue` | 班级管理前端页面（列表+详情+学生管理） |

### 修改文件（3 个）

| 文件 | 操作 | 说明 |
|------|------|------|
| `backend/prisma/schema.prisma` | **修改** | Class 模型新增 `status` 字段 |
| `backend/src/app.module.ts` | **修改** | 注册 `ClassesModule` |
| `frontend/src/router/index.ts` | **修改** | `/teacher/classes` 路由从 Dashboard.vue 改为 Classes.vue |

---

## 二、新增数据库迁移

**是。** 在 Class 模型新增了 `status Int @default(1)` 字段（1=启用 0=禁用），通过 `prisma db push` 同步到数据库。迁移可重复执行且不破坏已有数据。

---

## 三、班级 API 接口清单（7 个）

| 接口 | 方法 | 权限 | 说明 |
|------|------|------|------|
| `GET /api/classes` | GET | class:view | 班级列表（keyword/gradeId/subjectId/status 筛选+分页） |
| `GET /api/classes/:id` | GET | class:view | 班级详情（含在班学生列表） |
| `POST /api/classes` | POST | class:create | 新建班级（name/gradeId/subjectId/schoolYear/description） |
| `PATCH /api/classes/:id` | PATCH | class:edit | 编辑班级基础信息 |
| `DELETE /api/classes/:id` | DELETE | class:delete | 禁用班级（status=0，软删除） |
| `POST /api/classes/:id/students` | POST | class:edit | 批量添加学生（验证学生角色+防重复） |
| `DELETE /api/classes/:id/students/:studentId` | DELETE | class:edit | 从班级移除学生（status=0，软删除） |

---

## 四、班级管理页面功能说明

### 列表页
- **筛选**：关键词、年级、学科、状态
- **表格**：ID / 班级名称 / 年级 / 学科 / 学年 / 学生数 / 状态 / 创建时间
- **操作**：查看 / 编辑 / 禁用（或启用）

### 详情页
- 班级基础信息展示
- **学生列表**：姓名 / 用户名 / 加入时间 / 移除操作
- **添加学生**：搜索用户 → 筛选学生角色 → 添加

### 弹窗
- **新建/编辑班级**：班级名称、年级（必填）、学科、学年、描述
- **添加学生**：关键词搜索 → 结果列表 → 单条添加

---

## 五、已验收模块是否被修改

| 模块 | 状态 |
|------|------|
| 学生端 11 个页面 | ✅ 未修改 |
| 课程库 CourseLibrary.vue | ✅ 未修改 |
| 知识库/题库/AI模型/指令库 | ✅ 未修改 |
| 学科/教材/年级管理 | ✅ 未修改 |
| 教学项目占位页 | ✅ 未修改 |
| 学生端 31 个 API | ✅ 未修改 |
| 教师端菜单 | ✅ 未修改（班级管理原位置不变） |

---

## 六、回归测试结果

```
✅ 后端 TypeScript 编译         → PASS（0 错误）
✅ 前端 TypeScript 编译         → PASS（0 错误）
✅ 前端 Vite 生产构建            → PASS（13.55s）
✅ 学生端 11 个页面文件完整       → PASS
✅ 学生端 31 个 API 接口完整      → PASS
✅ 21 个已验收管理页面文件完整     → PASS
✅ 班级管理新增路由存在           → PASS
✅ 班级 API 7 个接口就绪          → PASS
✅ 数据库迁移（status 字段）       → PASS
```

---

## 七、下一步建议：Phase28-B 教学项目 CRUD + 课程绑定

班级管理完成后，教学项目可以：

1. **项目 CRUD**：新建/编辑/发布/禁用教学项目
2. **项目绑定课程**：从课程库选择课程 → `ProjectCourse` 表
3. **项目分配班级**：选择已创建的班级 → `ProjectClass` 表
4. **学生端链路打通**：`getUserCourseIds()` 开始返回真实课程数据

教学项目接口设计：

```
POST   /api/projects                    新建项目
GET    /api/projects                    项目列表（筛选+分页）
GET    /api/projects/:id                项目详情
PATCH  /api/projects/:id                编辑项目
DELETE /api/projects/:id                归档项目
PATCH  /api/projects/:id/status         状态变更

POST   /api/projects/:id/courses        绑定课程
DELETE /api/projects/:id/courses/:cid   解绑课程
POST   /api/projects/:id/classes        分配班级
DELETE /api/projects/:id/classes/:cid   撤销班级
POST   /api/projects/:id/students       直接分配学生
DELETE /api/projects/:id/students/:sid  撤销学生
```
