# 我的课程模块 — 业务设计与现状诊断报告

> 日期：2026-06-25
> 状态：仅诊断与设计，不改代码

---

## 一、当前现状诊断

### 1.1 逐问题诊断

#### Q1: `/student/courses` 当前是否真实数据？

**✅ 真实数据，无 mock。**

- `Courses.vue` 第 89 行调用 `getStudentCourses()` → `request.get('/student/courses')`
- `res.data` 直接赋值，不走 mock
- 但是：`mock/data.ts` 中的 `mockCourses` 仍然存在，**未被本页面引用**（被 `student.ts` store 引用，用于 Dashboard 的历史种子数据）

#### Q2: 当前课程来源是全量课程，还是学生被分配课程？

**✅ 按用户分配课程，无全量返回风险。**

`getCourses()` 第 986 行调用 `getUserCourseIds(userId)`，权限链路如下：

```
User (studentId)
  ├── ProjectStudent (direct) ──→ Project
  └── ClassStudent ──→ Class ──→ ProjectClass ──→ Project
                                          ↓
                              ProjectCourse ──→ Course
```

**链路完整。** 学生只能看到被分配的课程。

#### Q3: 当前是否按 userId 过滤？

**✅ 是。**

`getCourses(userId)` 和 `getCourseDetail(courseId, userId)` 都接收 `req.user.id`。

#### Q4: 当前是否支持课程进度？

**✅ 支持，已正确计算。**

```sql
progress = completedLessons / totalLessons * 100
```

`completedLessons` 来自 `study_records WHERE activityType='lesson_complete'` 计数。
`totalLessons` 来自 `chapters WHERE type='lesson'` 计数。

#### Q5: 当前是否支持继续学习？

**❌ 不支持。**

- `Courses.vue` 的「继续学习」按钮（第 25 行）只跳转到 `/student/courses/:id`（课程详情），**未定位到具体下一课时**
- `CourseDetail.vue` 没有「继续学习」按钮，需要用户手动找到未完成的课时
- 后端 `getCourses()` **未返回** `nextLessonId` / `nextLessonTitle`
- 后端 `getCourseDetail()` **未返回** `nextLessonId`

#### Q6: 当前是否支持未开始/进行中/已完成分类？

**❌ 不完全支持。**

- 前端有「进行中」和「全部课程」两个 tab（第 3-6 行）
- 「进行中」用前端 filter： `c.progress > 0 && c.progress < 100`
- 「已完成」和「未开始」没有独立 tab
- 后端 `getCourses()` 的响应中**没有返回 `status` 字段**

#### Q7: 当前 CourseDetail 是否展示章节课时？

**✅ 展示正常。**

- 两级目录：unit(单元) → lesson(课时)
- 每节课时显示：标题、时长、是否完成、开始学习/复习按钮
- 单元可折叠展开

#### Q8: 当前 LessonView 与课程详情是否联动？

**✅ 联动正常。**

- `CourseDetail` 点击课时 → `/student/lesson/:id`（携带 `courseId` query）
- `LessonView` "返回课程" → `/student/courses/:courseId`
- `LessonView` 有 "上一课/下一课" 导航
- 完成学习后自动更新课程进度

#### Q9: 当前学习记录是否能反推课程进度？

**✅ 能。**

`getCourses()` 通过 `study_records WHERE activityType='lesson_complete'` 统计完成数，再对比总课时数算进度。

#### Q10: 当前有哪些 demo、mock、写死数据？

| 位置 | 内容 | 状态 |
|------|------|------|
| `Courses.vue` | — | ✅ 无 mock |
| `CourseDetail.vue` | — | ✅ 无 mock |
| `LessonView.vue` | — | ✅ 无 mock |
| `chapters.content` | 大部分为空 | ⚠️ 数据库中无内容数据 |
| `mock/data.ts` | `mockCourses` 等 | ⚠️ 仍存在但未被课程页引用 |
| `student.ts` store | `mockCourses` | ⚠️ 被 Dashboard/Report 历史引用 |

