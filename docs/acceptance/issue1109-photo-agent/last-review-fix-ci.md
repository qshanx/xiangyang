# 最终评审修复后的部分 CI

运行 `20261026-213032-29565`，默认自动范围 backend-student-learning / frontend-photo-study，基于上一份真实成功证明只覆盖新增变化。此前完整 backend/config/frontend 记录仍见 [前轮最终 CI](final-ci.md)。本记录是最后三个按钮、HTTP 补验和键盘回归修复后的实际执行；不是线上验收。仅移除日志行尾空格，保留完整测试结果。

```json
{
  "head": "ab86d7404ae4892a1be5758ea4f4ca154e1f0f55",
  "sources": {
    "backend/prisma/migrations/20261026140000_photo_page_agent/migration.sql": "d01fb024301138c603b86cafd1744b88420f61e63df4bf7411992af41871c2a1",
    "backend/prisma/schema.prisma": "a59351900ec709de913da14cbe643efa748f1d0edff993fd3b47f3f1324ea2be",
    "backend/scripts/test-learning-report-postgres.sh": "e221369946dd1ce9e2d485c931782446f5f9eee2b5978de7d5f20f953e6a979a",
    "backend/scripts/test-photo-study-postgres.sh": "1a77201c23af1656bb267d94a76fc1baee0c3a82df9ee9bdc97e267b678a4726",
    "backend/src/ai-models/adapters/photo-official-chat-completion.adapter.ts": "e22fa1b0d75c024f77507dd5e568c079c2d062c96e67fba3ab7f4c77385ee64d",
    "backend/src/ai-models/ai-models.controller.ts": "4378de478df1c372604685d903865c76db55eed61e2fd2aefb2d55e7f8dfcf6f",
    "backend/src/ai-models/ai-models.service.ts": "9ffcb0d6fafae592eb32b1a15ddd20f177c4886ff19e1a3638f2207cdd0ed66a",
    "backend/src/learning-core/coach-agent/coach-agent-capability.ts": "f6364b3a7de6cb556ea2875dbcf9b1b357a4e7ff8ad99a381159955c1c739b22",
    "backend/src/learning-core/correction/adapters/prisma-wrong-question-book-reader.ts": "03196df3540d2ff6f93ef3face274db500dabf50b5f6cc4acf8f2491a6456ffa",
    "backend/src/learning-core/correction/adapters/prisma/uploaded-wrong-question-state.ts": "f4105c3c3555f47e348b26c54d7f5f0cfc70d7d9e2d9ddbc865f7d66621d275e",
    "backend/src/learning-core/correction/implementation/photo-question-identity.ts": "aa8f66f00682e600fa9a2952ad7d11ede4d991ab814659a843e409be4b5513f4",
    "backend/src/learning-core/correction/public/v1/photo-collection-owner.interface.ts": "d8e70f542c79df0e37fcab935d5b8b5c2ae02957f3edd013821060f2edda11d6",
    "backend/src/student/photo-study/photo-agent-contract.ts": "3a8a91acee2d8a49ba265de482cb321b29b0a0ce6b1cf35d1c2d322ab03b5499",
    "backend/src/student/photo-study/photo-candidate-source.ts": "1daab0c0fbbeaf31203f7df5e9d561c487246abee242479a707360afdda6d5e0",
    "backend/src/student/photo-study/photo-choice-options.ts": "b62406e5d271dbddbf561c46683feb5776ebc503c96fd1329dfa017c81773ef8",
    "backend/src/student/photo-study/photo-collection.service.ts": "c29a2f8b290909a0f5f2f7ceb805380baf5eccb9396ec1f8a51b0735e01dedf7",
    "backend/src/student/photo-study/photo-page-agent.service.ts": "c7d762cf3a6eda46020b898d5df1b36c8e8433f00ad8e0d64f6bf0366105b2d6",
    "backend/src/student/photo-study/photo-recognition.service.ts": "a58154f675b6d1088f6f449d254f89ca628ac99a449dc58ae3d8c715fbbcfb97",
    "backend/src/student/photo-study/photo-reference.service.ts": "5de10a6e454319d303f4fdc25732c10618c837c80b14f8ed2abb3afd3e33a46a",
    "backend/src/student/photo-study/photo-study.controller.ts": "77a97312c8fce5f30792cfffa668209585c2678c222de96327c861fdd88fe19b",
    "backend/src/student/photo-study/photo-study.service.ts": "d522dfc53037a7d2f14c33bdb8e2970a5b46f023d81f82557a826e0212f91be3",
    "backend/src/student/photo-study/photo-study.types.ts": "1e81a2186d798000c4e175a643ca846cf0315de20743b1acfadd4b21aed951c9",
    "backend/src/student/question-coaching/prisma-question-coaching.store.ts": "8ed3e93eb06eb819b21c9bc26a8ee6027bf5c6f860917d84d9a9a62f07275da3",
    "backend/src/student/student-uploaded-wrong-question.service.ts": "c95eef48160c69d337aaa44a8c594a4b02b62621d1864d3d2de62a398db46ac0",
    "backend/src/student/student-wrong-question-ai-analysis.service.ts": "f10a09c25e4f604bef69cabaf58d7d34d49418e5cff5f40833e7b454e377dea1",
    "backend/src/student/student.module.ts": "35cbd140597e5e4abf733409934886150d0927cae8ee4163632f23a93394deda",
    "backend/src/student/wrong-question-conversation.ts": "729e2e744ec37cb6c4430b7f8787bfc55e2654b095a5286d973046ba3e99d514",
    "backend/test/fixtures/ai-provider-boundary-policy.json": "b448731855db204fb91f473bee83e31fa8ef211f254804ea1ffa5560daf8db3f",
    "backend/test/fixtures/photo-agent-official.ts": "1aac465bc180054c23c24a52a3f4a2846c78674fab04608393d3e6d6531f4115",
    "backend/test/photo-agent-contract.spec.ts": "8d5ee286f06573570a6000817fb9dfd2556bc97b493b008d54e4fb859f8820d8",
    "backend/test/photo-agent-model.postgres.integration.spec.ts": "16cbc7c889d3de2cbbce2b43b9e88a5713e2b8d2460b9354411df3153b6cfd60",
    "backend/test/photo-agent-model.spec.ts": "5364347032c6a988202589370d4ea9943a927b5e7f68081051fddb87098f8a51",
    "backend/test/photo-batch-resume.browser.postgres.integration.spec.ts": "167021a9332148ba549b518d10004f178bcee67ce014013077eff9d203820287",
    "backend/test/photo-page-agent.browser.postgres.integration.spec.ts": "8046cf7389bdfd6635790aa2eafde16a9408ce8df6987a86833aa9b5fd119e28",
    "backend/test/photo-page-agent.postgres.integration.spec.ts": "130d96c0231b45bf6612ecfc3d2451b958493670f09d0cc2f04fef2253307f12",
    "backend/test/photo-page-agent.real.postgres.integration.spec.ts": "6e9323c133109ade8e04f418ab399cbd6e40643ebaf719788e7e7caf0a401895",
    "backend/test/photo-question-identity.spec.ts": "74eb9ce536650d22284c9ff64dcb6dffc40f8785e776aeeb4effb7f417fa53f6",
    "backend/test/photo-study-collection.postgres.integration.spec.ts": "731f158528ad72e5225a96d8f725342d2b43d6f1cd0d25bf0ebae2660c119a4b",
    "backend/test/photo-study-revision.postgres.integration.spec.ts": "f930905a3aecfbd992eb2bd4340a45b5307583fe4e153bdfa7ecbacb0e53e814",
    "backend/test/wrong-question-list-status.spec.ts": "c65065025fb6a6ced321f64ccf7ce18348c9ae93626407a3903a26e6788dcc92",
    "backend/test/wrongbook-knowledge-tags.postgres.integration.spec.ts": "ae272f315602fd531e19eb73fd8099bab3fdd1c2426987ed1f9c3e535c8f5e7d",
    "deploy/scripts/deploy-domestic-frontend.sh": "11bf514c8e1d1eecc9286c08d9b2ebfa3878a2dd9b25849e6eb6e6f3560a1d3c",
    "deploy/scripts/frontend-build-context.spec.mjs": "9e54ff929340f452dde73447429e3b4c2290a89420cf916662a2031c28c42855",
    "frontend/src/api/photo-study.ts": "4566894bdd2326e4c7b1f1e8ed67ec5822211cecb88e5f677a1f69d280afc6be",
    "frontend/src/components/photo-study/PhotoBatchReview.vue": "a7f52d891031aadbc16af5f244c7b663ef6db9f6385c71b11dcd780c7429b0a4",
    "frontend/src/components/photo-study/PhotoWholePageReview.vue": "d846c4a6296d9209ff532ecf34756c39662443ed14ec880c1a98b13e7b4d0693",
    "frontend/src/modules/photo-study.ts": "71991b749e7f797347fb4f0a9d6d8749774948319b57c20fd68a4ba22a5374c8",
    "frontend/src/views/admin/AiModelManage.vue": "c695726f3af2714af2bc031391cdb259524580d4d6e342d9edf9409641a43752",
    "frontend/src/views/student/PhotoStudy.vue": "5f166cbb5d9db4213c82cea52c39d25ed14762ee612cffa988cde5b5f2a9e13c",
    "frontend/test/coach-agent-ui.browser.integration.spec.mjs": "afa40d0cb2b86b254db7262297abc972ce6642a71064fa4087dd9a74fd04785a",
    "frontend/test/frontend-only-release.spec.mjs": "7df7044418623fb77c057b6056594ab26159664a4e88b1e2f386d357634d0c65",
    "frontend/test/photo-agent.browser.integration.spec.mjs": "5e25c6de9e72c3fc502722130085778c6aa318a99a70bb341bae3c698955fadd",
    "frontend/test/photo-inline-study.browser.integration.spec.mjs": "3152ba20ff2f3ee718bd49e1b9f9979346a25f2f80bdeb070656595f82d646c2",
    "frontend/test/photo-protected-merge-navigation.browser.integration.spec.mjs": "bfabe248fb6c75fb4c58776ab513e04407f8081d37bc38c0508dc94837748fd3",
    "frontend/test/photo-two-entry.browser.integration.spec.mjs": "cbf4fb35a7596794534dfb1b8a31dd20c1b1f232fd3c7d9c12c937b74b313fed",
    "scripts/local-ci-build.mjs": "b1adb14167ba06e6b83db5e2a99fa5b4a2dbeb9d0400a4e17c71766d9a992b2c",
    "scripts/local-ci-frontend-suites.json": "dac44276edfc8ad12e22dbe732e659d2dfd1a2c3c29198d91217a4c2eb801a58",
    "scripts/local-ci-plan.mjs": "497bdd5ed03c08d8c2d7b82f739bbe4c23127511c36b6c9c1e12ccab2ba3ba3a",
    "scripts/run-core-learning-ci.sh": "6df5f6f0e8111f2f0fbb6af497841cf3e9da85246c6232f9d0d42632fb7b084d",
    "scripts/test/core-learning-runner.spec.mjs": "5c5f88eaa788410121a79d2c882cb880742086a2d4449430d13144b56f1dba0a",
    "scripts/test/local-ci-build.spec.mjs": "cffff23d0975ec62669cfc1da3c881df4fe3aa912d4654d88fed1bf63e123abb",
    "scripts/test/local-ci-plan.spec.mjs": "7b4f3739a379b557cfcc587c8d5fa0602dce4f4710c2972ad07b40afdcbd884e",
    "scripts/test/local-ci-release-artifact.spec.mjs": "567df92e90d2de81a24ddf2dd9efee9a4164e92f105c2b5fc466fb27610a9fe6"
  }
}
```

## summary.txt

原日志 SHA256 `791c4cadd30a4808b691421735ccce84bd115b88eeaa7e57a118818722b43979`。

