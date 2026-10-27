# 八上数学向量小批次与阶段失败红绿证据（2026-10-27）

## 目标与边界

- 关联：Issue #1117，Spec AC-16。
- 原件、书包与生产目标仍为 KB56 / Doc392 / 固定 SHA `aa361d0672af8f5a58f93cac172e902db30bed75ad600ece8129387532a9d6d7`。
- 本记录只证明合并前确定性回归；不把假网关、单测或机器门禁当作生产向量与真实 AI 教练验收。

## 同例旧红

- 旧实现：`03262e7fd16fc3d60a05ae905193086181ce4ae0`。
- 测试文件：取自修复分支 `2e2ea55259a9caadba2866519f93c28fa5c78d31` 的同一 `backend/test/grade8-scoped-embedding.spec.ts`，在旧实现临时 detached worktree 运行；仅测试文件进入临时工作区，产品源码保持旧提交。
- 命令：

```text
node --test --require ts-node/register --test-name-pattern='grade-eight version embedding keeps' test/grade8-scoped-embedding.spec.ts
```

- 原始结果文件：`/private/tmp/grade8-batch-red.tap`。
- 原始关键信号：

```text
not ok 1 - grade-eight version embedding keeps a 25-chunk textbook inside the proven Gateway batch size
error: 'gateway batch exceeds the verified limit'
EmbeddingService.embedVersionTexts (.../src/rag/embedding.service.ts:200:47)
# tests 1
# pass 0
# fail 1
```

失败原因是旧实现使用默认批次10，首个请求即超过测试网关允许的已验证批次2；不是维度、条数或查询阶段的其他失败。

同一旧实现还使用修复分支`2e2ea55259a9caadba2866519f93c28fa5c78d31`的阶段测试文件运行：

```text
node --test --require ts-node/register --test-name-pattern='each real vector stage persists' test/document-import.service.spec.ts
```

原始结果文件为`/private/tmp/grade8-vector-stage-red.tap`，目标失败信号为：

```text
not ok 1 - each real vector stage persists only its bounded failure code and never promotes the old ready pointer
Expected values to be strictly deep-equal:
+ actual failureCode: 'VERSIONED_PIPELINE_FAILED'
- expected failureCode: 'VECTOR_GENERATION_BEGIN_FAILED'
# tests 1
# pass 0
# fail 1
```

这证明旧实现实际经过导入捕获和`markFailed`路径时只保存通用码，不能满足新增的阶段诊断合同；不是仅调用私有分类helper制造的失败。

## 修复后绿

- 实现及加强后的回归提交：`2e2ea55259a9caadba2866519f93c28fa5c78d31`（包含实现提交 `14dfdb29b1f00a0109b0e93a0cfac2af0a5d2591`）。
- 命令：

```text
node --test --require ts-node/register --test-name-pattern='grade-eight version embedding keeps|each real vector stage persists' test/grade8-scoped-embedding.spec.ts test/document-import.service.spec.ts
```

- 原始结果文件：`/private/tmp/grade8-vector-ac16-green.tap`。
- 原始关键信号：

```text
ok 1 - each real vector stage persists only its bounded failure code and never promotes the old ready pointer
ok 2 - grade-eight version embedding keeps a 25-chunk textbook inside the proven Gateway batch size
# tests 2
# pass 2
# fail 0
```

小批次用例在动作完成后核对25个1024维结果，并精确断言请求序列为12批2个加最后1个。阶段用例保留与旧红相同的测试名和主体，分别在generation begin、document embedding、vector persist、query retrieval validation和vector promotion真实调用边界注入内部错误，逐项核对有界失败码、不包含内部详情且document promotion未执行。这里的`persists`只表示导入服务把有界码交给`markFailed` owner；独立审查指出该owner为内存Mock，不能单独证明数据库持久化。随后由`grade7-math-structured-rag-http.postgres.integration.spec.ts`的真实PostgreSQL/Nest导入路径在embedding故障后回读候选`failureCode=VECTOR_EMBEDDING_FAILED`、候选无retrieval pointer、旧ready retrieval pointer的generation/stateVersion不变及document当前版本不变。

## 正式门禁

实现提交`14dfdb29b1f00a0109b0e93a0cfac2af0a5d2591`及加强后的阶段回归/证据提交`ca306c8da5976cdc9b6fbd47db98c74a51da7395`均已分别由`bash scripts/local-ci.sh`执行backend部分CI并通过：repository safety、Prisma、PostgreSQL迁移/约束、backend主测试、RAG cases/tests及backend build。本文档补充提交后仍须重新运行入口并绑定最终提交，才能创建或合并PR。