---

### 1.2 当前接口和数据流

#### 接口清单

| 接口 | 方法 | 当前能力 | 缺失能力 |
|------|------|---------|---------|
| `GET /api/student/courses` | 已存在 | 返回课程列表含进度/lastStudy | ❌ 无 `nextLessonId`、`status` |
| `GET /api/student/courses/:id` | 已存在 | 返回课程详情含章节/课时/完成状态 | ❌ 无 `nextLessonId` |
| `GET /api/student/lessons/:id` | 已存在 | 返回课时内容、上下课、课程进度 | ⚠️ `chapters.content` 数据为空 |

#### 当前 Courses.vue 得到的响应结构

```json
{
  "id": 1,
  "name": "数学 · 分数乘除法",
  "subject": "数学",
  "grade": "五年级",
  "totalLessons": 8,
  "completedLessons": 3,
  "progress": 38,
  "lastStudy": "2026-06-24"
}
```

#### 需要补充的字段

```json
{
  "nextLessonId": 12,
  "nextLessonTitle": "分数乘整数",
  "status": "in_progress"
}
```

---

### 1.3 数据表关系确认

```
┌──────────────┐     ┌──────────────────┐     ┌──────────────────────┐
│    User      │     │    Project       │     │      Course          │
│  (student)   │────→│  (教学项目)       │────→│  (课程)              │
│    id        │     │    id            │     │  id, name, status    │
│              │     │    gradeId       │     │  gradeId, subjectId  │
└──────┬───────┘     │    subjectId     │     └──────────┬───────────┘
       │             └──────────────────┘                │
       │关联方式：                                      │
       │                                                │
       ├── ProjectStudent(studentId, projectId)         │
       │    直接分配                                     │
       │                                                │
       └── ClassStudent(studentId, classId)              │
             → ProjectClass(classId, projectId)          │
                 间接分配                                  │
                                                         │
                    ┌─────────────────────────────┐      │
                    │      Chapter                │      │
                    │  (章节/课时表，自引用树)      │      │
                    │  id, courseId               │←─────┘
                    │  parentId (unit=null,       │
                    │    lesson=unit.id)          │
                    │  type: unit/lesson          │
                    │  content (JSON/Text)        │
                    │  sortOrder, durationMinutes │
                    │  gradeId, subjectId         │
                    └─────────────────────────────┘
                              │
                              ▼
                    ┌─────────────────────┐
                    │   StudyRecord       │
                    │  (学习记录)          │
                    │  userId, contentId  │
                    │  activityType       │
                    │  ('lesson_complete')│
                    │  recordDate         │
                    │  durationMinutes    │
                    └─────────────────────┘
```

---

## 二、我的课程 V1 设计方案

### 2.1 页面结构

```
┌─────────────────────────────────────────────────────────────┐
│  📚 我的课程                                                 │
│                                                             │
│  ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐                       │
│  │  我的  │ │ 进行  │ │ 已完成 │ │ 本周  │                       │
│  │  课程  │ │  中   │ │      │ │ 学习  │                       │
│  │   3   │ │   2   │ │   1  │ │  2   │                       │
│  └──────┘ └──────┘ └──────┘ └──────┘                       │
│                                                             │
│  筛选：[全部] [未开始] [进行中] [已完成]                      │
│                                                             │
│  ┌──────────────────────────────────────────────────┐       │
│  │ [数学]  数学 · 分数乘除法                         │       │
│  │ 五年级 · 数学                                    │       │
│  │ ████████░░░░░░░░░ 50%                            │       │
│  │ 已完成 4/8 课 · 上次学习 2026-06-24              │       │
│  │ 下一节：分数乘整数                                │       │
│  │                                  [继续学习] →    │       │
│  └──────────────────────────────────────────────────┘       │
│                                                             │
│  ┌──────────────────────────────────────────────────┐       │
│  │ [英语]  ...                                      │       │
│  │                                     [开始学习] →  │       │
│  └──────────────────────────────────────────────────┘       │
│                                                             │
│  空状态：                                                   │
│  ┌──────────────────────────────────────────────────┐       │
│  │  📚                                               │       │
│  │  暂无课程，请联系老师分配课程                      │       │
│  └──────────────────────────────────────────────────┘       │
└─────────────────────────────────────────────────────────────┘
```