````text
PASS repository-safety (11s)
PASS install-backend (0s)
PASS install-frontend (0s)
PASS prisma (3s)
PASS photo-study-migration (90s)
PASS backend-student-learning (160s)
PASS backend-build (1s)
PASS install-frontend (0s)
PASS frontend-student-learning (4s)
PASS frontend-build (0s)
PASS student-learning-browser (356s)
PASS core-learning-browser-postgres (70s)
````
## plan.json

原日志 SHA256 `4c618396e3d7d95499e45a428e8ca5bc2be61f2bcd7f61c105162c243d0bff7a`。

````text
{"scope":"partial","components":["backend-student-learning","frontend-photo-study"],"base":"887e832a7b3d3c0487f9f5176e3e9b0a5ea6c1fb","source":"local","files":["PROJECT_LOG.md","backend/test/photo-page-agent.browser.postgres.integration.spec.ts","docs/acceptance/issue1109-photo-agent.md","docs/acceptance/issue1109-photo-agent/edit-focus-garden-1440.png","docs/acceptance/issue1109-photo-agent/edit-focus-garden-390.png","docs/acceptance/issue1109-photo-agent/edit-focus-smart-blue-1440.png","docs/acceptance/issue1109-photo-agent/edit-focus-smart-blue-390.png","docs/acceptance/issue1109-photo-agent/http-duplicate-review-fix.md","docs/acceptance/issue1109-photo-agent/review-garden-1024.png","docs/acceptance/issue1109-photo-agent/review-garden-1440.png","docs/acceptance/issue1109-photo-agent/review-garden-320.png","docs/acceptance/issue1109-photo-agent/review-garden-390.png","docs/acceptance/issue1109-photo-agent/review-garden-430.png","docs/acceptance/issue1109-photo-agent/review-smart-blue-1440.png","docs/acceptance/issue1109-photo-agent/review-smart-blue-390.png","docs/acceptance/issue1109-photo-agent/screenshots.md","frontend/src/views/student/PhotoStudy.vue","frontend/test/photo-agent.browser.integration.spec.mjs"]}
````
## frontend-modules.json

原日志 SHA256 `b208516be1da7f22aeff46919e6c0f97aee69845d224b410d8c8675087cbc61c`。

````text
["frontend-photo-study"]
````
## student-learning-browser.log

原日志 SHA256 `ea213a0ee667055f97216b88a2fd8f59a8de3b4f8c6ae17e1a2a0d78cc3915af`。

````text
CACHE MISS student-learning-browser (no-record)
TAP version 13
# Subtest: Agent UI renders both real routes in five widths and preserves scoped drafts and ordinary chat
ok 1 - Agent UI renders both real routes in five widths and preserves scoped drafts and ordinary chat
  ---
  duration_ms: 17288.452458
  type: 'test'
  ...
# Subtest: Cross-message replacement disables the old draft and keeps the new card submission independent
ok 2 - Cross-message replacement disables the old draft and keeps the new card submission independent
  ---
  duration_ms: 2623.16825
  type: 'test'
  ...
# Subtest: Agent choice retries reuse identity, saved receipt wins, and free text never submits a card
ok 3 - Agent choice retries reuse identity, saved receipt wins, and free text never submits a card
  ---
  duration_ms: 3403.636292
  type: 'test'
  ...
# Subtest: Model management verifies tool streaming and optional synthetic vision separately
ok 4 - Model management verifies tool streaming and optional synthetic vision separately
  ---
  duration_ms: 975.137958
  type: 'test'
  ...
# Subtest: Model management keeps official photo proof separate and requires vision
ok 5 - Model management keeps official photo proof separate and requires vision
  ---
  duration_ms: 785.369041
  type: 'test'
  ...
# Subtest: desktop legacy solve preserves direct answer new old-link upload
ok 6 - desktop legacy solve preserves direct answer new old-link upload
  ---
  duration_ms: 1522.720666
  type: 'test'
  ...
# Subtest: desktop legacy solve preserves direct answer restored v1 batch
ok 7 - desktop legacy solve preserves direct answer restored v1 batch
  ---
  duration_ms: 755.134625
  type: 'test'
  ...
# Subtest: batch restore transient failure retries original solve
ok 8 - batch restore transient failure retries original solve
  ---
  duration_ms: 810.69675
  type: 'test'
  ...
# Subtest: batch restore transient failure retries original teacher
ok 9 - batch restore transient failure retries original teacher
  ---
  duration_ms: 683.140291
  type: 'test'
  ...
# Subtest: 错题本首屏加载失败可重试，窄屏和桌面各自保留入口
ok 10 - 错题本首屏加载失败可重试，窄屏和桌面各自保留入口
  ---
  duration_ms: 1002.473958
  type: 'test'
  ...
# Subtest: 手机错题首屏拍照、状态、学科分本，进入列表后点题学习
ok 11 - 手机错题首屏拍照、状态、学科分本，进入列表后点题学习
  ---
  duration_ms: 1949.313
  type: 'test'
  ...
# Subtest: 手机默认进入 AI 教练，四栏按教练、错题本、工具、我的排列
ok 12 - 手机默认进入 AI 教练，四栏按教练、错题本、工具、我的排列
  ---
  duration_ms: 796.51
  type: 'test'
  ...
# Subtest: 手机从官网进入独立四栏首页，游客登录后不返回旧体验布局
ok 13 - 手机从官网进入独立四栏首页，游客登录后不返回旧体验布局
  ---
  duration_ms: 1049.99175
  type: 'test'
  ...
# Subtest: 手机四栏与拍题入口复用最新流程，桌面仍为今日学习
ok 14 - 手机四栏与拍题入口复用最新流程，桌面仍为今日学习
  ---
  duration_ms: 1705.362667
  type: 'test'
  ...
# Subtest: 手机错题本进入单题收录，独立多图拍题保持原图和刷新恢复可用
ok 15 - 手机错题本进入单题收录，独立多图拍题保持原图和刷新恢复可用
  ---
  duration_ms: 2771.686041
  type: 'test'
  ...
# Subtest: whole-page review, explicit collection and refresh at 320px
ok 16 - whole-page review, explicit collection and refresh at 320px
  ---
  duration_ms: 2105.894083
  type: 'test'
  ...
# Subtest: whole-page review, explicit collection and refresh at 390px
ok 17 - whole-page review, explicit collection and refresh at 390px
  ---
  duration_ms: 2262.171875
  type: 'test'
  ...
# Subtest: whole-page review, explicit collection and refresh at 430px
ok 18 - whole-page review, explicit collection and refresh at 430px
  ---
  duration_ms: 1889.362125
  type: 'test'
  ...
# Subtest: whole-page review, explicit collection and refresh at 1024px
ok 19 - whole-page review, explicit collection and refresh at 1024px
  ---
  duration_ms: 1450.708375
  type: 'test'
  ...
# Subtest: whole-page review, explicit collection and refresh at 1440px
ok 20 - whole-page review, explicit collection and refresh at 1440px
  ---
  duration_ms: 1285.096375
  type: 'test'
  ...
# Subtest: failed whole-page recognition stays manual until the user explicitly adds a frame
ok 21 - failed whole-page recognition stays manual until the user explicitly adds a frame
  ---
  duration_ms: 1042.75625
  type: 'test'
  ...
# Subtest: editing a whole-page source clears its old answer and retains the original model judgment after review
ok 22 - editing a whole-page source clears its old answer and retains the original model judgment after review
  ---
  duration_ms: 2000.063208
  type: 'test'
  ...
# Subtest: refresh restores an in-flight whole-page run and cancel binds its existing request garden 320px
ok 23 - refresh restores an in-flight whole-page run and cancel binds its existing request garden 320px
  ---
  duration_ms: 1392.201125
  type: 'test'
  ...
# Subtest: refresh restores an in-flight whole-page run and cancel binds its existing request garden 390px
ok 24 - refresh restores an in-flight whole-page run and cancel binds its existing request garden 390px
  ---
  duration_ms: 1123.478083
  type: 'test'
  ...
# Subtest: refresh restores an in-flight whole-page run and cancel binds its existing request garden 430px
ok 25 - refresh restores an in-flight whole-page run and cancel binds its existing request garden 430px
  ---
  duration_ms: 1192.848541
  type: 'test'
  ...
# Subtest: refresh restores an in-flight whole-page run and cancel binds its existing request garden 1024px
ok 26 - refresh restores an in-flight whole-page run and cancel binds its existing request garden 1024px
  ---
  duration_ms: 1038.239542
  type: 'test'
  ...
# Subtest: refresh restores an in-flight whole-page run and cancel binds its existing request garden 1440px
ok 27 - refresh restores an in-flight whole-page run and cancel binds its existing request garden 1440px
  ---
  duration_ms: 971.915375
  type: 'test'
  ...
# Subtest: refresh restores an in-flight whole-page run and cancel binds its existing request smart-blue 390px
ok 28 - refresh restores an in-flight whole-page run and cancel binds its existing request smart-blue 390px
  ---
  duration_ms: 1080.396792
  type: 'test'
  ...
# Subtest: refresh restores an in-flight whole-page run and cancel binds its existing request smart-blue 1440px
ok 29 - refresh restores an in-flight whole-page run and cancel binds its existing request smart-blue 1440px
  ---
  duration_ms: 976.613041
  type: 'test'
  ...
# Subtest: a fully reviewed page with no wrong answers completes without collecting anything
ok 30 - a fully reviewed page with no wrong answers completes without collecting anything
  ---
  duration_ms: 1390.276125
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/index.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/escape.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/encode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/decode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/decode_codepoint.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-html.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-xml.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/generated/encode-html.js" points to missing source files
# Subtest: 主拍题失败后刷新恢复同一prepared图片和request，缺附件或身份变化明确阻断
ok 31 - 主拍题失败后刷新恢复同一prepared图片和request，缺附件或身份变化明确阻断
  ---
  duration_ms: 32484.586916
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/index.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/escape.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/encode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/decode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/generated/encode-html.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/decode_codepoint.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-html.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-xml.js" points to missing source files
# Subtest: 普通错题附件上传丢响应后刷新保留prepared图片和两个请求身份
ok 32 - 普通错题附件上传丢响应后刷新保留prepared图片和两个请求身份
  ---
  duration_ms: 9819.982708
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Subtest: 真实浏览器图片策略：11MiB、大像素、方向、清晰符号、失败与稳定重试
ok 33 - 真实浏览器图片策略：11MiB、大像素、方向、清晰符号、失败与稳定重试
  ---
  duration_ms: 1137.396833
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/index.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/encode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/decode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/escape.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/decode_codepoint.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/generated/encode-html.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-xml.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-html.js" points to missing source files
# Subtest: 真实拍题页面选择大图后优化，上传失败保留并以相同图片和请求重试
ok 34 - 真实拍题页面选择大图后优化，上传失败保留并以相同图片和请求重试
  ---
  duration_ms: 2762.648333
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/index.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/escape.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/decode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/encode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-html.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/decode_codepoint.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-xml.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/generated/encode-html.js" points to missing source files
# Subtest: 拍题辅导附件暂存失败与身份变化在双刷新后仍阻断说明单发，明确弃图或重选才能继续
ok 35 - 拍题辅导附件暂存失败与身份变化在双刷新后仍阻断说明单发，明确弃图或重选才能继续
  ---
  duration_ms: 9032.759417
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/index.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/encode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/escape.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/decode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/decode_codepoint.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/generated/encode-html.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-html.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-xml.js" points to missing source files
# Subtest: 拍题辅导预览最终上传图，方向正确且替换、重试、卸载清理对象URL
ok 36 - 拍题辅导预览最终上传图，方向正确且替换、重试、卸载清理对象URL
  ---
  duration_ms: 1795.812333
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 320 garden
ok 37 - boxed review to original study, draft isolation and scrolling 320 garden
  ---
  duration_ms: 2655.216125
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 390 garden
ok 38 - boxed review to original study, draft isolation and scrolling 390 garden
  ---
  duration_ms: 3751.277167
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 430 garden
ok 39 - boxed review to original study, draft isolation and scrolling 430 garden
  ---
  duration_ms: 2581.278958
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 1024 garden
ok 40 - boxed review to original study, draft isolation and scrolling 1024 garden
  ---
  duration_ms: 1783.135208
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 1440 garden
ok 41 - boxed review to original study, draft isolation and scrolling 1440 garden
  ---
  duration_ms: 1860.881042
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 320 smart-blue
ok 42 - boxed review to original study, draft isolation and scrolling 320 smart-blue
  ---
  duration_ms: 2701.907583
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 390 smart-blue
ok 43 - boxed review to original study, draft isolation and scrolling 390 smart-blue
  ---
  duration_ms: 2078.063791
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 430 smart-blue
ok 44 - boxed review to original study, draft isolation and scrolling 430 smart-blue
  ---
  duration_ms: 2052.464125
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 1024 smart-blue
ok 45 - boxed review to original study, draft isolation and scrolling 1024 smart-blue
  ---
  duration_ms: 1501.089208
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 1440 smart-blue
ok 46 - boxed review to original study, draft isolation and scrolling 1440 smart-blue
  ---
  duration_ms: 1527.774417
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and three-step route without repeat recognition 320
ok 47 - single intake card reaches existing review and three-step route without repeat recognition 320
  ---
  duration_ms: 1066.558959
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and three-step route without repeat recognition 390
ok 48 - single intake card reaches existing review and three-step route without repeat recognition 390
  ---
  duration_ms: 1187.554042
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and three-step route without repeat recognition 430
ok 49 - single intake card reaches existing review and three-step route without repeat recognition 430
  ---
  duration_ms: 936.274166
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and three-step route without repeat recognition 1024
ok 50 - single intake card reaches existing review and three-step route without repeat recognition 1024
  ---
  duration_ms: 1114.871
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and three-step route without repeat recognition 1440
ok 51 - single intake card reaches existing review and three-step route without repeat recognition 1440
  ---
  duration_ms: 958.4575
  type: 'test'
  ...
