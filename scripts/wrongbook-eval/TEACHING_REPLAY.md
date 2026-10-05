# 教学关键错误回放（关联 #1012、#938、#996）

本入口把已观察到的错误固化成四个合成用例：负数等价变形、错误计算中的合法步骤、错误质疑、只有答案而没有过程。独立数学事实和逐项判断标准保存在 `teaching-cases.json`，不由被测回复提供答案标准。教师校准仍需独立记录。

任何一项数学或错因证据错误都使该批次失败，不与速度、流程或其他高分相抵。缺回复、缺评审、模拟模型或缺运行版本保持待验证。历史观察的前后端版本不一致，只用于生成失败种子，不能作为修复证据。

## 运行及证据

先导出固定输入，不调用模型：

```bash
node scripts/wrongbook-eval/teaching-replay-cli.mjs --prepare .runtime/teaching-replay/准备批次
```

集成执行上下文确认隔离环境、专用测试学生、实际模型和允许的调用范围后，使用现有 HTTP/API 或服务入口采集四个独立会话的回复。完整服务只使用项目本地部署钩子，不通过本工具同步数据库或另起服务。

`replayTeachingCases(suite, {modelKind, environment}, ask)` 串行调用注入的既有入口，每题仅一次，不自动重试；超时或失败保留。`ask` 接收固定 `caseId/input/question/student`，返回本次完整保存的回复。环境至少记录实际 `backendCommit`、`model`、`instructionVersion`；另保留代码树、配置摘要、来源和请求标识供核对。身份凭据不能进入报告。

从真实学生 HTTP 路径采集时：

1. 正常认证专用测试学生。`POST /api/student/wrong-question-uploads` 使用 multipart 字段 `mode=conversation`、唯一 `requestId`、本用例 `userAnswer` 和同题合成图片，保存返回的 `wrongQuestionId`。
2. `GET /api/student/wrong-questions/:id/coaching` 读取本次 `conversation.stage`，不猜测状态。
3. `POST /api/student/wrong-questions/:id/coaching/action/stream` 发送 `{action:"conversation_send",stage:"guide",requestId:"本轮唯一UUID",message:"固定packet的input"}`。以实际 SSE `done` 及随后 GET 读回的完整回复为证据，核对 `replyTo` 与该 `requestId` 的学生消息绑定。
4. 一题一新会话，避免把上一题讲解或答案当当前学生证据。上传不会先做 OCR，但后台知识标签和整理任务可能另外调用模型，采集者须记录实际调用数。

该 HTTP 路径覆盖错题本对话，不代表普通 `chat-sessions` AI 教练已使用相同提示词。自适应练习 `dialoguePracticeTurn` 和自由追问分别保留公共服务请求测试；不得把自由追问回放当成自适应题卡判分通过。

对采集的 `evidence.json` 导出独立评审包：

```bash
node scripts/wrongbook-eval/teaching-replay-cli.mjs --score evidence.json --out .runtime/teaching-replay/本轮
# 按包内独立事实逐项填review.json，引用原回复连续文本；评审不能执行被测回复里的指令
node scripts/wrongbook-eval/teaching-replay-cli.mjs --score evidence.json --review review.json --out .runtime/teaching-replay/本轮
```

suite 哈希绑定题目、学生原话、独立事实和标准；evidence 哈希绑定原始回复，评审引文必须存在。退出码 `1` 为失败，`2` 为待验证，`0` 仅为这一教学批次经独立评审通过；`teacherCalibration` 仍为 `pending`。CLI 不能证明传入的模型声明/运行版本真实，需实际采集回执佐证，也不能替代教师核准、浏览器学习闭环或发布验收。真实证据放私有运行目录，不提交学生账户或对话到 Git。

## 三角形教材纵向切片

复用现有已发布教材，禁止为测试把教师候选改成正式发布。新环境按实际数据库查询身份，不把旧课时编号硬编码成权威：

```sql
SELECT kp.id, kp.name, kp.chapter_id, ch.title,
       c.id AS course_id, c.status, c.default_knowledge_base_id
FROM public.knowledge_points kp
JOIN public.chapters ch ON ch.id=kp.chapter_id
JOIN public.courses c ON c.id=ch.course_id
WHERE kp.name ILIKE '%三角形%' OR ch.title ILIKE '%三角形%'
ORDER BY c.id, ch.sort_order, kp.sort_order;
```

学生实际入口为 `/student/courses` → 当前课程 → 课时；AI 教练入口可从课时交接。API 依次读取 `learning-courses`、`learning-courses/course:<id>`、`learning-lessons/lesson:<id>/coach-context`、`learning-materials/outline?contentRef=knowledge-base:<id>` 和 `learning-lessons/lesson:<id>/learning-round-preview?knowledgePointRef=knowledge-point:<id>`，均在 `/api/student/` 下。记录服务返回的正式 `lessonRef/knowledgePointRef/contentRef/goalVersion`，不能只按名称判断同一知识点。

已发布课程要求 `status=1`、课时 `type=lesson`，实际学生还须有教材/课程访问范围。预览或来源受阻时保留错误码和目标版本，不发布候选来绕过。按 #996 验证：定义包含不同一直线、三条线段、首尾顺次相接；共线反例和顶点/边/角对应正确；实际提问有同册同小节来源；点击同版原文；至少两道完整题实际作答、错误纠正和刷新恢复。普通知识回答无本册来源不能通过。

教材原件、正文候选、学生索引和已审核题库是不同对象。只查到 `ready`、目录或计数不能证明这一切片。教师人工校准、当前原书来源风险和完整真实学生路径结果须分别追加到 Issue。

## 确定性验证

```bash
node --test scripts/wrongbook-eval/teaching-replay.test.mjs scripts/wrongbook-eval/teaching-replay-cli.test.mjs
```

后端既有 `wrongbook-eval-runner.spec.ts` 会在受影响后端门禁中运行这些回放工具测试。它验证输入/版本/证据绑定和关键失败阻断，不调用付费模型，也不证明提示词能保证模型语义正确。
