# #1074 原栏目、图号、自然定义修复的正式后端 CI

默认入口在干净cd9ca7b4退出0，按实际相对main范围执行backend部分CI，缺可信全仓基线的限制保持。此前排队取消不算通过，未中断其他任务、未运行full。前端原书按需打开增量在本次完成后才应用，另需正式前端CI及同提交复核；本页不将尚未完成的前端检查、发布或AC-08生产模型验收写为通过。

```json
{
  "coverage": {
    "sha": "cd9ca7b4be79e0525bb9d2904f3f452172e7e6f9",
    "tree": "4acf7e1678e15763c8ac9809e78cd6522beba23e",
    "node": "v22.22.3",
    "scope": "partial",
    "components": [
      "backend"
    ],
    "base": "fe9bb6a0e972fe3b646f7edae398801c6b281d05"
  },
  "command": "bash scripts/local-ci.sh",
  "exitCode": 0,
  "workingTreeClean": true,
  "sourceSha256": {
    "backend/src/outline/outline.service.ts": "18022a6839120791999be2572d2f1f7223478aa94bee82b985c10ff2175e6805",
    "backend/src/rag/retrieval.service.ts": "1099d746b124021ac505fd088867ac0449f1f7cb148266697b99f68999ed2d1f",
    "backend/src/rag/source-citation.service.ts": "94ef6246bfef538916b11a0c63b5f0f1b0a1198cce188b70a2f9d0f785c11316",
    "backend/test/retrieval-document-scoped-version-read.spec.ts": "c8559088c4fe2ac8da8f7a9d726c8c2b501ab6217db484bab9eb7ca72dfd1267",
    "backend/test/grade7-math-structured-rag-http.postgres.integration.spec.ts": "74985e8ca398a06b84a1137fd7a66408957adbfd29e5c6068a488bd401e562e2"
  },
  "logSha256": {
    "backend.log": "48015e34068aae2f37a8899b158d5f6107947ea7c529cb6c2ab7524bb475fd61",
    "rag-cases.log": "bed60c6e6207586d6abbf3d4b07bef0f5bbd426a0b6a5a638581afd79e0d89a6",
    "install-frontend.log": "831684df0181f58ca9306ec73faa05f10185104acd44e80ef92e94c8e0f6026f",
    "backend-build.log": "5a4e38b1636a63c274476f7c2d20106211b1eba1a560ad76e39907514453dfdc",
    "prisma.log": "0b46b061bb03686e4262130098328d261550cb34a3fd35588f2f8c62089fb1e2",
    "test-center-postgres.log": "16512dcfd12a419d4a1df58f1a196aef5c9f5dfad53193e866ef883a7d67f1b9",
    "repository-safety.log": "e2fa9269299001b91e85a5f953d55098505d87939c213faa56dfc455a53a9b8d",
    "install-services-pi-report.log": "c8d02d8d6aea8712d1074b9f4d489b44909726c976448cedddbc8299b0901582",
    "photo-study-migration.log": "ae148ce76e6f2760b7363adf4b9d514d18b3cb420b0319c30338d837bcc65174",
    "rag-tests.log": "1ddc64e4afd43bce5fde4357ce4a6fc6fe509fb7f72bc92f36de4e6e9f083ec6",
    "install-backend.log": "45934f04368b04e2168f73f08165319638b7a623415ce550b630778b0d55a07c",
    "pi-report.log": "618d31b673988c0dd7b9de30b0ac9ef421989a1a5639c227dc560cd31e7b63d1"
  },
  "cleanHttpPostgres": {
    "commit": "cd9ca7b4be79e0525bb9d2904f3f452172e7e6f9",
    "exitCode": 0,
    "pass": 1,
    "fail": 0,
    "skip": 0,
    "logSha256": "6b753bf1ee47fd7aa0798c8c5c4f3f68b0d83f5c1cec5adf27a07a152c9450ed"
  }
}
```

## 实际阶段

```text
PASS repository-safety (26s)
PASS install-backend (0s)
PASS install-frontend (0s)
PASS install-services-pi-report (0s)
PASS pi-report (1s)
PASS prisma (4s)
PASS photo-study-migration (95s)
PASS backend (943s)
PASS test-center-postgres (12s)
PASS rag-tests (3s)
PASS rag-cases (0s)
PASS backend-build (18s)
```

## 后端原始统计

```text
# tests 3108
# pass 3005
# fail 0
# cancelled 0
# skipped 103
# duration_ms 894855.619792
# tests 38
# pass 38
# fail 0
# cancelled 0
# skipped 0
# duration_ms 39716.439334
```

同提交的单个真实Nest HTTP/隔离PostgreSQL补验1/1，0跳过，在应用前端增量前执行。来自正常导入的ready清单、共页末页、跨节前置定义、真实图号来源解析及内容不可变均实测；后续源码不变才可复用。
