# 七上数学 V18 本地兼容验证

关联 #1074；对应 Spec AC-05、AC-06。AC-07 的生产执行另留证。下列记录是指定源码字节的实际检查；正式发布仍需统一入口签发绑定最终提交的 CI 证明。

## 审查后修复与原始对照

第一次独立 Standards/Spec 审查对提交 `6d9c3224ae3d1960478c94f38d729ff728f6b335` 未通过：完整原题可能只显示结构片段，图片反向归属校验缺失，连续空格会折叠，双端证据缺430/1024宽度。未将失败凭据用于发布。

- 同一后端回归测试先在该提交的旧解码器执行，报告 `20261024-211021-2794`：三项目标断言失败，分别是缺少完整原文兜底、缺少图片反向关系拒绝、未拒绝原题跨度混入原解。不是编译或夹具错误。
- 修复后报告 `20261024-211600-15493`：教材专项477项，443通过、34条件跳过、0失败；后端构建通过。覆盖正式 Nest HTTP＋隔离 PostgreSQL 的 V3 导入/完整读回/授权拒绝/重放，以及三项目标断言。
- 单组件浏览器对照使用同一合成题；左侧源码取自 `git show 6d9c3224:…`，右侧为本次修复源码。旧版可见文本没有“遗漏前导标记”，且四个空格压成一个；修复后前导语、原编号和四个空格都保留。见[对照截图](v18-ui-screenshots/original-text-before-after.png)和[原始可见文本结果](v18-ui-screenshots/results.json)。
- 本次没有运行“v2完全不支持V3”时的整套旧版对照 CI；不声称该范围红绿验证。连续空格对照为实际浏览器同屏比对，不是旧版完整前端 CI。

旧解码器目标失败日志节选：

```text
not ok 312 - native v3 preserves cross-lesson points, unnumbered figures, nested parts, source solutions and Unicode spans
error: uncovered source instructions require the complete original body
actual: undefined
expected: original_text
not ok 315 - native v3 rejects missing reverse question, solution and article figure ownership
error: Missing expected rejection.
not ok 316 - native v3 rejects a question span that includes its hidden original solution
error: Missing expected rejection.
```

修复后同一用例：

```text
ok 312 - native v3 preserves cross-lesson points, unnumbered figures, nested parts, source solutions and Unicode spans
ok 315 - native v3 rejects missing reverse question, solution and article figure ownership
ok 316 - native v3 rejects a question span that includes its hidden original solution
# tests 477
# pass 443
# fail 0
# skipped 34
```

## 最终复审修复：空白与 PDF 授权

提交 `3ba870ad8b238a7181a7e9be61b82733cc1a20a3` 的两轴复审再次未通过，未将其用于发布：覆盖比较仍忽略水平空白；原书文件没有目标库授权；跨课时HTTP读回与图片放大证据不足。该提交的正式CI在审查失败后停止，不作为通过证明。

- 有效旧行为复现报告 `20261024-222122-96664`：同一真实HTTP回归中，无目标库grant、仅有全局view的用户读取PDF返回 **200，预期403**；同一空格用例返回 **structured，预期original_text**。该轮已注入真实不可变来源存储并显式启用版本化文件分支，失败到达目标断言。
- 此前 `221641-74731` 有新增夹具的类型错误，`221804-85211` 缺少来源存储/文件开关而返回400；两轮均不算权限缺陷复现，日志私有保留。
- 修复后 `20261024-222952-32761`：教材专项478项、444通过、34条件跳过、0失败，59秒；后端构建通过。原题仅允许分问布局改变换行位置，不删除水平空白；文件读取在打开来源前复用目标文档grant。
- [本次原生V3真实HTTP/数据库读回](v18-isolated-postgres-http-readback.redacted.json) 独立保存；它包含两课节、跨节知识点归属、完整contents/manifest比对、PDF无grant403/有grant原字节相等、同包重放与旧版本保留。历史PDF亦分别验证有grant200且字节一致、无grant403。不是旧v2回执或仅源码检查；向量/质量仍为确定夹具。

