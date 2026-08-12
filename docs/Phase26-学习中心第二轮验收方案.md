# 学习中心第二轮升级 — 设计方案

> 状态：仅设计，不改代码
> 基于：Dashboard V1 真实化 + 练习系统 V1 + 错题本 V1

---

## 一、当前问题

### 问题1：统计卡点击行为不一致

| 卡片 | 当前行为 | 问题 |
|------|---------|------|
| 本周学习 | → `/student/courses` | ❌ 应该进入学习记录页 |
| 累计练习 | 展开页面内 DIV | ❌ 应该跳转独立页面 |
| 正确率 | → `/student/wrong-book` | ❌ 语义不准确 |
| 连续学习 | 展开页面内 DIV | ❌ 应该跳转独立页面 |

### 问题2：错题本缺少"重新练习"闭环

当前只能"标记已掌握"，无法重新答题、自动减少错误次数。

### 问题3：缺少学习分析入口

没有聚合页可以看学习时长趋势、正确率变化、课程完成情况。

---

## 二、路由设计

新增 4 条学生端路由：

| 路径 | 页面名 | 组件 | 说明 |
|------|--------|------|------|
| `/student/study-records` | StudentStudyRecords | `StudyRecords.vue` | 学习记录/本周学习详情 |
| `/student/practice-history` | StudentPracticeHistory | `PracticeHistory.vue` | 练习历史/累计练习详情 |
| `/student/study-analysis` | StudentStudyAnalysis | `StudyAnalysis.vue` | 学习分析/正确率/课程完成率 |
| `/student/study-calendar` | StudentStudyCalendar | `StudyCalendar.vue` | 学习日历/连续学习详情 |

### 路由配置修改

```typescript
// frontend/src/router/index.ts — 在 student children 中新增
{ path: 'study-records', name: 'StudentStudyRecords', component: () => import('@/views/student/StudyRecords.vue'), meta: { title: '学习记录' } },
{ path: 'practice-history', name: 'StudentPracticeHistory', component: () => import('@/views/student/PracticeHistory.vue'), meta: { title: '练习历史' } },
{ path: 'study-analysis', name: 'StudentStudyAnalysis', component: () => import('@/views/student/StudyAnalysis.vue'), meta: { title: '学习分析' } },
{ path: 'study-calendar', name: 'StudentStudyCalendar', component: () => import('@/views/student/StudyCalendar.vue'), meta: { title: '学习日历' } },
```

### Dashboard.vue 修改

```diff
- 本周学习 → router.push('/student/courses')
+ 本周学习 → router.push('/student/study-records')

- 累计练习 → showPracticeStats = !showPracticeStats
+ 累计练习 → router.push('/student/practice-history')

- 正确率 → router.push('/student/wrong-book')
+ 正确率 → router.push('/student/study-analysis')

- 连续学习 → showSunshine = !showSunshine
+ 连续学习 → router.push('/student/study-calendar')
```

**删除** `showPracticeStats`、`showSunshine` 状态变量和相关模板 DIV。

---

## 三、实践历史 PracticeHistory（累计练习 → 独立页面）

### 数据来源

```sql
study_records WHERE userId = current AND activityType = 'practice'
ORDER BY recordDate DESC
```

`result` JSON 字段中包含 `{ total, correct, accuracy, results: [...] }`

### 页面设计

```
标题：📊 练习历史
统计行：
  累计练习：X 次
  总题数：X 题
  正确率：X%
  薄弱知识：X 项

练习记录列表（按时间倒序）：
  2026-06-25
  课时：分数乘整数
  3 题 · 正确 1 题 · 33%
  [查看详情]

  2026-06-24
  课时：分数乘分数
  5 题 · 正确 4 题 · 80%
  [查看详情]
```

### 后端接口

可复用 `GET /api/student/dashboard` 中已有统计，或新增：

```typescript
GET /api/student/practice-history
→ {
  totalPractices: number,
  totalQuestions: number,
  accuracy: number,
  records: [{
    id, lessonId, lessonTitle,
    createdAt,
    total, correct, accuracy,
    results: [{ questionId, title, isCorrect }]
  }]
}
```

---

## 四、学习记录 StudyRecords（本周学习 → 独立页面）

### 数据来源

```sql
study_records WHERE userId = current
  AND (activityType = 'lesson_complete' OR activityType = 'practice')
ORDER BY recordDate DESC
```

章节名称通过 `contentId → chapter.id → chapter.title + course.name`

### 页面设计

```
标题：📖 学习记录

筛选：本周 / 本月 / 全部

每日统计：
  6月25日
  学习总时长：45分钟
  完成课时：2 课
  练习：1 次
  
  详细列表：
  [14:30] 数学 · 分数乘整数 — 完成学习 ⏱ 15分钟
  [15:00] 数学 · 分数乘分数 — 完成学习 ⏱ 15分钟
  [15:20] 数学 · 课时练习 — 3题 / 正确率 33%
```

### 后端接口

```typescript
GET /api/student/study-records?days=7
→ {
  totalMinutes: number,
  records: [{
    id, activityType, durationMinutes,
    createdAt, recordDate,
    lessonId, lessonTitle, courseName,
    // practice 类型增加
    total, correct, accuracy
  }]
}
```

---

