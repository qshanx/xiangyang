# 七年级英语 Unit 1 动画课程实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
> 本任务执行方式：由当前任务使用 `superpowers:executing-plans` 直接执行并自行检查；不派发制作或邀评任务。开始执行前，阿磊审阅本计划及设计 v2。

**Goal:** 制作第一单元 10 段主线与 1 段选学动画，将倍速、暂停确认题和可恢复媒体进度嵌入向阳现有英语课时，并在现有服务器完成真实路径验收。

**Architecture:** 原有 `/student/lesson/:id` 继续进入 `CourseCoach.vue`，命中同版 Unit 1 时展示动画，原课程、对话和计划状态保留。独立的媒体进度及命令回执只保存观看与随堂题接续；既有课程 Journey 检查访问权限，服务端按源绑定和版本识别教材、判定动画题。视频、字幕、后端清单随同一应用提交交付。

**Tech Stack:** Vue 3 / TypeScript，NestJS / Prisma / PostgreSQL，Remotion 4.0.354 / React 19.0.0（制作工具的现有独立运行时），本地 macOS TTS、FFmpeg / FFprobe，既有部分 local-ci 与生产 release workflow。

**Spec:** `docs/superpowers/specs/2026-10-02-english-unit1-animation-design.md`（v2）；内容脚本：`docs/superpowers/specs/2026-10-02-english-unit1-scripts.md`。关联 #1004。

## 全局约束

- 页面载体：现有 `CourseCoach.vue` 内嵌一个播放器，`/student/lesson/:id` 路由不变。
- 10 段主线加 1 段选学，单段约 1～2 分钟。选学不增加今日必做任务。
- PDF SHA-256：`a628409a0bccc66f03f99cc0020392215f721c4f295da248674a7a8ca699472e`。
- 默认 1×，保留 0.75×、1×、1.25×、1.5×、2×。
- 选项本身不触发继续；确认正确时保持暂停，学生点击继续才播放。
- 播放时每 20 秒合并保存位置，并在暂停、关卡确认和页面内退出时保存；浏览器直接关闭可能丢失最后不超过 20 秒的观看位置。
- 新增动画记录不参与正式答题正确率、题库掌握度或每日计划完成判定。
- 四个课时现有正式题库均为 0；本轮不自动审批正式题目，不转入依赖这些题目的五步页面。
- 手机 320/390/430px 与电脑 1024/1440px 分别操作并截图。
- 完整本地服务操作只走 `bash scripts/local-staging.sh <sync|start|status|stop>`；不自动 sync 或抢占其他教材验收。
- 统一使用 `bash scripts/local-ci.sh` 默认自动规划，已知影响范围部分 CI；不运行未经本次明确授权的 full。
- 不覆盖原教材正文、命名知识点或审核状态。不向他人发送邀评消息，不关闭 Issue。

## 文件结构与职责

| 文件 | 职责 |
|---|---|
| `frontend/src/learning-media/authoring/unit1-scenes.json` | 11 段的源页、角色台词、场景动作、字幕和私有题目答案；制作源，应用不导入 |
| `frontend/src/learning-media/authoring/Unit1.jsx` | Remotion 合成与按帧镜头时间线 |
| `frontend/src/learning-media/authoring/characters.jsx` | 初中生人物、目光、眨眼、口型和行走动作 |
| `frontend/src/learning-media/authoring/scenes.jsx` | 校园、电话、发音、城市、公园、楼房、采访与旅行情境 |
| `frontend/src/learning-media/authoring/make-audio.py` | 离线配音、时长检测、音量归一化与字幕 cue 生成 |
| `frontend/src/learning-media/authoring/render.mjs` | 校验制作运行时、串行渲染、成片哈希和私有 catalog 生成 |
| `frontend/public/learning-media/english-unit1/v1/` | 仅最终 MP4、双语 VTT、JPG 封面和不含答案的哈希清单 |
| `backend/src/student/animation/english-unit1-catalog.ts` | 生成的可信私有清单：来源、媒体、关卡判定与反馈 |
| `backend/src/student/animation/lesson-animation.types.ts` | 服务端清单、媒体进度与请求类型 |
| `backend/src/student/animation/lesson-animation-progress.ts` | 纯函数的关卡约束与进度变更 |
| `backend/src/student/student-lesson-animation.service.ts` | Journey 权限、来源匹配、事务与幂等回执 |
| `backend/src/student/student-lesson-animation.controller.ts` | 学生 HTTP 边界与请求校验 |
| `backend/src/student/student.module.ts` | 注册上述 controller/service，复用已导入的 Journey |
| `backend/prisma/schema.prisma` 与新增迁移 | 两张媒体记录表及现有 User/Chapter 的关系字段 |
| `frontend/src/modules/lesson-animation.ts` | 公共响应类型、关卡播放器状态与安全位置计算 |
| `frontend/src/api/lesson-animation.ts` | 读取媒体与提交位置/关卡，复用既有 request |
| `frontend/src/composables/useLessonAnimation.ts` | 当前账户/课时版本、保存队列、重试与清理 |
| `frontend/src/views/student/components/LessonAnimationPlayer.vue` | 播放、字幕、题目、确认、继续与来源入口 |
| `frontend/src/views/student/CourseCoach.vue` | 原课时内嵌播放器和折叠教练对话，其他课时保持原视图 |
| `frontend/src/views/student/LearningCourseDetail.vue` | 对Unit1候选课时只读核实动画可用性，允许同版动画进入原课时；保留原hasContent/正式状态 |
| `scripts/local-ci-plan.mjs` 与相应规划测试 | 将本课程明确的媒体资产路径登记为 frontend 影响范围 |

