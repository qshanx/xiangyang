# 拍题核对与空格语音局部修复：验证映射

关联 #995 / PR #1034；合同 [2026-10-05-photo-review-ui-repair.md](../../specs/2026-10-05-photo-review-ui-repair.md)。本记录区分局部路径、受控浏览器、真实数据库/模型与发布证明，不表示整个 v3.2 已验收。

## 检查映射

| 合同 | 可执行检查 / 可读原始断言 | 实际证据与边界 |
|---|---|---|
| AC-01 | `frontend/test/photo-study-state.spec.mjs`、`frontend/test/photo-two-entry.browser.integration.spec.mjs` 的默认入口、指定本继承/无本回归 | 当前run028从正式数学本普通入口默认teacher上传，create、首upload、全部批次回读及切collect一直保留目标41；最终回执/刷新也同本，无救场targetPATCH。旧只读默认入口观察保持其边界。 |
| AC-02 | 实际组件的自动上传、普通修改、唯一最终确认和既有异常/修订/缺材料保护 | 当前run027绑定干净a5及五产品SHA：新单题普通修改保持焦点，一次保存/核验/teacher进入独立四步地图，正式GET及刷新同一结果；首题干/原作答各1/1，rawSSE仍观察缺口。旧025/026按各自版本保留。 |
| AC-03 | 实际组件的目标本/权威回执、mobile滚动可达、部分/未知结果及重试保护 | 当前run028绑定干净a5及五产品SHA：指定数学本teacher上传两题后切collect、取消一题、普通修改一题并保持焦点；一次最终确认仅收录1题，目录4→5，回执/正式GET/刷新保存，未选题无错题/会话，旧题核心字段未变。首原作答1/2，漏答单独保留；旧024/020/023不拼接当前路径。 |
| AC-04 布局 | `frontend/test/photo-session-math.browser.integration.spec.mjs` 的独立页、原模板、地图恢复；`mobile-release.browser.integration.spec.mjs` 的语音与双主题尺寸/取消/手动发送保护 | 本地复用持久合成会话验证“本次上传→同批次→继续学习”，原左题右学习、顶部四步，无右侧新返回核对、用途/添加图片，无新模型调用。报告 `/private/tmp/photo-learning-original/`。455px及双主题六尺寸实际MediaRecorder/HTTP控制回归通过，固定ASR回包不算真实ASR。 |
| AC-04 真实ASR | [脱敏原始指标](voice-20261005-real-asr-redacted.json) 与下列两张真实输入区截图；该运行无请求拦截 | 4d044c56f33ffd07c2c90b8e3e8efe32c86e60dc，正常UI登录、正式服务原生MediaRecorder、两次实际ASR201（945/1206ms）；关键词、原样回填/保留原草稿、短按仅一空格、无自动业务发送通过。完整六图及原始指标在 Issue #995，指定测试聊天独立审查无新增桌面最小链路阻碍。不是人声/物理麦克风/其他浏览器或100%全文准确率。 |
| AC-05 | `backend/test/photo-regions.spec.ts` 两条自绘图裁图/单位像素；`photo-two-entry.browser.integration.spec.mjs` 的5条 `synthetic geometry/chart...`；`photo-session-math.browser.integration.spec.mjs` 的2条保存/SSE几何地图恢复 | 总门禁包含2裁图＋7图形浏览器，合成图和确定性模型，不代表真实识图准确率。旧真实图表/跨页专项保持 [final-report.md](final-report.md) 和 [acceptance-matrix.md](acceptance-matrix.md) 的版本/失败限制，没有重新归属。 |

默认正式检查入口为 `bash scripts/local-ci.sh`，按实际差异自动选择受影响的学生学习模块；上一次a7组合选择后端/前端，本次指定本继承一行修复只选前端模块及其构建/实际浏览器，不把部分检查写成全仓。单条诊断复用锁定的构建和隔离受控HTTP页面，以 `node --experimental-strip-types --test --test-reporter=tap --test-name-pattern='用例完整前缀' test/photo-two-entry.browser.integration.spec.mjs` 执行，不构成本地部署或发布证明。

## 已执行门禁和最小失败闭环

- **20c136cc920fafd84091cb98f9a4ab6ac60b86c2** 干净提交默认部分 CI 全部通过：`.runtime/local-ci/20261005-162849-35518`，数据库25/25、后端525通过/15既有条件跳过、前端274/274、双构建通过、浏览器212/212且0跳过/失败。可信本地基线c137ea1cc1ca154b84e4b6780f05359712168cde，只覆盖列出的两个模块。已推送到PR，并在 Issue #995 comment5991037092 登记。
- 原aafcb464门禁2个mobile框选计数失败，等待条件在题框不存在时提前成立。原版临时副本将第二张合成upload延迟200ms，两项稳定失败；修复同条件2/2、真实十条流程10/10。只等待有效原图、实际忙态解除和真实操作目标，不改数量/业务断言。
- 原a36209c3门禁211/212，390px收录进度投影先于collect请求到达，releaseCollection仍undefined。临时原生XHR发送门闩原版失败，补精确实际请求等待后门闩1/1、八尺寸主题8/8；原触摸、忙态滚动、四次verify及collect顺序、完成态均保留。
- 同文件补拍旧选择器已存在，精确resume发送门闩原版稳定复现calls为空；补精确POST/path/action请求等待后门闩1/1、四个缺材料/模型证据分支4/4。上述诊断汇总 `/private/tmp/issue995-photo-mobile.verification.json` 和 `/private/tmp/issue995-photo-two-entry-request-waits.verification.json`，失败原日志保留；没有跳过或增加超时。
- 首次ASR driver误把正常201限定为200、首次verify门闩不是正确竞态位置、临时驱动String.replace误处理$$eval，均保留失败记录并修正诊断，未由此改变产品或把失败记为通过。

