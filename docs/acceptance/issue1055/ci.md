# #1055 最终业务源码 CI 证据

受测提交：`566bfbeb46fb5e25115c7d0d654c065eeda38663`。命令：`bash scripts/local-ci.sh`；默认自动部分检查，未运行全量。以下为原始规划、汇总及TAP尾部。后续同步上游 `eb87cd44` 的图片请求编码优化；本票前端业务源码未变，题卡服务61项和真实PG浏览器专项已在同步后重跑通过。随后默认CI按完整代码树差异补查后端/配置，最终结果写入Issue。新增题卡浏览器专项已独立通过，并登记固定清单。

## plan.json

SHA256：`86aa4ceb538c97452175a4dbb29914a7153b7e206a6113d7ebe8728e347d5976`

```text
{"scope":"partial","components":["backend-student-learning","config","frontend-student-learning"],"base":"a16953208d3f1813b88bc492433a9b8a789bc1bd","source":"local","files":["PROJECT_LOG.md","backend/src/student/student-wrong-question-ai-analysis.service.ts","backend/src/student/wrong-question-dialogue-practice.ts","backend/test/photo-coach-entry.browser.postgres.integration.spec.ts","backend/test/wrong-question-dialogue-practice.spec.ts","docs/acceptance/issue1055/before.log","docs/acceptance/issue1055/browser.log","docs/acceptance/issue1055/cards-1440.png","docs/acceptance/issue1055/cards-390.png","docs/acceptance/issue1055/dialogue.log","docs/acceptance/issue1055/manifest.json","docs/acceptance/issue1055/pg-browser.log","docs/specs/2026-10-09-photo-practice-cards.md","docs/wrongbook-conversation/ACCEPTANCE.md","frontend/src/modules/wrong-question-learning-session.ts","frontend/src/views/student/PhotoSessionCoach.vue","frontend/test/photo-practice-cards.browser.integration.spec.mjs","frontend/test/wrong-question-learning-session.spec.mjs","scripts/local-ci-plan.mjs","scripts/test/local-ci-plan.spec.mjs"]}

```

## summary.txt

SHA256：`80d0d27b67f61922732873a6f677fb43a5f0ead69daebe25263ad17e728a8ef6`

```text
PASS repository-safety
PASS install-backend
PASS install-frontend
PASS prisma
PASS photo-study-migration
PASS backend-student-learning
PASS backend-build
PASS install-backend
PASS configuration
PASS install-frontend
PASS frontend-student-learning
PASS frontend-build
PASS student-learning-browser

```

## backend-student-learning.log

SHA256：`2632f2856ccce31c494280acdae44a51b5831ef6d9e21208799fbdd113299323`

```text
  ---
  duration_ms: 631.658708
  type: 'test'
  ...
1..713
# tests 713
# suites 0
# pass 697
# fail 0
# cancelled 0
# skipped 16
# todo 0
# duration_ms 133565.36525
```

## frontend-student-learning.log

SHA256：`d1ab019e15eb515493ce330a975c567ca4204788af02800c739c7d354ca77def`

```text
  ---
  duration_ms: 0.110166
  type: 'test'
  ...
1..277
# tests 277
# suites 0
# pass 277
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 1091.735708
```

## student-learning-browser.log

SHA256：`be48a91702702fbf9c55f039373c8e1e6b4b52944f42a5f2e70f682805a85344`

```text
  duration_ms: 1364.935958
  type: 'test'
  ...
1..274
# tests 274
# suites 0
# pass 274
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 350738.505833
Core learning browser: PASS — {"name":"browser","status":0,"signal":null,"tests":274,"passed":274,"failed":0,"skipped":0,"cancelled":0,"todo":0,"success":true}
```

## 同一浏览器批次的输入与页面保护用例

```text
ok 43 - 录音光晕 320x844px 保留松手转写与减少动态效果
ok 44 - 录音光晕 390x844px 保留松手转写与减少动态效果
ok 45 - 录音光晕 767x844px 保留松手转写与减少动态效果
ok 46 - 录音光晕 768x844px 保留松手转写与减少动态效果
ok 47 - 录音光晕 769x844px 保留松手转写与减少动态效果
ok 48 - 录音光晕 1440x844px 保留松手转写与减少动态效果
ok 49 - 录音光晕 768x390px 保留松手转写与减少动态效果
ok 62 - 错题本首屏加载失败可重试，窄屏和桌面各自保留入口
ok 63 - 手机错题首屏拍照、状态、学科分本，进入列表后点题学习
ok 92 - 拍题会话两端专注学习，返回错题本后恢复主导航
ok 247 - 错题语音超限保留全文并禁止按钮和回车发送，缩短后恢复
ok 256 - 拍题四步复用语音模块，连续空格录音回填草稿并仅手动发送
ok 257 - 拍题显式语音入口从按钮录音追加草稿，短按不录音且仅手动发送
ok 258 - 拍题显式语音按钮在双主题手机、电脑和横屏常驻，按住后回填
ok 259 - 拍题语音按钮转写禁用失焦不会取消已完成录音
ok 260 - 拍题显式语音按钮取消、切阶段和离页均不上传旧录音
ok 261 - 拍题显式语音入口在加载、不可用、忙和历史状态仍可见且禁用
ok 263 - 拍题语音超过4000字保留全文、阻止发送，缩短后恢复
ok 265 - 拍题语音连接失败可直接重试恢复，原文字草稿不丢失
```

模型HTTP/转写结果为夹具；浏览器录音及实际上传请求有执行，不代表真实ASR服务验收。真实模型质量和生产效果未验证。16条后端跳过项是现有环境门槛，不计为通过；本票真实PG题卡专项另见 pg-browser.log，1/1通过、零跳过。