```text
not ok 108 - isolated PostgreSQL + Nest HTTP: source bundle import persists and reads a structured Grade 7 math RAG version
error: global permission cannot bypass the PDF knowledge-base grant
actual: 200
expected: 403
not ok 313 - native v3 uses the original body when structured fragments lose fill-in spaces
actual: structured
expected: original_text

# 修复后的同一测试及完整专项
ok 108 - isolated PostgreSQL + Nest HTTP: source bundle import persists and reads a structured Grade 7 math RAG version
ok 313 - native v3 uses the original body when structured fragments lose fill-in spaces
# tests 478
# pass 444
# fail 0
# skipped 34
```

## 当前角色与全部来源字段修复

c700两轴复审未通过：共享授权器可能合并未激活角色；教材定义/原解仍可保留输入片段的空白损失。修复沿既有认证契约，不改登录或角色切换接口：读取上下文强制传递activeRole，仅核验该角色的数据库归属及grant，当前admin_super才适用例外；直接用户grant仍保留。定义、带跨度分问和原解均按来源跨度重建。

- 有效旧行为复现 `20261024-225936-64013`：当前教师身份因另一未激活角色grant，文件实际200（预期403）；定义的“填写（    ）”变为“填写（）”。此前225553的类型错误不算原文回归复现。
- 最终后端诊断 `20261024-232702-43716`：479项，445通过、34条件跳过、0失败，56秒；构建通过9秒。原生V3真实HTTP/隔离PG回执见本页链接文件：内容、PDF、版本列表、目录及比较均拒绝借用未激活角色grant或admin_super；当前角色有grant及当前super可取同一PDF，未拥有角色即使账号有直接用户grant也拒绝。角色上下文由HTTP夹具注入，不声称实际JWT登录/Token角色切换端到端验收。
- 定义与原解输入故意去掉填空空格，经真实导入后从HTTP读回完整原文；带来源分问亦在解码器验证重建。五宽浏览器分别实际检查定义、题干、分问和原解的连续空格矩形宽度。
- 补检已ready原书在写入关闭时的读取：旧行为报告 `20261024-232500-32978` 实际400（预期200）。只按ready状态进入同一不可变来源读取，保持同一授权；232702同例通过且PDF字节一致，未改写入开关配置。
- 对实际整册再次执行只读编译和源码字段逐字核对：86份定义、731道题干、53份原解、313个带跨度分问全部与canonical来源一致；这不等于对210页原件逐字人工验收。

```text
# 旧角色与来源字段目标失败
not ok 108 - isolated PostgreSQL + Nest HTTP: source bundle import persists and reads a structured Grade 7 math RAG version
error: inactive role grant cannot authorize the current teacher session
actual: 200
expected: 403
not ok 314 - native v3 reconstructs definition and original solution spaces from source spans
actual: 填写（）并说明。
expected: 填写（    ）并说明。
# 旧ready原件读取开关案例
error: published PDF reads must not depend on the write cutover switch
actual: 400
expected: 200
# 最终修复后的同一行为回归及专项
ok 108 - isolated PostgreSQL + Nest HTTP: source bundle import persists and reads a structured Grade 7 math RAG version
ok 314 - native v3 reconstructs definition and original solution spaces from source spans
# tests 479
# pass 445
# fail 0
# skipped 34
```

## 五种屏宽实际操作

前端最终专项报告 `20261024-233023-54907`：包含最新主干，1173项、741通过、432条件跳过、0失败，192秒；构建复用同一生产代码的已通过阶段（约1秒校验）。通用browser阶段仍在执行，未结束前不称整轮通过或已有发布证明。此前动画未结束便测量/截图的夹具失败已保留；现在预览和PDF弹窗均等待真实overlay动画结束、关闭按钮命中后再操作，未移除实际位置或命中断言。

新增浏览器用例原始结果：

```text
ok 780 - V3 reader exercises all four modules, complete original text, nested context, exports and navigation at five widths
  duration_ms: 10244.26775
ok 781 - knowledge-base V18 preview scrolls, opens source PDF, closes and returns at five widths
  duration_ms: 11230.083
```