### 2.2 顶部统计

| 统计项 | 计算方式 |
|--------|---------|
| 我的课程数 | `courses.length` |
| 进行中课程 | `courses.filter(s => s.status === 'in_progress').length` |
| 已完成课程 | `courses.filter(s => s.status === 'completed').length` |
| 本周学习课程 | 有 `study_records` 记录且 `recordDate >= 本周一` 的去重课程数 |

### 2.3 课程卡片

每张卡片必须显示：

| 字段 | 数据来源 |
|------|---------|
| 学科色块/图标 | `subject[0]` + `subjectColor(subject)` |
| 课程名 | `course.name` |
| 学科 | `course.subject` |
| 年级 | `course.grade` |
| 进度条 | `course.progressPercent%` |
| 已完成/总课时 | `course.completedLessons / course.totalLessons` |
| 最近学习时间 | `course.lastStudyAt` |
| 下一节待学课时 | `course.nextLessonTitle` |
| 操作按钮 | "继续学习" / "开始学习" / "已完成" |

### 2.4 筛选标签

| 标签 | 过滤条件 |
|------|---------|
| 全部 | 所有课程 |
| 未开始 | `status === 'not_started'` |
| 进行中 | `status === 'in_progress'` |
| 已完成 | `status === 'completed'` |

### 2.5 点击行为

| 操作 | 跳转 |
|------|------|
| 点击课程卡片主体 | → `/student/courses/:id` |
| 点击"继续学习" | → `/student/lesson/:nextLessonId` |
| 课程全部完成时"已完成" | → `/student/courses/:id`（课程详情，显示 ✅ 全部完成） |
| 未开始时"开始学习" | → `/student/lesson/:firstLessonId` |

### 2.6 空状态

```html
<div class="empty-state">
  <p>暂无课程，请联系老师分配课程</p>
  <p class="empty-hint">老师可以将课程分配给你所在的班级或直接分配给你</p>
</div>
```

**绝不显示全量课程列表。**

---

## 三、后端接口设计

### 3.1 改造 `GET /api/student/courses`

**当前返回（已存在）：**

```json
{
  "id": 1,
  "name": "数学 · 分数乘除法",
  "subject": "数学",
  "grade": "五年级",
  "totalLessons": 8,
  "completedLessons": 3,
  "progress": 38,
  "lastStudy": "2026-06-24"
}
```

**改造后返回（需补充字段）：**

```json
{
  "id": 1,
  "name": "数学 · 分数乘除法",
  "subject": "数学",
  "grade": "五年级",
  "totalLessons": 8,
  "completedLessons": 3,
  "progressPercent": 38,
  "lastStudyAt": "2026-06-24T10:30:00.000Z",
  "nextLessonId": 12,
  "nextLessonTitle": "分数乘整数",
  "status": "in_progress"
}
```

**新增字段计算规则：**

| 字段 | 计算方式 |
|------|---------|
| `progressPercent` | `Math.round(completedLessons / totalLessons * 100)` |
| `status` | `completedLessons === 0 → 'not_started'`, `completedLessons >= totalLessons → 'completed'`, else `'in_progress'` |
| `lastStudyAt` | `MAX(study_records.recordDate) WHERE 该课程课时` |
| `nextLessonId` | 按 `chapters.sortOrder` 升序遍历，第一个 `study_records` 中无 `lesson_complete` 记录的 lesson |
| `nextLessonTitle` | 与 `nextLessonId` 对应的 `chapters.title` |