## 当前源码与旧真实路径的关系

同步新main bce5b137（#1018）后、截至5edaf0c7，八个归档产品文件与4d真实路径的指纹一致。正式审查随后补默认原作答展示及空识别提示，再修指定本继承；PhotoBatchReview 与 PhotoStudy 的新指纹单独记录，八项中其余六项仍与旧运行同字节。三个语音相关源文件的局部复用以 [源文件指纹](ui-repair-source-fingerprints.json) 为准，不支持新后端组合或合并提交全面验收。真实ASR运行时后端来自4d冻结构建，后续CI中的新后端与生产静态发布各自记录，不改写旧运行归属。

新合同、记录和新main的最后干净提交必须重新通过默认门禁及独立Standards/Spec，精确版本结果继续追加Issue。未取得对应成功记录之前，旧20c门禁不能替代新提交证明；公网静态资源/健康页通过也不能替代生产完整学习路径。

## 真实输入区截图

以下都是合成学生会话的输入区，没有真实账号/学生题目、凭据或配置。采集合成音轨4.702375秒，约5秒录音可能包含末尾重复片段；指标只证明关键词与原样插入。

![空草稿完整空格提示](images/voice-20261005-empty-draft-complete-space-hint.png)

![真实ASR松开后回填](images/voice-20261005-first-space-refilled.png)

## 仍未覆盖

原图自动框选遗漏学生原作答、真实拍摄/手写、模型总体准确率、人声/实机/Firefox/Safari、实际真实ASR后的手动发送及完整四阶段教学质量不在本记录中通过。准备合成会话的SSE完成观测未成功，后续GET200证明地图持久化，但不是该SSE专项通过。指定验收人仍需独立人工确认；不关闭 #995 或其总范围。


## Archived historical reports (redacted)

These records retain their original execution versions and limitations. They do not establish a new whole-path acceptance for the current commit. The single-question report has no per-file execution fingerprint; the four-step report does not record a HEAD. run023 is read-only restored-state evidence.

### Single-question historical UI observation

> # #995 简化普通编辑与最终确认
> 
> 工作树 codex/photo-review-two-flows，HEAD bb9176604ff96f25275a94fbaaf320bce8d93acd 加本轮未提交修改。
> 正式本地 staging 127.0.0.1:5182，批次 [synthetic record]。
> 合成夹具 tests/e2e/fixtures/images/math-02.png；非生产学生数据。
> 
> 实际 UI 路径：上传→自动框选与识别→普通“修改题目”→把题干改为“分解因式：x² − 6x + 9。”、原作答补为“(x+3)²”→保持原作答输入焦点直接点击一次“核对无误，进入学习”→保存、内部重新核验、人工确认、建立会话、自动显示学习地图。
> 没有点击保存修改、重新识别、收起编辑或第二次进入学习。讲解明确使用修正后的原作答，并说明正确答案为 (x−3)²。
> 
> 01-edit-and-confirm.jpg 为点击前真实页面；后续仅将普通 textarea 从4行收至2行、更多调整按钮改为原小按钮样式，截图保留实际操作时刻。
> 02-entered-learning.jpg 为该一次确认完成后的真实学习地图。
> 
> 本次首次框选未包含原作答、识别原作答为空，人工补录后路径成功。自动框选和识别准确性仍有已知限制。
> 多题草稿保存相关实现完成并经只读源码审查，新增浏览器回归未执行。本轮未运行CI、未提交或部署。语音入口可见但账号能力未开启；未验证录音或完成后续三个学习阶段。

### Original four-step historical UI observation

> # 原四步学习页本地核查
> 
> 2026-10-04。阿磊已确认最初四步学习截图作为展示基线。
> 
> - 本地 staging 5182，复用已有合成题目及学习地图，无新模型调用。
> - 左原题、右学习，顶部四步，左上“本次上传”，原 AI 标识与原图卡片恢复。
> - 无右侧“返回核对”，无拍题用途或添加图片控件进入学习页。
> - 实际点击本次上传返回同一批次和候选，再点击继续学习恢复同一 session。
> - 语音入口可见，本地账号语音配置未启用；未实际录音。
> - 新上传首次确认、后续三步、自动化回归与 CI 本轮未执行，未提交或部署。
> 
> 截图：01-original-learning-desktop.jpg

### run023 historical read-only restored-state observation