# Subtest: source page order capture page switching preserves original source order
ok 52 - source page order capture page switching preserves original source order
  ---
  duration_ms: 847.562958
  type: 'test'
  ...
# Subtest: source page order locked after recognition with region reading order retained
ok 53 - source page order locked after recognition with region reading order retained
  ---
  duration_ms: 877.867667
  type: 'test'
  ...
# PHOTO_CARD_CONTRAST {"width":320,"theme":"garden","border":"color(srgb 0.37098 0.462745 0.366275)","background":"rgb(255, 255, 255)","ratio":4.957489211754736}
# PHOTO_CARD_CONTRAST {"width":320,"theme":"smart-blue","border":"color(srgb 0.483922 0.578824 0.655686)","background":"rgb(255, 255, 255)","ratio":3.164482249220966}
# PHOTO_CARD_CONTRAST {"width":390,"theme":"garden","border":"color(srgb 0.37098 0.462745 0.366275)","background":"rgb(255, 255, 255)","ratio":4.957489211754736}
# PHOTO_CARD_CONTRAST {"width":390,"theme":"smart-blue","border":"color(srgb 0.483922 0.578824 0.655686)","background":"rgb(255, 255, 255)","ratio":3.164482249220966}
# PHOTO_CARD_CONTRAST {"width":430,"theme":"garden","border":"color(srgb 0.37098 0.462745 0.366275)","background":"rgb(255, 255, 255)","ratio":4.957489211754736}
# PHOTO_CARD_CONTRAST {"width":430,"theme":"smart-blue","border":"color(srgb 0.483922 0.578824 0.655686)","background":"rgb(255, 255, 255)","ratio":3.164482249220966}
# PHOTO_CARD_CONTRAST {"width":1024,"theme":"garden","border":"color(srgb 0.37098 0.462745 0.366275)","background":"rgb(255, 255, 255)","ratio":4.957489211754736}
# PHOTO_CARD_CONTRAST {"width":1024,"theme":"smart-blue","border":"color(srgb 0.472157 0.569412 0.670588)","background":"rgb(255, 255, 255)","ratio":3.262476297853533}
# PHOTO_CARD_CONTRAST {"width":1440,"theme":"garden","border":"color(srgb 0.37098 0.462745 0.366275)","background":"rgb(255, 255, 255)","ratio":4.957489211754736}
# PHOTO_CARD_CONTRAST {"width":1440,"theme":"smart-blue","border":"color(srgb 0.472157 0.569412 0.670588)","background":"rgb(255, 255, 255)","ratio":3.262476297853533}
# Subtest: 拍题来源错题：选择和填写题卡按题保存、提交、重载，聊天草稿独立保留
ok 54 - 拍题来源错题：选择和填写题卡按题保存、提交、重载，聊天草稿独立保留
  ---
  duration_ms: 10719.476375
  type: 'test'
  ...
# CONFLICT_SYNC_REVIEW {"fromCard":true,"expected":"我还想问中间项的符号","actual":"我还想问中间项的符号","sameRequestId":true}
# Subtest: review \#1057: closed conflict synchronization preserves independent composer
ok 55 - review \#1057: closed conflict synchronization preserves independent composer
  ---
  duration_ms: 886.424083
  type: 'test'
  ...
# CONFLICT_SYNC_REVIEW {"fromCard":false,"expected":"","actual":"","sameRequestId":true}
# Subtest: review \#1057: closed conflict synchronization clears submitted composer
ok 56 - review \#1057: closed conflict synchronization clears submitted composer
  ---
  duration_ms: 965.826333
  type: 'test'
  ...
# CONFLICT_SYNC_REVIEW {"fromCard":true,"expected":"我还想问中间项的符号","actual":"我还想问中间项的符号","sameRequestId":true}
# Subtest: review \#1057: unclear conflict synchronization preserves independent composer
ok 57 - review \#1057: unclear conflict synchronization preserves independent composer
  ---
  duration_ms: 1130.465042
  type: 'test'
  ...
# CONFLICT_SYNC_REVIEW {"fromCard":false,"expected":"","actual":"","sameRequestId":true}
# Subtest: review \#1057: unclear conflict synchronization clears submitted composer
ok 58 - review \#1057: unclear conflict synchronization clears submitted composer
  ---
  duration_ms: 1100.3215
  type: 'test'
  ...
# PAUSE_RECOVERY_REVIEW {"outcome":"assessed","fromCard":true,"expected":"","expectedComposer":"我还想问中间项的符号","submitted":"9"}
# Subtest: review \#1057: pause recovery assessed card reconciles the exact assessed request
ok 59 - review \#1057: pause recovery assessed card reconciles the exact assessed request
  ---
  duration_ms: 999.998541
  type: 'test'
  ...
# PAUSE_RECOVERY_REVIEW {"outcome":"assessed","fromCard":false,"expected":"","expectedComposer":"","submitted":"9"}
# Subtest: review \#1057: pause recovery assessed composer reconciles the exact assessed request
ok 60 - review \#1057: pause recovery assessed composer reconciles the exact assessed request
  ---
  duration_ms: 1087.968834
  type: 'test'
  ...
# PAUSE_RECOVERY_REVIEW {"outcome":"unassessed","fromCard":true,"expected":"8","expectedComposer":"我还想问中间项的符号","submitted":"8"}
# Subtest: review \#1057: pause recovery unassessed card reconciles the exact assessed request
ok 61 - review \#1057: pause recovery unassessed card reconciles the exact assessed request
  ---
  duration_ms: 975.036709
  type: 'test'
  ...
# PAUSE_RECOVERY_REVIEW {"outcome":"unassessed","fromCard":false,"expected":"","expectedComposer":"8","submitted":"8"}
# Subtest: review \#1057: pause recovery unassessed composer reconciles the exact assessed request
ok 62 - review \#1057: pause recovery unassessed composer reconciles the exact assessed request
  ---
  duration_ms: 1032.521417
  type: 'test'
  ...
# PAUSE_RECOVERY_REVIEW {"outcome":"legacy","fromCard":true,"expected":"8","expectedComposer":"我还想问中间项的符号","submitted":"8"}
# Subtest: review \#1057: pause recovery legacy card reconciles the exact assessed request
ok 63 - review \#1057: pause recovery legacy card reconciles the exact assessed request
  ---
  duration_ms: 856.157916
  type: 'test'
  ...
# PAUSE_RECOVERY_REVIEW {"outcome":"legacy","fromCard":false,"expected":"","expectedComposer":"8","submitted":"8"}
# Subtest: review \#1057: pause recovery legacy composer reconciles the exact assessed request
ok 64 - review \#1057: pause recovery legacy composer reconciles the exact assessed request
  ---
  duration_ms: 822.654625
  type: 'test'
  ...
# PAUSE_RECOVERY_REVIEW {"outcome":"race","fromCard":true,"expected":"","expectedComposer":"我还想问中间项的符号","submitted":"9"}
# Subtest: review \#1057: pause recovery race card reconciles the exact assessed request
ok 65 - review \#1057: pause recovery race card reconciles the exact assessed request
  ---
  duration_ms: 916.784209
  type: 'test'
  ...
# PAUSE_RECOVERY_REVIEW {"outcome":"race","fromCard":false,"expected":"","expectedComposer":"","submitted":"9"}
# Subtest: review \#1057: pause recovery race composer reconciles the exact assessed request
ok 66 - review \#1057: pause recovery race composer reconciles the exact assessed request
  ---
  duration_ms: 947.545334
  type: 'test'
  ...
# Subtest: main integration: unassessed card preserves nonempty discussion draft through refresh
ok 67 - main integration: unassessed card preserves nonempty discussion draft through refresh
  ---
  duration_ms: 1043.627167
  type: 'test'
  ...
# Subtest: main integration: unassessed card preserves empty discussion draft through refresh
ok 68 - main integration: unassessed card preserves empty discussion draft through refresh
  ---
  duration_ms: 1064.28875
  type: 'test'
  ...
# Subtest: upgrade recovery: legacy answer source remains unknown (unclear) and preserves independent composer
ok 69 - upgrade recovery: legacy answer source remains unknown (unclear) and preserves independent composer
  ---
  duration_ms: 1003.770584
  type: 'test'
  ...
# Subtest: upgrade recovery: legacy answer source remains unknown (closed) and preserves independent composer
ok 70 - upgrade recovery: legacy answer source remains unknown (closed) and preserves independent composer
  ---
  duration_ms: 933.830708
  type: 'test'
  ...
# Subtest: upgrade recovery: legacy local retry keeps safe discussion in the card
ok 71 - upgrade recovery: legacy local retry keeps safe discussion in the card
  ---
  duration_ms: 958.580041
  type: 'test'
  ...
# Subtest: upgrade recovery: server pending retry keeps safe discussion in the card
ok 72 - upgrade recovery: server pending retry keeps safe discussion in the card
  ---
  duration_ms: 1001.616375
  type: 'test'
  ...
# Subtest: protected merge and explicit whole-page supplement retain successor review workspace
ok 73 - protected merge and explicit whole-page supplement retain successor review workspace
  ---
  duration_ms: 3954.396667
  type: 'test'
  ...
# Subtest: consecutive coordinate edits retain region 2 after each saved batch response
ok 74 - consecutive coordinate edits retain region 2 after each saved batch response
  ---
  duration_ms: 1125.120875
  type: 'test'
  ...
# Subtest: adding a sorted-first region selects the new candidate and leaves four originals intact
ok 75 - adding a sorted-first region selects the new candidate and leaves four originals intact
  ---
  duration_ms: 1017.609167
  type: 'test'
  ...
