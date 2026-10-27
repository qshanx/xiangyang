# 实际测试版本

以下为本轮开始时的 HEAD 与全部受影响源码/测试/配置 SHA256；当时包含未提交修复，以文件摘要与后续提交逐项相等绑定，不能把 HEAD 单独当作测试版本。文档和截图不影响这些输入。

```json
{
  "head": "e63f33121419c1364949b6003f8d81f4fc3dbcff",
  "sources": {
    "backend/prisma/migrations/20261026140000_photo_page_agent/migration.sql": "d01fb024301138c603b86cafd1744b88420f61e63df4bf7411992af41871c2a1",
    "backend/prisma/schema.prisma": "a59351900ec709de913da14cbe643efa748f1d0edff993fd3b47f3f1324ea2be",
    "backend/scripts/test-photo-study-postgres.sh": "1a77201c23af1656bb267d94a76fc1baee0c3a82df9ee9bdc97e267b678a4726",
    "backend/src/ai-models/adapters/photo-official-chat-completion.adapter.ts": "e22fa1b0d75c024f77507dd5e568c079c2d062c96e67fba3ab7f4c77385ee64d",
    "backend/src/ai-models/ai-models.controller.ts": "4378de478df1c372604685d903865c76db55eed61e2fd2aefb2d55e7f8dfcf6f",
    "backend/src/ai-models/ai-models.service.ts": "9ffcb0d6fafae592eb32b1a15ddd20f177c4886ff19e1a3638f2207cdd0ed66a",
    "backend/src/learning-core/coach-agent/coach-agent-capability.ts": "f6364b3a7de6cb556ea2875dbcf9b1b357a4e7ff8ad99a381159955c1c739b22",
    "backend/src/learning-core/coach-agent/coach-agent-runner.ts": "e2bea4e6c8b3123144a24678618e0e7106ed7d06d3280d3557da13dd065429df",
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
    "backend/test/photo-page-agent.browser.postgres.integration.spec.ts": "5eecbeb8623bb3f91f59bd4fadda65ca547fb9dd9fd82f4932cac7c1c4ddcdea",
    "backend/test/photo-page-agent.postgres.integration.spec.ts": "130d96c0231b45bf6612ecfc3d2451b958493670f09d0cc2f04fef2253307f12",
    "backend/test/photo-page-agent.real.postgres.integration.spec.ts": "6e9323c133109ade8e04f418ab399cbd6e40643ebaf719788e7e7caf0a401895",
    "backend/test/photo-question-identity.spec.ts": "74eb9ce536650d22284c9ff64dcb6dffc40f8785e776aeeb4effb7f417fa53f6",
    "backend/test/photo-study-collection.postgres.integration.spec.ts": "731f158528ad72e5225a96d8f725342d2b43d6f1cd0d25bf0ebae2660c119a4b",
    "backend/test/photo-study-revision.postgres.integration.spec.ts": "f930905a3aecfbd992eb2bd4340a45b5307583fe4e153bdfa7ecbacb0e53e814",
    "backend/test/wrong-question-list-status.spec.ts": "c65065025fb6a6ced321f64ccf7ce18348c9ae93626407a3903a26e6788dcc92",
    "backend/test/wrongbook-knowledge-tags.postgres.integration.spec.ts": "ae272f315602fd531e19eb73fd8099bab3fdd1c2426987ed1f9c3e535c8f5e7d",
    "deploy/scripts/deploy-domestic-frontend.sh": "11bf514c8e1d1eecc9286c08d9b2ebfa3878a2dd9b25849e6eb6e6f3560a1d3c",
    "deploy/scripts/frontend-build-context.spec.mjs": "d0b3ad525d05e860916dabb0ba6b2d2859f852b645a2e9568accde4291c9762c",
    "frontend/src/api/photo-study.ts": "4566894bdd2326e4c7b1f1e8ed67ec5822211cecb88e5f677a1f69d280afc6be",
    "frontend/src/components/photo-study/PhotoBatchReview.vue": "a7f52d891031aadbc16af5f244c7b663ef6db9f6385c71b11dcd780c7429b0a4",
    "frontend/src/components/photo-study/PhotoWholePageReview.vue": "d846c4a6296d9209ff532ecf34756c39662443ed14ec880c1a98b13e7b4d0693",
    "frontend/src/modules/photo-study.ts": "71991b749e7f797347fb4f0a9d6d8749774948319b57c20fd68a4ba22a5374c8",
    "frontend/src/views/admin/AiModelManage.vue": "c695726f3af2714af2bc031391cdb259524580d4d6e342d9edf9409641a43752",
    "frontend/src/views/student/PhotoStudy.vue": "30f9e87b508e254116687e38c4d2648e594293698d5c8cc518f2403a7e695cae",
    "frontend/test/coach-agent-ui.browser.integration.spec.mjs": "afa40d0cb2b86b254db7262297abc972ce6642a71064fa4087dd9a74fd04785a",
    "frontend/test/photo-agent.browser.integration.spec.mjs": "9592e263e85b7978323e43fdff870e1990d3c205819b1d665832a36cabe8d948",
    "frontend/test/photo-inline-study.browser.integration.spec.mjs": "3152ba20ff2f3ee718bd49e1b9f9979346a25f2f80bdeb070656595f82d646c2",
    "frontend/test/photo-protected-merge-navigation.browser.integration.spec.mjs": "bfabe248fb6c75fb4c58776ab513e04407f8081d37bc38c0508dc94837748fd3",
    "frontend/test/photo-two-entry.browser.integration.spec.mjs": "cbf4fb35a7596794534dfb1b8a31dd20c1b1f232fd3c7d9c12c937b74b313fed",
    "scripts/local-ci-build.mjs": "b1adb14167ba06e6b83db5e2a99fa5b4a2dbeb9d0400a4e17c71766d9a992b2c",
    "scripts/local-ci-frontend-suites.json": "dac44276edfc8ad12e22dbe732e659d2dfd1a2c3c29198d91217a4c2eb801a58",
    "scripts/local-ci-plan.mjs": "497bdd5ed03c08d8c2d7b82f739bbe4c23127511c36b6c9c1e12ccab2ba3ba3a",
    "scripts/run-core-learning-ci.sh": "6df5f6f0e8111f2f0fbb6af497841cf3e9da85246c6232f9d0d42632fb7b084d",
    "scripts/test/core-learning-runner.spec.mjs": "5c5f88eaa788410121a79d2c882cb880742086a2d4449430d13144b56f1dba0a",
    "scripts/test/local-ci-build.spec.mjs": "cffff23d0975ec62669cfc1da3c881df4fe3aa912d4654d88fed1bf63e123abb",
    "scripts/test/local-ci-plan.spec.mjs": "7b4f3739a379b557cfcc587c8d5fa0602dce4f4710c2972ad07b40afdcbd884e"
  },
  "commands": [
    {
      "component": "backend-student-learning",
      "exitCode": 0,
      "stdoutSha256": "fcc0605c17986941e12a4185e75f0d39a1674638a9c34223a5a0b6ed9b53efce"
    },
    {
      "component": "browser-postgres",
      "exitCode": 0,
      "stdoutSha256": "7cd0938091d6585d33f60091a15785acf7b96c79c7ca5f68f7e1afd3fcba7396"
    }
  ]
}
```

此后修正的两处发布验收代码（临时发布仓库补契约、归档消费者 ESM 加载）已通过配置专项 `20261026-193545-45024`；业务源码与 PostgreSQL/浏览器测试字节未改变。最终提交版本由默认 CI 另行绑定。

后续修正发布验收代码：`scripts/test/local-ci-release-artifact.spec.mjs` 为临时发布仓库补齐实际契约文件，`deploy/scripts/frontend-build-context.spec.mjs` 改用原生 ESM/TypeScript 加载归档消费者。此外，报告隔离库建库脚本补齐新迁移，前端发布清单断言补齐契约，受控浏览器取消用例改为等待真实取消回执。业务源码及上述定向 PostgreSQL/HTTP 浏览器联调测试未改变；所有最终源码与测试摘要、复验结果见 [最终 CI](final-ci.md)。