> # run023 手机收录界面最终本地复验
> 
> 关联 Issue #995；2026-10-05。独立验收使用真实 Codex IAB 页面，前端 [local staging]，实现工作树 [owned worktree]。HEAD bb9176604ff96f25275a94fbaaf320bce8d93acd + 未提交修改。没有执行提交、推送、合并或部署。
> 
> ## 版本与环境
> 
> - PhotoStudy.vue SHA256：04b53ba57b1f2b0fba2718e211707aabce4850ba24ccd44fce102a5b1375b1cd
> - PhotoBatchReview.vue SHA256：087c13930d658d16e44fcdca40f8e26c81ae1610f3eaac93212f7a97edea2d63
> - 产品和两个浏览器回归文件的验收前后 hash 一致，见 source-before.json / source-after.json。
> - 主验收受限 shell 执行 local-staging status 曾返回全部 stopped；负责工作树在具备所需权限的同一钩子探测 ready（PostgreSQL、3012 backend、5182 frontend、3092 OCR）。本轮真实 IAB 随后实际读取已有批次与错题目录成功，确认页面可用。未执行 start/restart/sync、未清库；不能仅凭受限探测推断服务停止。
> 
> ## 真实页面验收：6项定向检查通过
> 
> 1. 既有合成批次70d826d8-4be0-48fa-a3a6-37719c16e117有4题，已收录Q1/Q2/Q4共3题。打开批次显示“已加入3题”，可见按钮仅返回、查看错题本、继续核对剩余1题。旧暂停提示/用途切换、灰色勾选、题卡、参考答案、确认0道不出现在完成态。
> 2. 点击继续核对只显示未收录Q3：“填空题：3/4米 = ______ 厘米。”，收录此题未勾选；存入数学本，按钮“加入错题本（0道）”禁用符合当前未选题状态。修改题目可展开题干/原作答/补录选项，再收起编辑；没有修改任何字段、收录或模型操作。
> 3. 完成态和剩余题页各检验320/390/430/1024/1440共10个实际viewport观察，documentWidth/bodyWidth等于viewport，均无横向溢出。三个手机宽度底部主按钮固定，桌面正常随内容排列。390×844实际滚动到底scrollTop194.5：最后题卡bottom732.156，footer top775，按钮top788/bottom832；44px修改入口完整可见，没有遮挡最后题卡。尺寸/坐标见metrics JSON。
> 4. 收起编辑及若干页面观察后，首次刷新成功恢复干净完成态“已加入3题 + 剩余1题”。本轮没有刷新失败或离开确认，未绕过未保存编辑保护。
> 5. 查看错题本实际导航数学本41的待订正目录，恰好Q4方程、Q2因数、Q1算式3条；没有Q3单位换算。再次刷新目录仍3条。见notebook-reloaded.json及DOM。
> 6. 浏览器返回批次恢复结果；页面返回入口到错题本首页，数学3道/全部3道。控制台warn/error 0。本轮临时标签关闭、viewport已reset。
> 
> 证据：final-completion-390.jpg、completion-reloaded-390.jpg、remaining-bottom-390.jpg、edit-entry-open-390.jpg、notebook-390.jpg、return-home-390.jpg及对应DOM/metrics。
> 
> ## 已核验最终相关模块检查
> 
> 负责工作树默认部分CI .runtime/local-ci/20261005-110306-3854，实际summary全部PASS、命令exit0。计划scope=partial，components=backend-student-learning/frontend-student-learning。
> 
> - 拍题迁移多个TAP子套件合计25/25通过（逐套相加，非仅取最后一项）。
> - backend-student-learning 537项：522通过，15跳过，0失败。
> - frontend-student-learning 271/271通过。
> - 前后端构建通过。
> - student-learning-browser 210/210通过，0失败/跳过/取消；此为负责工作树受控真实组件回归，与本报告的真实已有状态页面验收分开。
> 
> ## 保留的首次观察与限制
> 
> - run021完成态仍混入旧暂停提示/用途切换失败已保留；run022立即滚动后reload未导航的首次观察保留。最终run023使用新源码指纹，不覆盖旧版本报告。
> - CI第一次172通过38失败、第二次208通过2失败及最小诊断由实现聊天记录，最终210通过属于修复后的新CI运行，不能混算通过率。
> - 本轮剩余题430截图最初捕获为390像素，已原样保留remaining-430-first-capture-was-390.jpg；实际430 DOM/metrics正确，补拍remaining-430.jpg，经file核对为430×844。其余尺寸截图已核对，final-completion为390×844。
> - 这是已有真实收录状态的本地界面恢复复验，不是一次新的完整上传/识别/收录/学习模型评估。没有重新提交收录、识别、作答或付费模型请求；查看/滚动可能自动保存presentation元数据，未抓请求级证据，不声称绝对零写入。
> - 本轮没有独立SQL/API请求审计；恢复后的批次与目录是页面可观察业务事实。模型正确率、原图理解、真实ASR、教师界面、Space与生产验收均不在此次手机最小布局修复范围。
> - 工作区仍有未提交修改，部分CI成功不构成发布证明。未运行全量CI，未恢复已暂停的定时测试；Issue保持等待指定验收人独立确认，AI不代写/accept。