# Subtest: splitting a merged automatic frame replaces it with two editable successor frames
ok 76 - splitting a merged automatic frame replaces it with two editable successor frames
  ---
  duration_ms: 954.830458
  type: 'test'
  ...
# Subtest: exclude wrong cropped region editable
ok 77 - exclude wrong cropped region editable
  ---
  duration_ms: 1156.922666
  type: 'test'
  ...
# Subtest: exclude wrong cropped region learned
ok 78 - exclude wrong cropped region learned
  ---
  duration_ms: 908.520167
  type: 'test'
  ...
# Subtest: exclude wrong cropped region collected
ok 79 - exclude wrong cropped region collected
  ---
  duration_ms: 989.48475
  type: 'test'
  ...
# Subtest: independent photo session route loads math styles and hides accessible MathML visually
ok 80 - independent photo session route loads math styles and hides accessible MathML visually
  ---
  duration_ms: 1227.56075
  type: 'test'
  ...
# Subtest: 拍题会话两端专注学习，返回错题本后恢复主导航
ok 81 - 拍题会话两端专注学习，返回错题本后恢复主导航
  ---
  duration_ms: 2563.362291
  type: 'test'
  ...
# Subtest: 拍题复合作答按历史题号可读展示，提交刷新不改原编码收据
ok 82 - 拍题复合作答按历史题号可读展示，提交刷新不改原编码收据
  ---
  duration_ms: 1563.611625
  type: 'test'
  ...
# Subtest: 拍题新增控件使用正式按钮且不隐式提交 discard 320 garden
ok 83 - 拍题新增控件使用正式按钮且不隐式提交 discard 320 garden
  ---
  duration_ms: 720.564042
  type: 'test'
  ...
# Subtest: 拍题新增控件使用正式按钮且不隐式提交 complete 320 garden
ok 84 - 拍题新增控件使用正式按钮且不隐式提交 complete 320 garden
  ---
  duration_ms: 1240.73
  type: 'test'
  ...
# Subtest: 拍题新增控件使用正式按钮且不隐式提交 optimize 320 garden
ok 85 - 拍题新增控件使用正式按钮且不隐式提交 optimize 320 garden
  ---
  duration_ms: 861.389916
  type: 'test'
  ...
# Subtest: 拍题新增控件使用正式按钮且不隐式提交 discard 1440 smart-blue
ok 86 - 拍题新增控件使用正式按钮且不隐式提交 discard 1440 smart-blue
  ---
  duration_ms: 1002.320333
  type: 'test'
  ...
# Subtest: 拍题新增控件使用正式按钮且不隐式提交 complete 1440 smart-blue
ok 87 - 拍题新增控件使用正式按钮且不隐式提交 complete 1440 smart-blue
  ---
  duration_ms: 992.038209
  type: 'test'
  ...
# Subtest: 拍题新增控件使用正式按钮且不隐式提交 optimize 1440 smart-blue
ok 88 - 拍题新增控件使用正式按钮且不隐式提交 optimize 1440 smart-blue
  ---
  duration_ms: 673.002042
  type: 'test'
  ...
# Subtest: 核对后的 guide 自动生成一次学习地图，delta 在地图内展示，恢复缓存不再请求
ok 89 - 核对后的 guide 自动生成一次学习地图，delta 在地图内展示，恢复缓存不再请求
  ---
  duration_ms: 758.01125
  type: 'test'
  ...
# Subtest: 拍题独立学习保存的几何图关系完整，直接恢复 1440
ok 90 - 拍题独立学习保存的几何图关系完整，直接恢复 1440
  ---
  duration_ms: 922.700417
  type: 'test'
  ...
# Subtest: 拍题独立学习保存的几何图关系完整，SSE完成后重载 390
ok 91 - 拍题独立学习保存的几何图关系完整，SSE完成后重载 390
  ---
  duration_ms: 992.66675
  type: 'test'
  ...
# Subtest: 已保存地图、本地未确认请求、待处理练习、历史和非 guide 不自动生成
ok 92 - 已保存地图、本地未确认请求、待处理练习、历史和非 guide 不自动生成
  ---
  duration_ms: 1915.261667
  type: 'test'
  ...
# Subtest: 读取失败不发地图请求，首次成功重试读取后才自动生成
ok 93 - 读取失败不发地图请求，首次成功重试读取后才自动生成
  ---
  duration_ms: 668.113375
  type: 'test'
  ...
# Subtest: 地图失败后保留显式重试，同步进度不循环自动发起
ok 94 - 地图失败后保留显式重试，同步进度不循环自动发起
  ---
  duration_ms: 722.44725
  type: 'test'
  ...
# Subtest: 主动停止地图、重试和离开页面均不会接受旧流的迟到结果
ok 95 - 主动停止地图、重试和离开页面均不会接受旧流的迟到结果
  ---
  duration_ms: 941.30625
  type: 'test'
  ...
# Subtest: 只隐藏首条准确默认介绍，真实历史与朗读原消息编号保留
ok 96 - 只隐藏首条准确默认介绍，真实历史与朗读原消息编号保留
  ---
  duration_ms: 1215.569875
  type: 'test'
  ...
# Subtest: 拍题普通聊天只读展示题卡正文，隐藏完整损坏半截协议且保留原朗读编号
ok 97 - 拍题普通聊天只读展示题卡正文，隐藏完整损坏半截协议且保留原朗读编号
  ---
  duration_ms: 1054.864125
  type: 'test'
  ...
# Subtest: 拍题普通聊天流式题卡隐藏协议前缀，收齐后只读显示题干选项
ok 98 - 拍题普通聊天流式题卡隐藏协议前缀，收齐后只读显示题干选项
  ---
  duration_ms: 665.960375
  type: 'test'
  ...
# Subtest: 登录失效清除持久化会话并取消地图，不接受旧账号流结果
ok 99 - 登录失效清除持久化会话并取消地图，不接受旧账号流结果
  ---
  duration_ms: 815.979834
  type: 'test'
  ...
# Subtest: 拍题开放证明题显式提交当前题，聊天不计答题且刷新可安全重试
ok 100 - 拍题开放证明题显式提交当前题，聊天不计答题且刷新可安全重试
  ---
  duration_ms: 1207.502
  type: 'test'
  ...
# Subtest: 拍题三上不规则题对话回退显式提交当前题，聊天不计答题且刷新可安全重试
ok 101 - 拍题三上不规则题对话回退显式提交当前题，聊天不计答题且刷新可安全重试
  ---
  duration_ms: 1195.805542
  type: 'test'
  ...
# Subtest: 拍题开放题历史版本只读，不允许显式提交或完成
ok 102 - 拍题开放题历史版本只读，不允许显式提交或完成
  ---
  duration_ms: 954.319209
  type: 'test'
  ...
# Subtest: 拍题开放题语音仅回填讨论草稿，填入题卡后显式提交才获得完成资格
ok 103 - 拍题开放题语音仅回填讨论草稿，填入题卡后显式提交才获得完成资格
  ---
  duration_ms: 1381.41025
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 1440 garden
ok 104 - 拍题操作区位置统一 1440 garden
  ---
  duration_ms: 1528.147625
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 1024 garden
ok 105 - 拍题操作区位置统一 1024 garden
  ---
  duration_ms: 1562.797458
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 430 garden
ok 106 - 拍题操作区位置统一 430 garden
  ---
  duration_ms: 1494.64
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 390 garden
ok 107 - 拍题操作区位置统一 390 garden
  ---
  duration_ms: 1330.957334
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 320 garden
ok 108 - 拍题操作区位置统一 320 garden
  ---
  duration_ms: 1478.157584
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 1440 smart-blue
ok 109 - 拍题操作区位置统一 1440 smart-blue
  ---
  duration_ms: 1572.566167
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 1024 smart-blue
ok 110 - 拍题操作区位置统一 1024 smart-blue
  ---
  duration_ms: 1454.54
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 430 smart-blue
ok 111 - 拍题操作区位置统一 430 smart-blue
  ---
  duration_ms: 1503.715542
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 390 smart-blue
ok 112 - 拍题操作区位置统一 390 smart-blue
  ---
  duration_ms: 1516.089417
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 320 smart-blue
ok 113 - 拍题操作区位置统一 320 smart-blue
  ---
  duration_ms: 1407.64375
  type: 'test'
  ...
# Subtest: 拍题单空不再从讨论草稿回退，卡内Enter与提交按钮使用同一门禁
ok 114 - 拍题单空不再从讨论草稿回退，卡内Enter与提交按钮使用同一门禁
  ---
  duration_ms: 831.296375
  type: 'test'
  ...
# Subtest: pending source can be checked immediately and keeps original loading while teacher waits
ok 115 - pending source can be checked immediately and keeps original loading while teacher waits
  ---
  duration_ms: 2613.408667
  type: 'test'
  ...
# Subtest: same revision reference refresh preserves checks and dirty text, a user save still clears checks
ok 116 - same revision reference refresh preserves checks and dirty text, a user save still clears checks
  ---
  duration_ms: 1814.281625
  type: 'test'
  ...
# Subtest: a same revision complete reference can be collected without a source edit
ok 117 - a same revision complete reference can be collected without a source edit
  ---
  duration_ms: 1967.210583
  type: 'test'
  ...
# Subtest: final learning after title edit accepts source-ready recheck and reuses answer-only work
ok 118 - final learning after title edit accepts source-ready recheck and reuses answer-only work
  ---
  duration_ms: 957.71775
  type: 'test'
  ...
# Subtest: final learning after userAnswer edit accepts source-ready recheck and reuses answer-only work
ok 119 - final learning after userAnswer edit accepts source-ready recheck and reuses answer-only work
  ---
  duration_ms: 978.351291
  type: 'test'
  ...
# Subtest: a delayed old batch poll is single-flight and cannot replace the newly selected batch
ok 120 - a delayed old batch poll is single-flight and cannot replace the newly selected batch
  ---
  duration_ms: 3081.415625
  type: 'test'
  ...
# Subtest: a final collection edit rechecks the complete source and lets the same collect action wait for its reference
ok 121 - a final collection edit rechecks the complete source and lets the same collect action wait for its reference
  ---
  duration_ms: 961.034458
  type: 'test'
  ...
# Subtest: a cancelled navigation resumes current reference polling
ok 122 - a cancelled navigation resumes current reference polling
  ---
  duration_ms: 1810.475917
  type: 'test'
  ...
# Subtest: phone camera stays open when a pending reference poll returns and later completes
ok 123 - phone camera stays open when a pending reference poll returns and later completes
  ---
  duration_ms: 3044.672667
  type: 'test'
  ...
# Subtest: failed reference keeps unedited collection disabled but a source edit can use the original final action
ok 124 - failed reference keeps unedited collection disabled but a source edit can use the original final action
  ---
  duration_ms: 1959.2055
  type: 'test'
  ...
# Subtest: pending reference starts collection immediately and keeps original loading until it completes
ok 125 - pending reference starts collection immediately and keeps original loading until it completes
  ---
  duration_ms: 3121.547042
  type: 'test'
  ...
# Subtest: running reference starts collection immediately and keeps original loading until it completes
ok 126 - running reference starts collection immediately and keeps original loading until it completes
  ---
  duration_ms: 3060.235667
  type: 'test'
  ...
# Subtest: pending collection reference failure reports zero saved and keeps the original question available
ok 127 - pending collection reference failure reports zero saved and keeps the original question available
  ---
  duration_ms: 896.978625
  type: 'test'
  ...
# Subtest: cancelled, unsolvable and missing reference tasks keep unedited collection disabled
ok 128 - cancelled, unsolvable and missing reference tasks keep unedited collection disabled
  ---
  duration_ms: 5664.636917
  type: 'test'
  ...
# Subtest: multiline rich question keeps reading order 320 garden
ok 129 - multiline rich question keeps reading order 320 garden
  ---
  duration_ms: 1727.418291
  type: 'test'
  ...
