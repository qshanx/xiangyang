# 拍题性能诊断与对照样本

关联 [#1154](https://github.com/qshanx/xiangyang/issues/1154)。基线为已发布 `e28626e25a75cbee5e5bc9271c8c2bcb36d123bb`；本记录记录本地候选阶段；当前部署与线上验收状态以关联 Issue 为准。保留 #1149 入口、最终核对布局、路由与模型；新增临时题面预览，不改变正式收录边界。

## 样本集合

| 样本 | 来源 | 大小/尺寸 | 预期拆题 | SHA256 |
| --- | --- | --- | --- | --- |
| synthetic-three-questions | 本轮合成小图 `xiangyang-perf-1154.png` | 53,340 bytes，1200×1500 | 3 | `b0256b9e9de45caf476d72846e995ff7e2aac51e8b7ddac1788bd2ce10b4e7d1` |
| grade10-weekly-photo | 阿磊明确加入测试集合的 `高一数学周测试卷原图.jpg` | 166,925 bytes，1280×1707 | 9（单选5、多选2、填空2） | `7e1917924b99684783a06be5278535bb1956fc9b36c5645217783aea04816704` |

第二份为真实拍照整页，含阴影、倾斜与手写标记。只登记原件身份，不将原图或学生原作答提交仓库；复测由测试执行者提供同 SHA256 原件。原件未附到 GitHub。只验证题数不构成识别内容或判分准确性验收。

## 诊断开关与读取

在受测网站当前标签页开发者工具控制台执行后刷新：

```js
sessionStorage.setItem('xy-photo-timing', '1')
location.reload()
```

完成一组操作后：

```js
console.table(window.__xiangyangPhotoTimings)
JSON.stringify(window.__xiangyangPhotoTimings, null, 2)
```

停用并清空本标签页内存记录：

```js
sessionStorage.removeItem('xy-photo-timing')
location.reload()
```

默认关闭；不会额外上传客户端记录，不持久化题图、题文、完整 URL 或凭据。请求记录含 traceId、去除资源身份的操作名、HTTP 结局、总耗时、可用的 uploadSentMs 和 Server-Timing。客户端超时/取消也保留。uploadSentMs 是浏览器已发送进度回调，可能受代理缓冲/回调调度影响，不等于服务器收齐文件；没有该值不得补成零。

客户端本地阶段：图片优化 `image_prepare`、IndexedDB 保存 `local_image_save`、预览下载/解码 `preview_download_decode`、Vue DOM 刷新 `batch_vue_flush`（不是屏幕实际绘制）、上传操作 `upload_interaction`（不含后续异步图片加载）。操作被前置保护拒绝也会返回 settled/incomplete，不能只凭此字段判上传成功。

服务端仅在合法追踪头存在时输出 `photo_timing` 结构化日志：multipart 接收、图片归一、上传事务、整页模型准备、模型图片副本、Agent 总过程、其中的授权校验及工具事务、单题裁图/模型调用。phase 是可嵌套区间，不能全部相加。服务端总耗时不含前置代理、鉴权及响应回传；客户端减去服务端的剩余时间也不能直接认定为纯网络。图片下载由控制器直接发送响应，结束时响应头已发出，因此只有服务端日志，没有 Server-Timing；其他接口在响应头尚可写时附加计时头。

## 正式站基线（尚未使用新埋点）

2026-11-06 至 11-07 上海时间，Firefox，阿磊指定的已登录 admin 会话，`https://xiangyang.rippa.com`。网络面板显示连接经本机 `127.0.0.1:7897` 代理，不节流、缓存未禁用。以下为本轮实测单次请求，不是 P50/P95。

合成图：创建批次 1504ms；上传 pages 4031ms；预览 image 1795ms；保存展示位置 presentation 1100ms。这组请求从首个请求到最后完成为 7.47s。上传耗时面板显示等待响应 4.03s，其余显示0ms（工具精度/代理观察值，不代表链路真实零耗时）。识别前 acquisition 等待约1.52s，transcribe 等待约5.63s；页面显示3题，切换至第2题成功。此处 transcribe 是浏览器等待，包含网络与服务端，不能当作模型净耗时。

重开拍题页还观测到 HTML 304 请求4557ms、拍题 JS 304请求1240ms、多份静态资源约2250ms；这些请求不执行题目识别。这支持“非 AI 路径也存在明显延迟”，不能据此单独确认是代理、运营商、WAF或后端数据库。

原卷：创建批次2137ms；上传 pages 6620ms；预览 image 2314ms；保存展示位置1620ms。开始识别的 acquisition 2273ms；整页 transcribe 14020ms；结果呈现位置保存790ms；下一题的位置保存413ms。页面显示待处理9题，切至第2题成功。原图仅166,925 bytes，仍出现秒级上传等待；体积本身不能解释全部延迟，但现有数据不能分开网络入口和后端执行。

两次测试只产生拍题草稿与候选卡，未正式收录至错题本。原有用户批次保留。原卷结果保留在独立测试标签页，开发者工具已关闭。未逐题验收转录和判分准确率。

结论：非 AI 路径和整页识别路径都存在可感知延迟；下一步需部署本次埋点后同样本复测，用 traceId 对齐浏览器与服务端阶段，不能提前断定数据库或模型是唯一根因。未经部署的新阶段计时不能写作线上结果。正式站基线观测未修改生产配置、代理规则或业务实现。

## 本地验证

埋点阶段部分 CI（`.runtime/local-ci/20261106-235037-35091/`）：后端940通过、48跳过、0失败；前端331通过；受控HTTP浏览器526/526；前后端构建通过。真实HTTP/PostgreSQL组因主干旧用例 `backend/test/photo-page-agent.browser.postgres.integration.spec.ts:250` 等待collect上传前的识别范围控件而失败。该测试与 PhotoCamera.vue 均与基线e28626e2相同；基线仅teacher模式在上传前显示此控件，collect已移到图片预览后。失败时pageCalls=0、transport=[]，不是新增埋点触发的上传/模型故障。证据见同目录 `preexisting-postgres-blocker.json`。整体CI失败，无发布证明，旧联调用例仍是门禁阻塞。

docs诊断 `.runtime/local-ci/20261107-002308-99789/` 通过。本地工作树未提交、未推送、未发布。以下后续优化属于新增量，不能直接复用上述测试宣称已验证。

## Benchmark v1：按请求继续优化

阿磊追加要求：依据埋点优化数轮，目标约3～4秒，参考对话产品即时流式输出。阿磊已明确确认“优先3～4秒出现有效内容，整卷继续流式补全”；按点击识别后4秒内出现有效题目内容推进，不能用加载动画、状态提示或原图预览替代有效识别内容。另记选择文件至已保存预览可用、整页全部完成的耗时。

约束：保留现有入口与布局、原图、题面及作答质量、题数、本人授权、取消/重试/刷新恢复和正式收录边界。中间内容只作识别预览，不能当最终判分或正式学习事实。两份样本均已用于优化，属于公开集回归，不声称独立泛化验收。先最多3轮关键因素迭代；无明确收益则撤回或补测，未上线不得写线上达标。

预览等待回放：`.runtime/photo-latency-benchmark/runner.mjs`，在构建后的页面以无头浏览器执行，每份样本3次。仅localhost静态资源与受控HTTP，无生产或模型调用。固定注入本轮线上观察的建批次/上传/预览等待（合成1504/4031/1795ms，原卷2137/6620/2314ms），其结果只验证请求依赖变化的收益，不能替代真实网络/模型benchmark。

| 轮次 | 假设 | 证据与结果 | 判定 |
| --- | --- | --- | --- |
| 基线 | 当前上传后再次下载原图 | `baseline.json`：合成7391/7365/7373ms，原卷11110/11117/11143ms；6/6成功，每次image GET=1，无页面异常 | 建立受控对照，未测识别首段 |
| 1 | 已上传图片解码尺寸与服务端一致时复用本地图片，省掉重复下载 | `round1-preview-reuse.json`：合成5582/5572/5578ms，原卷8803/8797/8806ms；6/6成功，image GET=0，无页面异常 | 中位数减少1795/2314ms，保留候选，未证明线上改善 |

## 流式候选与第2/3轮

独立实验开关 `sessionStorage['xy-photo-stream-preview']`：缺省关闭；`1` 为第2轮题面流式；`combined` 为第3轮，同时将首次结束采集与识别合成一次浏览器请求。它与埋点开关独立。首段是已闭合、通过题卡解码且模型明确标记完整无缺失的题干/选项，不展示半截JSON、学生作答或参考判分；最终仍由原Runner校验整份工具提案并事务保存。断流不撤销后台运行，恢复沿原批次/receipt；显式取消仍调用原取消接口。中间内容不能启用收录；已有收录按钮保持禁用，不写学习事实。

新增服务端 `model_first_delta_at`、`model_first_card_at` 是从请求进入拦截器起的里程碑，不能当互斥阶段相加。SSE头提前发送，所以其完整服务端时间只在日志；客户端记录响应头/首段/结束时间，通过traceId关联。

**口径更正：v1只检查内容进入DOM，不足以证明用户已看到；手机补测发现首段位于屏幕下方。以下v1数字保留为链路回放证据，不能作为首段可见达标证据。最终采用下文visible-content-v2。**

第2轮 `recognition-rest.json` 对 `recognition-stream.json`，每组各6次、各6/6成功：合成DOM内容中位数7200→3567ms，原卷16343→4317ms；整页中位数7201→7190ms、16344→16333ms，后两者小差异不算明确提速。无自动收录、无页面异常。此回放将首个完整题卡设为2000ms，最终内容为合成1+1题卡，**不是真实原卷模型输出或识别质量评测**。

第3轮保留相同模型等待，假设采集服务端执行50ms，省去外部采集等待中的剩余往返；该50ms是假设参数，不是线上埋点测量值。组合仍调用原采集服务，保留版本、decisionRevision、预算和receipt；由转录requestId派生采集receipt ID，重试复用原采集结果再重放转录。

可复跑入口（先经 `bash scripts/local-ci.sh --build frontend` 构建对应版本）：

```sh
node frontend/test/benchmarks/photo-latency/preview-benchmark.mjs preview-candidate
node frontend/test/benchmarks/photo-latency/recognition-benchmark.mjs recognition-rest
node frontend/test/benchmarks/photo-latency/recognition-benchmark.mjs recognition-stream
node frontend/test/benchmarks/photo-latency/recognition-benchmark.mjs recognition-stream-combined
```

原卷通过 `PHOTO_BENCH_ORIGINAL` 指定，样本身份见 `frontend/test/benchmarks/photo-latency/samples.json`；合成图片随集合保存。基线预览须使用e28626e2对应构建，标签不会切换实现。所有输出在被忽略的 `.runtime/photo-latency-benchmark/`，只访问localhost受控接口，不调用生产模型。原始正式站数据来自前述已完成的浏览器观测。

公网补测 `network-baseline.json`：各3次公开health/root请求，显式本机代理的health耗时3.232/0.994/1.903秒；root为1.772秒、3.004秒超时、2.368秒。不显式代理的health为1.930/2.301/1.069秒，root为2.034/0.900/1.087秒。后续无显式代理探测remote_ip为198.18.0.5，存在系统透明路由，**不是已证实的物理直连**；小样本不能据此把代理认定为唯一根因，没有修改代理配置。

第3轮v1 `recognition-stream-combined.json`：合成DOM内容2084/2083/2083ms、整页5715/5717/5715ms；原卷首段2083/2083/2083ms、整页14105/14104/14102ms；6/6成功，无收录写入或页面异常。该收益依赖上述50ms服务执行假设，尚未测量真实模型首题时间，不能宣称正式站达到2秒。

## 候选首轮回归（2026-11-07，保留失败记录）

当前部分CI `.runtime/local-ci/20261107-010919-64964/`：后端学习模块943通过、49跳过、0失败；图片/迁移/实际PostgreSQL业务组通过（其中整页Agent17/17，包括新增首段先于候选写入、组合请求重放不重复模型）；后端及前端构建通过。前端整个组件774通过、587跳过、3失败，严格模式未放行。

三项失败分别为：前端发布契约测试仍按旧固定archive路径匹配（实际脚本已包含photo-choice-options）；家长学习报告reader宽度断言；教材V18截图把URL.pathname中的编码空格当文件路径。测试及发布脚本均与HEAD逐字节一致，原始证据在同目录 `unrelated-frontend-failures.json`；这是未改动来源核对，**不是基线完整复跑**。本次共享图片处理器仅被PhotoStudy/PhotoSessionCoach/WrongQuestionCoach使用，不进入上述家长或教材页面。没有豁免失败或签发发布证明。

为继续本任务的真实浏览器/数据库门禁，已将旧拍题验收的“上传前选择单题”入口改为#1149现行“先上传预览，再框选单题”，保留原裁剪坐标、一次模型调用、原图恢复和不自动收录断言。后续修正与最终定向结果见下。

该轮源码与测试摘要：`.runtime/photo-latency-benchmark/candidate-source.json`，摘要 `9677656061c71afbfa5bf7b7948684aed16d313e2ef8c1600c9c572aa2d960f5`。它绑定本地候选，并不把受控回放升级为真实模型结果。

## 最终定向复核与可见性口径 v2

可见性补测中，390px手机首段容器的top=892.28、bottom=979.06，viewport=900；v1内容进入DOM时尚不能完整看到题面。候选已改为每页首次有效内容出现时滚入可见区域，后续增量不抢用户滚动。v2评测器要求题面元素在视口内且elementFromPoint命中题面，才记录首段时刻；没有降低4秒目标。v1原始结果未删除。

`visible-v2-stream-combined-desktop.json`（1440px，每样本3次）：合成首段2089/2085/2084ms，整页5716/5716/5717ms；原卷首段2086/2084/2087ms，整页14106/14105/14102ms。6/6成功，收录写入0、重复图片GET=0、页面异常0。

`visible-v2-stream-combined-mobile.json`（390px，每样本1次）：合成首段2085ms、整页5717ms；原卷首段2084ms、整页14102ms。2/2成功，同样无收录写入或页面异常。两者仍使用固定2000ms首题和50ms采集服务假设，最终题卡为合成输出；**仅证明可见性和受控链路开销，不证明真实模型2秒、原卷识别准确性或正式站目标达成**。`PHOTO_BENCH_WIDTH`可选390/1440，`PHOTO_BENCH_ATTEMPTS`可选1～3，默认1440/3。

最终前端拍题专项：`bash scripts/local-ci.sh --check frontend-photo-study`，报告 `.runtime/local-ci/20261107-013340-265/`，单元331/331、受控浏览器430/430、构建通过。新增12例覆盖两种流式开关、390/1440宽度、正常完成/断流/切账号，以及题面可见且未遮挡。首轮6项新增失败来自断言要求旧禁用收录按钮完全不存在，已校正为“无可用收录按钮”，同时保留无候选、无收录写入断言；未修改收录规则。首轮拍题inline超时在本专项复核通过。

最终实际HTTP/PostgreSQL专项：`bash scripts/local-ci.sh --check browser-postgres`，报告 `.runtime/local-ci/20261107-014240-33082/`，整阶段通过。包含已认证SSE组合请求、真实业务owner和隔离PG、一次模型调用且无独立acquisition请求；五种宽度/两套主题的7个组合、原图恢复、核对修改、收录、刷新、混合ready/uncertain页人工框选及重复请求均通过。模型是受控替身，不能写成真实AI或正式站验收。此前新增SSE场景的计数器只匹配REST，已扩展为两种路由仍总计一次；混合失败页的旧等待条件已对齐当前失败恢复UI，业务断言保留。

完整组件CI仍未通过：前述3项非拍题失败未修复；该轮完整浏览器还发生一次无关词汇用例Chrome启动超时，未复跑该用例。专项通过不豁免这些失败，不生成发布证明。该轮尚未提交、推送或部署；实验默认关闭，正式站首段≤4秒当时尚未验收。后续发布和验收以 Issue 为准。

最终源码/测试指纹：`.runtime/photo-latency-benchmark/candidate-source-final.json`，SHA256 `827bd80ac2062a2fdc565ad23a7f44cdfdbbe639ee36ffee2b3ce2c0a074b246`，基底e28626e2。原图仍只在阿磊提供的本地路径，样本集合保存指纹与合成图，不提交原卷或生产学习数据。

## CI 复核 2026-11-07

按阿磊要求修复前端发布归档断言、教材截图 URL 路径与家长报告 320px 标题溢出；PDF 焦点测试首次反向 Tab 等待浏览器帧，保留焦点边界断言并经单组件重复验证。家长标题调整限定在家长报告页面。

受影响部分 CI `.runtime/local-ci/20261107-024328-28338/` 已通过：仓库安全、图片迁移/隔离数据库、后端学习测试与构建、前端 777 通过/587 环境跳过/0 失败及构建、浏览器 576/576、真实 HTTP/隔离 PostgreSQL 联合检查均通过。执行中工作区存在未提交改动，故未签发提交证明；合入与发布前还须为实际提交重新验证并登记。正式站真实模型与用户手测结果独立记录到 Issue。

独立审核后安全修正：上传返回实际 `uploadedPageId`，避免同尺寸并发/去重串页；组合采集先验证适用性；取消后以权威状态记录结局；本地上传阶段与服务端请求共用逐图片 traceId。有效题面须整题闭合且 `complete=true`、`missing=[]`，因此此前固定2秒首题回放不代表修正后真实模型首段时延；需重新实测。验收条目见 [#1154 规格](../../specs/2026-11-07-photo-latency-1154.md)。

审核修正后的单组件诊断：`.runtime/local-ci/20261107-034452-21127/` 后端学习和隔离 PostgreSQL 通过；`.runtime/local-ci/20261107-040421-94009/` 真实 HTTP 与隔离 PostgreSQL 浏览器检查通过，覆盖同尺寸并发图片与逐次追踪号。前端诊断 `.runtime/local-ci/20261107-035543-72585/` 为 447/448：教师单题上传夹具未返回新字段；更新夹具模拟真实回执后，该失败场景单独重跑 1/1 通过，完整受影响 CI 须对最终提交重新执行。流式正常、断线恢复、身份切换在五种宽度测试；截图为合成内容，不作为真实模型或生产速度验收。
