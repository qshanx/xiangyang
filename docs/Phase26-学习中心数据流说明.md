# Phase26 — 学习中心数据流说明

> 日期：2026-06-25
> 说明：描述 Dashboard、学习记录、练习历史、学习分析、错题本之间的数据关系

---

## 一、核心数据表与关系

```
study_records                          wrong_questions
══════════════                          ═══════════════
id (PK)                                id (PK)
userId (FK→users)                      userId (FK→users)
activityType                           questionId (FK→questions)
  ├─ 'lesson_complete'                  userAnswer
  └─ 'practice'                         correctAnswer
contentId (→chapters.id)               wrongCount
durationMinutes                         isMastered
result (JSON) ← 练习结果                sourceType ('practice')
  ├─ { total, correct, accuracy }       sourceId (→lessonId)
  └─ results: [{ questionId, title,    createdAt
       userAnswer, correctAnswer,       lastWrongAt
       isCorrect, analysis }]
recordDate
```

### 关联路径

```
study_records.userId ──────────→ users.id
study_records.contentId ───────→ chapters.id ──→ courses.id
wrong_questions.userId ────────→ users.id
wrong_questions.questionId ────→ questions.id ──→ subjects.id
questions.chapterId ───────────→ chapters.id (课时关联)
```

---

## 二、逐模块数据流

### 2.1 Dashboard（学习中心首页）

**接口：** `GET /api/student/dashboard`

**数据来源与计算链路：**

| Dashboard 区域 | 数据来源 | 计算方式 |
|---------------|---------|---------|
| 用户名称 | `users.name` | 直接读取 |
| 年级 | `student_profiles.gradeId → grades.name` | 联表查询 |
| 学习目标 | `student_profiles.learningGoal` | 直接读取 |
| 本周学习时长 | `study_records WHERE recordDate >= 本周一 AND activityType='lesson_complete'` | `SUM(durationMinutes)` |
| 累计练习 | `study_records WHERE activityType='practice'` | COUNT |
| 正确率 | `study_records.result.correct / result.total` | 聚合计算 |
| 连续学习天数 | `study_records.recordDate` | 从今天往回逐日回溯 |
| 阳光指数 | 综合 accuracy + streakDays | `min(100, 50 + accuracy*0.3 + streakDays*3)` |
| 最近课程 | `study_records → contentId → chapters → courses` | 去重取最近 5 条 |
| 薄弱知识 | `wrong_questions WHERE isMastered=0 → questions → subjects` | 按学科分组统计 |
| 快捷入口 | 路由表 | 静态配置 |

**数据流图：**
```
用户访问 Dashboard
       ↓
GET /api/student/dashboard
       ↓
  ┌── users (+ student_profiles) ──────→ 问候语/年级/目标
  ├── study_records (聚合) ─────────────→ 统计卡片四张
  ├── study_records + chapters + courses  → 最近课程
  ├── wrong_questions + questions + subjects → 薄弱知识
  └── 纯计算 ──────────────────────────→ 阳光指数
       ↓
返回完整 JSON → 前端渲染
```

---

### 2.2 学习记录

**接口：** `GET /api/student/study-records?days=7|30|0`

**数据流转：**

```
study_records (WHERE userId AND recordDate >= 筛选日期)
       ↓
过滤无效练习（result.total = 0 的记录跳过）
       ↓
联表 chapters.title + courses.name
       ↓
按 recordDate 倒序 → 前端按日分组渲染
```

**联动关系：**
- 上游：课程学习 (`POST /student/study-records`) 产生 `lesson_complete` 记录
- 上游：课时练习 (`POST /student/practice/submit`) 产生 `practice` 记录
- 下游：Dashboard 的「本周学习时长」取同一数据源聚合

---

### 2.3 练习历史

**接口：** `GET /api/student/practice-history`

**数据流转：**

```
study_records (WHERE activityType='practice')
       ↓
过滤：result.total > 0 且有 results 数组
       ↓
联表 chapters.title + courses.name
       ↓
解析 result JSON → total / correct / accuracy / results[]
       ↓
前端可展开查看每题详情
```

**联动关系：**
- 上游：课时练习提交产生 practice 记录
- 并行：练习结果同时写入 `wrong_questions`（错题）
- 下游：Dashboard「累计练习」「正确率」取同源数据

---

### 2.4 学习分析

**接口：** `GET /api/student/study-analysis`

**数据流转（4 个维度）：**

```
1. 总体统计
   study_records 全量 → 总时长/课时数/练习数/正确率

2. 正确率趋势（近 7 天）
   study_records WHERE practice AND recordDate >= 7天前
     → 按 date 分组聚合 total/correct
     → 生成 { date, accuracy } 数组
     → 前端 SVG 折线图

3. 课程完成率
   study_records WHERE lesson_complete
     → completedLessonIds
     → 对比课程总课时数
     → 每课程 { courseName, completed, total, percent }

4. 薄弱知识
   wrong_questions WHERE isMastered=0
     → questionId → subjectId
     → 按 subject 分组统计
```