### run023 source fingerprint

```json
{
  "head": "bb9176604ff96f25275a94fbaaf320bce8d93acd",
  "files": {
    "frontend/src/views/student/PhotoStudy.vue": "04b53ba57b1f2b0fba2718e211707aabce4850ba24ccd44fce102a5b1375b1cd",
    "frontend/src/components/photo-study/PhotoBatchReview.vue": "087c13930d658d16e44fcdca40f8e26c81ae1610f3eaac93212f7a97edea2d63",
    "frontend/test/photo-two-entry.browser.integration.spec.mjs": "39b10b4a564e0959228aff38f0ddcf8d8d87e912c7cbfc35edc5ce7ff3e32846",
    "frontend/test/photo-inline-study.browser.integration.spec.mjs": "a5a402777afe18281365025c45fad2bc849e204d48ae696925bef4adf66d5a49"
  }
}
```


## 2026-10-05 当前两题真实编辑收录补测

指定测试聊天补做 run024，前端 a7bd8bea272bd4f1f3cffb88f62d34731c2a674e，后端正式隔离服务冻结构建仍为4d044c56，构建时间2026-10-05T06:58:16.141Z。五个拍题前端文件测试前后SHA一致，与原归档 comparisonCommit a0b58238 的指纹一致。随后补默认原作答展示行使 PhotoBatchReview 指纹改变，run024 不改写为该新源文件版本实测；不能据此称新main后端组合已实测。

正常UI合成身份登录201，实际上传两张自绘合成math-01/math-03，各首次定位/识别后有两道完整题，题干/原作答与图一致。旧四题批次先只读确认，不用于代替新路径。首驱动在选择数学本前用了错误的编号前置条件，收录前停止；first-driver-failure.json保留。校正为页面权威数学本41后，在同一新批次继续，没有重新上传或重跑首次定位/识别。因此这是同一新批次分两段操作，不能说成一段无中断浏览器运行。

取消另一题，所选题干改为“解方程：2(x+3)=14。（合成复测024）”，原作答仍x=10，先选数学本，最终确认前verify/collect均为0。仅点一次最终收录按钮：题面PATCH200→内部recognize200→verify200→collect200（presentation写入另外记录）；回执成功1题，未选题仍未收录。内部recognize是修改后现有重新核验链路的一部分，不能说成全路径仅两次模型调用。目录从3增加到4，只有一条新题，刷新后同一修改文字、原作答和数量仍保持。旧批次已收录3题和剩余题状态未变化，没有重复旧题。

原始result.json、初次失败指标和七张截图位于 /private/tmp/xiangyang-acceptance/oct05-5182-edit-once-024/；此处保留可读取摘要和下方白名单指标。该补测无拦截、固定模型回复或自动重试，不涉及学习四阶段、语音或生产验收；测试浏览器已关闭。本段证明 a7bd8bea 前端/冻结正式后端组合的多题编辑保存和一次最终收录；新展示行不改变该命令链，仍须在新版本浏览器回归。历史run020/run023仍分别保留。

## 最终任务模块门禁

a7bd8bea272bd4f1f3cffb88f62d34731c2a674e 的默认部分 CI .runtime/local-ci/20261005-170521-88922 已全部通过。基线03f5261daf5fec2fe141ef218b7b28e624f8444d（本地可信证明）；实际组件backend-student-learning/frontend-student-learning。数据库25/25、后端543项中528通过/15既有条件跳过、前端274/274、双构建通过、真实组件浏览器212/212，0失败/跳过/取消、278692.907708ms。本合同样本说明与实际证据归档后的文档提交仍需由默认入口签发对应证明，不能把a7证明直接贴到新SHA。