独立审查补强后的首次正式入口在`d2238eea`因测试清理段仍引用已重命名的`failuresRemaining`而TypeScript编译失败；报告`.runtime/local-ci/20261027-020105-25587/`，该轮不签证、不作为通过。修正后提交`5d6fba056d2eff129abed8ef0ad846862ec4f9f4`重新执行`bash scripts/local-ci.sh`的backend部分CI并通过；报告`.runtime/local-ci/20261027-020930-44363/`，包含真实PostgreSQL/Nest导入用例`ok 555`、backend 3195项无失败、Prisma、RAG tests/cases与backend build。

为使审查快照不依赖未提交的`.runtime`目录，以下保留该次实际输出的原始摘录；`ok 555`没有`# SKIP`，因此不是只编译后跳过。原始`backend.log` SHA256为`953fc4221ff608f4415d955a6522f73ee3c8727f31fd00ec8c69793de9a89d98`，`summary.txt` SHA256为`64ea33289a873ad14d06699608bde0f5a0837742ea9d5a537bec5bbb4dcfb3a1`。

```text
# Subtest: isolated PostgreSQL + Nest HTTP: source bundle import persists and reads a structured Grade 7 math RAG version
ok 555 - isolated PostgreSQL + Nest HTTP: source bundle import persists and reads a structured Grade 7 math RAG version
  ---
  duration_ms: 832.357125
  type: 'test'
  ...
PASS repository-safety (8s)
PASS prisma (2s)
PASS photo-study-migration (32s)
PASS backend (424s)
PASS test-center-postgres (5s)
PASS rag-tests (2s)
PASS rag-cases (0s)
PASS backend-build (1s)
```

恢复同例测试名后的最终代码提交`d21fd164bfd1f9099192cb7a9e059ca69a5c8dd8`再次执行正式入口，plan明确以`62df58d9d641842bef40b2d10c5b666b1f87336d`为base、范围为backend、变化文件为阶段测试与本证据文档；运行目录`.runtime/local-ci/20261027-023043-6915/`。原始`plan.json` SHA256为`e34fa98635b8ce40b5e8486a60e4f5fadce0e1104be5bdfc8b72a4b6206d39b6`，`backend.log`为`e2bf6ea931186578946ab98bee27d50bb20591d218f2bd891e417f62aef27872`，`summary.txt`为`e7e941dffcd819ce570dd66ed0eeca79073fb6f7fb5f389e0221b28cf46c5360`。实际输出原始摘录：

```text
检查范围：backend；计划：.runtime/local-ci/20261027-023043-6915/plan.json
# Subtest: isolated PostgreSQL + Nest HTTP: source bundle import persists and reads a structured Grade 7 math RAG version
ok 555 - isolated PostgreSQL + Nest HTTP: source bundle import persists and reads a structured Grade 7 math RAG version
  ---
  duration_ms: 823.635667
  type: 'test'
  ...
PASS repository-safety (8s)
PASS prisma (2s)
PASS photo-study-migration (31s)
PASS backend (421s)
PASS test-center-postgres (5s)
PASS rag-tests (2s)
PASS rag-cases (0s)
PASS backend-build (1s)
CI 通过：d21fd164bfd1f9099192cb7a9e059ca69a5c8dd8。可推送后登记本地 CI 状态。
```

## 生产晋级事务补充

- AC-16合并提交`d81c01cef1c6b4de9d974bdcaa68bfb49fcd286c`已发布，发布任务与真实网关`document/query`探针通过。
- 同一不可变审核包随后创建`document-version:392:8`；版本只读回查确认1883条内容、165个block、25个chunk、7章和33节已保存，旧ready `392:3`仍生效。
- 导入在`VECTOR_PROMOTION_FAILED`停止，未生成retrieval pointer。AC-18仅为最终generation/pointer原子晋级显式设置60秒事务预算，保留全部哈希、维度、attempt及pointer CAS门禁；生产25/25读回和教练验收仍须在再次发布后完成。

### AC-18 同例旧红与新绿

在基线合并提交`d81c01cef1c6b4de9d974bdcaa68bfb49fcd286c`的临时detached worktree中，只加入修复提交的同一测试断言，不修改产品源码；运行：