不修改 Dashboard 推荐逻辑、路由表、CourseCoach 的对话模式算法、五步完成判定、正式题库或全站权限。

---

## Task 1：完成全单元成片与来源清单

**Files:** 创建上表中的 `frontend/src/learning-media/authoring/`、媒体资产目录、后端私有 catalog；测试 `frontend/test/lesson-animation-assets.spec.mjs`。

**Interfaces:**

- Consumes：已确认脚本的逐句内容、原 PDF 的上述哈希，以及现有制作运行时目录。
- Produces：`UNIT1_CATALOG`（后端私有常量），下表全部片段的媒体文件、字幕、封面、`media-manifest.json`；`render.mjs --all` 和 `--clip u1-XX` 两个确定性入口。

| clipId | 课时 title | knowledgePointName | scene | physicalPages | optional |
|---|---|---|---|---|---|
| u1-01 | UNIT 1 Here and Now | 单元导学 | school | 10 | false |
| u1-02 | 1-A Section A | K1 现在进行时 | actions | 11、14 | false |
| u1-03 | 1-A Section A | K1 现在进行时 | guessing | 14 | false |
| u1-04 | 1-A Section A | K2 电话邀请与通话用语 | phone | 11～13、89～90 | false |
| u1-05 | 1-A Section A | K3 u 的发音与句子重音练习 | pronunciation | 12 | false |
| u1-06 | 1-B Section B | K4 时区时间问答 | clocks | 15 | false |
| u1-07 | 1-B Section B | K5 同一时刻世界各地的活动描述 | cities | 15～16 | false |
| u1-08 | 1-B Section B | K5 同一时刻世界各地的活动描述 | park | 16 | false |
| u1-09 | 1-OTY Over to You | K6 公寓项目 | flats | 17 | false |
| u1-10 | 1-OTY Over to You | K7 在华留学生学中文 | interviews | 18～19 | false |
| u1-11 | 1-OTY Over to You | null | travel | 80 | true |

- [x] **Step 1：建立覆盖和成片验证。** 测试从私有 catalog 与 public 清单读回实际片段，不以标题字符串冒充成片。

```js
test('Unit 1 ships every scripted clip and playable timed media', () => {
  assert.deepEqual(manifest.clips.map(c => c.id),
    Array.from({ length: 11 }, (_, i) => `u1-${String(i + 1).padStart(2, '0')}`))
  for (const clip of manifest.clips) {
    assert.equal(sha256(readFileSync(publicFile(clip.video))), clip.videoSha256)
    assert.ok(clip.gateMs > 0 && clip.gateMs < clip.durationMs)
    assert.match(readFileSync(publicFile(clip.captions), 'utf8'), /^WEBVTT/)
  }
  assert.equal(manifest.clips.filter(c => !c.optional).length, 10)
  assert.equal(manifest.sourcePdfSha256, SOURCE_PDF_SHA256)
})
```

`publicFile(url)` 只接受 `/learning-media/english-unit1/v1/` 下不含 `..` 的文件；`sha256(bytes)` 使用 node:crypto；常量 `SOURCE_PDF_SHA256` 为全局约束中的 64 位值。

- [x] **Step 2：运行缺文件时的失败检查。** `cd frontend` 后运行 `node --experimental-strip-types --test test/lesson-animation-assets.spec.mjs`，应因目标媒体/catalog 不存在失败。
- [x] **Step 3：录入 11 段场景数据。** 每句台词使用脚本的实际内容，分别指定中文旁白或英文角色、双语字幕和动作；改编与原书范围保留。数据形状固定为：

```json
{
  "id": "u1-02",
  "scene": "actions",
  "lessonTitle": "1-A Section A",
  "knowledgePointName": "K1 现在进行时",
  "physicalPages": [11, 14],
  "optional": false,
  "beats": [
    {"actor": "achen", "action": "volleyball", "voice": "Daniel", "text": "I'm playing volleyball.", "translation": "我正在打排球。", "pauseAfterMs": 2500}
  ],
  "checkpoint": {
    "id": "u1-02-q1", "prompt": "They ___ playing volleyball.",
    "options": [{"id":"a","text":"am"},{"id":"b","text":"is"},{"id":"c","text":"are"}],
    "correctOptionId": "c", "hint": "They 表示他们，应该找哪个搭档？",
    "explanation": "They are playing volleyball. 两个部分都在，句子才完整。"
  }
}
```

`beats` 为每段全部台词，按脚本顺序逐句录入；不把脚本 markdown 正文作为一段旁白。11 段的题干、三个选项、正确项与反馈均按已确认脚本录入。