## 五、学习分析 StudyAnalysis（正确率 → 独立页面）

### 数据来源

- `study_records` 按课程/课时聚合
- `wrong_questions` 按学科聚合
- `course` + `study_records` 计算课程完成率

### 页面设计

```
标题：📈 学习分析

四张统计卡：
  学习总时长    完成课时数    课程完成率    练习正确率
  X 小时        X 课          X%           X%

正确率趋势（按日期）：
  6/20  6/21  6/22  6/23  6/24  6/25
   --    --    80%   60%   33%   27%

课程完成率：
  数学·分数乘除法    50% ████████░░
  语文·阅读理解      0%  ░░░░░░░░░░
  英语·语法强化      0%  ░░░░░░░░░░

薄弱知识点分布：
  数学：2道 ❌
  语文：3道 ❌
```

### 后端接口

```typescript
GET /api/student/study-analysis
→ {
  totalMinutes: number,
  totalLessons: number,
  completionRate: number,
  accuracyHistory: [{ date: string, accuracy: number }],
  courseProgress: [{ courseId, courseName, completed, total, percent }],
  weakPoints: [{ subject, count }]
}
```

---

## 六、学习日历 StudyCalendar（连续学习 → 独立页面）

### 数据来源

```sql
study_records WHERE userId = current
  AND recordDate >= 30天前
按日期 DISTINCT
```

### 页面设计

```
标题：📅 学习日历

当前连续：X 天

日历网格（类似 GitHub 贡献图，但更简化）：

   日  一  二  三  四  五  六
                         ✅  ✅
   ✅  ✅  📖  ✅  ✅  ✅  ✅
   ✅  ✅  🎯  ✅  ✅  ✅  ✅
   ✅  ✅  ✅  ✅  ✅  ✅  ✅
   📖  ✅  ✅  ✅  ✅  ✅  ✅

图例：
  ✅ 完成学习  📖 仅练习  🎯 完成+练习  ❌ 无记录

每日详情（点击某天展开）：
  6月25日（周四）
  学习时长：45分钟
  完成课时：2课
  练习：1次
```

### 后端接口

```typescript
GET /api/student/study-calendar?days=30
→ {
  streakDays: number,
  days: [{
    date: string,
    hasLesson: boolean,
    hasPractice: boolean,
    totalMinutes: number,
    lessons: number,
    practices: number
  }]
}
```

---

## 七、错题本重新练习

### 当前问题

| 问题 | 当前行为 | 需要改为 |
|------|---------|---------|
| 重新练习 | 从 mockQuestions 取题 | 从数据库 questions 取（通过 questionId） |
| 答对后 | 仅前端标记 | 减少 wrongCount 或标记已掌握 |
| 答错后 | 调用 redoWrongQuestion | 增加 wrongCount |

### 修改方案

1. **新增接口** `GET /api/student/questions/:id` — 返回题目内容（不含答案）、选项

2. **新增接口** `POST /api/student/wrong-questions/:id/review` — 提交重新练习结果
   ```typescript
   { correct: boolean }
   → 答对: wrongCount-- (最低0), 如果 wrongCount<=0 则 isMastered=1
   → 答错: wrongCount++
   ```

3. **WrongBook.vue 改造**：
   - 移除所有 mock 依赖
   - 重新练习点击 → 调用 `GET /api/student/questions/:id` 获取题目
   - 提交 → 调用 `POST /api/student/wrong-questions/:id/review`
   - 自动更新列表中的 wrongCount 和 isMastered

---

## 八、修改文件清单

| 文件 | 操作 | 说明 |
|------|------|------|
| `frontend/src/router/index.ts` | 修改 | 新增 4 条学生端路由 |
| `frontend/src/views/student/Dashboard.vue` | 修改 | 4 张卡片改为 router.push 跳转独立页面 |
| `frontend/src/views/student/StudyRecords.vue` | 新增 | 本周学习详情/学习记录页 |
| `frontend/src/views/student/PracticeHistory.vue` | 新增 | 练习历史页 |
| `frontend/src/views/student/StudyAnalysis.vue` | 新增 | 学习分析页 |
| `frontend/src/views/student/StudyCalendar.vue` | 新增 | 学习日历页 |
| `frontend/src/views/student/WrongBook.vue` | 修改 | 重新练习改为 API + 答案判分 |
| `backend/src/student/student.controller.ts` | 修改 | 新增 2 个接口 |
| `backend/src/student/student.service.ts` | 修改 | 新增 2 个方法 + 后端判分 |
| `frontend/src/api/student.ts` | 修改 | 新增 API 函数 |

---

## 九、不与修改的内容

- Dashboard 现有统计接口
- 课程学习流程
- LessonView
- 练习提交流程
- AI老师/OCR/Streaming/RAG
- 学习中心其他模块（顶部、快捷入口、最近课程、薄弱知识）

---

## 十、开发顺序建议

```
Phase A: 路由 + Dashboard 点击修正（1小时）
Phase B: 错题本重新练习（2小时）
Phase C: 学习记录页 StudyRecords（2小时）
Phase D: 练习历史页 PracticeHistory（1.5小时）
Phase E: 学习日历页 StudyCalendar（1.5小时）
Phase F: 学习分析页 StudyAnalysis（2小时）
```

总计约 10 小时。每个 Phase 独立验收。
