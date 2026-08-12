# 课程学习流程闭环 — 诊断与开发方案

## 链路诊断

```
学生进入课程列表          ✅ /api/student/courses (已完成V1)
  → 课程详情              ✅ /api/student/courses/:id (已完成V1)
  → 章节/课时              ✅ 课程详情中含章节树+课时完成状态
  → 课时页                ❌ 无独立API，LessonView读课程详情拼课时名
  → 完成学习              ✅ createStudyRecord (已有去重)
  → 更新课程进度           ✅ getCourseDetail重新计算
  → Dashboard联动          ✅ GET /api/student/dashboard
```

## 需要补充的

1. **课时详情API** `GET /api/student/lessons/:id` — 包含课时内容、完成状态、上一课时、下一课时
2. **完成学习增强** `POST /api/student/study-records` 返回课程进度% + 下一课时
3. **LessonView改造** — 真实课时内容、prev/next导航
4. **CourseDetail提升** — 从课时返回时自动刷新进度