- [x] **Step 4：制作人物与场景。** 按帧函数 `Avatar({actor,frame,speaking,action})` 与 `Scene({scene,beat,frame})` 组成画面。行走腿部、手部动作、视线与眨眼以 frame 为输入；口型使用实际音频 cue 区间。人物身高比例接近初中生，肩部和四肢更清楚，头部收小，避免沿用前 demo 的幼童比例。phone/clocks/cities/flats 场景必须保留真实物体运动，不用文字页代替。

```jsx
const blink = frame % 127 >= 123
const walking = action === 'walk' ? Math.sin(frame / 5) * 14 : 0
const mouth = speaking ? 3 + Math.abs(Math.sin(frame / 3)) * 8 : 2
// blink、walking、mouth 仅驱动人物，教学文字与题点使用实际 cue。
```

- [ ] **Step 5：离线配音并计算真实时间。** 复用已可用的 Tingting/Daniel/Samantha；逐句 `say -o`，FFprobe 检查 duration>0，FFmpeg 归一化 `loudnorm=I=-17:TP=-2:LRA=7`。不发送台词给外部 TTS。英文按词组读，IPA 只显示在屏幕，不让 TTS 念符号。发音段示范 use/cute、true/ruler、up/cut，并检查可听辨的差异。累计每句时长与跟读间隔得到 cue，题目读完的末帧设 gateMs，答案解释在 gateMs 之后的结尾段。

```python
start_ms = 0
for beat in beats:
    wav = synthesize_local(beat)  # subprocess say → ffmpeg，失败直接终止
    duration_ms = probe_duration_ms(wav)
    beat['startMs'] = start_ms
    beat['durationMs'] = duration_ms
    start_ms += duration_ms + beat['pauseAfterMs']
```

`synthesize_local` 与 `probe_duration_ms` 在 `make-audio.py` 内定义；初版不做超出 1.15× 的配音压缩。句子过长时缩短中文点拨或延长有动作的场景，保持英文正常速度。

- [x] **Step 6：渲染并打包。** 制作运行时固定 Remotion 4.0.354、React/ReactDOM 19.0.0，脚本读取其 package.json 验证版本后使用现有 node_modules；不改应用 package.json。离线 Chrome renderer 使用本机 Chrome。串行渲染 1280×720、30fps、H264/AAC、CRF26，输出 VTT 和 JPG。媒体命名 `u1-XX-<sha256前8位>.<mp4|vtt|jpg>`。单文件不得超过 25MiB，整套媒体不超过 180MiB；超限先降低无关画面细节、复核 CRF27 成片清晰度，再重新生成清单，不跳过大小检查。

```bash
REMOTION_RUNTIME='/Users/daoer/.codex/visualizations/2026/10/01/01a0f7a3-1d39-7333-82b3-e6551007d2f9/unit1-lesson' \
node frontend/src/learning-media/authoring/render.mjs --all
```

运行时 node_modules 链接仅为忽略的本地制作辅助文件，不提交；原始配音与 PDF 不进 public 包。`render.mjs` 校验 metadata、生成 content hash 与后端 TS 常量，public 清单不含 correctOptionId、hint 或 explanation。

- [ ] **Step 7：运行资产检查、看连续片段并自查。** 使用 FFprobe 确认 11 段的 H264/AAC、尺寸、实际时长；每段保存开头/教学中间/题点/结尾帧，并查看连续动作。重点核查 u 发音、make/running/swimming、经典作品词性、纽约 7 a.m.、四名学生身份、英文与字幕一致。修改实际缺陷后只重渲染受影响段。
- [x] **Step 8：提交成片与来源制作源。** 提交上述任务文件，提交说明 `feat: produce Unit 1 animated lessons (#1004)`；不提交 node_modules、原 PDF、原配音或其他任务文件。

## Task 2：建立服务端媒体进度、权限与幂等确认

**Files:** 新建 `backend/src/student/animation/lesson-animation.types.ts`、`lesson-animation-progress.ts`、`student-lesson-animation.service.ts`、`student-lesson-animation.controller.ts`；修改 `student.module.ts`、`backend/prisma/schema.prisma`；新增 `backend/prisma/migrations/20261002220000_lesson_animation_progress/migration.sql`。测试 `backend/test/lesson-animation.service.spec.ts`、`lesson-animation.postgres.integration.spec.ts`。

**Interfaces:**

```ts
type AnimationPosition = { positionMs: number; passed: boolean; attempts: number }
type AnimationProgress = { revision: number; currentClipId: string | null; clips: Record<string, AnimationPosition> }
type AnimationCommand = {
  commandId: string; catalogVersion: string; clipId: string; expectedRevision: number
} & ({ kind: 'progress'; positionMs: number } | { kind: 'checkpoint'; optionId: string })
type AnimationWriteResult = {
  progress: AnimationProgress; correct?: boolean; feedback?: string
}
// CatalogClip = 可信私有清单中的一个片段，包含 durationMs/gateMs/checkpoint。
function clampAnimationPosition(clip: CatalogClip, passed: boolean, positionMs: number): number
function reduceAnimationCommand(clip: CatalogClip, saved: AnimationPosition, command: AnimationCommand): AnimationPosition
// StudentLessonAnimationService
read(input: { learnerId: number; lessonId: number }): Promise<AnimationLesson | null>
write(input: { learnerId: number; lessonId: number; command: AnimationCommand }): Promise<AnimationWriteResult>
```