# Subtest: multiline rich question keeps reading order 390 garden
ok 130 - multiline rich question keeps reading order 390 garden
  ---
  duration_ms: 1469.754875
  type: 'test'
  ...
# Subtest: multiline rich question keeps reading order 430 garden
ok 131 - multiline rich question keeps reading order 430 garden
  ---
  duration_ms: 1454.453416
  type: 'test'
  ...
# Subtest: multiline rich question keeps reading order 1024 garden
ok 132 - multiline rich question keeps reading order 1024 garden
  ---
  duration_ms: 1281.658208
  type: 'test'
  ...
# Subtest: multiline rich question keeps reading order 1440 garden
ok 133 - multiline rich question keeps reading order 1440 garden
  ---
  duration_ms: 1176.922041
  type: 'test'
  ...
# Subtest: multiline rich question keeps reading order 320 smart-blue
ok 134 - multiline rich question keeps reading order 320 smart-blue
  ---
  duration_ms: 1440.8795
  type: 'test'
  ...
# Subtest: multiline rich question keeps reading order 390 smart-blue
ok 135 - multiline rich question keeps reading order 390 smart-blue
  ---
  duration_ms: 1424.857958
  type: 'test'
  ...
# Subtest: multiline rich question keeps reading order 430 smart-blue
ok 136 - multiline rich question keeps reading order 430 smart-blue
  ---
  duration_ms: 1489.243708
  type: 'test'
  ...
# Subtest: multiline rich question keeps reading order 1024 smart-blue
ok 137 - multiline rich question keeps reading order 1024 smart-blue
  ---
  duration_ms: 1158.559958
  type: 'test'
  ...
# Subtest: multiline rich question keeps reading order 1440 smart-blue
ok 138 - multiline rich question keeps reading order 1440 smart-blue
  ---
  duration_ms: 1395.366375
  type: 'test'
  ...
# Subtest: five independent choice questions keep their own option cards 320 garden
ok 139 - five independent choice questions keep their own option cards 320 garden
  ---
  duration_ms: 3345.832916
  type: 'test'
  ...
# Subtest: five independent choice questions keep their own option cards 390 garden
ok 140 - five independent choice questions keep their own option cards 390 garden
  ---
  duration_ms: 3230.990292
  type: 'test'
  ...
# Subtest: five independent choice questions keep their own option cards 430 garden
ok 141 - five independent choice questions keep their own option cards 430 garden
  ---
  duration_ms: 3118.84425
  type: 'test'
  ...
# Subtest: five independent choice questions keep their own option cards 1024 garden
ok 142 - five independent choice questions keep their own option cards 1024 garden
  ---
  duration_ms: 2919.158875
  type: 'test'
  ...
# Subtest: five independent choice questions keep their own option cards 1440 garden
ok 143 - five independent choice questions keep their own option cards 1440 garden
  ---
  duration_ms: 2914.334625
  type: 'test'
  ...
# Subtest: five independent choice questions keep their own option cards 320 smart-blue
ok 144 - five independent choice questions keep their own option cards 320 smart-blue
  ---
  duration_ms: 3175.312375
  type: 'test'
  ...
# Subtest: five independent choice questions keep their own option cards 390 smart-blue
ok 145 - five independent choice questions keep their own option cards 390 smart-blue
  ---
  duration_ms: 3159.617541
  type: 'test'
  ...
# Subtest: five independent choice questions keep their own option cards 430 smart-blue
ok 146 - five independent choice questions keep their own option cards 430 smart-blue
  ---
  duration_ms: 3647.081667
  type: 'test'
  ...
# Subtest: five independent choice questions keep their own option cards 1024 smart-blue
ok 147 - five independent choice questions keep their own option cards 1024 smart-blue
  ---
  duration_ms: 2972.91525
  type: 'test'
  ...
# Subtest: five independent choice questions keep their own option cards 1440 smart-blue
ok 148 - five independent choice questions keep their own option cards 1440 smart-blue
  ---
  duration_ms: 2974.290292
  type: 'test'
  ...
# Subtest: new WrongBook capture enters manual collection before and after choosing a notebook
ok 149 - new WrongBook capture enters manual collection before and after choosing a notebook
  ---
  duration_ms: 1311.498916
  type: 'test'
  ...
# Subtest: teacher photo-study keeps notebook through upload and collection selected
ok 150 - teacher photo-study keeps notebook through upload and collection selected
  ---
  duration_ms: 1706.421459
  type: 'test'
  ...
# Subtest: teacher photo-study keeps notebook through upload and collection unselected
ok 151 - teacher photo-study keeps notebook through upload and collection unselected
  ---
  duration_ms: 1742.734584
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification desktop
ok 152 - two-entry acquisition and explicit verification desktop
  ---
  duration_ms: 1878.104333
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification mobile
ok 153 - two-entry acquisition and explicit verification mobile
  ---
  duration_ms: 2123.5675
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification teacher-desktop
ok 154 - two-entry acquisition and explicit verification teacher-desktop
  ---
  duration_ms: 1448.4885
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification teacher-mobile
ok 155 - two-entry acquisition and explicit verification teacher-mobile
  ---
  duration_ms: 1784.392333
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification manual-desktop
ok 156 - two-entry acquisition and explicit verification manual-desktop
  ---
  duration_ms: 1538.722
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification manual-mobile
ok 157 - two-entry acquisition and explicit verification manual-mobile
  ---
  duration_ms: 1477.260083
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification single-desktop
ok 158 - two-entry acquisition and explicit verification single-desktop
  ---
  duration_ms: 1425.136833
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification single-mobile
ok 159 - two-entry acquisition and explicit verification single-mobile
  ---
  duration_ms: 1611.092167
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification incomplete-desktop
ok 160 - two-entry acquisition and explicit verification incomplete-desktop
  ---
  duration_ms: 1572.681083
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification incomplete-mobile
ok 161 - two-entry acquisition and explicit verification incomplete-mobile
  ---
  duration_ms: 1734.667209
  type: 'test'
  ...
# Subtest: single uploaded question recognizes automatically and enters the independent learning route only after review
ok 162 - single uploaded question recognizes automatically and enters the independent learning route only after review
  ---
  duration_ms: 1590.606916
  type: 'test'
  ...
# Subtest: all upload sources restore the same learning session before collection
ok 163 - all upload sources restore the same learning session before collection
  ---
  duration_ms: 6901.274667
  type: 'test'
  ...
# Subtest: all upload sources restore the same learning session after collection
ok 164 - all upload sources restore the same learning session after collection
  ---
  duration_ms: 6921.790292
  type: 'test'
  ...
# Subtest: saved region crop layout desktop 1 images
ok 165 - saved region crop layout desktop 1 images
  ---
  duration_ms: 1398.884708
  type: 'test'
  ...
# Subtest: saved region crop layout desktop 3 images
ok 166 - saved region crop layout desktop 3 images
  ---
  duration_ms: 1247.548084
  type: 'test'
  ...
# Subtest: saved region crop layout mobile 1 images
ok 167 - saved region crop layout mobile 1 images
  ---
  duration_ms: 1485.916542
  type: 'test'
  ...
# Subtest: saved region crop layout mobile 3 images
ok 168 - saved region crop layout mobile 3 images
  ---
  duration_ms: 1374.91875
  type: 'test'
  ...
# Subtest: synthetic geometry source survives recognition, editing and original study 1440
ok 169 - synthetic geometry source survives recognition, editing and original study 1440
  ---
  duration_ms: 1039.116625
  type: 'test'
  ...
# Subtest: synthetic geometry source survives recognition, editing and original study 390
ok 170 - synthetic geometry source survives recognition, editing and original study 390
  ---
  duration_ms: 1351.731875
  type: 'test'
  ...
# Subtest: synthetic chart source survives recognition, editing and original study 1440
ok 171 - synthetic chart source survives recognition, editing and original study 1440
  ---
  duration_ms: 1042.555666
  type: 'test'
  ...
# Subtest: synthetic chart source survives recognition, editing and original study 390
ok 172 - synthetic chart source survives recognition, editing and original study 390
  ---
  duration_ms: 1309.033458
  type: 'test'
  ...
# Subtest: synthetic geometry source survives recognition, editing and original study 390 missing essential diagram
ok 173 - synthetic geometry source survives recognition, editing and original study 390 missing essential diagram
  ---
  duration_ms: 826.526291
  type: 'test'
  ...
# Subtest: simple photo review teacher 320x700
ok 174 - simple photo review teacher 320x700
  ---
  duration_ms: 887.727833
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844
ok 175 - simple photo review teacher 390x844
  ---
  duration_ms: 1003.833667
  type: 'test'
  ...
# Subtest: simple photo review teacher 667x375
ok 176 - simple photo review teacher 667x375
  ---
  duration_ms: 1012.425584
  type: 'test'
  ...
# Subtest: simple photo review teacher 1440x900
ok 177 - simple photo review teacher 1440x900
  ---
  duration_ms: 1022.495958
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 missing material remains blocked
ok 178 - simple photo review teacher 390x844 missing material remains blocked
  ---
  duration_ms: 907.523042
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 missing model evidence remains blocked
ok 179 - simple photo review teacher 390x844 missing model evidence remains blocked
  ---
  duration_ms: 988.871958
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 edited recheck changed cannot infer confirmation
ok 180 - simple photo review teacher 390x844 edited recheck changed cannot infer confirmation
  ---
  duration_ms: 834.866459
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 edited recheck incomplete cannot infer confirmation
ok 181 - simple photo review teacher 390x844 edited recheck incomplete cannot infer confirmation
  ---
  duration_ms: 907.061458
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 edited recheck failed cannot infer confirmation
ok 182 - simple photo review teacher 390x844 edited recheck failed cannot infer confirmation
  ---
  duration_ms: 1053.93575
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 edited recheck rejected cannot infer confirmation
ok 183 - simple photo review teacher 390x844 edited recheck rejected cannot infer confirmation
  ---
  duration_ms: 939.975541
  type: 'test'
  ...
# Subtest: simple photo review collect 320x700
ok 184 - simple photo review collect 320x700
  ---
  duration_ms: 854.240542
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844
ok 185 - simple photo review collect 390x844
  ---
  duration_ms: 1106.610958
  type: 'test'
  ...
# Subtest: simple photo review collect 667x375
ok 186 - simple photo review collect 667x375
  ---
  duration_ms: 899.131084
  type: 'test'
  ...
# Subtest: simple photo review collect 1440x900
ok 187 - simple photo review collect 1440x900
  ---
  duration_ms: 922.929292
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 missing material remains blocked
ok 188 - simple photo review collect 390x844 missing material remains blocked
  ---
  duration_ms: 892.023333
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 missing model evidence remains blocked
ok 189 - simple photo review collect 390x844 missing model evidence remains blocked
  ---
  duration_ms: 1051.15675
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 edited recheck changed cannot infer confirmation
ok 190 - simple photo review collect 390x844 edited recheck changed cannot infer confirmation
  ---
  duration_ms: 970.712542
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 edited recheck incomplete cannot infer confirmation
ok 191 - simple photo review collect 390x844 edited recheck incomplete cannot infer confirmation
  ---
  duration_ms: 1045.236833
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 edited recheck failed cannot infer confirmation
ok 192 - simple photo review collect 390x844 edited recheck failed cannot infer confirmation
  ---
  duration_ms: 1078.286125
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 edited recheck rejected cannot infer confirmation
ok 193 - simple photo review collect 390x844 edited recheck rejected cannot infer confirmation
  ---
  duration_ms: 1013.852666
  type: 'test'
  ...
# Subtest: one final collection action saves every dirty text before rechecking selected questions complete
ok 194 - one final collection action saves every dirty text before rechecking selected questions complete
  ---
  duration_ms: 1273.313208
  type: 'test'
  ...