### 3.2 改造 `GET /api/student/courses/:id`

**当前返回（已存在）：**

```json
{
  "id": 1,
  "name": "数学 · 分数乘除法",
  "subject": "数学",
  "grade": "五年级",
  "totalLessons": 8,
  "completedLessons": 3,
  "progress": 38,
  "chapters": [...]
}
```

**改造后返回（需补充 `nextLessonId`）：**

```json
{
  "id": 1,
  "name": "数学 · 分数乘除法",
  "subject": "数学",
  "grade": "五年级",
  "totalLessons": 8,
  "completedLessons": 3,
  "progressPercent": 38,
  "nextLessonId": 12,
  "nextLessonTitle": "分数乘整数",
  "chapters": [
    {
      "id": 10,
      "title": "第1章 分数乘法",
      "type": "unit",
      "children": [
        {
          "id": 12,
          "title": "分数乘整数",
          "completed": false,
          "isNext": true
        }
      ]
    }
  ]
}
```

在 `chapters` 中标识 `isNext: true` 方便前端高亮"下一节"。

### 3.3 接口汇总

| 接口 | 方法 | 操作 | 备注 |
|------|------|------|------|
| `GET /api/student/courses` | 改造 | 补充 nextLessonId、nextLessonTitle、status、lastStudyAt | 课程列表 |
| `GET /api/student/courses/:id` | 改造 | 补充 nextLessonId、nextLessonTitle、lesson.isNext | 课程详情 |
| `GET /api/student/lessons/:id` | ✅ 不动 | 已有 prevLesson/nextLesson | 课时学习 |

---

## 四、计算规则

### 4.1 课程进度

```typescript
progressPercent = Math.round(completedLessons / totalLessons * 100)
```

- `totalLessons` = `chapters WHERE courseId=X AND type='lesson'` 的 COUNT
- `completedLessons` = `study_records WHERE userId=Y AND contentId IN (所有课时ID) AND activityType='lesson_complete'` 的 COUNT

### 4.2 课程状态

```typescript
if (completedLessons === 0)        status = 'not_started'
if (completedLessons >= totalLessons) status = 'completed'
else                                    status = 'in_progress'
```

### 4.3 最近学习时间

```sql
SELECT MAX(recordDate) FROM study_records
WHERE userId = :userId
  AND contentId IN (
    SELECT id FROM chapters WHERE courseId = :courseId AND type = 'lesson'
  )
  AND activityType = 'lesson_complete'
```

### 4.4 下一节待学课时

```
按 sortOrder 升序遍历该课程所有 lesson（type='lesson'）
找到第一个不在 study_records 中有 lesson_complete 记录的 lesson
→ 返回 { nextLessonId, nextLessonTitle }
若全部已完成 → nextLessonId = null, nextLessonTitle = '全部完成'
```

### 4.5 本周学习课程数

```
study_records WHERE recordDate >= 本周一 00:00
  AND activityType = 'lesson_complete'
  GROUP BY courseId → COUNT(DISTINCT courseId)
```

---

## 五、风险点

| 序号 | 风险 | 影响 | 缓解措施 |
|------|------|------|---------|
| 1 | `chapters.content` 为空 | 课时页面显示"暂无课时内容" | 本次不修（Phase27-2A 处理），课时页已有 fallback |
| 2 | `getUserCourseIds` 性能 | 每次 courses 查 5 张表 | N+1 可控（课程数量通常 ≤20），现阶段不优化 |
| 3 | `nextLessonId` 计算复杂度 | 需遍历所有 lesson + 检查 study_records | 单课程课时数通常 ≤50，一次查询可解决 |
| 4 | 已验收模块被误改 | Dashboard/LessonView 等被连带修改 | 开发时严格锁定文件列表 |
| 5 | 前端 `Courses.vue` 较大改动 | 从简单列表 → 完整工作台 | 保留原组件，重写 template 和 script |