**联动关系：**
- 依赖 `study_records`（课时学习 + 练习记录）
- 依赖 `wrong_questions`（错题数据）
- 生成学习建议（基于正确率/连续天数/薄弱知识综合判断）

---

### 2.5 学习日历

**接口：** `GET /api/student/study-calendar?days=30`

**数据流转：**

```
study_records (WHERE recordDate >= N天前)
       ↓
按日期 YYYY-MM-DD 分组
       ↓
统计每日：
  hasLesson    = lesson_complete 记录 > 0
  hasPractice  = practice 记录 > 0 (须 result.total > 0)
  totalMinutes = SUM(durationMinutes)
  lessonCount  = COUNT(lesson_complete)
  practiceCount = COUNT(practice)
       ↓
前端渲染月视图日历网格
```

**联动关系：**
- 纯 `study_records` 驱动，无其他表依赖
- Dashboard「连续学习天数」用同一回溯算法

---

### 2.6 错题本

**接口：** `GET /api/student/wrong-questions`

**数据流转：**

```
wrong_questions (WHERE userId) ← 练习时自动写入
       ↓
联表 questions → title, analysis
联表 subjects → 学科名称
       ↓
前端按学科分组展示
       ↓
点击「重新练习」：
  GET /api/student/questions/:id → 题目+选项（不含答案）
  答题 → POST /api/student/wrong-questions/:id/review
       ↓
  后端判题 → 更新 wrongCount/isMastered → 返回结果
```

**错题生命周期：**
```
练习答错 → wrong_questions 写入 (wrongCount=1)
    ↓
错题本显示「待复习」
    ↓
用户重新练习
    ↓
  ├─ 答对 → wrongCount-- (最低 0)
  │        如果 wrongCount ≤ 0 → isMastered=1
  │
  └─ 答错 → wrongCount++
    ↓
isMastered=1 → 错题本标记「已掌握」
```

---

## 三、全局数据关系图

```
                         ┌──────────────────────────┐
                         │     users + profiles       │
                         │  (学生身份信息/年级/目标)   │
                         └────────────┬─────────────┘
                                      │
┌────────────┐      ┌─────────────────┴──────────────────┐      ┌──────────────┐
│ 课时学习    │      │                                    │      │ 课时练习      │
│ POST        │─────→│         study_records              │←─────│ POST          │
│ study-record│      │  (学习记录主表)                     │      │ practice/    │
└────────────┘      │  activityType:                     │      │ submit        │
                    │    lesson_complete / practice      │      └──────┬───────┘
                    │  result: { total, correct, results }│            │
                    └──────────────────┬─────────────────┘            │
                    │                  │                              │
         ┌──────────┴──┐    ┌─────────┴────────┐      ┌──────────────┴──────────┐
         ▼             ▼    ▼                  ▼      ▼                         ▼
   ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────────────┐
   │Dashboard │ │学习记录   │ │练习历史   │ │学习日历   │ │   wrong_questions  │
   │(聚合首页) │ │(按日分组) │ │(每题详情) │ │(月视图)   │ │   (错题本主表)      │
   └──────────┘ └──────────┘ └──────────┘ └──────────┘ └────────┬─────────┘
                                                               │
                                                   ┌───────────┴───────────┐
                                                   ▼                       ▼
                                             ┌──────────┐          ┌──────────────┐
                                             │ 错题本    │          │ 学习分析      │
                                             │(学科分组)  │←────────│(薄弱知识分布)  │
                                             └──────────┘          └──────────────┘
```

---

## 四、数据一致性约束

| 约束 | 说明 |
|------|------|
| 错题去重 | `wrong_questions` 有 `UNIQUE(userId, questionId)`，同一题不会重复插入 |
| 练习记录过滤 | 查询时过滤 `result.total = 0` 的空记录，确保统计准确 |
| 学习日历回溯 30 天 | 只从 `study_records` 读取，保证日历与统计卡片数据源一致 |
| Dashboard 与子页面同源 | 统计卡片数据和子页面（学习记录/练习历史）来自同一 `study_records` 表 |
| 错题「已掌握」不可逆 | `isMastered=1` 后需答错才会恢复为 0；wrongCount 永不小于 0 |

---

## 五、与外部模块的接口

| 外部模块 | 输入到学习中心 | 从学习中心输出 |
|----------|--------------|---------------|
| 课程学习 | 产生 `lesson_complete` 记录 | Dashboard 显示「本周学习时长」「最近课程」 |
| 课时练习 | 产生 `practice` 记录 + `wrong_questions` | 练习历史、正确率、错题本、薄弱知识 |
| AI 老师 | — | 不依赖，独立运行 |
| 教师端 | — | 不依赖，独立运行 |