```text
node --test --require ts-node/register --test-name-pattern='building candidate can complete a vector generation' test/document-versioning.service.spec.ts
```

原始结果`/private/tmp/grade8-promotion-red.tap`，SHA256 `11aa016fa316217208bfd8230c3c97e4cb60e8deece14d781220956e6a7ea868`：

```text
not ok 1 - a building candidate can complete a vector generation before document publication
Expected values to be strictly deep-equal:
+ actual: undefined
- expected: { timeout: 60000 }
# tests 1
# pass 0
# fail 1
```

同一命令在实现提交`374f8ca1d98da4df0d1c70c72826a032b0f745f7`运行，原始结果`/private/tmp/grade8-promotion-green.tap`，SHA256 `457fcac07f0bf3b33b823544e4be7e6c0d797cc95d2b79822aee48107246d02b`：

```text
ok 1 - a building candidate can complete a vector generation before document publication
# tests 1
# pass 1
# fail 0
```

该同例在实际调用`promoteRetrieval`前先篡改已存向量并确认拒绝、pointer仍为空；恢复合法向量后确认generation与pointer晋级，再断言事务预算，因而不是仅检查源码常量。

实现提交后的pointer保护补验同时运行上述晋级用例与既有防倒退用例：

```text
node --test --require ts-node/register --test-name-pattern='building candidate can complete a vector generation|delayed retrieval generation cannot move the pointer back' test/document-versioning.service.spec.ts
```

原始结果`/private/tmp/grade8-promotion-protection-green.tap`，SHA256 `5c437f74c86451fd8c834b225bd0b006765f5c2939e2050249558a0ea36181c8`：

```text
ok 1 - a building candidate can complete a vector generation before document publication
ok 2 - a delayed retrieval generation cannot move the pointer back behind a newer ready generation
# tests 2
# pass 2
# fail 0
```

第二个用例让较旧building generation面对指向更新ready generation的现有pointer，确认晋级被拒绝，旧pointer不会倒退。

## AC-19 JSONB 高精度向量哈希补查

AC-18 发布后生产候选 `document-version:392:9` 仍返回 `VECTOR_PROMOTION_FAILED`；1883 条内容、165 个 block、25 个 chunk 和质量复核 v2 approved 已读回，retrieval pointer 为空，旧 ready `392:3` 保持可用。该结果排除了“只因默认五秒事务预算失败”的结论。

在全新 loopback PostgreSQL、实际 B1 与 RAG schema cutover 迁移及八上固定审核包中，把 25 个 1024 维向量改为归一化高精度浮点值后，旧哈希实现稳定复现 `VECTOR_PROMOTION_VECTOR_HASH_MISMATCH`。数据库读回与写入前向量的最大绝对差为 `6.938893903907228e-18`；原实现对十进制拼写做哈希，把 JSONB 保值但不保留原小数字符串的行为误判成篡改。精度探针显示 6–13 位有效数字稳定，14/15/17 位在该样本不稳定。

修复统一使用十二位有效数字规范化后的 SHA-256，并保留独立维度、有限值、条数、chunk 哈希和显著数值篡改门禁。同一真实 PostgreSQL 全链路随后通过：25/25 向量、1024 维、generation ready、retrieval pointer 切换、旧 ready 产物哈希不变、失败回执恢复及幂等重放均成立；模型和质量复核在该隔离用例中仍为确定性替身，不能代替发布后的生产验收。

旧红和新绿均执行同一命令：

```text
bash .runtime/grade8-vector/run-vector-native-pg.sh
```

- 旧哈希原始 TAP：`/private/tmp/grade8-jsonb-vector-red.tap`，SHA256 `1e3942cedddff9bd6b2d2383d39df92c239375ce5a52c79e40540ae9cecc7b32`，`0/1`，失败码为 `VECTOR_PROMOTION_VECTOR_HASH_MISMATCH`。
- 十二位规范化原始 TAP：`/private/tmp/grade8-jsonb-vector-green.tap`，SHA256 `7dd2d8df2fb5f39f664a221b0a5bb1a083ead451ec05dbe2b74ea0fd819852cd`，`1/1`；回读 25 个向量、1024 维和 1883 条内容，pointer 完成切换并通过同回执重放。