`AnimationLesson` 包含 catalogVersion、lessonRef、public clips、source 和 progress；public clip 只含题干、选项、媒体 URL、源页、时长和题点，不返回私有答案。null 表示已授权课时没有匹配动画。

- [x] **Step 1：写权限、绕关卡、重试与隔离测试。** 建立 `animationFixture({learnerId,lessonId,sourceHash,sourceStatus})`，固定返回一个有活跃来源绑定的课时与一个 gate=10000/duration=15000 的片段，两个学生使用不同记录。Fixture 的 lessonId 使用 92735，不沿用本地 735。

```ts
test('server clamps an unsolved seek and judges checkpoints itself', async () => {
  const f = animationFixture({ learnerId: 8, lessonId: 92735 })
  await f.write({ kind: 'progress', positionMs: 14999 })
  assert.equal(f.saved().clips['u1-02'].positionMs, 10000)
  const wrong = await f.write({ kind: 'checkpoint', optionId: 'a' })
  assert.equal(wrong.correct, false)
  assert.equal(wrong.progress.clips['u1-02'].passed, false)
  const right = await f.write({ kind: 'checkpoint', optionId: 'c' })
  assert.equal(right.correct, true)
  assert.equal(right.progress.clips['u1-02'].passed, true)
})
```

额外用例：同一 commandId+同一请求重复只累加一次；同 key 不同指纹拒绝；stale revision 不写入；事务回执创建失败进度也回滚；wrong sourceHash/status/null/多重绑定不启用；其他 learner 读不到当前进度；非有限/负数/越界 position 和未知 option/clip 拒绝；已 passed 的片段回看不撤销通过。

- [ ] **Step 2：运行失败测试。** `cd backend` 后运行 `node --test --require ts-node/register test/lesson-animation.service.spec.ts`，应因服务模块不存在失败。
- [x] **Step 3：新增仅媒体用途模型与迁移。** 两个模型字段如下；在 User/Chapter 增加对应关系数组，不能改已有模型字段含义。

```prisma
model LessonAnimationProgress {
  id             Int      @id @default(autoincrement())
  learnerId      Int      @map("learner_id")
  lessonId       Int      @map("lesson_id")
  catalogVersion String   @map("catalog_version") @db.VarChar(100)
  revision       Int      @default(0)
  currentClipId  String?  @map("current_clip_id") @db.VarChar(30)
  clips          Json     @default("{}")
  updatedAt      DateTime @updatedAt @map("updated_at")
  learner        User     @relation(fields: [learnerId], references: [id], onDelete: Cascade)
  lesson         Chapter  @relation(fields: [lessonId], references: [id], onDelete: Restrict)
  receipts       LessonAnimationCommandReceipt[]
  @@unique([learnerId, lessonId, catalogVersion])
  @@map("lesson_animation_progress")
  @@schema("public")
}
model LessonAnimationCommandReceipt {
  id                 Int      @id @default(autoincrement())
  progressId         Int      @map("progress_id")
  commandId          String   @map("command_id") @db.VarChar(80)
  requestFingerprint String   @map("request_fingerprint") @db.Char(64)
  response           Json
  createdAt          DateTime @default(now()) @map("created_at")
  progress           LessonAnimationProgress @relation(fields: [progressId], references: [id], onDelete: Cascade)
  @@unique([progressId, commandId])
  @@map("lesson_animation_command_receipts")
  @@schema("public")
}
```

迁移只 CREATE 两表、唯一索引及上述外键；不含既有表 UPDATE/DELETE/DROP，不手工改教材版本。Prisma validate/generate 使用该工作区 schema。

- [x] **Step 4：实现来源与权限读取。** 注入公开 `LEARNER_COURSE_JOURNEY`，先 `journey.read({view:'lesson',actorRef:'student:'+learnerId,lessonRef:'lesson:'+lessonId})`。读 active 的课时 binding/documentVersion，要求 ready、源哈希一致、Unit 1 父路径与对应 lessonTitle 一致；现有知识点名称唯一匹配时返回实际 ID。版本/路径不符返回 null，不根据数字 ID 或仅标题启用。source 返回实际 documentId/documentVersionId/physicalPages；同版原 PDF 继续走既有 `sources/:documentId/access-url?fileHash=...&documentVersionId=...`。
- [x] **Step 5：实现事务写入。** 校验 commandId、version、clip、revision>=0、位置与 optionId。先在当前 owner 的 progress 下查命令回执，比较 SHA-256 指纹并返回已保存响应；再核对 revision。首次写入 createMany(skipDuplicates) revision=0 后读取记录，updateMany 在 learner/lesson/version/revision 条件下原子领取新 revision，更新安全 clips 投影并写回执，任何失败整笔回滚。指纹覆盖 kind、clip、version、position 或 option 的实际请求，但回执不保存原始选项。