每个宽度都实际切换四栏目、三级分问/递归前置材料、展开原解、导出 JSON、去第二课并返回；另在完整知识库页面管理→文档→预览，滚动正文，核对关闭按钮无覆盖，打开既有授权文件 URL 的第1页 PDF 弹窗，关闭原页/预览并返回列表。导出执行实际处理器、捕获 Blob 内容，材料原解及其专属图片不泄漏至题卡依赖。例题原解文本和两张实际加载图均有独立断言。每种宽度分别断言教材定义与原解的四个空格都有实际可见宽度，还点击配图打开实际Element Plus预览，执行放大，等待图片实际缩放矩阵大于1，再关闭并断言回到原题。没有用固定延时跳过动画，也没有绕过按钮操作。原书弹窗同样等待其自身动画稳定后截图，截图实际显示合成PDF页。

| 宽度 | 四栏目与原文/空格/导出/导航 | 完整页面滚动/关闭/PDF/返回 | 截图 |
| --- | --- | --- | --- |
| 320px | 通过；无页面横向溢出 | 通过；无页面横向溢出 | [题卡](v18-ui-screenshots/component-activity-320.png) · [知识库](v18-ui-screenshots/knowledge-base-320.png) |
| 390px | 通过；无页面横向溢出 | 通过；无页面横向溢出 | [题卡](v18-ui-screenshots/component-activity-390.png) · [知识库](v18-ui-screenshots/knowledge-base-390.png) |
| 430px | 通过；无页面横向溢出 | 通过；无页面横向溢出 | [题卡](v18-ui-screenshots/component-activity-430.png) · [知识库](v18-ui-screenshots/knowledge-base-430.png) |
| 1024px | 通过；无页面横向溢出 | 通过；无页面横向溢出 | [题卡](v18-ui-screenshots/component-activity-1024.png) · [知识库](v18-ui-screenshots/knowledge-base-1024.png) |
| 1440px | 通过；无页面横向溢出 | 通过；无页面横向溢出 | [题卡](v18-ui-screenshots/component-activity-1440.png) · [知识库](v18-ui-screenshots/knowledge-base-1440.png) |

[手机放大图](v18-ui-screenshots/component-image-zoom-320.png) · [桌面放大图](v18-ui-screenshots/component-image-zoom-1440.png)。[手机原页弹窗](v18-ui-screenshots/knowledge-base-source-320.png) · [桌面原页弹窗](v18-ui-screenshots/knowledge-base-source-1440.png)。所有 Git 中截图与矩阵均为合成内容、合成身份和本机 HTTP 夹具，不包含教材原件或生产数据，不是生产登录验收。

## 实际整册与修订传输包

- 210物理页、38阅读单元、86知识点、731题卡、423裁图、152栏目；2195 contents、184可检索块、39候选chunks，题卡未进入通用chunk。
- 215个原页片段逐页合并后与全部210页canonical文本一致；731张题卡 content 与完整跨度原文逐字相等；220张显示原文兜底，其余保留结构化显示。原有题卡 JSON、AI 文章、423图片字节均未改写。
- 只在独立传输修订包明确图片角色：9个原解图归属移到 solution；377处较广的来源概念关联独立保留为 sourceDeclaredKnowledgePointRefs，不把练习图全部挂到知识点文章。题干、原解、文章配图双向校验均通过。原始 V18 与旧传输包保持可追溯。
- 新书包 SHA256 `01571307b989fd31420cb4b5975e3eb3b5381434d562dfd98fc2271ec6592696`，11840425 bytes；清单与题卡哈希保持。本机严格服务解码和编译通过，服务器暂存三文件亦逐字节哈希匹配；暂存不是入库。
- [423图RGBA逐字节比较报告](v18-image-equivalence.redacted.json)包含来源/传输哈希及每张裁图的尺寸、PNG/WebP/RGBA哈希和实际像素一致结果；不含原图或原文。原始图片、完整整册校验和实际教材截图保留在私有批次，不把教材原文、图片或生产备份提交 Git。实际浏览器再次抽查图形全等：3张配图加载，原题前导语存在，图内邮票文字未混入题干。

以上数据库检查为本机隔离 PostgreSQL、真实 Nest HTTP 与确定性向量/质量夹具，不表示生产模型或向量完成。生产写入、线上登录页面、真实 AI 教练调用及人工核准仍待相应真实证据；不关闭 Issue。

## 2026-10-24 49e4874b 受测源码 SHA256（历史）

