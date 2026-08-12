# Phase 27-2：课程内容体系诊断报告

> 日期：2026-06-25
> 状态：仅诊断，不开发

---

## 一、当前真实结构

### 数据库层面

| 表 | 数据量 | 状态 | 说明 |
|-----|--------|------|------|
| `courses` | 3 条 | ✅ 真实 | 数学/语文/英语，已关联项目和章节 |
| `chapters` | 18 条 | ✅ 真实 | 6 单元 + 12 课时，两级树(unit→lesson) |
| `question_banks` | **0 条** | ❌ 空 | 表已存在，无数据 |
| `questions` | **0 条** | ❌ 空 | 表已存在，无数据 |
| `question_options` | **0 条** | ❌ 空 | 表已存在，无数据 |
| `lessons` | — | ❌ 不存在 | 无独立 lesson 表，课时存在 chapter 表中(type='lesson') |

### 章节层级关系

```
Course
  └─ Chapter (type='unit')    ← 单元（第1章 分数乘法）
       └─ Chapter (type='lesson')  ← 课时（分数乘整数）
```

**chapters 表通过 `parentId` 自引用实现树形结构：**
- `parentId = null` → 根节点（单元）
- `parentId = 单元ID` → 子节点（课时）

### Question → Chapter 关联

`questions` 表已有 `chapterId` 字段，可直接关联到课时。**无需新增关联表。**

---

## 二、缺失部分

### 缺失 1：教师端课程/章节管理（全缺）

| 页面 | 路由 | 状态 |
|------|------|------|
| 题库管理 | `/teacher/questions` | ❌ 占位页 |
| 课程管理 | `/teacher/courses` | ❌ **不存在** |
| 章节管理 | `/teacher/chapters` | ❌ **不存在** |
| 项目管理 | `/teacher/projects` | ✅ 存在（已有） |

没有教师端管理页面，就无法录入：
- 课程内容（知识点/讲解）
- 题库题目
- 章节与题库关联

### 缺失 2：课时学习内容（全缺）

| 内容 | 当前来源 | 状态 |
|------|---------|------|
| 课时知识点讲解 | `mockLessonContent` | ❌ mock |
| 例题 | `mockLessonContent` | ❌ mock |
| 练习题 | `mockQuestions` | ❌ mock |
| 答案解析 | `mockQuestions` | ❌ mock |

**`chapters` 表没有 `content` 字段**，无法存储课时内容。需要有独立的课时内容表或 content 字段。

### 缺失 3：题库（全缺）

| 数据 | 状态 |
|------|------|
| `question_banks` 表数据 | ❌ 0 条 |
| `questions` 表数据 | ❌ 0 条 |
| `question_options` 表数据 | ❌ 0 条 |

数据库表已完整定义，但没有管理端入口来创建数据。

### 缺失 4：章节与题库关联

`questions` 表有 `chapterId` 字段，但当前无数据。

---

## 三、推荐最终架构

```
教师端                             学生端
────────                           ────────
题库管理                            我的课程
  └─ QuestionBank                     └─ GET /api/student/courses
       └─ Question                        └─ Course
            └─ QuestionOption                   └─ Chapter (unit)
                                                   └─ Chapter (lesson)
课程管理                                                   └─ GET /api/student/lessons/:id
  └─ Course                                                        └─ content(知识点讲解)
       └─ Chapter (unit)                                            └─ questions(练习题)
            └─ Chapter (lesson)                                          └─ options(选项)
                 └─ content(JSON)                                        └─ analysis(解析)
                 └─ questions[]                                    └─ POST study-record
                      └─ chapterId 关联
```

### 数据流

```
教师创建题库 → question_banks + questions
         ↓
课程管理 → course → chapters(unit → lesson)
         ↓      ↕ (question.chapterId)
引用题库题目到课时
         ↓
项目关联课程 → project_courses
         ↓
分配班级/学生 → project_students / class_students
         ↓
学生端 → GET /api/student/courses → 课程列表
         ↓
       → GET /api/student/courses/:id → 课程详情+章节
         ↓
       → GET /api/student/lessons/:id → 课时内容+题目
         ↓
       → POST /api/student/study-records → 学习记录
         ↓
       → Dashboard 联动（recentCourses / weeklyMinutes）
```

---

## 四、数据库表完整关系

```
Course (1) ─────────── Chapter (N: unit) ──── Chapter (N: lesson)
  │                       │                       │
  │                       │                       ├── content? (缺失，需新增字段或新表)
  │                       │                       │
  │                       └── Question (N) ───────┘ (通过 chapterId 关联)
  │                               │
  │                               └── QuestionOption (N)
  │
  └── ProjectCourse ──── Project ──── ProjectStudent ──── User (student)
```

### 新增/修改建议

| 操作 | 说明 |
|------|------|
| `chapters` 表加 `content` 字段 (JSON?) | 存储课时讲解内容、例题 |
| 新建教师端课程管理页 | CRUD course + chapter |
| 新建或完善教师端题库管理页 | CRUD question_bank + question + option |
| 新建学生端课时内容 API | `GET /api/student/lessons/:id` 返回 content + questions |
| `LessonView.vue` 改造 | 移除 mock，调用真实 API |
| `CourseDetail.vue` 整合 | 显示已完成/未完成课时状态（已有） |

---

## 五、下一阶段开发顺序

```
Phase 27-2A: 课时内容存储
  └─ chapters 表增加 content 字段（存储讲解/例题）
  └─ 时间：0.5天

Phase 27-2B: 学生端课时内容 API
  └─ GET /api/student/lessons/:id
  └─ 返回课时 content + 关联的 questions
  └─ 时间：0.5天

Phase 27-2C: 教师端题库管理
  └─ 实现 /teacher/questions 页面
  └─ question_bank CRUD + question CRUD + option CRUD
  └─ 时间：2-3天

Phase 27-2D: 教师端课程/章节管理
  └─ 实现 /teacher/courses 页面
  └─ course → chapter(unit → lesson) 管理
  └─ 关联题库到课时
  └─ 时间：2-3天

Phase 27-2E: 学生端 LessonView 真实化
  └─ 移除 mockQuestions + mockLessonContent
  └─ 调用 GET /api/student/lessons/:id
  └─ 时间：1天
```

---

## 六、影响范围

| 功能 | 影响 |
|------|------|
| 课程列表/详情 | ❌ 不修改（已接入真实数据） |
| LessonView | ✅ 需改造（移除 mock） |
| Dashboard | ❌ 不修改 |
| 老师对话/OCR/上传 | ❌ 不修改 |
| 教师端题库管理 | ✅ 需开发 |
| 教师端课程管理 | ✅ 需开发 |
| Streaming/RAG | ❌ 不修改 |