```ts
const limit = saved.passed ? clip.durationMs : clip.gateMs
const requestedMs = command.kind === 'progress' ? command.positionMs : saved.positionMs
const safePosition = Math.min(requestedMs, limit)
const correct = command.kind === 'checkpoint'
  && command.optionId === clip.checkpoint.correctOptionId
const next = { ...saved, positionMs: safePosition,
  passed: saved.passed || correct,
  attempts: saved.attempts + (command.kind === 'checkpoint' ? 1 : 0) }
```

新清单版本读取默认 revision=0/空进度，不继承旧答案；旧记录保留。只持久化媒体投影，不写任何正式学习或题库记录。

- [x] **Step 6：注册 HTTP。** `@ActiveRole('student')`，`@Controller('student/learning-lessons/:lessonRef/animation')`，GET read、POST progress、POST checkpoint。不接受额外 learnerId、passed、correct 等客户端权威字段。`lessonRef` 必须 `lesson:[1-9]\d*`，req.user.id 为安全正整数；复用 `throwLearningCoreHttpException`。响应 private,no-store。
- [x] **Step 7：通过单测和真实数据库原子性测试。** Postgres 测试只使用项目临时隔离回归库，校验重复键、不同学生、并发 revision 只有一个成功、回执失败回滚；不在 staging 或生产安装测试触发器。正式 partial CI 的 backend 已有隔离数据库入口包含这项测试，缺少测试库时如实标记，不能把 skip 写成通过。
- [x] **Step 8：提交。** `feat: persist source-bound lesson animation progress (#1004)`，仅提交本任务 backend 与迁移文件。

## Task 3：实现可暂停确认的播放器

**Files:** 创建 `frontend/src/modules/lesson-animation.ts`、`frontend/src/api/lesson-animation.ts`、`frontend/src/composables/useLessonAnimation.ts`、`frontend/src/views/student/components/LessonAnimationPlayer.vue`；测试 `frontend/test/lesson-animation-player.spec.mjs` 与 `lesson-animation.browser.integration.spec.mjs`。

**Interfaces:**

```ts
type AnimationPlayerPhase = 'watching' | 'question' | 'feedback' | 'continuing' | 'ended'
type AnimationPlayerState = { phase: AnimationPlayerPhase; selectedOptionId: string | null; passed: boolean }
function safeAnimationTime(clip: PublicAnimationClip, passed: boolean, requestedMs: number): number
function selectAnimationOption(state: AnimationPlayerState, optionId: string): AnimationPlayerState
function receiveAnimationFeedback(state: AnimationPlayerState, correct: boolean): AnimationPlayerState
// API 与 Task 2 HTTP 形状一致，commandId 由客户端生成后在重试期间保持不变。
lessonAnimationApi.read(lessonRef: string): Promise<AnimationLesson | null>
lessonAnimationApi.progress(lessonRef: string, command: AnimationCommand): Promise<AnimationWriteResult>
lessonAnimationApi.checkpoint(lessonRef: string, command: AnimationCommand): Promise<AnimationWriteResult>
useLessonAnimation(lessonRef: Ref<string>): { lesson, saving, error, savePosition, confirmOption, retrySave, flush }
```

Vue 组件 props 为 `lesson: AnimationLesson` 与 `saving:boolean`；发出 `position`、`checkpoint`、`source`、`ask-coach` 事件；主页面用 composable 执行服务端保存，组件不伪造通过状态。

- [ ] **Step 1：写关卡状态测试。**

```js
test('choosing and receiving success do not start playback', () => {
  const selected = selectAnimationOption(
    {phase:'question',selectedOptionId:null,passed:false}, 'c')
  assert.equal(selected.phase, 'question')
  assert.equal(selected.passed, false)
  const saved = receiveAnimationFeedback(selected, true)
  assert.equal(saved.phase, 'feedback')
  assert.equal(saved.passed, true)
})
test('seeking cannot escape an unsolved checkpoint', () => {
  assert.equal(safeAnimationTime({gateMs:10000,durationMs:15000}, false, 14900), 10000)
  assert.equal(safeAnimationTime({gateMs:10000,durationMs:15000}, true, 14900), 14900)
})
```

补充正确保存失败不能变成 passed、错误反馈可改选、恢复不能越关卡、旧账户或旧课时的迟到响应不得改新页。运行 `node --experimental-strip-types --test test/lesson-animation-player.spec.mjs` 确认新模块缺失时失败。

- [x] **Step 2：实现 API 与保存队列。** 使用已有 request 的认证和错误结构，限制 lessonRef，解码 public clips 不接收答案字段。捕获/订阅既有 auth-session epoch；路由或账户变更时取消加载、清空 state、暂停 video、移除保存计时器和监听。位置保存与确认串行：确认前 flush 已有位置，expectedRevision 使用队列内最新成功值。超时重试同 commandId；409/source_version_changed 重读并显示“进度已更新”，保持视频暂停，不能静默覆盖另一标签的答案。
- [x] **Step 3：实现 video 与关卡。** 使用原生 video `playsinline`、metadata preload、VTT，组件只保留播放、进度、倍速和来源。`seeking/timeupdate/play` 与可用的 `requestVideoFrameCallback` 都调用同一安全时间函数；未通过时定位 gate 并 pause。收到服务端正确反馈后仍 pause，只有“继续”按钮显式调用 video.play。继续后播放视频里的解释结尾，再展示“下一段”。