```json
{
  "runId": "oct05-5182-edit-once-024",
  "status": "pass_for_executed_scope",
  "frontendCommit": "a7bd8bea272bd4f1f3cffb88f62d34731c2a674e",
  "frontendSourceSha256": {
    "frontend/src/views/student/PhotoStudy.vue": "04b53ba57b1f2b0fba2718e211707aabce4850ba24ccd44fce102a5b1375b1cd",
    "frontend/src/components/photo-study/PhotoBatchReview.vue": "087c13930d658d16e44fcdca40f8e26c81ae1610f3eaac93212f7a97edea2d63",
    "frontend/src/components/photo-study/PhotoRegionPicker.vue": "aac5e91b245b0b76cdcf4bbdb7cc12c847dcc9049794ca1f9046541bc89953ed",
    "frontend/src/views/student/PhotoSessionCoach.vue": "7488f05d1d3b6bf9140711a768f7c51e22b38712c796d3e06b5b9b50c5ab0b93",
    "frontend/src/modules/photo-study.ts": "9a6697aa535fa795fd411210e40b12cc16e083bc3debaf387378ebb7b5b027d4"
  },
  "frontendSourceSha256After": {
    "frontend/src/views/student/PhotoStudy.vue": "04b53ba57b1f2b0fba2718e211707aabce4850ba24ccd44fce102a5b1375b1cd",
    "frontend/src/components/photo-study/PhotoBatchReview.vue": "087c13930d658d16e44fcdca40f8e26c81ae1610f3eaac93212f7a97edea2d63",
    "frontend/src/components/photo-study/PhotoRegionPicker.vue": "aac5e91b245b0b76cdcf4bbdb7cc12c847dcc9049794ca1f9046541bc89953ed",
    "frontend/src/views/student/PhotoSessionCoach.vue": "7488f05d1d3b6bf9140711a768f7c51e22b38712c796d3e06b5b9b50c5ab0b93",
    "frontend/src/modules/photo-study.ts": "9a6697aa535fa795fd411210e40b12cc16e083bc3debaf387378ebb7b5b027d4"
  },
  "normalUiLogin": {
    "status": 201,
    "syntheticIdentityConfirmed": true
  },
  "finalCollectionClicks": 1,
  "autoRetries": 0,
  "executionPhases": "Initial upload/recognition preserved in first-driver-failure.json; corrected notebook precondition resumes the same newly uploaded batch. Not a single uninterrupted browser run; not borrowed from old runs020/023.",
  "browserClosed": true,
  "backendBuild": {
    "commit": "4d044c56f33ffd07c2c90b8e3e8efe32c86e60dc",
    "dirty": false,
    "backendFingerprint": "1fe95728dbcce17860c0a16b14b2ac57c11c52097d7e9f5cfa138866f2dc1aad",
    "builtAt": "2026-10-05T06:58:16.141Z"
  },
  "fixtures": [
    {
      "name": "math-01.png",
      "sha256": "538646c9988e1b62789676cbf03b66a8480eff435de5cd93a699f4a015b1763a"
    },
    {
      "name": "math-03.png",
      "sha256": "eeb60aed6b15a630d70321230b2066ce1e8ee32a3962bb01afabad508009c9ca"
    }
  ],
  "beforeFinal": {
    "titleDirty": true,
    "notebookSelectedBeforeClick": true,
    "verifyCount": 0,
    "collectCount": 0
  },
  "receipt": {
    "successfulCount": 1,
    "errorCount": 0
  },
  "notebookAfter": {
    "total": 4,
    "mathCount": 4,
    "savedTitle": "解方程：2(x+3)=14。（合成复测024）",
    "savedAnswer": "x=10"
  },
  "notebookRefreshed": {
    "total": 4,
    "mathCount": 4,
    "savedTitle": "解方程：2(x+3)=14。（合成复测024）",
    "savedAnswer": "x=10"
  }
}
```


Independent tester final allowlisted record: [run024](collection-20261005-real-edited-summary.json). The initial harness parsed notebook 41 and count 4 as 414; it stopped before editing/verify/collect. Final source/report hashes and both phases are retained there. Screenshot02 was overwritten by the resumed same-batch view; initial response/request JSON is preserved. Total public API counts: locate2, recognize3, verify1, collect1; not provider billing counts.


## 正式审查后补默认原作答核对

5edaf0c7 的独立 Standards/Spec 审查没有通过：默认简化核对卡未展示原作答；当前源码单题修改至独立地图路径缺少可绑定版本的真实证据。旧单题报告没有运行时文件指纹，不能补作新版本成功记录。按 Issue #995 评论5991889594，仅在已有题干/选项下补原作答展示，复用安全富文本渲染；空白明确“未填写”，未识别明确提示补录，不回填参考答案。普通修改入口、最终确认、两栏与原四步学习页保持原样。新定向实际DOM、run025和正式门禁结果分别追加，完成前不称当前单题全路径验收通过。

受控实际Chrome DOM红测2/2复现默认原作答节点缺失；补展示行后同用例2/2通过，追加未识别、390手机与collect桌面3/3通过，0跳过。原编辑关闭、参考答案不泄露、44px/无横向溢出和原确认顺序断言保留。私有Vite构建通过，未跑类型检查/正式CI或真实业务，该结果不能替代run025。[原始白名单报告](default-original-answer-20261005-dom.json)保留命令、源文件/产物/日志hash以及一次准备cwd错误，排除该旧源码临时构建为绿证据。


## 2026-10-05 文案修正前单题修改至持久地图 run025

[指定测试聊天的白名单摘要](single-20261005-real-edited-summary.json)绑定前端8497aa0e0db0269ea85670d1c9a54f85abb9f1a4；五个产品文件开始及只读续核前后SHA一致，包含新增原作答行的PhotoBatchReview 33d0ac5c。后端构建元数据冻结为4d044c56、builtAt06:58:16.141Z、fingerprint1fe95728；实际是该混合本地组合，不宣称新的完整后端版本验收或Git标签运行二进制实证。正式local-staging只读状态的归属/来源记录不足保留，实际页面/API operational、数据库connected不代替完整路径。

