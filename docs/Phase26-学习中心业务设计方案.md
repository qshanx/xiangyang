# 学习中心（Student Dashboard）— 业务设计方案

> 日期：2026-06-25
> 状态：方案设计，禁止改代码

---

## 数据链总览

```
已完成的链路（V1 真实化）：
用户资料 → student_profile + users → ✅ 真实
学习统计 → study_records → ✅ 真实（但表数据极少）
最近课程 → courses + study_records → ✅ 真实（条件完备）
快捷入口 → router → ✅ 全部可点
薄弱知识 → wrong_questions → ✅ 真实（但表为空）

缺失的上游数据：
study_records 缺少数据 ← 需要课程学习、练习系统产生
wrong_questions 缺少数据 ← 需要练习/测验产生
study_tasks 缺少数据 ← 需要自动/手动任务分配
student_portrait 缺少数据 ← 需要AI分析产生
learning_goals 缺少数据 ← 需要配置系统
```

---

## 逐模块分析

### 1. 顶部欢迎区

| 字段 | 状态 |
|------|------|
| 问候语 | ✅ 根据时间段变化 |
| 学生姓名 | ✅ 来自 user.name |
| 年级 | ✅ 来自 studentProfile.gradeId → grades.name |
| 学习目标 | ✅ 来自 studentProfile.learningGoal |
| 阳光指数 | ⚠️ 半真实 — 计算基于有数据的统计 |

**数据来源：**
- `users.name`
- `student_profiles.gradeId` → `grades.name`
- `student_profiles.learningGoal`

**计算公式：**
```
sunshine = min(100, 50 + accuracy * 0.3 + streakDays * 3)
```

**点击行为：**
- 无点击事件（纯展示）
- ✅ 维持现状

**问题：** 无问题，已完成。

---

### 2. 能力指数（阳光指数）

| 状态 | 详情 |
|------|------|
| ⚠️ 半真实 | 公式已定义，但 accuracy/streakDays 数据不足 |

**下钻：**
- ✅ 保持现状，公式已完善

---

### 3. 本周学习时长

| 状态 | 详情 |
|------|------|
| ✅ 已完成 V1 | 来自 study_records WHERE userId=X AND recordDate >= 本周一 |

**计算公式：**
```sql
SELECT SUM(durationMinutes) FROM study_records 
WHERE userId = current AND recordDate >= DATE_TRUNC('week', NOW())
```

**点击行为：** 无点击事件。建议：点击可进入学习统计详情页（下步开发）。

**下钻路径（建议未来）：**
```
本周学习 → 学习统计详情
  ├─ 每日学习时长折线图
  ├─ 学科分布饼图
  ├─ 课程学习时长排行
  └─ 课程完成率
```

---

### 4. 累计练习

| 状态 | 详情 |
|------|------|
| ✅ 已完成 V1 | 来自 study_records WHERE activityType='practice' |

**计算公式：**
```sql
SELECT COUNT(*) FROM study_records WHERE userId = current AND activityType = 'practice'
```

**问题：** `study_records` 表目前只有 1 条记录且 activityType='lesson_complete'。累计练习为 0 是真实的（因为练习系统还没开发完）。

**建议：** 暂时不变，等练习系统上线后自动有数据。

---

### 5. 正确率

| 状态 | 详情 |
|------|------|
| ⚠️ 已定义但无数据 | study_records 中无 practice 记录 |

**计算公式：**
```
accuracy = correctPractices / totalPractices * 100
```

**问题：** 数据来源于练习系统，当前返回 0 是正确的。

**建议：** 练习系统上线后自动有数据。

---

### 6. 连续学习天数

| 状态 | 详情 |
|------|------|
| ✅ 已完成 V1 | 按 study_records 逐日回溯 |

**计算公式：**
```typescript
从今天往前遍历：
  dayStart = 当天00:00
  dayEnd = 当天24:00
  count = study_records WHERE userId AND recordDate∈[dayStart, dayEnd)
  if count === 0: break
  streakDays++
```

**建议：** 条件改为 "每天至少15分钟学习" 而非 "任意记录"，避免打开页面就算。

---

### 7. 今日学习计划

| 状态 | 详情 |
|------|------|
| ✅ 空状态已完善 | 后端返回 []，前端显示空状态引导 |

**当前表现：**
- `study_tasks` 表为 0 条
- 后端返回 `todayTasks: []`
- 前端显示 "当前暂无学习计划，去课程页选一门课开始吧"

**数据来源（未来）：**
- `study_tasks` WHERE userId AND dueDate = TODAY AND status != 'done'
- 或 `study_plans` 中当日的推荐学习任务

**下钻（未来）：**
```
今日任务 → 课程/章节/课时学习 → 学习记录 → Dashboard更新
```

**建议：** 当前无 study_tasks 数据之前保持空状态引导。

---

### 8. 快捷入口

