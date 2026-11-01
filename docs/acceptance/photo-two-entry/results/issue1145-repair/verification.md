# #1145 拍题试用问题修复证据

第一轮受测版本：`2eed06807d500cb44865f2a69eb817610327f908`，tree `9d4700995410d6b4102fc1d28b8f2e1ab9ca1f9c`，基线 `efb0c73fd626262f7882e5610ea684ef0ac68cb1`。当前交付版本及审核后补修证据见末节。
命令：`bash scripts/local-ci.sh`；自动规划 `partial`，组件 `backend-student-learning,frontend-photo-study`。报告：`.runtime/local-ci/20261101-150059-90669`。其他无关业务、网关与全量 CI 未执行。

## 精确复现与修复

同一合成输入在基线和当前真实源码最小探针中的原始结果：

```json
{"oldACD":false,"newACD":true}
{"oldBusy":[true,false],"newBusy":[]}
{"oldOptionOccurrences":2,"newOptionOccurrences":1,"sourceUnchanged":true}
{"explicitSaveLocked":true,"submittedBatchRevision":2}
```

前两项通过 `git show` 读取旧校验器/位置保存函数，与当前函数在相同 VM 绑定下执行。第三项用实际旧/新 Vue 模板编译为 SSR，执行相同合成题；文本格式器与选项有效性以确定性替身绑定，只检查重复预览，不代表完整旧浏览器红绿对照。显式保存探针核对等待位置回执期间锁定提交及使用新批次版本。它们均是定位证据，实际用户路径由以下浏览器和真实后端验证。

## 测试输入边界

真实 Vue/Chrome、Nest Controller、Runner、业务服务、隔离 PostgreSQL；身份、题图、上游模型响应为合成夹具，无真实学生数据或生产数据库读取。受控 ASR 证明录音上传、回填、发送与草稿保护，不证明真实模型/ASR质量、速度。线上实际试卷仍需阿磊发布后试用；Issue 不自动关闭。

主要文件 SHA256：

```text
d84abc326bfc2164449ba44b7c40b55a85375a906c034af285f3ec4a9a924a19 backend/src/student/photo-study/photo-choice-options.ts
b34fd56c0683f0be4d253f1b9068303c0f36f71ae355506f249506af71aee171 frontend/src/components/photo-study/PhotoWholePageReview.vue
2b060714327033107e989dfb9715da1a45e7a53858099b6bd2a400a2fe2bcab5 frontend/src/views/student/PhotoStudy.vue
37b4024ca1d8f450453d56f8ef1e79cf3e18d210779226f41fa09cf09a725e84 backend/test/photo-page-agent.browser.postgres.integration.spec.ts
b71baf9a345276dbde105ec4129d18c27a114658be3187ae6c21887d3645ecc1 frontend/test/photo-agent.browser.integration.spec.mjs
```

## 失败闭环

早期验证先纠正 PostgreSQL 夹具的期望值（存储保留紧连 `AB`，不能还期望 `A,B`），随后修正受控 HTTP 暂停回调的 TypeScript 类型。第一次完整浏览器结果 354/359：新增五档第二次等待位置请求超时；改为与服务器已确认位置不同后，手机三档通过，357/359。电脑两档当时 900px 高度能容纳完整合成题，根本没有可滚动空间，触发断言及关闭页面时的未处理请求等待；当前改为 650px 高度，实际产生滚动，保留不同位置断言。所有失败/取消报告留存，均未签作通过；业务源码自 `e158f1df` 后没有变化。

## 第一轮正式执行结果

统一入口退出码 0。后端学生学习：983 项，937 通过，46 项按既有拆分规则转独立专项（不是本轮新跳过），失败 0；前端单测 330/330；浏览器 359/359，失败/跳过/取消均为 0。隔离数据库浏览器 gate 也通过。本机报告保留原始分类日志；以下摘录对应上述受测提交。本证据提交仅添加本文件和合成截图，不更改受测业务或测试。