正常UI合成身份登录，上传一张自绘math-02（SHA b581791f），自动定位/首次识别各一次。默认右侧原作答标签可见；普通修改题干加“合成复测025”，人工补录(x+3)²，原作答字段保持焦点到唯一最终确认。确认前cardPATCH/verify/teacher均0；一次“核对无误，进入学习”后真实cardPATCH200→内部recognize200→verify200→teacher201→独立地图stream200各一次（presentation200单独记录），无额外保存/收起/手动重识别点击，collect0。

首驱动在stream200后看到net::ERR_ABORTED，SSE正文无法取得，因此result.json/initial-execution.json继续为failed_or_blocked，不修改为pass，也没有重试模型。原失败截图已经显示完成地图。随后独立只读续核先正式GET本轮session确认持久地图非空(version1/recordedAt09:51:29.785Z)，再打开已持久页及刷新；实际GET批次/会话确认题干标记025、原作答(x+3)²和同一地图全文保持。续核只有7个photo-study GET，新POST/PATCH及模型请求0，新增学习点击0。实际DOM为原四步、左上“本次上传”，没有用途/添加图片或右侧“返回核对”，完整空格提示仍可见；两阶段pageErrors0、浏览器关闭。这些证据证明一次人工确认保存并进入持久地图及恢复，不能称一段无中断浏览器/SSE通过。

质量分开记录：首次题干1/1；原作答0/1失败，自动rect y144/height198截止342漏原图作答行，模型answerStatus=blank却全图有作答，界面因此显示“未填写”。人工补录成功不能转成首次OCR质量合格；修改后userAnswer非空而recognition/verification的answerStatus仍not_provided，元数据不一致也保留。人工按固定代数真值独立阅读该例完整持久地图：答案(x−3)²、−6x完全平方推理与原(x+3)²产生+6x的错误解释均正确（各1/1），不推论总体准确率或后续三学习阶段。

步骤截图： [首次自动核对](images/single-20261005-default-review.png)、[编辑保持焦点至最终确认](images/single-20261005-edit-before-confirm.png)、[已持久原四步地图](images/single-20261005-original-four-step-map.png)。原报告及初次/续核driver哈希、实际响应、刷新截图在摘要中完整保留。随后独立审查发现“未填写”措辞不应由未核对的模型blank断言学生未作答，因此将修正该一句提醒；PhotoBatchReview指纹再次变化，run025保留原8497字节，不直接称为该新版全路径，新的run026将单独记录。原作答漏定位、SSE观测及托管归属限制继续保留。


## 8497aa0e 浏览器失败闭环：手机修改前先真实滚动

默认正式CI .runtime/local-ci/20261005-175059-54468 的前端模块及构建通过，浏览器209/212；三个one final collection action用例都在点击修改后等textarea失败。锁定相同构建红测0/3，实际pointer/elementFromPoint证明修改按钮中心y789.45被固定收录栏top775遮挡，真实命中collection-primary，编辑未打开。只在相应测试循环点击修改之前复用原生scrollIntoView(center)，检查完整按钮在footer上方/viewport内、enabled及命中归属，再真实page.click。没有改产品、增加8s/30s超时、脚本点击或降低保存/重新识别/verify/collect数量/顺序/不完整/未选断言。

同锁定构建三个完整正式用例3/3绿、0跳过；独立真实点位检查3/3通过。首题scrollTop0→187、按钮580.45–624.45，最后题scroll224、按钮674.23–718.23，footer775–844；两题完整44px按钮可达且真实点击，未将遮挡状态冒作无障碍通过。产品PhotoBatchReview SHA仍33d0ac5c，五产品源与run025保持。原红/诊断/最终绿报告将归档，正式精确提交入口结果另记，单条诊断不签发布证明。

[手机修改点击完整红绿摘要](collection-edit-scroll-20261005-dom.json)保留锁定构建、命令、日志/截图/驱动SHA，以及临时要求最后题必须额外滚动的过强观察失败；最后题原已完整可见，最终独立观测按真实可达与命中判断，不篡改原失败。


## 发布前原作答空识别措辞修正

d84e66259ae3f545ed39d268fcc0637903d08938 的默认部分CI .runtime/local-ci/20261005-181038-21632 全部通过：实际frontend-student-learning，274/274、前端构建、浏览器212/212（0失败/跳过/取消，319879.416791ms）。后续独立只读审查依据run025反例指出本次新增P2：模型blank并不等于人工确认学生未填写，默认“未填写”措辞误导。仅修该句为空识别提醒核对原图，非空原作答、未知补录分支、状态/框/接口/完整性/步骤/版面不变。原默认展示DOM报告保留其运行时旧措辞，不能挪称此修订通过；新DOM红绿、run026精确版本和正式CI另外记录。原自动漏答及元数据不一致不会因改提示记为质量成功。

[空识别措辞DOM证据](blank-original-answer-20261005-dom.json)：旧锁定构建红1/1显示“未填写”；修复后同一私有固定构建5/5绿、0跳过，包含准确提示、390手机可见/无横向溢出、原独立学习路线、非空原作答B和三条最终收录路径。产品只改这一句、测试保留原超时/门禁断言，不涉及实际模型或正式发布证明。[手机提示截图](images/blank-original-answer-20261005-390.png)。


