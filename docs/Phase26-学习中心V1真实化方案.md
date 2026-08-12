# 学习中心 V1 真实化 — 开发方案

## 1. 根因

当前 Dashboard.vue 全部数据来自 `frontend/src/mock/data.ts`，零个数据来自后端 API。`studentStore` 中的 `mockCourses`、`seedInitialRecords()` 等全部是前端 mock。

## 2. 修改文件清单

| 文件 | 操作 | 说明 |
|------|------|------|
| `backend/src/student/student.controller.ts` | 修改 | 新增 `@Get('dashboard')` 路由 |
| `backend/src/student/student.service.ts` | 修改 | 新增 `getDashboard(userId)` 方法 |
| `frontend/src/api/student.ts` | 修改 | 新增 `getStudentDashboard()` |
| `frontend/src/views/student/Dashboard.vue` | 修改 | 移除 mock 依赖，调用真实 API |
| `frontend/src/stores/student.ts` | 不修改 | 保留其他页面使用 |

**不修改：** `mock/data.ts`（其他页面可能仍引用）、老师对话、OCR、附件上传、Streaming、RAG

## 3. 影响范围

| 功能 | 影响 |
|------|------|
| Dashboard 页面 | ✅ 从 mock 改为真实数据 |
| 其他引用 `mock/data.ts` 的页面 (Courses/Practice/WrongBook) | ❌ 不影响 |
| 老师对话 / OCR / 附件上传 | ❌ 不影响 |
| Streaming / RAG / Seven人格 | ❌ 不影响 |

## 4. 回滚方案

```bash
git checkout -- frontend/src/views/student/Dashboard.vue
git checkout -- frontend/src/api/student.ts
# 后端回滚：
git checkout -- backend/src/student/student.controller.ts
git checkout -- backend/src/student/student.service.ts
```