```text
PASS repository-safety (11s)
PASS install-backend (0s)
PASS install-frontend (0s)
PASS prisma (2s)
PASS photo-study-migration (102s)
PASS backend-student-learning (204s)
PASS backend-build (1s)
PASS install-frontend (0s)
PASS frontend-student-learning (5s)
PASS frontend-build (1s)
PASS student-learning-browser (506s)
PASS core-learning-browser-postgres (62s)
ok 51 - compact multi-choice collection and duplicate-free preview survive a pending position save 320px
ok 52 - compact multi-choice collection and duplicate-free preview survive a pending position save 390px
ok 53 - compact multi-choice collection and duplicate-free preview survive a pending position save 430px
ok 54 - compact multi-choice collection and duplicate-free preview survive a pending position save 1024px
ok 55 - compact multi-choice collection and duplicate-free preview survive a pending position save 1440px
ok 56 - an explicit edit save locks its submitted draft while waiting for the position revision
ok 57 - a changed learner cannot resume collection after a held background save
ok 58 - preview keeps unmatched option text and trailing unique conditions
ok 149 - 拍题开放题语音仅回填讨论草稿，填入题卡后显式提交才获得完成资格
ok 310 - 错题语音超限保留全文并禁止按钮和回车发送，缩短后恢复
ok 311 - 错题辅导无语音提示保留草稿并可重录 320
ok 312 - 错题辅导无语音提示保留草稿并可重录 390
ok 313 - 错题辅导无语音提示保留草稿并可重录 430
ok 314 - 错题辅导无语音提示保留草稿并可重录 1024
ok 315 - 错题辅导无语音提示保留草稿并可重录 1440
ok 316 - 错题教练按住空格录音，松开经真实 multipart 上传回填草稿
ok 317 - 错题辅导语音连接失败可重试，草稿保留并恢复录音与手动发送
ok 318 - 错题教练横屏手机触摸录音贴合输入区并回填草稿
ok 339 - 防回归：错题与拍题辅导只保留输入框语音入口，不得重加按住说话按钮
ok 340 - 拍题辅导无语音提示保留草稿并可重录 320
ok 341 - 拍题辅导无语音提示保留草稿并可重录 390
ok 342 - 拍题辅导无语音提示保留草稿并可重录 430
ok 343 - 拍题辅导无语音提示保留草稿并可重录 1024
ok 344 - 拍题辅导无语音提示保留草稿并可重录 1440
ok 345 - 拍题四步复用语音模块，连续空格录音回填草稿并仅手动发送
ok 346 - 拍题输入框在双主题手机、电脑和横屏均可录音回填且不自动发送
ok 347 - 拍题空格录音结束后转写期间失焦仍保留回填
ok 348 - 拍题手机输入框取消、切阶段和离页均不上传旧录音
ok 349 - 拍题输入框语音在加载、不可用、忙和历史状态不误录音
ok 350 - 拍题四步长按回填，录音中切换阶段取消并保留原阶段草稿
ok 351 - 拍题语音超过4000字保留全文、阻止发送，缩短后恢复
ok 353 - 拍题语音连接失败可直接重试恢复，原文字草稿不丢失
TAP version 13
# [Nest] 12465  - 11/01/2026, 3:15:22 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# Subtest: whole-page intake on five widths and two themes: real browser upload, verified model tools, correction, reload, review, collect and original image
ok 1 - whole-page intake on five widths and two themes: real browser upload, verified model tools, correction, reload, review, collect and original image
  ---
  duration_ms: 25824.314875
  type: 'test'
  ...
# single-fast real HTTP/PostgreSQL 390px garden: one persisted V2 candidate, source/card read back, no auto collection
# single-fast real HTTP/PostgreSQL 1440px smart-blue: one persisted V2 candidate, source/card read back, no auto collection
# garden 320px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /private/tmp/xiangyang-1145-review/artifacts/core-learning/photo-page-agent
# garden 390px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /private/tmp/xiangyang-1145-review/artifacts/core-learning/photo-page-agent
# garden 430px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /private/tmp/xiangyang-1145-review/artifacts/core-learning/photo-page-agent
# garden 1024px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /private/tmp/xiangyang-1145-review/artifacts/core-learning/photo-page-agent
# old question: actual browser -> original image -> Agent -> review -> reload, original answer and coaching JSON retained; provider response synthetic
# garden 1440px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /private/tmp/xiangyang-1145-review/artifacts/core-learning/photo-page-agent
# smart-blue 390px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /private/tmp/xiangyang-1145-review/artifacts/core-learning/photo-page-agent
# smart-blue 1440px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /private/tmp/xiangyang-1145-review/artifacts/core-learning/photo-page-agent
# compact ACD: actual Runner/HTTP/PostgreSQL recognition, duplicate-free preview, stable controls during held position save, collection and authoritative answer readback passed
# mixed ready/uncertain pages: real manual rectangle, recognition, collection, final correct/excluded review, completion and refresh passed
# real Controller collection guards: unreviewed and edited-after-review commands rejected with no formal wrong-question writes
# {"boundary":"real-http-duplicate","status":200,"batchId":"5faab8c5-c189-463c-b8f3-cb4ede52408d","targetNotebookId":4,"result":[{"candidateId":"97f5133b-dd2c-41f5-b4b0-5352ca985d43","wrongQuestionId":10,"error":null}]}
# {"boundary":"real-http-duplicate","status":200,"batchId":"4708b997-1f09-4ae1-aeab-da7b145aea6c","targetNotebookId":5,"result":[{"candidateId":"dde06d91-d3b1-4a5c-9f94-b3fb55b030d4","wrongQuestionId":null,"error":"已有相同题目，请保留原记录并排除此候选"}]}
# {"boundary":"real-http-duplicate","status":200,"batchId":"c5720b99-085b-4f45-ab8b-d6a82a2baced","targetNotebookId":5,"result":[{"candidateId":"6a716bdd-fe90-4ecd-b906-5ecdb2671f83","wrongQuestionId":11,"error":null}]}
# {"boundary":"real-http-duplicate","status":200,"batchId":"6123b9d2-dc5b-4023-a053-ffd5bea3ac40","targetNotebookId":5,"result":[{"candidateId":"2d8fe8f6-1225-449f-bedc-b223cb0369d7","wrongQuestionId":12,"error":null}]}
# {"boundary":"real-http-duplicate","status":200,"batchId":"ea52065e-6ea7-4e3f-b3b2-764c8e9fdaf0","targetNotebookId":4,"result":[{"candidateId":"1aa53eb1-e05c-4bec-8a2a-be82ae4a0e1a","wrongQuestionId":13,"error":null}]}
# {"boundary":"real-http-duplicate","status":200,"batchId":"a1247813-2100-4167-aee0-d973f1796b5d","targetNotebookId":5,"result":[{"candidateId":"4139f4eb-84dc-48dc-b79f-4fc9db18e17d","wrongQuestionId":null,"error":"已有相同题目，请保留原记录并排除此候选"}]}
# {"boundary":"real-http-duplicate","status":200,"batchId":"69e784be-409e-412a-8af3-160604b9ddd8","targetNotebookId":5,"result":[{"candidateId":"e3c78532-079c-4335-b3e3-d942c8dd80ad","wrongQuestionId":null,"error":"已有相同题目，请保留原记录并排除此候选"}]}
# {"boundary":"real-http-duplicate","status":200,"batchId":"c21dc7ca-e9f2-4a7d-a4b0-ec5c3bbaa02e","targetNotebookId":5,"result":[{"candidateId":"bf25a995-a8d3-432f-99a4-288df025cd3a","wrongQuestionId":null,"error":"已有相同题目，请保留原记录并排除此候选"}]}
# real HTTP duplicate verification: cross-batch/book and changed answers rejected; original/candidate unchanged; explicit exclusion completes; changed symbols/options remain distinct; concurrent requests create exactly one record; PostgreSQL and GET projections read back
1..1
# tests 1
# suites 0
# pass 1
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 34855.226417
```

