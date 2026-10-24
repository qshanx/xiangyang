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

## 五种屏宽实际操作

前端最终诊断报告 `20261024-222527-19439`：包含最新主干，1173项、741通过、432条件跳过、0失败，189秒；构建通过，11秒。此后通用browser阶段主动停止，在冻结后的最终提交统一执行；不称该诊断整轮通过或已有发布证明。此前动画未结束便测量/截图的夹具失败已保留；现在预览和PDF弹窗均等待真实overlay动画结束、关闭按钮命中后再操作，未移除实际位置或命中断言。

新增浏览器用例原始结果：

```text
ok 780 - V3 reader exercises all four modules, complete original text, nested context, exports and navigation at five widths
  duration_ms: 10306.872792
ok 781 - knowledge-base V18 preview scrolls, opens source PDF, closes and returns at five widths
  duration_ms: 11117.460125
```

每个宽度都实际切换四栏目、三级分问/递归前置材料、展开原解、导出 JSON、去第二课并返回；另在完整知识库页面管理→文档→预览，滚动正文，核对关闭按钮无覆盖，打开既有授权文件 URL 的第1页 PDF 弹窗，关闭原页/预览并返回列表。导出执行实际处理器、捕获 Blob 内容，材料原解及其专属图片不泄漏至题卡依赖。例题原解文本和两张实际加载图均有独立断言。每种宽度还点击配图打开实际Element Plus预览，执行放大，等待图片实际缩放矩阵大于1，再关闭并断言回到原题。没有用固定延时跳过动画，也没有绕过按钮操作。原书弹窗同样等待其自身动画稳定后截图，截图实际显示合成PDF页。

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

## 最终受测源码 SHA256

以下指纹对应上述最终修复后的诊断；历史失败运行不使用这些新指纹。

- `backend/src/knowledge-admin/structured-textbook-package-v3.ts`：`683070186c7c617664c46b623c27c2ee3b614e317bba79a01bd3dd198fbd88a4`
- `backend/src/knowledge-admin/grade7-math-v18-release-import.cli.ts`：`26d3ee2d50142a3013ed89ba2dac3f5dd86c35b450a10e9963037da1fc7a1e30`
- `backend/src/knowledge-admin/knowledge-admin.controller.ts`：`284f4da3baa4cd797c9a4e231a2830d18a11476eb77ca3e45fa4a2459e1d2804`
- `backend/src/knowledge-admin/verified-textbook-import.service.ts`：`2d1fd3208ec23a4de5254a51fbd7f2a81c40c53602585fa25e7a0f2244e2bb60`
- `backend/src/knowledge-admin/knowledge-admin.service.ts`：`25bf27f73e517864b345bdfdaf370fedc2d44ead4319bc7c43d78b2bbc17f76d`
- `backend/test/grade7-math-structured-rag-http.postgres.integration.spec.ts`：`348184bc4692805951fdd906d0f5dce980e20a9d022bce914643f928c9c83a31`
- `backend/test/structured-textbook-package-v3.spec.ts`：`7956e536bf5f5331a6fb07b59f9a043c84b87aefcc2c4b15770eed14d4b05499`
- `frontend/src/views/admin/KnowledgeBase.vue`：`a3f511f36f7afd7faeaedc2ed80c096f2f1894386b3d5c7e75cc61b27e740c81`
- `frontend/src/components/textbook/StructuredTextbookReader.vue`：`90f8214420ae128d0abfe1a9ebd0a1d5e73b971fc2c79d7616dc9f37ba8afd47`
- `frontend/src/components/textbook/TextbookQuestion.vue`：`99be565b6ec1f455a90d37b89bfe81dba53583d0ea878268e5c3a974df00637d`
- `frontend/src/components/textbook/TextbookParts.vue`：`d6b7a801e47db26e881bd320052c4e5c29a408bdbd8bf8c53c81a53f4f22df21`
- `frontend/src/utils/textbookOriginal.ts`：`812a53ec774b27bd0fa1df80b4e724b7d7651bd4c58164e175d70631beaa8648`
- `frontend/test/structured-textbook-v3-reader.spec.mjs`：`4314214a1ebc7aaa0403d163d71452d61d4641b44079718d2cb1e3fa698882c4`

## 最终 CI 规划预检

提交2c24的默认预检因新增14份合成截图/矩阵尚未登记而拒绝未知范围，没有执行全量。修正仅将这14个已复核文件加入既有#1074精确证据清单；相邻未知图、未知JSON/可执行文件保持拒绝，混入知识库代码或发布脚本保持原业务范围。只读规划结果为 backend/config/frontend/ocr 的 partial，未缩小部署所需门禁。后续仅追加两张已复核合成放大图、一个脱敏像素报告及一个本次原生V3读回的精确路径，不开放整个目录。配置诊断 `20261024-223205-43891` 已通过（68秒），相邻未知文件仍阻断，部署仍为四组件partial；最终干净提交再正式签证。后续结果以Issue和绑定提交的证明为准。
- `scripts/local-ci-plan.mjs`：`0fb9e715355ea02de6f36968ada80d6f4a8c3e77f7c8063ca35302202b863f2a`
- `scripts/test/local-ci-plan.spec.mjs`：`6c372156454e78e277aefd00e822610fa5d7b8e2f414be565cb56c687ec61253`
