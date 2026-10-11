# #998 人工补录失败恢复：本地专项证据

基线c2f3373b；运行代码SHA256见source.sha256.md。关联验收合同 `docs/specs/2026-10-11-photo-manual-recovery.md`，V01～V04。本目录只含合成题与测试身份，无学生数据、令牌或模型密钥。

- 正式回归 `backend/test/photo-source-first.postgres.integration.spec.ts`，顶层 `manual source edits survive reference and provider failures through retry and collection`。命令：在专用PHOTO_STUDY_TEST_DATABASE_URL下，`node --test --require ts-node/register --test-name-pattern="manual source edits" test/photo-source-first.postgres.integration.spec.ts`；正式模块门禁自动创建独立PG并执行该文件。修复前两种缺陷均失败，修复后两条场景通过（TAP包括父项共3pass）。补录读回、原图分离、solver输入、禁止失败收录及幂等落库均有断言。
- `regression-before.log.md` / `regression-after.log.md` 为原始红/绿输出。正式默认CI随后执行新增rawCard保护断言并通过，不把较早绿日志冒称最新源码全部检查。
- `real-browser-after.log.md`：正式Vue→Vite代理→正式PhotoStudyController/Service→真实PG，无业务API响应替身；仅外部模型fetch与合成登录态受控。两种失败×390/1440px=4/4，均刷新后保留补录、重试后“已加入1题”并读回权威错题。代表截图为原始文件。验收驱动原样归档为 `real-browser-driver.ts.md` 和 `run-real-browser.sh.md`。复跑时将驱动复制到 `backend/.runtime/photo-recovery-real-browser.spec.ts`，脚本中的工作区绝对路径调整为当前检出路径；该脚本创建并清理独立PG，模型fetch可控。未接入产品或CI。
- `real-browser-first-attempt.log.md` 保留最初三条导航load等待超时；改为等待DOM及业务元素后四条通过，无产品代码修改。
- `backend-ci.log.md`：默认自动规划backend-student-learning，700pass/0fail/17条件skip，拍题数据库专项及后端构建通过。source-first PG套件14/14（含父项），零跳过。完整本机报告 `.runtime/local-ci/20261011-102203-55584/`。
- `frontend-ci.log.md` / `browser-gate.json`：前端学习模块诊断276/276、构建及274/274真实浏览器零失败/跳过/取消。语音门禁使用确定性ASR接收器，验证入口、真实录音multipart上传、回填、手动发送及取消/切阶段/离页草稿保护；未验真实ASR质量。完整本机报告 `.runtime/local-ci/20261011-102505-87879/`。

以上为10月11日未提交修复树的验证；不是提交发布证明、线上或真实模型质量验收。提交后的正式部分CI、独立审查、PR、合并、部署及线上专项结果继续写入Issue #998。

独立审查后补齐仅原作答和仅学科的保存分支。`review-regression-before.log.md` 在旧恢复判定下复现新增四条失败；`review-regression-after.log.md` 六条组合通过（含父项7pass），继续核对失败阻断、原图分离和最终幂等收录。`review-regression-format-attempt.log.md` 保留中间一轮四条断言失败：源题公式展示分隔符与原始solver输入不同，未发生字段丢失；最终用同一无展示格式变换的合成题分别核对六条分支，未放宽字段保留断言。

`review-browser-first-attempt.log.md` 保留三次立即刷新时的导航等待超时；`review-browser-status-attempt.log.md` 保留验收驱动错误等待不可见状态文字的两次超时。驱动随后等待正式页面失败提示、重试按钮启用及请求结束，再刷新；本轮原始结果见 `review-browser-after.log.md`，无需产品页面改动。原始驱动和源码hash会随本轮记录更新。正式提交门禁结果由PR正文和Issue记录绑定精确SHA，历史未提交树证据仍按原范围解释。

正式模块门禁完整证据（受测提交695facd938c3e86551c4786878f4c6ac3fc11710）：`formal-ci-coverage.json`与`formal-ci-summary.log.json`绑定实际范围；`formal-*.log.json`为本轮完整原始输出，包括数据库18/18、后端700pass/17条件skip、前端276/276、构建及真实浏览器274/274。`formal-student-learning-browser.log.json`含语音入口、录音上传、回填、手动发送、取消与阶段保护的实际用例输出；`formal-browser-gate.json`为机器判据。`formal-source-identity.json`保存运行修复、回归和全部前端源码/测试的SHA256，可直接与当前固定快照逐文件核对。仅追加本段证据不会改变这些运行源码；最新head的发布证明仍由统一入口在创建、合并前强制校验，证据提交不自引用自身SHA。

正式原始日志的尾随空格会触发仓库diff格式门禁，原失败完整记录为formal-evidence-whitespace-failure.log.json。正式日志改用JSON的lines数组逐行保留原始文本（含换行、尾随空格），sha256对应还原后的原始UTF-8字节；不是删减或清洗日志。读取方式：`python3 -c 'import json,sys;sys.stdout.write("".join(json.load(open(sys.argv[1]))["lines"]))' 文件.log.json`。所有文件均已逐字节还原比对。

最终严格回归纠偏：独立Spec审查发现旧补录题卡中的recognitionEvidence.complete=false会污染成功重试；此前同题干unsolvable测试仅配置一次provider回复，第二次请求落入测试替身缺回复异常，掩盖了这个分支。因此review-regression-after及695facd的“六条恢复/18条PG”不能证明仅原作答、仅学科的unsolvable成功恢复，保留作历史记录，不作为最终保证。当前成功/失败均只覆盖五个人工字段；fixture额外记录未配置请求并断言为零。strict-regression-before/after.log.json分别保留真实失败和修复后的六条恢复通过（含父项7/7）。

strict-browser-input-attempt.log.json保留初轮12条驱动失败：题干编辑漏填原作答，以及高级编辑模式下错误等待简化收录按钮；strict-browser-dialog-attempt.log.json为修正输入/模式切换后4通过、8次刷新超时，页面beforeunload草稿/视图状态保护弹窗未处理。最终驱动按真实浏览器用户确认刷新，并等待视图保存，产品离页保护未修改。

最终严格真实页面结果：strict-browser-after.log.json为三种补录×两类失败×390/1440px的12/12，零失败/跳过/取消。strict-browser-driver.ts.md为实际驱动，复用run-real-browser.sh.md；四张strict截图显示仅原作答/仅学科失败刷新保留及最终“已加入1题”，每条均由真实PG核对题面、原作答、学科、参考答案解析和原目标错题本。仅外部模型及合成认证受控，不是线上实际模型。最新后端源码的正式模块门禁将在提交后执行；695facd前端276/276及语音274/274只用于前端源码未变的保护范围，旧后端证据不冒充新两行修复的验证。

最终后端正式部分CI：受测提交3dfbe00e6280fdb1b62069111ac8a0626d527142、tree 2c7079890d08208616cc0ed0364af6eb07c55a2d，默认自动选择backend-student-learning，相对可信本地基线a763d1aad1c2db04000d0206cb5842b02a5e0f1c，不检查无关组件、不执行全量。strict-formal-*含完整原始入口/各步骤日志、coverage和计划；后端700pass/17条件skip，source-first PG18/18，数据库专项和构建通过。strict-formal-source-identity.json绑定最新两个后端文件、实际12场景驱动及逐文件一致的前端源码，前端276/276与274/274语音浏览器证据仍绑定695facd。最新head精确证明由统一发布入口校验。