断言覆盖：五种宽度每项仅显示一次，编辑/提交源保持原题；暂停实际位置请求时按钮可用，可进入修改且回执不覆盖临时草稿；第二次真正改变滚动位置后点击统一收录，位置回执前不发送 review/collect，释放后成功、ACD 原样保留；显式修改保存即时锁定并刷新回读；身份变化停止迟到写入；额外条件不被裁掉。实际 Runner 经 Controller 和 PostgreSQL 完成识别、暂停位置、收录与源题/答案权威回读。

## 实际截图

截图来自当前受测版本与合成夹具；桌面 650px 高度为滚动现场，部分下方控件处于视口外，其可操作性由同场景实际点击/断言验证。

![320px 后台保存现场](collection-stable-320.png)

![390px 后台保存现场](collection-stable-390.png)

![430px 后台保存现场](collection-stable-430.png)

![1024px 后台保存现场](collection-stable-1024.png)

![1440px 后台保存现场](collection-stable-1440.png)

![真实 HTTP/PG 后台保存现场](compact-choice-background-save.png)
以上仅为本地验收；生产实际试卷试用结果继续记录在 #1145。

## 审核后补修与最终验证

当前交付的业务/测试版本为 `c5ba3c0141b04d4fa4ff071edae524846a65b44e`，tree `8d096ecb49223c5dc06d5c34662317d52e5718d8`。上文是第一轮已通过版本的历史证据，不能覆盖本段新增改动；本段结果为最终依据。沿用原统一入口 `bash scripts/local-ci.sh`，报告 `.runtime/local-ci/20261101-152805-50249`，相同受影响组件，退出码 0。