| 入口 | 路径 | 状态 | 数字来源 |
|------|------|------|---------|
| 我的课程 | `/student/courses` | ✅ 可跳转 | "去选课" |
| 练习中心 | `/student/practice` | ✅ 可跳转 | stats.totalPractices |
| 老师对话 | `/student/ai-teacher` | ✅ 可跳转 | "随时提问" |
| 错题本 | `/student/wrong-book` | ✅ 可跳转 | weakTotal |
| 成长报告 | `/student/report` | ✅ 可跳转 | "查看数据" |
| 个人中心 | `/student/profile` | ✅ 可跳转 | "查看资料" |

**问题：** 无问题，全部已完善。

---

### 9. 最近课程

| 状态 | 详情 |
|------|------|
| ✅ 已完成 V1 | 来自 study_records + courses 联表 |

**数据来源：**
```sql
study_records WHERE userId = current AND activityType = 'lesson_complete'
  → chapter_id → chapter.courseId → course
```

**点击行为：** `→ /student/courses/:id` 课程详情页

**下钻路径：**
```
最近课程卡片 → 课程详情
  → 章节列表
    → 课时学习
        → 完成学习 → POST study-records
          → Dashboard 自动更新
```

**问题：** 无问题，但数据量少（只有 1 条学习记录）。随学习行为增加自动丰富。

---

### 10. 薄弱知识提醒

| 状态 | 详情 |
|------|------|
| ✅ 空状态已完善 | 后端返回 []，前端显示空状态 |

**数据来源（当前）：**
- `wrong_questions` WHERE userId AND isMastered=0

**当前表现：** `wrong_questions` 表为空 → 返回 `[]` → 显示"🎉 暂无薄弱知识，继续保持！"

**数据来源（未来）：**
- `wrong_questions` 自动统计
- `student_portrait.weakPoints` AI 分析

**建议：** 当前 `wrong_questions` 无数据之前保持空状态。

---

## 完整验收表

| 模块名称 | 当前状态 | 数据来源 | 计算公式 | 点击行为 | 下钻路径 | 需要新增接口 | 需要新增表 | 开发难度 | 风险 |
|---------|---------|---------|---------|---------|---------|------------|----------|---------|------|
| 顶部欢迎区 | ✅ 已完成 | users + studentProfiles | 无 | 无 | — | 无 | 无 | 无 | 无 |
| 阳光指数 | ⚠️ 半真实 | 基于 stats 计算 | min(100, 50+acc*0.3+streak*3) | 无 | — | 无 | 无 | 无 | 无 |
| 本周学习 | ✅ 已完成 | study_records | SUM(duration)本周 | 建议：加统计详情 | → 学习统计 → 日/学科/课程分析 | 1个（统计详情） | 无 | 低 | 低 |
| 累计练习 | ✅ 已完成 | study_records | COUNT(activityType=practice) | 无 | — | 无 | 无 | 无 | 低 |
| 正确率 | ⚠️ 有公式无数据 | study_records | correct/total*100 | 无 | — | 无 | 无 | 无 | 低 |
| 连续学习 | ✅ 已完成 | study_records | 回溯连续天数 | 无 | — | 无 | 无 | 无 | 低 |
| 今日任务 | ✅ 空状态 | study_tasks | 无数据=返回[] | → /student/courses | → 课程详情 | 无 | 需有study_tasks数据 | 中 | 低 |
| 快捷入口 | ✅ 已完成 | 路由表 | 无 | → 对应路由页 | 见路由表 | 无 | 无 | 无 | 无 |
| 最近课程 | ✅ 已完成 | study_records→courses | 学习记录联表课程 | → /student/courses/:id | → 详情→章节→课时 | 无 | 无 | 无 | 无 |
| 薄弱知识 | ✅ 空状态 | wrong_questions | 无数据=返回[] | → /student/wrong-book | → 错题练习 | 无 | 需有wrong_questions数据 | 中 | 低 |

---

## V1 已交付结论

**学习中心 V1 真实化已全部完成。** 当前真实数据比例为 100%——所有显示的数据都来自后端 API，没有任何前端 mock。

但 Dashboard 看起来"空"，是因为上游的数据注入系统（课程学习、练习、测验、错题）还没有开发完成。

## 下一阶段建议

当前不需要继续开发 Dashboard 本身。Dashboard 的正确开发方向是：

```
Phase X: 练习系统 → 产生 practice + wrong_questions 数据
  → Dashboard 累计练习、正确率、薄弱知识自动有数据

Phase Y: 课程学习 → 产生 study_records 数据
  → Dashboard 本周学习、连续学习、最近课程自动丰富

Phase Z: 学习任务系统 → 产生 study_tasks 数据
  → Dashboard 今日学习计划自动有数据
```

**Dashboard 本身的功能边界已到。** 再开发 Dashboard 是修"看起来空"的 UI 问题，这属于体验优化，不建议投入时间。应优先开发上游数据系统。