```ts
function guardVideoTime() {
  const safeMs = safeAnimationTime(clip, state.passed, video.currentTime * 1000)
  if (!state.passed && safeMs >= clip.gateMs) {
    video.pause()
    video.currentTime = clip.gateMs / 1000
    state.phase = 'question'
  }
}
```

已通过片段可拖动回看；错误反馈给线索并可回听题点前 8 秒。所有选项均可键盘选择，单个主要按钮显示“确认答案/正在保存/继续”；无选项时不能确认。倍速使用五个固定值，设置 playbackRate/defaultPlaybackRate 与 preservesPitch，切段保持速度，首选播放由学生手势触发。

- [x] **Step 4：分别实现双端布局。** 手机动画下显示可读的当前双语字幕，题目和主操作顺序排列，点击目标>=44px。长英语可换行，caption 区 font>=16px，320px 无横向溢出。桌面媒体占主区域，暂停题在相邻阅读区，视频与按钮无需寻找；不把手机布局等比放大。reduced motion 下减少 UI 装饰动画，视频保留暂停能力。
- [x] **Step 5：实现同版来源入口。** “教材来源 · 第 x 页”用 Task 2 返回的实际 documentId/versionId/hash 调既有 access-url；在带页码的 PDF 预览打开 `#page=<physicalPage>`，源票据失效可重新申请。正文说明 AI 整理/示范配音；不把内部哈希和进度数据库名放入学生流程。
- [ ] **Step 6：跑模块单测与真实媒体浏览器组件测试。** 浏览器测试用已打包的 MP4 播放，模拟 API 只验证组件合同，不算真实后端验收。检查 2× 到 gate、错选确认、重选正确确认仍暂停、继续才播放、已通过回看、source 调用、网络失败和五种 viewport；保存截图。既有 `course-coach.spec.mjs` 也要通过。
- [x] **Step 7：提交。** `feat: add interactive lesson animation player (#1004)`。

## Task 4：嵌入当前课程教练与真实入口

**Files:** 修改 `frontend/src/views/student/CourseCoach.vue`；补充 `frontend/test/today-learning.browser.integration.spec.mjs`、`frontend/test/lesson-animation.browser.integration.spec.mjs`、`frontend/test/mobile-account-navigation.browser.integration.spec.mjs`。

**Interfaces:** 消费 Task 3 composable/player；`lessonRef = computed(() => 'lesson:' + route.params.id)`；现有 CourseCoach transport/session/mode API 全部保留。产出既有今日学习、课程目录和直接课时地址共用的动画接续。

- [x] **Step 1：写入口与非目标回归用例。** 现有 `/student/lesson/735?from=today&planTaskRef=...` 和课程目录 `returnTo` 进入同一播放器；使用 fixture 的动态课时编号验证不靠735写死。非 Unit 1 返回 null 时不出现空动画卡、不改变原 coach-modes。视频练习不请求五步完成、正式测评或计划完成 API。

```js
assert.equal(new URL(page.url()).pathname, `/student/lesson/${fixtureLessonId}`)
assert.equal((await page.$$('[aria-label="动画课堂"]')).length, 1)
assert.equal(state.formalCompletionCalls, 0)
```

浏览器自动化继续使用已有 puppeteer，不增加新的浏览器测试依赖。

- [x] **Step 2：嵌入播放器。** 原 load() 的 lessonId 校验和 session epoch 保留；动画 GET 与课时加载并行，动画不等 AI 开场消息完成才展示。匹配时默认显示动画教学区，原消息流和输入框放入可打开的“问问教练”区；打开后仍为同一 session，保持 draft、mode 和 messages。切换原模式可打开教练区，不创建新 session 或重发开场。

```vue
<LessonAnimationPlayer v-if="animation.lesson.value"
  :lesson="animation.lesson.value" :saving="animation.saving.value"
  @position="animation.savePosition" @checkpoint="animation.confirmOption"
  @ask-coach="coachExpanded = true" />
<details v-if="animation.lesson.value" :open="coachExpanded"
  @toggle="coachExpanded = ($event.target as HTMLDetailsElement).open">
  <summary>问问教练</summary>
  <!-- 现有对话和输入载体放在此处，不复制第二份 session。 -->
</details>
```

details 的 `:open` 与 `@toggle` 同步布尔值。将消息/输入的共同片段放到条件布局内，若需要提取只提取本页实际共享内容，不重构其他教练页面。

- [x] **Step 3：处理媒体失败与导航。** 匹配失败沿用原页；媒体失败保留重试/原教练，不显示已学完。页面返回先 flush 实际进度，再沿原 `returnTo` 和课程返回规则；from=today 时增加明确“返回今日学习”动作，保留 planTaskRef 不写完成。路由变更和账户变化暂停并释放旧 clip。
- [x] **Step 4：回归原始功能。** 现有教练开场、模式切换、输入草稿、长对话、请求失败重试和手机版返回课程继续通过；动画嵌入后只改目标课时。验证刷新同一路由能回到服务端最后片段与安全位置。
- [x] **Step 5：提交。** `feat: integrate Unit 1 animation into course coach (#1004)`。