## 指定本继承修复前单题 UI 路径 run026 与当轮 CI

历史 [run026 白名单摘要](single-20261005-current-ui-summary.json) 及 [独立内容复核](single-20261005-current-quality-review.json) 绑定干净前端 b723b60b50337a2c0ebf8c61287e5fc23c8b60d6。五产品文件开始/结束 SHA 一致，包含当轮 PhotoBatchReview c1a66c01；当轮归档没有产品修改，后来PhotoStudy指定本继承改变，不能继续视为当前五文件全同。后端仍冻结4d官方构建元数据，不构成该二进制独立证明或新main后端/官网验收。

2026-10-05T10:25:29.894Z–10:25:49.913Z，正常UI登录合成身份，新上传math-02，自动框选/首识别各一次。默认原作答空提醒确为“未识别到原作答，请核对原图”，没有断言“未填写/未作答”。普通修改题干标记026、补录(x+3)²，保持字段焦点到唯一最终“核对无误，进入学习”；确认前PATCH/verify/teacher0。一次最终点击后真实PATCH200→presentation200→内部recognize200→verify200→teacher201→mapStream200。完成独立四步DOM、正式coaching/batch GET题面/作答/session一致，刷新恢复同一version1/全文地图/recordedAt，地图生成仍1次，无重试或额外确认。请求locate1、recognize2、verify1、teacher1、mapStream1、cardPatch1、collect0；不等于供应商计费trace，pageerror0、临时浏览器已关闭。该运行桌面约定UI路径1/1通过。

质量与网络分别保留：首题干1/1、首原作答0/1，rect底边350漏原图作答行；模型complete=true/blank不代表原图未作答。补录后card/coaching有(x+3)²但recognitionEvidence/verification.answerStatus仍not_provided。独立AI阅读持久全文与截图、展开固定代数真值，修改后地图答案/推理/原作答错因各1/1，不替代教师人工确认。mapStream200后net::ERR_ABORTED仍原样记录，只分类为观测缺口、rawStreamAccepted=false；完成DOM/正式GET/刷新不是done/error事件通过，也没有重发模型补证。这些是既有定位/后端状态和观测限制，此次前端静态交付不修后端，继续在Issue列出具体失败和后续验收目标，不关闭功能总范围。

截图：[当前默认核对](images/single-20261005-current-default-review.png)、[编辑保持焦点](images/single-20261005-current-edit-before-confirm.png)、[完成独立四步地图](images/single-20261005-current-four-step-map.png)、[刷新恢复](images/single-20261005-current-refreshed-map.png)。原报告/driver/raw结果及所有散列存于 /private/tmp/xiangyang-acceptance/oct05-5182-edit-learn-026/。旧run025首次失败与两阶段记录均保留，不混算不同版本通过率。

同一干净 b723b60b 的默认部分CI .runtime/local-ci/20261005-182558-89866 全部通过，exit0：实际frontend-student-learning（可信本地基线d84e6625），前端274/274、构建通过、实际组件浏览器212/212，0失败/跳过/取消，272872.024334ms。该部分证明不含全仓/backend重跑；此前a7组合的后端/数据库门禁各自保留版本。后续纯证据归档提交重新默认门禁，按完整树差异与可信b723证明自动选择范围，再进行独立Standards/Spec。合并及发布精确版本另记Issue。


## 第二轮正式审查：指定错题本继承修复

4b763245 的正式Standards PASS；Spec AC-02/04/05 PASS，但AC-01发现指定本新teacher上传丢失归属，AC-03缺当前组件真实两题全路径。Issue5992989099在实现前记录最小目标/验收。继承原v3.2指定本规则，不增加新的模式或版面；后端显式teacher＋目标本及切换保留已有支持。仅PhotoStudy.ensureBatch创建第二参数统一传requestedNotebook.value，不加URL fallback、第二次目标PATCH或旧批次补写。

[指定本继承DOM红绿证据](notebook-inheritance-20261005-dom.json)绑定产品836cac81与测试2b653bc6。原锁定构建2例：选本红(create/首upload target=null，URL notebook7丢失)，无本全路径绿；一行修复后同一私有构建7/7绿、0跳过，包含选本/无本、默认单题、收录回执及三条dirtyedit。新选本实际WrongBook选择7→默认teacher上传，HTTP夹具只从真实create请求取target，create/upload及URL保留7；切collect同批/图/候选不变，无隐式verify/teacher/collect或救场targetPATCH；一次最终收录与刷新回执保留7。无本上传仍null，只有明确收录前人工选择本。Vite8.96秒、红4.69秒、绿9.93秒，私有组件诊断未跑正式CI/真实模型或整套本地服务，不构成新真实AC-03验收。

PhotoStudy源已由04b53ba5变为836cac81；run026仍属于b723，不能继续称其五文件与这轮最终源码全同。相关语音三文件保持；新的027/028已在干净a5修复提交固定5产品指纹，串行完成以下真实局部路径。原025/026的原作答遗漏、状态不一致、rawSSE及冻结后端元数据限制继续保留；新真实版本及正式门禁结果另记，不在运行前宣称通过。

