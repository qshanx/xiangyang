# Phase A — 教学方案后端 + 班级绑定方案 API 开发报告

> 日期：2026-06-25
> 状态：✅ **开发完成**

---

## 一、修改文件清单

### 新增文件（4 个）

| 文件 | 说明 |
|------|------|
| `backend/src/projects/projects.module.ts` | 教学方案后端模块 |
| `backend/src/projects/projects.controller.ts` | 教学方案 API 控制器（9 个接口） |
| `backend/src/projects/projects.service.ts` | 教学方案业务逻辑（CRUD + 课程绑定） |
| `backend/src/projects/dto/project.dto.ts` | 教学方案/课程绑定 DTO |

### 修改文件（3 个）

| 文件 | 操作 | 说明 |
|------|------|------|
| `backend/src/app.module.ts` | **修改** | 注册 `ProjectsModule` |
| `backend/src/classes/classes.service.ts` | **修改** | 新增 3 个班级-方案绑定方法 |
| `backend/src/classes/classes.controller.ts` | **修改** | 新增 3 个班级-方案绑定路由 |
| `backend/src/classes/dto/class.dto.ts` | **修改** | 新增 `BindProjectDto` |

---

## 二、新增接口清单（12 个）

### 教学方案 CRUD（6 个）

| 接口 | 方法 | 权限 | 说明 |
|------|------|------|------|
| `GET /api/projects` | GET | project:view | 教学方案列表（含筛选+分页+关联计数） |
| `GET /api/projects/:id` | GET | project:view | 教学方案详情 |
| `POST /api/projects` | POST | project:create | 新建教学方案（默认草稿） |
| `PATCH /api/projects/:id` | PATCH | project:edit | 编辑教学方案基础信息 |
| `PATCH /api/projects/:id/status` | PATCH | project:edit | 状态变更（0=草稿 1=发布 2=下架 3=归档） |
| `DELETE /api/projects/:id` | DELETE | project:delete | 归档教学方案（status=3） |

### 教学方案绑定课程（3 个）

| 接口 | 方法 | 权限 | 说明 |
|------|------|------|------|
| `GET /api/projects/:id/courses` | GET | project:view | 已绑定的课程列表 |
| `POST /api/projects/:id/courses` | POST | project:edit | 批量绑定课程（仅已发布的课程） |
| `DELETE /api/projects/:id/courses/:courseId` | DELETE | project:edit | 解绑课程 |

### 班级绑定教学方案（3 个）

| 接口 | 方法 | 权限 | 说明 |
|------|------|------|------|
| `GET /api/classes/:id/projects` | GET | class:view | 班级已绑定的教学方案列表 |
| `POST /api/classes/:id/projects` | POST | class:edit | 绑定教学方案到班级（仅已发布的方案） |
| `DELETE /api/classes/:id/projects/:projectId` | DELETE | class:edit | 解绑教学方案（status=0 软删除） |

---

## 三、是否修改 schema.prisma

**否。** 直接复用现有 Project、ProjectCourse、ProjectClass 表。

所有需要的字段都已存在：
- `Project`：name, description, gradeId, subjectId, textbookId, coverUrl, status(0-3), createdById
- `ProjectCourse`：projectId, courseId, sortOrder（UNIQUE 约束防重复绑定）
- `ProjectClass`：projectId, classId, status(1=生效 0=撤销), createdAt（UNIQUE 约束防重复分配）

---

## 四、是否新增数据库迁移

**否。** 未修改任何数据库结构，无需迁移。

---

## 五、教学方案与班级绑定的数据链路说明

```
教师操作                          数据库表                        学生端效果
─────────                       ────────                        ────────
创建教学方案                     → Project (status=0 草稿)          不影响
  ↓                                ↓
发布教学方案                     → Project (status=1 已发布)        不影响
  ↓                                ↓
绑定课程                         → ProjectCourse                   不影响
  ↓                                ↓
进入 班级管理 → 选择班级          → Class 读操作                    不影响
  ↓                                ↓
在班级详情「教学方案」Tab 中      → ProjectClass (status=1)         学生端可见
  ↓                                ↓
学生登录                                                           →
  ↓                                                                ↓
getUserCourseIds()
  → ClassStudent → classId
    → ProjectClass(status=1) → projectId
      → ProjectCourse → courseId
        → Course 列表 ← 「我的课程」展示 ✅
```

**关键链路验证：** `student.service.ts` 第 1711-1744 行的 `getUserCourseIds()` 已完整实现以上链路，且本次未修改。只要 ProjectClass 有数据且 status=1，学生端自动可看到课程。

---

## 六、回归测试结果

```
✅ 后端 TypeScript 编译         → PASS（0 错误）
✅ 前端 TypeScript 编译         → PASS（0 错误）
✅ 前端 Vite 生产构建            → PASS（14.54s）
✅ 教学方案 API 9 个接口就绪     → PASS
✅ 班级-方案绑定 3 个接口就绪    → PASS
✅ 学生端 31 个 API 未修改       → PASS
✅ schema.prisma 未修改          → PASS
✅ 课程库/班级管理未修改          → PASS
✅ 权限 seed 中 project:*/class:* 已就绪 → PASS
```

---

## 七、下一步建议：Phase B 前端开发

Phase B 可以开始前端开发：

1. **教学方案管理页面**（重写 `Projects.vue`）
   - 方案列表（筛选/分页/状态标签）
   - 新建/编辑方案弹窗
   - 方案详情多 Tab
   - 绑定课程弹窗

2. **班级详情多 Tab**（新增 `ClassDetail.vue`）
   - Tab 1: 基本信息
   - Tab 2: 教学方案（查看/切换/解绑方案）
   - Tab 3: 学生管理
   - Tab 4: 学习数据
   - Tab 5: AI 分析（预留）

3. **路由调整**
   - 新增 `/teacher/classes/:id` → ClassDetail.vue

现在后端已具备完整能力，可以开始前端开发。
