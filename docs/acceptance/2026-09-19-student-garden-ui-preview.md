# 学生端参考图 UI 重构 · 本地验收

## 范围与验收路径

- 参考阿磊提供的六屏设计：白色卡片、灰绿背景、绿色操作按钮、轻量侧栏、植物装饰。
- 覆盖今日学习、我的课程、错题本、成长档案、个人中心、个人资料抽屉。
- 路径：侧栏切换五个页面 → 顶栏搜索课程 → 课程筛选与清空 → 个人中心编辑资料 → 同时修改昵称和头像 → 保存后刷新资料 → 手机导航打开/关闭。
- 业务数据继续由原 API 提供。年级和学校维持只读；错题的订正状态、课程的学习进度和学习统计保持原有含义。
- 预览中的账号、课程、成绩均为示例数据。预览配置单独启动，不被生产入口导入；所有 `/api/` 请求在本机处理，不代理到生产。
- 本次只在本地预览，没有合并或部署到生产；PR #720 未改动。等待阿磊对视觉效果的验收。

## 实现

- 新增学生端限定的 `student-garden.scss`，统一语义色、边框、圆角、侧栏与页面间距。
- 首页统计卡片提前到今日任务之后；课程卡片改为横向图标、名称、进度与操作布局。
- 成长档案通过既有 `/student/study-analysis` 展示学习统计与最近七天正确率趋势；失败显示重试，负值无记录不转成 0% 正确率。
- 个人中心将编辑资料收纳到既有抽屉，账户安全表单可展开；头像与昵称一起保存时保留本次输入，避免中间刷新覆盖昵称。
- 顶栏课程搜索会清除不相关的旧年级、学科及状态筛选。

## 运行

工作区：`/private/tmp/xiangyang-student-ui-reference`

```sh
cd /private/tmp/xiangyang-student-ui-reference/frontend
npm run preview:student-ui
```

地址：`http://127.0.0.1:5198/student/dashboard`

生产入口仍使用 `npm run dev` / `npm run build`，不启用示例数据。

## 实际验证

- `npm run build`：通过，包含 Vue/TypeScript 类型检查和 Vite 构建；现有 Sass 废弃与大包提示不阻止构建。
- `node --experimental-strip-types --test test/course-shelf.spec.mjs test/student-account.spec.mjs test/student-profile-account-cutover.spec.mjs`：50/50 通过。
- `node preview/verify-student-garden.mjs`：五个页面 × 1440px/375px，无页面或内容区横向溢出；课程搜索、状态筛选、清空筛选、昵称头像一起保存、抽屉宽度、手机导航背景隔离与 Escape 焦点归还通过；无浏览器运行时异常。
- 截图：`/private/tmp/xiangyang-student-ui-screenshots/`，包含五页桌面、手机截图，以及桌面和手机资料抽屉。
- 实测为确定性本地 UI 验收，不代表真实账号端到端或生产验收。学习提交、AI 对话、上传、改密等不在本地示例服务的实现范围内，写入明确返回预览提示。

## 工作区保留

`/private/tmp/xiangyang-student-ui-reference` 和 `codex/student-ui-reference` 保留用于运行本地预览，等待阿磊裁决视觉效果；确认合并或放弃后按项目规则收尾。