## Task 5：本地真实路径验收与自行优化

**Files:** 新增 `docs/acceptance/2026-10-02-english-unit1-animation.md`，截图/媒体检查记录保存任务 artifacts；修复仅回写 Task 1～4 的实际相关文件。

**Interfaces:** 使用 Task 1～4 的真实服务与数据库，不 mock 教材绑定、登录、保存或恢复。输出逐课时/逐片段和五种尺寸证据、已测范围和限制。

- [x] **Step 1：核对本地运行代码与数据根。** 运行 `bash scripts/local-staging.sh status`，读实际 process 工作目录和 `.local-staging` realpath，确认 55433/xiangyang_staging、3011、5181。只有运行代码能更新到本任务提交且不打断其他正在验收的工作时，才能走正式 start 钩子；不自行启动第二套完整服务，不自动 sync。依赖安装只在本任务 backend/frontend 进行，不能复制别的 schema 对应 Prisma client 冒充当前生成物。
- [x] **Step 2：在隔离环境应用本任务迁移。** 先核验数据库身份与当前迁移记录，通过 Prisma migrate deploy 只追加两张新表，再读回实际表/索引。课程、知识点、现有绑定和原文件不做批量更新。
- [x] **Step 3：登录真实学生账户从实际入口进入。** 课程目录进入四个 Unit 1 课时，当前学习计划中有该课时任务时也从今日学习实际点击；没有任务时如实记录“不存在该今日任务”，不能编造任务或将直链访问写成首页验收。打开全部11段的实际媒体；逐段走错选、确认、正确重选、继续；保留状态与图像证据。
- [x] **Step 4：验收持久化、隔离与双端。** 实际播放→暂停→退出→重进、刷新、登出再登录应恢复；另一个授权测试账户不读到前者进度；并发标签的旧 revision 应暂停并重读。320/390/430、1024/1440px 操作返回、字幕、倍速、题目与来源预览，检查横向溢出/遮挡。
- [ ] **Step 5：自行审查教学效果并修正。** 连续播放各段，检查是否有念文字页、人物过幼、无关动作、字幕太多、反馈太长或流程多主按钮；按实际缺陷修正脚本/画面/交互，重渲染对应段并更新哈希、重新跑受影响用例。发音或内容无法确认的项保留明确限制，不以静帧通过代替听查。
- [x] **Step 6：写验收回执并提交。** 写清实际登录入口、版本、课时、全部媒体检查、数据读回和未覆盖项；不给人代写 /accept。`test: verify Unit 1 animation learning path (#1004)`。

## Task 6：部分 CI、PR、正式发布与线上复验

**Files:** 修改 `scripts/local-ci-plan.mjs`、`scripts/test/local-ci-plan.spec.mjs`，记录 #1004 与正式验收文档。应用之外的发布 workflow 不改变。

**Interfaces:** 既有 default partial CI、verified-pr、生产 workflow 与 `https://xiangyang.rippa.com`；输出对应完整 main SHA 的成功证明和真实线上路径。

- [x] **Step 1：登记明确媒体影响范围。** 为本课程 public 路径映射到 frontend，并将两项动画浏览器测试登记到既有正式 browser suite；独立播放器用临时前端组件服务，原生课时入口使用发布构建预览。媒体映射仅接受 MP4/VTT/JPG 和 media-manifest.json，任意其他未知 public 文件继续阻断，不放宽全站未知文件。

```js
if (/^frontend\/public\/learning-media\/english-unit1\/v[1-9]\d*\/(?:u1-\d{2}-[a-f0-9]{8}\.(?:mp4|vtt|jpg)|media-manifest\.json)$/.test(file)) return ['frontend']
```

规划测试包括本路径→frontend、源代码+媒体+schema+规划器→backend/frontend/config、其他未知 public 文件仍 full/blocked；不删除所需模块测试或伪造 CI 状态。该任务数据库迁移影响 backend，前端入口和媒体影响 frontend，规划器影响 config；OCR/gateway 没有本次修改。

