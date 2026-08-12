# 学生端【我的课程】— 真实功能诊断报告

> 日期：2026-06-25
> 状态：仅诊断，不修改代码

---

## 一、当前真实完成情况

### 逐模块验收表

| 模块 | 是否真实数据 | 是否可点击 | 是否写入数据库 | 是否联动 Dashboard | 问题 |
|------|------------|----------|--------------|------------------|------|
| **课程列表** (Courses.vue) | ❌ 全部 mock | ✅ 可点击跳转 | ❌ | ❌ | 数据源是 `mockCourses`，非数据库 |
| **进行中/全部切换** | ❌ mock 筛选 | ✅ | — | — | 基于 mock 数据做前端筛选 |
| **学科筛选** | ❌ mock 筛选 | ✅ | — | — | 基于 `subjectList` 静态数据 |
| **课程详情** (CourseDetail.vue) | ❌ 全部 mock | ✅ 可展开章节 | ❌ | ❌ | 通过 `getCourseById()` 从 store 获取 mock 数据 |
| **章节展开** | ❌ mock | ✅ | — | — | 纯前端展示，无真实数据 |
| **课时学习** (LessonView.vue) | ❌ 全部 mock | ✅ | ❌ | ❌ | 内容来自 `mockLessonContent`，练习来自 `mockQuestions` |
| **提交练习答案** | ❌ 前端 store | — | ❌ | ❌ | 写入前端 `practiceRecords` 和 `wrongQuestions`，非数据库 |
| **完成课时标记** | ❌ 前端 store | — | ❌ | ❌ | `completeLesson()` 写入前端 `studyRecords`，非数据库 |
| **快捷入口×6** | — | ✅ 路由正确 | — | — | 全部可跳转 |

### 数据来源追踪

| 页面 | 数据源 | 依赖 |
|------|--------|------|
| Courses.vue | `import { mockCourses, subjects } from '@/mock/data'` | mock |
| CourseDetail.vue | `store.getCourseById()` → `courseProgress` → 来自 mockCourses | mock |
| LessonView.vue | `store.mockLessonContent[lessonId]` + `mockQuestions` | mock |

---

## 二、伪完成模块（只有UI，无真实逻辑）

| 模块 | 伪完成表现 |
|------|-----------|
| **课程列表** | 全部来自 mockCourses，零个来自后端 courses 表 |
| **学科筛选** | 使用静态 `subjectList`，不是从后端 subjects 表获取 |
| **课程详情/章节** | 章节结构来自 mock 数据，后端 chapters 表为空 |
| **课时学习内容** | 使用 `mockLessonContent` 对象，不是数据库内容 |
| **练习题目** | 使用 `mockQuestions`，后端 questions 表虽存在但为空 |
| **学习记录写入** | 只写入前端 store 的 `studyRecords`，不写入后端 `study_records` 表 |
| **错题记录** | 只写入前端 `wrongQuestions` 和 `practiceRecords`，不写入数据库 |

---

## 三、缺失接口

当前后端没有任何课程相关接口。需要新增：

| 接口 | 用途 | 优先级 |
|------|------|--------|
| `GET /api/student/courses` | 课程列表（含进度） | P0 |
| `GET /api/student/courses/:id` | 课程详情（含章节） | P0 |
| `GET /api/student/courses/:id/chapters` | 章节列表 | P1 |
| `POST /api/student/study-records` | 写入学习记录 | P1 |
| `GET /api/student/study-records` | 获取学习记录（用于计算进度） | P1 |
| `PATCH /api/student/study-records/:id/complete` | 标记课时完成 | P2 |

也可以做一个统一接口：
```
GET /api/student/courses  ← 直接返回课程列表 + 当前用户进度
```

---

## 四、最小真实闭环方案

```
Courses.vue                     ← 真实课程列表
  └─ GET /api/student/courses   ← 后端从 courses + chapters + study_records 聚合
       ↓
CourseDetail.vue                ← 真实课程详情
  └─ GET /api/student/courses/:id  ← 后端从 course + chapters 聚合
       ↓
LessonView.vue                  ← 真实课时学习
  └─ 内容：GET /api/student/courses/:courseId/chapters/:chapterId/lessons/:lessonId
  └─ 练习：当前 mock（需后续接入 question_bank）
  └─ 完成：POST /api/student/study-records → 写入 study_records 表
       ↓
Dashboard 联动                  ← 自动更新
  └─ recentCourses ← 来自 GET /api/student/courses (有学习记录的)
  └─ weeklyMinutes ← 来自 study_records 表
```

---

## 五、开发优先级

### P0 — 必须先做

| 任务 | 原因 | 涉及 |
|------|------|------|
| `GET /api/student/courses` 聚合列表 | 课程页没有任何真实数据 | Controller + Service |
| Courses.vue 改为调用 API | 移除 mock 依赖 | `Courses.vue` + `api/student.ts` |

### P1 — 重要可后置

| 任务 | 原因 |
|------|------|
| `GET /api/student/courses/:id` 课程详情 | 需要展示章节结构 |
| 章节展开数据接入 | CourseDetail.vue 需从 API 获取章节 |
| `POST /api/student/study-records` 学习记录写入 | 课时完成后写入数据库 |
| LessonView 内容来源真实化 | 课时内容需要从后端获取 |

### P2 — 体验优化

| 任务 | 原因 |
|------|------|
| 课程进度百分比计算 | 基于 study_records 做真实计算 |
| 上次学习时间 | 从 study_records 获取真实时间 |
| Dashboard 联动 | recentCourses / weeklyMinutes 自动生效 |

---

## 六、影响范围

| 功能 | 是否影响 |
|------|---------|
| Dashboard | ✅ 课程真实化后 Dashboard 的 recentCourses 自动有数据 |
| 老师对话 | ❌ 不影响 |
| OCR | ❌ 不影响 |
| 附件上传 | ❌ 不影响 |
| Streaming | ❌ 不影响 |
| RAG | ❌ 不影响 |
| 练习中心 | ❌ 不影响（当前也是 mock，但本阶段不改） |
| 错题本 | ❌ 不影响 |
| 成长报告 | ❌ 不影响 |
| mock/data.ts | ⚠️ LessonView 和 Practice 仍引用，需确认是否保留 |

---

## 七、回滚方案

```bash
# 前端回滚
git checkout -- frontend/src/views/student/Courses.vue
git checkout -- frontend/src/api/student.ts

# 后端回滚（如果新增了 courses 接口）
git checkout -- backend/src/student/student.controller.ts
git checkout -- backend/src/student/student.service.ts
```

**不影响其他功能：** 课程页独立，不影响老师对话/OCR/附件上传/Dashboard。

---

## 八、总结

| 维度 | 结论 |
|------|------|
| 真实数据比例 | **0%** — 全部来自 `@/mock/data` |
| 可保留的UI | 页面骨架、卡片布局、筛选交互、章节展开逻辑 |
| 数据库现有条件 | courses=0, chapters=0, study_records=0 |
| 需新建的后端接口 | 至少 2 个（列表 + 详情） |
| 需新建的数据库记录 | courses + chapters + study_records 表数据 |
| 不触碰的范围 | 老师对话 / OCR / 附件上传 / Streaming / RAG |