# Subtest: one final collection action saves every dirty text before rechecking selected questions second-incomplete
ok 195 - one final collection action saves every dirty text before rechecking selected questions second-incomplete
  ---
  duration_ms: 1106.640709
  type: 'test'
  ...
# Subtest: one final collection action saves every dirty text before rechecking selected questions second-unselected
ok 196 - one final collection action saves every dirty text before rechecking selected questions second-unselected
  ---
  duration_ms: 1292.730625
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 320 selected
ok 197 - compact collection keeps notebook and durable receipt 320 selected
  ---
  duration_ms: 2424.912292
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 390 selected
ok 198 - compact collection keeps notebook and durable receipt 390 selected
  ---
  duration_ms: 1758.979125
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 430 selected
ok 199 - compact collection keeps notebook and durable receipt 430 selected
  ---
  duration_ms: 1590.459125
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 1024 selected
ok 200 - compact collection keeps notebook and durable receipt 1024 selected
  ---
  duration_ms: 1632.540667
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 1440 selected
ok 201 - compact collection keeps notebook and durable receipt 1440 selected
  ---
  duration_ms: 1245.397208
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 390 partial
ok 202 - compact collection keeps notebook and durable receipt 390 partial
  ---
  duration_ms: 1182.819959
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 390 all
ok 203 - compact collection keeps notebook and durable receipt 390 all
  ---
  duration_ms: 1157.160625
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 390 read-failed
ok 204 - compact collection keeps notebook and durable receipt 390 read-failed
  ---
  duration_ms: 1470.66225
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 1440x600
ok 205 - multi-question review scroll reaches editing and collection 1440x600
  ---
  duration_ms: 2067.953375
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 1024x768
ok 206 - multi-question review scroll reaches editing and collection 1024x768
  ---
  duration_ms: 1980.121209
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 320x700
ok 207 - multi-question review scroll reaches editing and collection 320x700
  ---
  duration_ms: 2106.854417
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 390x844
ok 208 - multi-question review scroll reaches editing and collection 390x844
  ---
  duration_ms: 2368.384209
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 430x844
ok 209 - multi-question review scroll reaches editing and collection 430x844
  ---
  duration_ms: 2032.543917
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 667x375
ok 210 - multi-question review scroll reaches editing and collection 667x375
  ---
  duration_ms: 2179.897708
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 390x844 smart-blue
ok 211 - multi-question review scroll reaches editing and collection 390x844 smart-blue
  ---
  duration_ms: 2224.178
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 1024x768 smart-blue
ok 212 - multi-question review scroll reaches editing and collection 1024x768 smart-blue
  ---
  duration_ms: 2242.907708
  type: 'test'
  ...
# Subtest: photo wait state: an in-flight upload is not a failure; rejected upload retries the same receipt
ok 213 - photo wait state: an in-flight upload is not a failure; rejected upload retries the same receipt
  ---
  duration_ms: 1261.932625
  type: 'test'
  ...
# Subtest: photo wait state: delayed whole-page recognition keeps the uploaded original and exposes cancel
ok 214 - photo wait state: delayed whole-page recognition keeps the uploaded original and exposes cancel
  ---
  duration_ms: 1162.458333
  type: 'test'
  ...
# Subtest: photo wait state: delayed recognition describes the active question as recognizing
ok 215 - photo wait state: delayed recognition describes the active question as recognizing
  ---
  duration_ms: 876.05175
  type: 'test'
  ...
# Subtest: photo wait state: recognition success followed by batch-read failure retries only the canonical read
ok 216 - photo wait state: recognition success followed by batch-read failure retries only the canonical read
  ---
  duration_ms: 1262.190541
  type: 'test'
  ...
# Subtest: photo wait state: an open leave dialog unlocks after recognition succeeds but batch synchronization fails
ok 217 - photo wait state: an open leave dialog unlocks after recognition succeeds but batch synchronization fails
  ---
  duration_ms: 1520.973958
  type: 'test'
  ...
# Subtest: pointing at a user-edited question preserves recognition provenance
ok 218 - pointing at a user-edited question preserves recognition provenance
  ---
  duration_ms: 1343.680834
  type: 'test'
  ...
# Subtest: final collection verification retries the original unknown receipt
ok 219 - final collection verification retries the original unknown receipt
  ---
  duration_ms: 1169.327292
  type: 'test'
  ...
# Subtest: final collection verification reloads a changed version before creating a new receipt
ok 220 - final collection verification reloads a changed version before creating a new receipt
  ---
  duration_ms: 1292.3065
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.
# More info: https://sass-lang.com/d/legacy-js-api
# Subtest: \#1101 补交失败后改回已判错答案仍禁止重复，恢复补交内容才复用原请求
ok 221 - \#1101 补交失败后改回已判错答案仍禁止重复，恢复补交内容才复用原请求
  ---
  duration_ms: 5706.678958
  type: 'test'
  ...
# Subtest: 同名数学学科聚合新旧题，个人数学本独立筛选，刷新不写归属
ok 222 - 同名数学学科聚合新旧题，个人数学本独立筛选，刷新不写归属
  ---
  duration_ms: 1455.662125
  type: 'test'
  ...
# Subtest: \#1101 答案字符正确但理由未通过时明确整体结果，补正后才可完成
ok 223 - \#1101 答案字符正确但理由未通过时明确整体结果，补正后才可完成
  ---
  duration_ms: 21451.956833
  type: 'test'
  ...
# Subtest: \#1101 同题卡ID的旧收据不锁新题，完成资格未确认时不在前端伪造通过
ok 224 - \#1101 同题卡ID的旧收据不锁新题，完成资格未确认时不在前端伪造通过
  ---
  duration_ms: 18250.458208
  type: 'test'
  ...
# Subtest: 英语原题 390/结构化/are 作答与讨论隔离、503刷新原请求重试
ok 225 - 英语原题 390/结构化/are 作答与讨论隔离、503刷新原请求重试
  ---
  duration_ms: 861.5305
  type: 'test'
  ...
# Subtest: 英语原题 390/结构化/is 作答与讨论隔离、503刷新原请求重试
ok 226 - 英语原题 390/结构化/is 作答与讨论隔离、503刷新原请求重试
  ---
  duration_ms: 960.383708
  type: 'test'
  ...
# Subtest: 英语原题 390/旧开放题/are 作答与讨论隔离、503刷新原请求重试
ok 227 - 英语原题 390/旧开放题/are 作答与讨论隔离、503刷新原请求重试
  ---
  duration_ms: 902.715833
  type: 'test'
  ...
# Subtest: 英语原题 390/旧开放题/is 作答与讨论隔离、503刷新原请求重试
ok 228 - 英语原题 390/旧开放题/is 作答与讨论隔离、503刷新原请求重试
  ---
  duration_ms: 891.361625
  type: 'test'
  ...
# Subtest: 英语原题 1440/结构化/are 作答与讨论隔离、503刷新原请求重试
ok 229 - 英语原题 1440/结构化/are 作答与讨论隔离、503刷新原请求重试
  ---
  duration_ms: 911.008083
  type: 'test'
  ...
# Subtest: 英语原题 1440/结构化/is 作答与讨论隔离、503刷新原请求重试
ok 230 - 英语原题 1440/结构化/is 作答与讨论隔离、503刷新原请求重试
  ---
  duration_ms: 809.321875
  type: 'test'
  ...
# Subtest: 英语原题 1440/旧开放题/are 作答与讨论隔离、503刷新原请求重试
ok 231 - 英语原题 1440/旧开放题/are 作答与讨论隔离、503刷新原请求重试
  ---
  duration_ms: 878.852875
  type: 'test'
  ...
# Subtest: 英语原题 1440/旧开放题/is 作答与讨论隔离、503刷新原请求重试
ok 232 - 英语原题 1440/旧开放题/is 作答与讨论隔离、503刷新原请求重试
  ---
  duration_ms: 838.500333
  type: 'test'
  ...
# Subtest: 自然对话开放题新作答，失败后保留题卡和独立讨论草稿，刷新同身份重试
ok 233 - 自然对话开放题新作答，失败后保留题卡和独立讨论草稿，刷新同身份重试
  ---
  duration_ms: 1373.794667
  type: 'test'
  ...
# Subtest: 自然对话开放题升级恢复旧待提交请求，失败后保留题卡和独立讨论草稿，刷新同身份重试
ok 234 - 自然对话开放题升级恢复旧待提交请求，失败后保留题卡和独立讨论草稿，刷新同身份重试
  ---
  duration_ms: 1622.949875
  type: 'test'
  ...
# Subtest: 拍题旧开放题拒绝纯空白，保留非空答案原字节
ok 235 - 拍题旧开放题拒绝纯空白，保留非空答案原字节
  ---
  duration_ms: 1153.573458
  type: 'test'
  ...
# Subtest: photo garden 完成失败不庆祝，成功后两秒烟花与鼓励随返回保留，重入不重复
ok 236 - photo garden 完成失败不庆祝，成功后两秒烟花与鼓励随返回保留，重入不重复
  ---
  duration_ms: 14574.534541
  type: 'test'
  ...
# Subtest: photo smart-blue 完成失败不庆祝，成功后两秒烟花与鼓励随返回保留，重入不重复
ok 237 - photo smart-blue 完成失败不庆祝，成功后两秒烟花与鼓励随返回保留，重入不重复
  ---
  duration_ms: 15435.192083
  type: 'test'
  ...
# Subtest: natural garden 完成失败不庆祝，成功后两秒烟花与鼓励随返回保留，重入不重复
ok 238 - natural garden 完成失败不庆祝，成功后两秒烟花与鼓励随返回保留，重入不重复
  ---
  duration_ms: 15477.316083
  type: 'test'
  ...
# Subtest: natural smart-blue 完成失败不庆祝，成功后两秒烟花与鼓励随返回保留，重入不重复
ok 239 - natural smart-blue 完成失败不庆祝，成功后两秒烟花与鼓励随返回保留，重入不重复
  ---
  duration_ms: 15905.167792
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Subtest: prepared image intent uses real IndexedDB across quota, refresh, identity and clear boundaries
ok 240 - prepared image intent uses real IndexedDB across quota, refresh, identity and clear boundaries
  ---
  duration_ms: 1457.952167
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Subtest: 拍题评分安全回退保留开放原答与多空编码，刷新后可讨论和换题
ok 241 - 拍题评分安全回退保留开放原答与多空编码，刷新后可讨论和换题
  ---
  duration_ms: 2039.012375
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Subtest: 拍题会话恢复旧判断题时按 responseMode 显示正确或错误控件
ok 242 - 拍题会话恢复旧判断题时按 responseMode 显示正确或错误控件
  ---
  duration_ms: 1169.68575
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Subtest: missing prepared attachment blocks text fallback until explicit discard
ok 243 - missing prepared attachment blocks text fallback until explicit discard
  ---
  duration_ms: 1412.375667
  type: 'test'
  ...
# Subtest: 错题教练去除折行改写的旧题，保留提示且可作答
ok 244 - 错题教练去除折行改写的旧题，保留提示且可作答
  ---
  duration_ms: 1066.25275
  type: 'test'
  ...
# Subtest: 错题本 single_choice 题卡可操作，草稿与提交结果刷新不丢失
ok 245 - 错题本 single_choice 题卡可操作，草稿与提交结果刷新不丢失
  ---
  duration_ms: 1038.967666
  type: 'test'
  ...
# Subtest: 错题本 fill_blank 题卡可操作，草稿与提交结果刷新不丢失
ok 246 - 错题本 fill_blank 题卡可操作，草稿与提交结果刷新不丢失
  ---
  duration_ms: 1143.152875
  type: 'test'
  ...
# Subtest: 错题本的带图变式同时显示平行四边形图示和可作答题卡
ok 247 - 错题本的带图变式同时显示平行四边形图示和可作答题卡
  ---
  duration_ms: 790.83575
  type: 'test'
  ...