独立审查指出上述运行期脚本和 `/private/tmp` 原始结果不在审查快照中，且底层 `DocumentVersioningService` 绿色用例不能替代完整导入回执。仓库内 [`grade8-vector-jsonb.postgres.integration.spec.ts`](../../../backend/test/grade8-vector-jsonb.postgres.integration.spec.ts) 因此改为执行同一完整链：`acceptVerifiedTextbook → DocumentImportService → quality review → embedding → retrieval validation → promotion`。本地 CI 为它创建独占 `issue1117_vector_jsonb` 数据库；用例先让检索校验失败，权威回读首次候选 `document-version:1:2` 已存 25 个向量、receipt 为 failed、旧 ready `1:1` 未移动，再以同一 receipt 恢复为候选 `1:3` 并完成 25×1024 向量、retrieval generation/pointer 和 document ready pointer 晋级。最后再次重放 ready receipt，确认不新增版本、generation 或模型调用，并直接证明写入前原始 JSON 数字拼写哈希与 JSONB 读回不同、十二位规范哈希相同。测试前置数据不含教材原文、生产数据或凭据。

完全相同的测试源码和命令分别在历史实现 `e9eb18d97abc73514ebaecf05c0d2bf35d0aab55` 与修复实现 `1f503963` 上运行：历史实现于恢复候选的 retrieval promotion 返回 `VECTOR_PROMOTION_FAILED`，修复实现 `1/1` 通过并输出旧 ready、首次失败、恢复 ready、向量条数/维度、回执恢复和幂等重放结果。旧 ready 不再只比较身份字段：测试先建立 source、正文、block 和 chunk，失败后及恢复晋级后均通过独立 Prisma 连接进行全量深比较。原始 TAP 分别保存在 [`grade8-vector-jsonb-postgres.red.tap.md`](grade8-vector-jsonb-postgres.red.tap.md) 和 [`grade8-vector-jsonb-postgres.green.tap.md`](grade8-vector-jsonb-postgres.green.tap.md)。确定性精度/篡改单测的原始 `1/1` TAP 保存在 [`vector-hash-precision.green.tap.md`](vector-hash-precision.green.tap.md)。

`scripts/local-ci-modules.mjs` 已把 `grade8-vector-jsonb.postgres.integration.spec.ts` 登记进 `backend-textbook` 默认选组；路由回归 `scripts/test/local-ci-modules.spec.mjs` 明确断言选组必须包含它。因而后续默认教材部分 CI 会创建专用 `issue1117_vector_jsonb` 数据库并实际执行该完整导入链，不能在漏跑此用例时签发教材门禁成功。

实现提交 `d9f8a7688ce77e77754df43367d26e1b569164dd` 的正式默认入口自动选择 backend，运行目录 `.runtime/local-ci/20261027-034703-45314/`。`plan.json` SHA256 为 `c20c1e9a9d237ffe37daaf3c74dace7196369819188d6821beb063a94c0d028e`，`backend.log` 为 `5dfa830d0ade340350945c68a55802a49e68b28ce0781b80a6e010f3dd3f91ad`，`summary.txt` 为 `1ef78e268787426df0b737b10a729514ba6df14252e4edf6dea2492c7f5a6fe6`。repository-safety、Prisma、数据库迁移、backend、test-center PostgreSQL、RAG、RAG cases 与 backend build 全部通过；未运行无关 frontend、OCR 或 gateway 全量。

### AC-18 实现提交正式门禁

提交`374f8ca1d98da4df0d1c70c72826a032b0f745f7`执行`bash scripts/local-ci.sh`，自动计划为backend、基线`d81c01cef1c6b4de9d974bdcaa68bfb49fcd286c`。运行目录`.runtime/local-ci/20261027-030501-67112/`；`plan.json` SHA256为`6b0265bce6dcfecad0293b0ccde393dddcf1c530af5c8ebc6565ed7747841db6`，`backend.log`为`37519531c13821612cee9eb95ecb475ded5afb18d5a272a8633b326ea959daad`，`summary.txt`为`85696db99189430d93e4491011e665a6d9b7b5d11aaf51f225d5f63cfd005aa4`。原始摘要：

```text
PASS repository-safety (8s)
PASS prisma (2s)
PASS photo-study-migration (32s)
PASS backend (422s)
PASS test-center-postgres (5s)
PASS rag-tests (1s)
PASS rag-cases (0s)
PASS backend-build (10s)
CI 通过：374f8ca1d98da4df0d1c70c72826a032b0f745f7。
```