以下指纹对应最后的修复及专项诊断，历史失败不使用这些新指纹。

- `backend/src/knowledge-admin/structured-textbook-package-v3.ts`：`733c869319c0d4634b44cc8a09256c5f632117bed1ff04da3a24a084bd3b961b`
- `backend/src/knowledge-admin/grade7-math-v18-release-import.cli.ts`：`26d3ee2d50142a3013ed89ba2dac3f5dd86c35b450a10e9963037da1fc7a1e30`
- `backend/src/knowledge-admin/document-version-reader.service.ts`：`8bd269d04c6a45d00fe140ea453555f7c95b8b336292220dc6c33e03f43a90e8`
- `backend/src/knowledge-admin/knowledge-admin.controller.ts`：`e0db1571bd952a2901f4f4e9113cd417a473df033755d470378d6b9248abca93`
- `backend/src/knowledge-admin/verified-textbook-import.service.ts`：`2d1fd3208ec23a4de5254a51fbd7f2a81c40c53602585fa25e7a0f2244e2bb60`
- `backend/src/knowledge-admin/knowledge-admin.service.ts`：`13b29035d4d6e23057e01a7a36b197f7177ac07bbc2e8820276e1bb48d014bd3`
- `backend/test/document-version-reader.spec.ts`：`95aee41fe83c3bcd39c7f96fcff103cd5f92109e2e1c797b07a304d4f3e07e0b`
- `backend/test/document-versioning-http.spec.ts`：`517eac77cee6b9c5a424e60ae515ad9b8e4acdc523fe2ac6024381ef6ea80c03`
- `backend/test/grade7-math-structured-rag-http.postgres.integration.spec.ts`：`82d24b1ca0739fa72ce9df98ffbde742c182b3b86eeb5007661e1ec84d468b26`
- `backend/test/knowledge-admin-versioned-content.spec.ts`：`7125e5a38d88c5cb027275932c2a8c851a297ca427ade31002f9321f12123082`
- `backend/test/structured-textbook-package-v3.spec.ts`：`f62764dba8fb7f75267e2e02be6878300cbbd02c417540bb487b3f2f43aeffc6`
- `frontend/src/views/admin/KnowledgeBase.vue`：`a3f511f36f7afd7faeaedc2ed80c096f2f1894386b3d5c7e75cc61b27e740c81`
- `frontend/src/components/textbook/StructuredTextbookReader.vue`：`90f8214420ae128d0abfe1a9ebd0a1d5e73b971fc2c79d7616dc9f37ba8afd47`
- `frontend/src/components/textbook/TextbookQuestion.vue`：`99be565b6ec1f455a90d37b89bfe81dba53583d0ea878268e5c3a974df00637d`
- `frontend/src/components/textbook/TextbookParts.vue`：`d6b7a801e47db26e881bd320052c4e5c29a408bdbd8bf8c53c81a53f4f22df21`
- `frontend/src/utils/textbookOriginal.ts`：`812a53ec774b27bd0fa1df80b4e724b7d7651bd4c58164e175d70631beaa8648`
- `frontend/test/structured-textbook-v3-reader.spec.mjs`：`27886bd6283f8e156025343188723c2555bce961a35cabea197b7a892c547ae3`

## 最终 CI 规划预检

提交2c24的默认预检因新增14份合成截图/矩阵尚未登记而拒绝未知范围，没有执行全量。修正仅将这14个已复核文件加入既有#1074精确证据清单；相邻未知图、未知JSON/可执行文件保持拒绝，混入知识库代码或发布脚本保持原业务范围。只读规划结果为 backend/config/frontend/ocr 的 partial，未缩小部署所需门禁。后续仅追加两张已复核合成放大图、一个脱敏像素报告及一个本次原生V3读回的精确路径，不开放整个目录。配置诊断 `20261024-223205-43891` 已通过（68秒），相邻未知文件仍阻断，部署仍为四组件partial；最终干净提交再正式签证。后续结果以Issue和绑定提交的证明为准。
- `scripts/local-ci-plan.mjs`：`0fb9e715355ea02de6f36968ada80d6f4a8c3e77f7c8063ca35302202b863f2a`
- `scripts/test/local-ci-plan.spec.mjs`：`6c372156454e78e277aefd00e822610fa5d7b8e2f414be565cb56c687ec61253`