# Subtest: 完整解答题保留正文与题图，通过独立作答区提交并刷新恢复
ok 248 - 完整解答题保留正文与题图，通过独立作答区提交并刷新恢复
  ---
  duration_ms: 839.480833
  type: 'test'
  ...
# Subtest: 证明步骤分段加粗，桌面与手机均自然换行
ok 249 - 证明步骤分段加粗，桌面与手机均自然换行
  ---
  duration_ms: 902.318834
  type: 'test'
  ...
# Subtest: 损坏的题卡不会泄露协议或阻断继续对话
ok 250 - 损坏的题卡不会泄露协议或阻断继续对话
  ---
  duration_ms: 836.35925
  type: 'test'
  ...
# Subtest: 题卡内部修复失败后的安全回复仍允许讨论，不显示技术重试按钮
ok 251 - 题卡内部修复失败后的安全回复仍允许讨论，不显示技术重试按钮
  ---
  duration_ms: 868.705875
  type: 'test'
  ...
# Subtest: 学习输入框自动增高，粘贴和拖图可预览移除，默认流式且不显示开关
ok 252 - 学习输入框自动增高，粘贴和拖图可预览移除，默认流式且不显示开关
  ---
  duration_ms: 944.615833
  type: 'test'
  ...
# Subtest: 错题学习地图显示保存的标准几何示意图
ok 253 - 错题学习地图显示保存的标准几何示意图
  ---
  duration_ms: 821.408792
  type: 'test'
  ...
# Subtest: 历史纯文字学习地图可补绘标准几何示意图
ok 254 - 历史纯文字学习地图可补绘标准几何示意图
  ---
  duration_ms: 745.668958
  type: 'test'
  ...
# Subtest: 代数题不显示不可用的补绘入口
ok 255 - 代数题不显示不可用的补绘入口
  ---
  duration_ms: 793.374583
  type: 'test'
  ...
# Subtest: 只有对话讲解的几何题不显示不可用的补绘入口
ok 256 - 只有对话讲解的几何题不显示不可用的补绘入口
  ---
  duration_ms: 804.996125
  type: 'test'
  ...
# Subtest: 空白地图的几何题不显示不可用的补绘入口
ok 257 - 空白地图的几何题不显示不可用的补绘入口
  ---
  duration_ms: 829.689959
  type: 'test'
  ...
# Subtest: 三步保留右侧下一步与完成动作，操作区紧凑且桌面手机不溢出
ok 258 - 三步保留右侧下一步与完成动作，操作区紧凑且桌面手机不溢出
  ---
  duration_ms: 1586.205958
  type: 'test'
  ...
# Subtest: 进入费曼主动开场，原讲解与未发送草稿仍可恢复
ok 259 - 进入费曼主动开场，原讲解与未发送草稿仍可恢复
  ---
  duration_ms: 1053.767
  type: 'test'
  ...
# Subtest: 首次进入变式直接出题
ok 260 - 首次进入变式直接出题
  ---
  duration_ms: 973.940375
  type: 'test'
  ...
# Subtest: 首次进入变式直接出题，失败请求历史不能阻断
ok 261 - 首次进入变式直接出题，失败请求历史不能阻断
  ---
  duration_ms: 901.3915
  type: 'test'
  ...
# Subtest: 返回已有变式不重复出题，再练一道沿用换题且保留旧题
ok 262 - 返回已有变式不重复出题，再练一道沿用换题且保留旧题
  ---
  duration_ms: 974.020708
  type: 'test'
  ...
# Subtest: 完成本题保存失败留在当前页，刷新重试保持身份并返回错题本
ok 263 - 完成本题保存失败留在当前页，刷新重试保持身份并返回错题本
  ---
  duration_ms: 990.84725
  type: 'test'
  ...
# Subtest: 错题语音超限保留全文并禁止按钮和回车发送，缩短后恢复
ok 264 - 错题语音超限保留全文并禁止按钮和回车发送，缩短后恢复
  ---
  duration_ms: 1544.825917
  type: 'test'
  ...
# Subtest: 错题辅导无语音提示保留草稿并可重录 320
ok 265 - 错题辅导无语音提示保留草稿并可重录 320
  ---
  duration_ms: 1591.906667
  type: 'test'
  ...
# Subtest: 错题辅导无语音提示保留草稿并可重录 390
ok 266 - 错题辅导无语音提示保留草稿并可重录 390
  ---
  duration_ms: 1576.652584
  type: 'test'
  ...
# Subtest: 错题辅导无语音提示保留草稿并可重录 430
ok 267 - 错题辅导无语音提示保留草稿并可重录 430
  ---
  duration_ms: 1539.288667
  type: 'test'
  ...
# Subtest: 错题辅导无语音提示保留草稿并可重录 1024
ok 268 - 错题辅导无语音提示保留草稿并可重录 1024
  ---
  duration_ms: 1475.457083
  type: 'test'
  ...
# Subtest: 错题辅导无语音提示保留草稿并可重录 1440
ok 269 - 错题辅导无语音提示保留草稿并可重录 1440
  ---
  duration_ms: 1651.846958
  type: 'test'
  ...
# Subtest: 错题教练按住空格录音，松开经真实 multipart 上传回填草稿
ok 270 - 错题教练按住空格录音，松开经真实 multipart 上传回填草稿
  ---
  duration_ms: 3752.125542
  type: 'test'
  ...
# Subtest: 错题辅导语音连接失败可重试，草稿保留并恢复录音与手动发送
ok 271 - 错题辅导语音连接失败可重试，草稿保留并恢复录音与手动发送
  ---
  duration_ms: 1430.634208
  type: 'test'
  ...
# Subtest: 错题教练横屏手机触摸录音贴合输入区并回填草稿
ok 272 - 错题教练横屏手机触摸录音贴合输入区并回填草稿
  ---
  duration_ms: 1416.8035
  type: 'test'
  ...
# Subtest: 题卡提交接收前断网保留答案与空输入框，刷新可重试
ok 273 - 题卡提交接收前断网保留答案与空输入框，刷新可重试
  ---
  duration_ms: 897.982042
  type: 'test'
  ...
# Subtest: 题卡提交接收前断网保留答案与原文字草稿，刷新可重试
ok 274 - 题卡提交接收前断网保留答案与原文字草稿，刷新可重试
  ---
  duration_ms: 939.665584
  type: 'test'
  ...
# Subtest: 题卡提交接收后中断保留答案与空输入框，刷新可重试
ok 275 - 题卡提交接收后中断保留答案与空输入框，刷新可重试
  ---
  duration_ms: 917.594625
  type: 'test'
  ...
# Subtest: 题卡提交接收后中断保留答案与原文字草稿，刷新可重试
ok 276 - 题卡提交接收后中断保留答案与原文字草稿，刷新可重试
  ---
  duration_ms: 847.758208
  type: 'test'
  ...
# Subtest: 待恢复图片阻止题卡提交，刷新后仅明确放弃才可继续作答
ok 277 - 待恢复图片阻止题卡提交，刷新后仅明确放弃才可继续作答
  ---
  duration_ms: 886.295916
  type: 'test'
  ...
# Subtest: 错题辅导六处新增语义控件复用正式ElButton并保持双端主题键盘契约
ok 278 - 错题辅导六处新增语义控件复用正式ElButton并保持双端主题键盘契约
  ---
  duration_ms: 1899.018959
  type: 'test'
  ...
# Subtest: 复合题卡 multiple_choice 接收前断网保留空聊天草稿和理由，刷新同请求重试
ok 279 - 复合题卡 multiple_choice 接收前断网保留空聊天草稿和理由，刷新同请求重试
  ---
  duration_ms: 981.445667
  type: 'test'
  ...
# Subtest: 复合题卡 multiple_choice 接收前断网保留非空聊天草稿和理由，刷新同请求重试
ok 280 - 复合题卡 multiple_choice 接收前断网保留非空聊天草稿和理由，刷新同请求重试
  ---
  duration_ms: 1096.330833
  type: 'test'
  ...
# Subtest: 复合题卡 true_false 接收前断网保留空聊天草稿和理由，刷新同请求重试
ok 281 - 复合题卡 true_false 接收前断网保留空聊天草稿和理由，刷新同请求重试
  ---
  duration_ms: 1137.3265
  type: 'test'
  ...
# Subtest: 复合题卡 true_false 接收前断网保留非空聊天草稿和理由，刷新同请求重试
ok 282 - 复合题卡 true_false 接收前断网保留非空聊天草稿和理由，刷新同请求重试
  ---
  duration_ms: 1202.629042
  type: 'test'
  ...
# Subtest: 复合题卡 fill_blank 接收前断网保留空聊天草稿和理由，刷新同请求重试
ok 283 - 复合题卡 fill_blank 接收前断网保留空聊天草稿和理由，刷新同请求重试
  ---
  duration_ms: 1164.218708
  type: 'test'
  ...
# Subtest: 复合题卡 fill_blank 接收前断网保留非空聊天草稿和理由，刷新同请求重试
ok 284 - 复合题卡 fill_blank 接收前断网保留非空聊天草稿和理由，刷新同请求重试
  ---
  duration_ms: 1220.823583
  type: 'test'
  ...
# Subtest: 错题题卡提交不上传或清除聊天待发送图片
ok 285 - 错题题卡提交不上传或清除聊天待发送图片
  ---
  duration_ms: 771.282667
  type: 'test'
  ...
# Subtest: 复合题卡 multiple_choice 已有pending刷新不反填聊天草稿
ok 286 - 复合题卡 multiple_choice 已有pending刷新不反填聊天草稿
  ---
  duration_ms: 741.936958
  type: 'test'
  ...
# Subtest: 复合题卡 true_false 已有pending刷新不反填聊天草稿
ok 287 - 复合题卡 true_false 已有pending刷新不反填聊天草稿
  ---
  duration_ms: 780.288125
  type: 'test'
  ...
# Subtest: 复合题卡 fill_blank 已有pending刷新不反填聊天草稿
ok 288 - 复合题卡 fill_blank 已有pending刷新不反填聊天草稿
  ---
  duration_ms: 769.28925
  type: 'test'
  ...
# Subtest: 题卡接收后中断重试不改变原请求的聊天图片语义
ok 289 - 题卡接收后中断重试不改变原请求的聊天图片语义
  ---
  duration_ms: 896.07825
  type: 'test'
  ...
# Subtest: 旧版本遗留的内部题卡草稿不会在刷新或切换步骤时泄露
ok 290 - 旧版本遗留的内部题卡草稿不会在刷新或切换步骤时泄露
  ---
  duration_ms: 805.509708
  type: 'test'
  ...
# Subtest: 快捷提示断网时保留原有文字重试方式
ok 291 - 快捷提示断网时保留原有文字重试方式
  ---
  duration_ms: 725.490042
  type: 'test'
  ...
# Subtest: 拍题完成本题仅在服务端确认后返回错题本，失败重试复用请求
ok 292 - 拍题完成本题仅在服务端确认后返回错题本，失败重试复用请求
  ---
  duration_ms: 1072.147125
  type: 'test'
  ...
# Subtest: 防回归：错题与拍题辅导只保留输入框语音入口，不得重加按住说话按钮
ok 293 - 防回归：错题与拍题辅导只保留输入框语音入口，不得重加按住说话按钮
  ---
  duration_ms: 1368.590084
  type: 'test'
  ...
# Subtest: 拍题辅导无语音提示保留草稿并可重录 320
ok 294 - 拍题辅导无语音提示保留草稿并可重录 320
  ---
  duration_ms: 1587.737708
  type: 'test'
  ...
# Subtest: 拍题辅导无语音提示保留草稿并可重录 390
ok 295 - 拍题辅导无语音提示保留草稿并可重录 390
  ---
  duration_ms: 1600.579208
  type: 'test'
  ...