独立完整审核基线 `f425a49cb29b733f569336a782982dac937151f7` 两轴未通过，原始结果保存在 `.runtime/pr-agent-review/f425a49cb29b733f569336a782982dac937151f7-1793517602508`。对应修复及补证：

- Standards:0：内容空格由可省略改为至少一个排版空白；`not able` 不再匹配 `notable`，实际浏览器保留不同含义的原文与结构化选项。
- Standards:1、Spec:0：完整重复尾部允许同行和缩进的排版，实际浏览器核对预览仅一份、编辑源完整保留。
- AC-23 未验证项：新增真实 Vue Router 批次切换，旧位置回执释放后不发送任一批次的迟到收录，仍展示新批次；实际 Runner/HTTP/PG 在 ACD 收录后返回同一批次，再整页刷新，等待新文档 GET 并检查完成状态、原题/答案、数据库记录不变以及未重复收录。

同一旧/新真实计算的最小内存探针：

```text
notable / not able：旧结果仅题干；新结果保留不匹配原文（符合预期）
同行完整尾部：旧结果仍含全部选项；新结果仅题干（符合预期）
缩进完整尾部：旧结果仍含全部选项；新结果仅题干（符合预期）
```

当前变更文件 SHA256：

```text
20a0b01a8ca016bc2a6611c540077af5506895d148a188be0e6a618c2113e17c frontend/src/components/photo-study/PhotoWholePageReview.vue
a39aa2804103ab8ca4ce658ad8d4f78c5bb499a9defa967ce8166eeac9a8ef24 frontend/test/photo-agent.browser.integration.spec.mjs
f6823172eabb5d7a2cc356ace4eab41ceed7600828d2192aaafdf7171b98c695 backend/test/photo-page-agent.browser.postgres.integration.spec.ts
```

最终原始摘录：

```text
PASS repository-safety (11s)
PASS install-backend (1s)
PASS install-frontend (0s)
PASS prisma (2s)
PASS photo-study-migration (103s)
PASS backend-student-learning (212s)
PASS backend-build (1s)
PASS install-frontend (0s)
PASS frontend-student-learning (5s)
PASS frontend-build (13s)
PASS student-learning-browser (481s)
PASS core-learning-browser-postgres (75s)
ok 59 - preview deduplicates complete trailing options with layout "选择正确项 A. 正数 B. 负数"
ok 60 - preview deduplicates complete trailing options with layout "选择正确项\\n  A. 正数\\n  B. 负数"
ok 61 - preview preserves a word boundary that changes the option meaning
ok 62 - switching batches while a position save is held cannot resume collection into either batch
# tests 363
# pass 363
# fail 0
# cancelled 0
# skipped 0
ok 1 - whole-page intake on five widths and two themes: real browser upload, verified model tools, correction, reload, review, collect and original image
# compact ACD: actual Runner/HTTP/PostgreSQL recognition, duplicate-free preview, stable controls during held position save, collection, full document refresh and authoritative answer/source readback passed
# tests 1
# pass 1
# fail 0
# skipped 0
```

后端仍为937通过、46既有分流跳过、0失败，前端单测330通过。截图已以当前受测版本重拷；旧/新最小探针和受控模型/ASR、真实浏览器与真实后端、生产人工试卷的边界仍如上文。最终证据提交不改变本段受测源码及测试。