## 2026-10-25 生产 JSON 坐标读回修复

61ee791c 首次发布在内容行比对通过后报 `GRADE7_V18_MANIFEST_READBACK_MISMATCH`，应用文件已回滚，生产数据库未自动恢复；公开健康与数据库连接恢复。没有将失败当成功，也没有重复识别或修改固定包。

同一整册结构清单在本机临时回环 PostgreSQL 经实际 Prisma model JSONB update/find 往返，70 处仅为 `figures/*/normalizedLTRB/*` 的机器尾差，如 `0.34500000000000003 → 0.345`；直接 SQL 字符串 JSONB 往返无差异。原始探针与差异列表保存在忽略的 `.runtime/v18-manifest-jsonb-model-probe.log`、`.runtime/v18-manifest-jsonb-probe.json`，不提交教材清单或图片。

旧比较器真实失败：`20261025-095322-43809/backend-textbook.log`，480项、444通过、2失败、34跳过；失败为真实 Nest HTTP/隔离 PostgreSQL 读回及同值坐标单元用例，均报 `GRADE7_V18_MANIFEST_READBACK_MISMATCH`。新增 HTTP 夹具先断言输入 `.34500000000000003`、Prisma 实际读回 `.345` 再执行同一个生产比较器，不把环境/类型错误当复现。

修复只在四个有限且在 [0,1] 内的裁区坐标容许 `Number.EPSILON` 尾差；不改原包、已存元数据或原图。其余全文、哈希、计数、关联及结构严格核对；额外负例改变裁区 `1e-8`、图片哈希和计数均须拒绝。比较器不得修改输入。修复后的正式结果以关联 Issue 与绑定提交证明为准；当前尚不宣称生产恢复成功。

修复后诊断 `20261025-095539-56157`：480项、446通过、34条件跳过、0失败（59秒），后端构建9秒；真实HTTP及Prisma JSONB往返用例通过，几何/哈希/计数负例和不修改输入断言通过。随后对实际整册固定包经同一Prisma model与临时PostgreSQL往返，生产比较器严格检查1980条规范内容和完整清单通过；70处差异均为裁区机器尾差，最大5.551115123125783e-17。原始结果位于 `.runtime/v18-manifest-jsonb-full-green.log`，未改写教材或生产数据。

本轮修复受测源码（与上方49e4874b历史证据分开）：

- `backend/src/knowledge-admin/grade7-math-v18-release-import.cli.ts`：`6832302e2c9216707bc204648830f9b30514df2a6f90b5ac964703e457231f62`

- `backend/test/textbook-v18-release-import.spec.ts`：`015071e883df31081965f6790a401a8b5bd7b6077e87c84fffbda51ea9c807fb`

- `backend/test/grade7-math-structured-rag-http.postgres.integration.spec.ts`：`5acdbe63a86b1f4dbf8fa82103a2cb781cc4a6308a77d91a935b728a5df3e7b6`

### 本轮原始红绿输出（路径脱敏）

以下直接摘录同两用例及各轮汇总，只有本机绝对路径前缀替换为 `<task-worktree>`；原始完整日志继续保留。83d8bb07 的正式 CI 尚在共用队列、未执行时因本节补证取消，没有计为通过。

旧比较器原始日志 SHA256：`a7f83b580689fd9fca5d28acdd15a20d2da2e6b7058015ccc81630492dfa4303`