# Subtest: 拍题辅导无语音提示保留草稿并可重录 430
ok 296 - 拍题辅导无语音提示保留草稿并可重录 430
  ---
  duration_ms: 1499.488833
  type: 'test'
  ...
# Subtest: 拍题辅导无语音提示保留草稿并可重录 1024
ok 297 - 拍题辅导无语音提示保留草稿并可重录 1024
  ---
  duration_ms: 1588.558875
  type: 'test'
  ...
# Subtest: 拍题辅导无语音提示保留草稿并可重录 1440
ok 298 - 拍题辅导无语音提示保留草稿并可重录 1440
  ---
  duration_ms: 1534.69575
  type: 'test'
  ...
# Subtest: 拍题四步复用语音模块，连续空格录音回填草稿并仅手动发送
ok 299 - 拍题四步复用语音模块，连续空格录音回填草稿并仅手动发送
  ---
  duration_ms: 4042.029584
  type: 'test'
  ...
# Subtest: 拍题输入框在双主题手机、电脑和横屏均可录音回填且不自动发送
ok 300 - 拍题输入框在双主题手机、电脑和横屏均可录音回填且不自动发送
  ---
  duration_ms: 6651.9245
  type: 'test'
  ...
# Subtest: 拍题空格录音结束后转写期间失焦仍保留回填
ok 301 - 拍题空格录音结束后转写期间失焦仍保留回填
  ---
  duration_ms: 1208.582292
  type: 'test'
  ...
# Subtest: 拍题手机输入框取消、切阶段和离页均不上传旧录音
ok 302 - 拍题手机输入框取消、切阶段和离页均不上传旧录音
  ---
  duration_ms: 2139.686833
  type: 'test'
  ...
# Subtest: 拍题输入框语音在加载、不可用、忙和历史状态不误录音
ok 303 - 拍题输入框语音在加载、不可用、忙和历史状态不误录音
  ---
  duration_ms: 7936.62
  type: 'test'
  ...
# Subtest: 拍题四步长按回填，录音中切换阶段取消并保留原阶段草稿
ok 304 - 拍题四步长按回填，录音中切换阶段取消并保留原阶段草稿
  ---
  duration_ms: 1666.982042
  type: 'test'
  ...
# Subtest: 拍题语音超过4000字保留全文、阻止发送，缩短后恢复
ok 305 - 拍题语音超过4000字保留全文、阻止发送，缩短后恢复
  ---
  duration_ms: 1170.208708
  type: 'test'
  ...
# Subtest: 拍题学习补齐原记录英文朗读与粘贴拖入图片，双端保持主操作可见
ok 306 - 拍题学习补齐原记录英文朗读与粘贴拖入图片，双端保持主操作可见
  ---
  duration_ms: 810.172084
  type: 'test'
  ...
# Subtest: 拍题语音连接失败可直接重试恢复，原文字草稿不丢失
ok 307 - 拍题语音连接失败可直接重试恢复，原文字草稿不丢失
  ---
  duration_ms: 684.671458
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/index.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/escape.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/encode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/decode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/decode_codepoint.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-xml.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/generated/encode-html.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-html.js" points to missing source files
# Subtest: 错题本录入进入学生单题拍题路径并保留上下文
ok 308 - 错题本录入进入学生单题拍题路径并保留上下文
  ---
  duration_ms: 2356.068708
  type: 'test'
  ...
# Subtest: 列表选题在手机和电脑加入已有或新建本，失败保留选择且不改学科和原答
ok 309 - 列表选题在手机和电脑加入已有或新建本，失败保留选择且不改学科和原答
  ---
  duration_ms: 22316.242958
  type: 'test'
  ...
# Subtest: 单题录入确认加入后返回错题本，丢响应回读不重复收录或自动开始学习
ok 310 - 单题录入确认加入后返回错题本，丢响应回读不重复收录或自动开始学习
  ---
  duration_ms: 1717.19125
  type: 'test'
  ...
# Subtest: 收录返回列表按成功ID核对缺行，重试只读，空学科仍未分类
ok 311 - 收录返回列表按成功ID核对缺行，重试只读，空学科仍未分类
  ---
  duration_ms: 1271.839125
  type: 'test'
  ...
# Subtest: 无目标本收录后直接返回错题本，刷新保留后端学科且不再展示归档页
ok 312 - 无目标本收录后直接返回错题本，刷新保留后端学科且不再展示归档页
  ---
  duration_ms: 1343.852959
  type: 'test'
  ...
# Subtest: 同一选择器可按固定学科和未分类查看，详情新建本只移动当前题，两端刷新保持归属
ok 313 - 同一选择器可按固定学科和未分类查看，详情新建本只移动当前题，两端刷新保持归属
  ---
  duration_ms: 4981.286084
  type: 'test'
  ...
1..313
# tests 313
# suites 0
# pass 313
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 353942.142584
Core learning browser: PASS — {"name":"browser","status":0,"signal":null,"tests":313,"passed":313,"failed":0,"skipped":0,"cancelled":0,"todo":0,"success":true}
````
## core-learning-browser-postgres.log

原日志 SHA256 `62ccfdc49846f1e3149c03b5a45abdbc48c565ff5ca13596aa55ff62624c887f`。

````text
The files belonging to this database system will be owned by user "daoer".
This user must also own the server process.

The database cluster will be initialized with locale "C.UTF-8".
The default database encoding has accordingly been set to "UTF8".
The default text search configuration will be set to "english".

Data page checksums are disabled.

fixing permissions on existing directory /tmp/xiangyang-core-ci.OiD8Tb ... ok
creating subdirectories ... ok
selecting dynamic shared memory implementation ... posix
selecting default max_connections ... 100
selecting default shared_buffers ... 128MB
selecting default time zone ... Asia/Shanghai
creating configuration files ... ok
running bootstrap script ... ok
performing post-bootstrap initialization ... ok
syncing data to disk ... ok

Success. You can now start the database server using:

    pg_ctl -D /tmp/xiangyang-core-ci.OiD8Tb -l logfile start

waiting for server to start.... done
server started
npm notice run xiangyang-backend@1.0.0 npx
npm notice run 'prisma' db push --skip-generate
Prisma schema loaded from prisma/schema.prisma
Datasource "db": PostgreSQL database "natural_conversation", schemas "public, rag, telemetry" at "127.0.0.1:56177"

🚀  Your database is now in sync with your Prisma schema. Done in 448ms

npm notice run xiangyang-backend@1.0.0 npx
npm notice run 'prisma' db push --skip-generate
Prisma schema loaded from prisma/schema.prisma
Datasource "db": PostgreSQL database "learning_projects_test", schemas "public, rag, telemetry" at "127.0.0.1:56177"

🚀  Your database is now in sync with your Prisma schema. Done in 488ms

npm notice run xiangyang-backend@1.0.0 npx
npm notice run 'prisma' db push --skip-generate
Prisma schema loaded from prisma/schema.prisma
Datasource "db": PostgreSQL database "coach_agent_browser", schemas "public, rag, telemetry" at "127.0.0.1:56177"

🚀  Your database is now in sync with your Prisma schema. Done in 476ms

npm notice run xiangyang-backend@1.0.0 npx
npm notice run 'prisma' db push --skip-generate
Prisma schema loaded from prisma/schema.prisma
Datasource "db": PostgreSQL database "photo_agent_browser_test", schemas "public, rag, telemetry" at "127.0.0.1:56177"

🚀  Your database is now in sync with your Prisma schema. Done in 462ms

TAP version 13
# Subtest: Agent actual pages persist choices through real controllers and PostgreSQL in both entries
ok 1 - Agent actual pages persist choices through real controllers and PostgreSQL in both entries
  ---
  duration_ms: 6759.924917
  type: 'test'
  ...
# Agent real owner browser: ordinary
# Agent real owner browser: wrong
# verified: real PG guide Agent map keeps one composer step entry at 390/1440, focus and navigation, original card/drafts after return and reload, no reading commands, and one saved original receipt
# Subtest: real HTTP + PostgreSQL: image-backed streamed guide, retry, practice and reload
ok 2 - real HTTP + PostgreSQL: image-backed streamed guide, retry, practice and reload
  ---
  duration_ms: 4124.043625
  type: 'test'
  ...
1..2
# tests 2
# suites 0
# pass 2
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 11089.195208
Core learning browser-postgres: PASS — {"name":"browser-postgres","status":0,"signal":null,"tests":2,"passed":2,"failed":0,"skipped":0,"cancelled":0,"todo":0,"success":true}
TAP version 13
# [Nest] 54300  - 10/26/2026, 9:41:21 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# Subtest: whole-page intake on five widths and two themes: real browser upload, verified model tools, correction, reload, review, collect and original image
ok 1 - whole-page intake on five widths and two themes: real browser upload, verified model tools, correction, reload, review, collect and original image
  ---
  duration_ms: 20163.815583
  type: 'test'
  ...
# garden 320px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/artifacts/core-learning/photo-page-agent
# garden 390px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/artifacts/core-learning/photo-page-agent
# garden 430px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/artifacts/core-learning/photo-page-agent
# garden 1024px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/artifacts/core-learning/photo-page-agent
# garden 1440px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/artifacts/core-learning/photo-page-agent
# smart-blue 390px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/artifacts/core-learning/photo-page-agent
# smart-blue 1440px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/artifacts/core-learning/photo-page-agent
# mixed ready/failed pages: real manual rectangle, recognition, collection, final correct/excluded review, completion and refresh passed
# real Controller collection guards: unreviewed and edited-after-review commands rejected with no formal wrong-question writes
# {"boundary":"real-http-duplicate","status":200,"batchId":"84fcc068-fb46-4099-bde9-be9c183f3ef1","targetNotebookId":4,"result":[{"candidateId":"b27bce60-8aa3-44f2-a7c4-4166a0dc6b46","wrongQuestionId":9,"error":null}]}
# {"boundary":"real-http-duplicate","status":200,"batchId":"2e3251cf-99a8-4c5f-84c8-3f7abaec5a9b","targetNotebookId":5,"result":[{"candidateId":"626742b6-f50a-4956-828a-a9abf800445a","wrongQuestionId":null,"error":"已有相同题目，请保留原记录并排除此候选"}]}
# {"boundary":"real-http-duplicate","status":200,"batchId":"f25fc891-1a53-4cd1-a161-d77427a8c83a","targetNotebookId":5,"result":[{"candidateId":"4650d1f2-3b5c-4552-b805-8a7a5d77ea89","wrongQuestionId":10,"error":null}]}
# {"boundary":"real-http-duplicate","status":200,"batchId":"92c7bcb4-c934-4d96-96fa-4c5dcb0588a4","targetNotebookId":5,"result":[{"candidateId":"6f103c61-157c-42b2-948b-144810c29165","wrongQuestionId":11,"error":null}]}
# {"boundary":"real-http-duplicate","status":200,"batchId":"b28e14e1-3dbf-4cf5-bd2e-ab361fefaaa8","targetNotebookId":4,"result":[{"candidateId":"6e80e041-82ab-4f94-9674-ebb2470f5156","wrongQuestionId":12,"error":null}]}
# {"boundary":"real-http-duplicate","status":200,"batchId":"ba765f7d-8cbe-477a-a944-482bedf98092","targetNotebookId":5,"result":[{"candidateId":"ca723e77-cced-49ee-9489-ab37032ddeb9","wrongQuestionId":null,"error":"已有相同题目，请保留原记录并排除此候选"}]}
# real HTTP duplicate verification: cross-batch/book and changed answers rejected; original/candidate unchanged; explicit exclusion completes; changed symbols/options remain distinct; concurrent requests create exactly one record; PostgreSQL and GET projections read back
1..1
# tests 1
# suites 0
# pass 1
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 50034.807292
Local core-learning PostgreSQL browser gate passed. Logs: /Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/artifacts/core-learning
````