- [ ] **Step 2：提交稳定代码后只执行一次默认入口。** 先 `git diff --check`、确认工作区干净，再 `bash scripts/local-ci.sh --plan` 读实际完整树范围，随后 `bash scripts/local-ci.sh`。失败时主动读日志，先修复并跑失败用例；新提交的发布证明按入口要求生成，不把中断/失败/skip 当成通过。不运行 full。
- [ ] **Step 3：创建正式 PR。** 用正文文件写最终行为、数据库窄表、来源映射、验证范围、未完成线上事项和 `关联 #1004`，执行 `bash scripts/verified-pr.sh create "七年级英语第一单元动画课堂接入今日学习" <正文文件>`，成功后调用 attach_artifact；任一步失败停止后续动作并修复。
- [ ] **Step 4：按既有发布请求完成合并与精确版本验证。** 使用 `bash scripts/verified-pr.sh merge <PR编号>`，确认实际 head 与最新 main，锁定 match-head-commit；合并后的 main 完整40位SHA另行 local-ci 验证并登记。合并/发布本身不作为 Issue 人工验收。
- [ ] **Step 5：按正式 workflow 发布。** 核对 origin/main 最新SHA及对应 local-ci 成功，触发 `.github/workflows/deploy-production.yml`，参数 `commit_sha=<完整SHA>`、`voice_input_audience=keep`。现有入口先数据库备份再迁移和应用发布。若当前 main 被其他发布改变，重新核对差异与证明，不部署旧SHA、不改为任意 SSH 写入。
- [ ] **Step 6：线上专项验收。** 登录实际目标学生，从课程目录和实际存在的今日任务进入；确认生产匹配同哈希原书和四个课时，检查11段实际文件可播放/Range，答题确认后继续、倍速、退出保存恢复、教练对话及来源页。记录完整SHA、部署run、实际路径、至少手机/电脑截图。失败停止推广，保留旧版本和证据，仅使用已核实的项目恢复边界。
- [ ] **Step 7：交付阿磊并更新 Issue。** 给现有服务器入口、视频/流程变化、实际验证和限制；不发送给别人、不请求外部试评、不自动关闭 #1004。只有实际请求范围全部通过才写“已完成并上线可用”。

## 计划自查

- 来源、脚本、人物、英文讲解和完整单元：Task 1；正式成绩边界、权限、版本、幂等、保存恢复：Task 2。
- 倍速、确认/继续、快进关卡、字幕、双端、来源：Task 3；实际今日学习/课程目录入口、原对话与返回：Task 4。
- 真实状态、自行优化、完整四课时和11片段、双端证据：Task 5；实际部分CI、正式PR/发布和生产复验：Task 6。
- 默认入口事实与空正式题库已体现在设计 v2，本计划不依赖空题库、不借用未进入的五步事件。
- 共享类型与函数名在相邻 Task 的 Interfaces 一致；媒体 revision 与原有课程/对话 revision 分开。
- 当前仅有计划与设计文档，所有执行 checkbox 未勾选。阿磊确认修订设计和本计划后，由当前任务直接执行。

## 执行回执（2026-10-02，发布前）

- 成片制作完成：11段，17分28秒，63.70MiB；媒体版本 `unit1-v1-c5e9aa26dec9a38f`，最终资产与私有清单一致。Task 1 Step 5/7 的离线配音、时间检测、codec和动作帧复核已做；发音主观听查尚未确认，完整连续听看不以静帧冒充，所以保留未勾选。
- Task 2/3 的业务实现早于其完整测试，未执行计划中的“模块不存在”失败阶段，相关复合步骤保持未勾选。资产缺文件的初始失败检查确实执行。后端首次并发请求在真实回归库暴露 P2002，已改为 createMany(skipDuplicates) 并通过同请求并发、CAS争用、隔离和回执失败回滚。
- 已提交制作源/资产 `dc134534`、后端 `5bf07a73`、播放器 `b848ed05`、课时接入 `dcbae02e`。原教练单测及320/390/430/1024/1440px组件浏览器检查已通过；后端来源、进度事务与前端组件合同的证据分别记录，不能拼接为真实HTTP端到端验收。
- 任务私有55435数据库来自现有本地隔离库的只读快照，已追加本任务两张媒体表。真实Journey/绑定/知识点读取及11段服务命令通过，正式学习记录数量未变；这只是数据库组件验证。第二套完整服务尚未启动；后续已核对原共享发布任务结束、另两项验收使用各自端口，将复用批准的5181环境，不需要独立实例例外。
- 正式课程/今日任务入口、来源预览、登出恢复、真实双端与生产验证，以及最终partial CI、PR、合并与发布均仍待完成。详见 `docs/acceptance/2026-10-02-english-unit1-animation.md`。

- 首轮partial CI迁移门禁失败已主动停止；临时升级库补入动画实际迁移、schema显式map PostgreSQL63字符实际索引名后，原六组拍题事务/HTTP门禁通过。无成功证明，不将取消记录当通过。

- 真实目录首次失败：四课时hasContent=false，按钮disabled。已在Issue先记录必要范围修正，现有目录只读核实动画可用性，原业务内容/审核/完成条件保留；需要重新通过目录真实路径，不能用直链代替。

- 真实原教练材料目录返回空时，动画内不显示无效的问教练动作；原教练区保留重试并准确提示资料暂缺，最后片段使用“再看一遍”。资料可用时保留原会话、模式及草稿。仅修正动作可用性，不改资料审核/绑定和正式完成规则。实测记录见Issue #1004 comment-5956497402；完整路径将从干净提交重跑。

- 2026-10-03：干净应用提交dd033671的完整真实本地运行exit0，11段、五尺寸、五倍速、暂停/退出/刷新/重登恢复、双标签CAS、来源PDF及另一学生隔离通过，无正式完成请求/pageerror。现有今日计划无本单元任务不编造；原教练资料为空，只验证准确可用性降级，保留真实AI对话与主观听查限制。证据与版本见验收文档。