```text
# Subtest: isolated PostgreSQL + Nest HTTP: source bundle import persists and reads a structured Grade 7 math RAG version
not ok 108 - isolated PostgreSQL + Nest HTTP: source bundle import persists and reads a structured Grade 7 math RAG version
  ---
  duration_ms: 623.038166
  type: 'test'
  location: '<task-worktree>/backend/test/grade7-math-structured-rag-http.postgres.integration.spec.ts:206:22'
  failureType: 'testCodeFailure'
  error: 'GRADE7_V18_MANIFEST_READBACK_MISMATCH'
  code: 'ERR_TEST_FAILURE'
  stack: |-
    fail (<task-worktree>/backend/src/knowledge-admin/grade7-math-v18-release-import.cli.ts:23:44)
    checkV18Readback (<task-worktree>/backend/src/knowledge-admin/grade7-math-v18-release-import.cli.ts:42:108)
    TestContext.<anonymous> (<task-worktree>/backend/test/grade7-math-structured-rag-http.postgres.integration.spec.ts:601:21)
    async Test.run (node:internal/test_runner/test:1054:7)
    async startSubtestAfterBootstrap (node:internal/test_runner/harness:296:3)
  ...
# Subtest: V18 readback accepts the Prisma JSON coordinate roundtrip but rejects changed geometry, hashes and counts
not ok 440 - V18 readback accepts the Prisma JSON coordinate roundtrip but rejects changed geometry, hashes and counts
  ---
  duration_ms: 0.866584
  type: 'test'
  location: '<task-worktree>/backend/test/textbook-v18-release-import.spec.ts:26:22'
  failureType: 'testCodeFailure'
  error: |-
    Got unwanted exception.
    Actual message: "GRADE7_V18_MANIFEST_READBACK_MISMATCH"
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  actual:
  error: 'GRADE7_V18_MANIFEST_READBACK_MISMATCH'
  stack: |-
    fail (<task-worktree>/backend/src/knowledge-admin/grade7-math-v18-release-import.cli.ts:23:44)
    checkV18Readback (<task-worktree>/backend/src/knowledge-admin/grade7-math-v18-release-import.cli.ts:42:108)
    <task-worktree>/backend/test/textbook-v18-release-import.spec.ts:32:45
    getActual (node:assert:609:5)
    Function.doesNotThrow (node:assert:777:32)
    TestContext.<anonymous> (<task-worktree>/backend/test/textbook-v18-release-import.spec.ts:32:10)
    Test.runInAsyncScope (node:async_hooks:214:14)
    Test.run (node:internal/test_runner/test:1047:25)
    Test.processPendingSubtests (node:internal/test_runner/test:744:18)
    Test.postRun (node:internal/test_runner/test:1173:19)
    Test.run (node:internal/test_runner/test:1101:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  operator: 'doesNotThrow'
  stack: |-
    TestContext.<anonymous> (<task-worktree>/backend/test/textbook-v18-release-import.spec.ts:32:10)
    Test.runInAsyncScope (node:async_hooks:214:14)
    Test.run (node:internal/test_runner/test:1047:25)
    Test.processPendingSubtests (node:internal/test_runner/test:744:18)
    Test.postRun (node:internal/test_runner/test:1173:19)
    Test.run (node:internal/test_runner/test:1101:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
1..480
# tests 480
# suites 0
# pass 444
# fail 2
# cancelled 0
# skipped 34
# todo 0
# duration_ms 55183.47075
```

修复比较器原始日志 SHA256：`ea2bafb83b900d3afcc0ec85951e642a626784c7a0ea591a5f1f85943c9ade31`

```text
# Subtest: isolated PostgreSQL + Nest HTTP: source bundle import persists and reads a structured Grade 7 math RAG version
ok 108 - isolated PostgreSQL + Nest HTTP: source bundle import persists and reads a structured Grade 7 math RAG version
  ---
  duration_ms: 752.421042
  type: 'test'
  ...
# Subtest: V18 readback accepts the Prisma JSON coordinate roundtrip but rejects changed geometry, hashes and counts
ok 440 - V18 readback accepts the Prisma JSON coordinate roundtrip but rejects changed geometry, hashes and counts
  ---
  duration_ms: 0.25275
  type: 'test'
  ...
1..480
# tests 480
# suites 0
# pass 446
# fail 0
# cancelled 0
# skipped 34
# todo 0
# duration_ms 55119.907833
```

旧比较器来自已合并61ee791c，源码 SHA256：`26d3ee2d50142a3013ed89ba2dac3f5dd86c35b450a10e9963037da1fc7a1e30`；新比较器来自83d8bb07，上方三份本轮源码指纹保持，测试文件在红绿两轮相同。

实际整册同一 Prisma model 往返后的原始输出（未接触生产库）：

```json
{"checkV18ReadbackPassed":true,"contentsChecked":1980,"differences":70,"maxCoordinateDelta":5.551115123125783e-17,"allDifferencesOnlyMachineCoordinates":true}
```