## 当前源码真实复测 run027 / run028

两项先后执行，单题浏览器关闭后才开始两题；干净执行提交均为 **a5f3d54d9de29e6134932f40b8cb3a61ea75361b**，五产品源开始/结束一致，PhotoStudy836cac81、PhotoBatchReviewc1a66c01。此次仅归档证据，不修改产品或重新归属运行提交。正式隔离服务已运行、合成身份正常UI登录，两项没有拦截/mock、源码/服务生命周期改动、业务重试或生产调用。后端仍冻结4d构建元数据；官方status的资源归属/启动历史未记录，不把HTTP正常等同当前二进制版本或新后端组合验收。

[run027白名单原始摘要](single-20261005-run027-summary.json)和[完整内容独立AI复核](single-20261005-run027-quality-review.json)：11:20:08.251–11:20:39.891Z，新math02自动框选/识别，默认右侧原作答(x+3)^2可读。普通修改题干标记027并将原作答统一为(x+3)²，保持字段焦点到唯一最终确认；之前cardPATCH/verify/teacher0。一次确认串行cardPATCH、内部recognize、verify、teacher，独立四步地图完成DOM、正式GET、刷新恢复同一version1/recordedAt/全文/题面/作答；无新增地图。公开请求locate1/recognize2/verify1/teacher1/mapStream1/cardPATCH1/collect0，0自动重试、0pageerror、浏览器关闭。首题干/原作答各1/1；完整地图以固定代数真值独立展开，答案(x−3)²、−6x理由、(x+3)²错误解释各1/1。此次recognition/verification均readable，不能据一个随机成功样本抹除旧025/026漏答与元数据失败。rawSSE事件未取得、HTTP200+ERR_ABORTED仍观测缺口，rawStreamAccepted=false；不改变原始humanFullReasoningReview pending，AI全文复核不是教师人工验收。

[run028白名单原始摘要](collection-20261005-run028-summary.json)和[首轮质量独立复核](collection-20261005-run028-quality-review.json)：11:21:43.426–11:22:09.201Z，从390px正常数学本41列表录入入口默认teacher，1440px新批次上传math01/math03各一次。actualcreate/首upload/每次权威批次及切collect都继承本41，未重选本、targetPATCH0。首识别后切收录用途，取消第二题，普通修改第一题标记028，保留实际首识别x=10，字段保持焦点；最终前cardPATCH/verify/collect0。唯一最终收录保存→内部recognize→verify→collect，回执1，实际目录4→5；正式batchGET/刷新保持修改正文、原作答、本41和回执，未选题无wrongQuestion/session，原4题核心字段散列未变。正常“查看错题本”回同本，目录刷新仅新278，详情只读原作答x=10。公开请求batchCreate1/pages2/locate2/recognize3/verify1/collect1/cardPATCH1/intention1/targetPATCH0/teacher0/mapStream0，0自动重试/0pageerror、浏览器关闭。旧核心散列仅覆盖返回字段，raw isResolved未提供，不能追加该字段独立证明。

run028首次题干2/2、原作答1/2；math03框底342遗漏下方7厘米，模型blank，准确提醒核对原图，原失败保持。该题取消后未人工修正/收录，未用成功题替换失败样本。math03样本是文字题并无三角形绘图，不记真实图形质量；x=4与斜边5厘米仅固定参考真值，该收录运行没有AI讲解/练习，不把参考答案算模型答案准确率。390仅真实错题本入口，完整手机布局由受控回归及历史尺寸分别承担。

图片：[027默认核对](images/single-20261005-run027-01-first-recognition-default-review.png)、[027编辑最终确认前](images/single-20261005-run027-02-edits-focused-before-final.png)、[027原四步地图](images/single-20261005-run027-03-independent-four-step-saved-map.png)、[027刷新地图](images/single-20261005-run027-04-refreshed-four-step-map.png)；028的11步原图均按run028前缀归档，其中[继承目标及两题](images/collection-20261005-run028-05-two-questions-inherited-collection-target.png)、[最终前编辑](images/collection-20261005-run028-06-edited-field-focused-before-single-final.png)、[实际回执](images/collection-20261005-run028-07-single-final-real-receipt.png)、[刷新目录](images/collection-20261005-run028-10-refreshed-notebook-saved-edited-row.png)。原driver/result/preflight/报告位于各自/private/tmp/xiangyang-acceptance运行目录，白名单摘要含SHA；历史024/025/026证据原样保留。

同一干净a5默认部分CI **.runtime/local-ci/20261005-191516-3073** exit0：自动规划实际frontend-student-learning，可信基线4b763245；前端274/274、构建、实际组件浏览器214/214（0失败/跳过/取消，335877.035792ms）。本轮仅前端学生学习模块，未重新执行backend/数据库或全仓；旧a7组合门禁保留其版本。三语音源与4d真实ASR仍同字节，只复用其限定范围，不将027/028写成新录音通过。随后证据提交、合并提交及发布分别取得精确版本证明；公网版本/健康烟测不代替生产学生/ASR验收，Issue保持开放。