---

## 六、推荐开发顺序

```
Phase A: 后端 courses API 增强（0.5 天）
  ├── getCourses() 增加 nextLessonId/nextLessonTitle/status/lastStudyAt
  ├── getCourseDetail() 增加 nextLessonId/nextLessonTitle/lesson.isNext
  ├── 新增 getCourseStats() 计算顶部统计
  └── 编写新 API 的测试

Phase B: 前端课程列表改造 Courses.vue（1 天）
  ├── 新增顶部统计行
  ├── 课程卡片增加下一节课显示
  ├── 筛选标签 (全部/未开始/进行中/已完成)
  ├── 继续学习按钮逻辑
  ├── 空状态文字优化
  └── 样式适配

Phase C: 前端课程详情改造 CourseDetail.vue（0.5 天）
  ├── 新增"继续学习"按钮（定位下一节课）
  ├── 下一节高亮标识
  ├── 全部完成状态展示
  └── isNext 样式

Phase D: 验收与回归测试（0.5 天）
  ├── 全部课程页回归
  ├── 已验收模块保护确认
  └── 构建验证
```

**总计：约 2.5 天**

---

## 七、预计需要修改的文件

### 后端（2 文件）

| 文件 | 操作 | 说明 |
|------|------|------|
| `backend/src/student/student.service.ts` | 修改 | `getCourses()` 增加 nextLessonId 等字段；`getCourseDetail()` 增加 nextLessonId/isNext |
| `backend/src/student/student.controller.ts` | 不修改 | 路由不变，无需新增接口 |

### 前端（3 文件）

| 文件 | 操作 | 说明 |
|------|------|------|
| `frontend/src/views/student/Courses.vue` | 重写 | 从简单列表升级为课程工作台 |
| `frontend/src/views/student/CourseDetail.vue` | 修改 | 增加"继续学习"按钮、isNext 高亮、全部完成状态 |
| `frontend/src/api/student.ts` | 不修改 | 接口签名不变，仅 response 增加字段 |

### 不动文件（已验收保护）

```
frontend/src/views/student/Dashboard.vue       ❌ 不动
frontend/src/views/student/StudyRecords.vue     ❌ 不动
frontend/src/views/student/PracticeHistory.vue  ❌ 不动
frontend/src/views/student/StudyAnalysis.vue    ❌ 不动
frontend/src/views/student/StudyCalendar.vue    ❌ 不动
frontend/src/views/student/WrongBook.vue        ❌ 不动
frontend/src/views/student/LessonView.vue       ❌ 不动
frontend/src/views/student/LessonPractice.vue   ❌ 不动
frontend/src/views/student/AiTeacher.vue        ❌ 不动
backend/src/student/student.service.ts
  └─ getDashboard(), getStudyRecords(), getPracticeHistory(),  ❌ 不动
     getStudyAnalysis(), getStudyCalendar(), getWrongQuestions()
```

---

## 八、验收标准

| # | 验收项 | 预期 |
|---|--------|------|
| 1 | 顶部统计 | 显示 4 个数字：我的课程/进行中/已完成/本周学习 |
| 2 | 筛选 | 全部/未开始/进行中/已完成 四档过滤正常 |
| 3 | 课程卡片 | 每张卡片含课程名/学科/年级/进度/下一节课/继续学习按钮 |
| 4 | 继续学习 | 点击直接进入下一节未完成课时 |
| 5 | 课程详情 | 有"继续学习"按钮定位到下一节 |
| 6 | 下一节高亮 | 课程详情中下一节课程有标识 |
| 7 | 全部完成 | 课程详情显示"全部完成 ✅" |
| 8 | 空状态 | 无课程时显示"联系老师分配课程" |
| 9 | 回归 | 已验收 9 大模块不受影响 |
| 10 | 构建 | 前后端 0 类型错误，构建成功 |
