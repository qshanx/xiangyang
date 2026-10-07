# 拍题 source-first 正式源码：真实模型与 Vue 集成验收

日期：2026-10-07。关联 #1038；对应 [正式接入 Spec](../../specs/2026-10-07-photo-source-first-production.md) 的正常路径 V21/V24/V26，本文件不代替其余并发、恢复、语音和兼容门禁。

## 仓库证据与验收状态

本文件整理自本地 v12 原始验收摘要，保留逐样本结果、全部失败、精确版本及证据哈希。文中的 `/Users/...`、`/private/tmp/...` 是执行时本地路径；[仓库内原始证据索引](source-first-production-20261007-evidence.md) 现已纳入四轮全部模型文字输入/输出、逐条独立 Agent 数学复核、PG/保存全文、全部失败分母、两版完整源码 freeze 清单，以及十张实际合成输入原图。原始浏览器大文件以明确标注派生哈希的去重投影提供；转换后请求图片 artifact 和整份源码 tar 仍在对应本地 run，未冒称全部附件都已打包。仓库内的 Spec、证据和截图均使用相对链接。

数学质量结论来自独立 Agent 逐条读取源题、参考推导和教学全文后的复核，**未获得人类最终验收**。最新真实模型增量为 `4938b547` 的 [E/F 完整证据](source-first-production-20261007-pending-evidence.md)；D 的 `6696eeef` 是此前阶段。随后 `ff44ef09553d6918d63af7c4a4eb968cccaa456a` 的生产运行源码与 `4938b547` 相同，默认模块 CI 已退出 0，Chrome 264/264、零跳过；CI 与模型验收分别留证，见 [ff44 默认模块 CI 证据](source-first-production-ci-ff44ef09-evidence.md)。不能把实跑 `4938b547` 写成全矩阵实跑 `ff44ef09`。

两张代表截图均原样复制自 D（`6696eeef`），不是重新渲染：

- [1440 宽实际学习页面](source-first-production-20261007-study-1440.png)，SHA-256 `77cb17474b0702ebfce02d9715c7a219ba3d78c8f5b59041ec651a5609e4a33e`。
- [390 宽实际收录结果](source-first-production-20261007-collection-390.png)，SHA-256 `ed97b05612071f676548838016dbc3e28ca2ec559e4f08572578e0c151370c80`。

## 2026-10-08 非 Flash 兼容修复范围

第二轮独立审查的 Standards 通过，Spec 发现非 Flash 原提示词规定 analysis 为空、却没有安排参考补全的 P1。后续修复保留每模型原识题提示词及选择器，缺答案或解析时进入同一持久任务；V2 编辑后同步重识别亦补齐空解析。现有 A～F 的精确历史版本与全文仍保留，不能写成新补丁已实跑非 Flash 模型。DeepSeek 首次源题路径原本 requiresReference=true，该新增判定短路；prompt、模型、参数和求解输入保持原值。新修复单独记录[空解析协议及真实 PostgreSQL 闭环证据和默认模块 CI](source-first-fallback-20261008-evidence.md)；既有前端源码与截图继续按 ff44 版本引用。最终生产修复为 `38150ddab56649e4b10fe6b5e97088ed3ab541d4`；后续只修历史测试夹具的 `2bd19a9e315f6382689bea008cf23110e91bd0bb` 默认后端模块 CI 已全部通过（实际PG36/36，后端696通过/16环境跳过，构建通过）。原38150历史夹具失败与定向引擎环境失败均保留，之后只追加证据文档。

## 结论

- 正式持久参考服务的正常上传→源题核对→学习链路已实测。十张固定图、十二道题覆盖 390/1440 两宽；主矩阵 22 条学习路径全部通过，包括两条三题同页和两条停留两秒再学习。
- 原 23 条主矩阵保留 **22/23**：收录真实成功，测试把解析读错到公共 `Question.analysis` 导致误报；正确权威位置 `WrongQuestion.uploadCoachCard.analysis` 内解析完整。修正后一次补测发现浏览器刷新确认框无人处理，保留第二次失败；显式确认刷新后单条收录补测通过。
- 此前前端修复提交 `6696eeef` 另跑手机/电脑立即学习和手机收录 **3/3** 通过，仅覆盖该阶段三条增量。最新 `4938b547` 又实测两宽 pending 立即收录和立即学习：E/F 各 **4/4 页面**；E 命令清理退出 **143**，F 自然退出 **0**。两轮都是真实模型，四个 action HTTP 入口均为 `running`，保存和刷新完整；原悬留仍未定因，没有覆盖失败。
- 主矩阵独立 Agent 逐条数学复核：**27/27** 源题与独立参考推导正确，**22/22** 实际教学全文正确且与保存正文完全一致。额外五份参考与两份教学全文也逐条通过。未仅比较标准答案。
- 主矩阵 18 条“单题立即学习”的完整题面首现 P75 **2443.75 ms**、P95 **3215 ms**；22 条学习的点击→完整首句 P75 **2117.75 ms**。这不是新 A/B 对比，也不承诺线上每次快 30%。

## 版本、分母和运行环境

| 运行 | 精确源码 commit | 尝试/通过/失败 | 模型调用 |
|---|---|---:|---:|
| A 主矩阵 `2026-10-07T13-46-37Z-browser` | `70d3f5bd27497461664aa78d753f7e9ce41e4c10` | 23/22/1 | 78 |
| B 收录刷新异常 `2026-10-07T13-57-21Z-browser` | `70d3f5bd27497461664aa78d753f7e9ce41e4c10` | 1/0/1 | 2 |
| C 70d 收录补测 `2026-10-07T14-05-13Z-browser` | `70d3f5bd27497461664aa78d753f7e9ce41e4c10` | 1/1/0 | 2 |
| D 6696 阶段增量 `2026-10-07T14-06-36Z-browser` | `6696eeef063623359fe18001b57ff8755d1be95c` | 3/3/0 | 8 |
| E pending 增量（命令 exit143）`2026-10-07T15-22-27Z-browser` | `4938b5472148fbff19df2186b9b8cab8b910fc74` | 4/4/0 | 10 |
| F 正常退出补测（exit0）`2026-10-07T15-40-51Z-browser` | `4938b5472148fbff19df2186b9b8cab8b910fc74` | 4/4/0 | 10 |

- `70d3f5bd27497461664aa78d753f7e9ce41e4c10` 的 Git tree：`c781776ad1c8fa9ec96e792d4e460e67f0ca4ee3`。
- `6696eeef063623359fe18001b57ff8755d1be95c` 的 Git tree：`7a712880c9e69992ae4beee8a62dc25bea01c90b`。
- `4938b5472148fbff19df2186b9b8cab8b910fc74` 的 Git tree：`6ec2fc7531e3918c75a21ca68747d4b79a8d3e62`；E/F 的 2280 源码文件逐项一致且与 Git blob SHA 相符。与 D 相比仅上述两个前端运行文件发生变化，后端运行源码相同。
- 每次实际源码 snapshot **2280 文件**，执行前与指定 checkout 逐字节一致，包含新服务文件；运行前后 freeze 均通过。A/B/C 的 backend 与 D 完全一致；两版运行源码变化仅：`frontend/src/components/photo-study/PhotoBatchReview.vue`, `frontend/src/views/student/PhotoStudy.vue`。
- D 覆盖两项前端修复后的成功路径；“失败参考后编辑恢复”与“继续拍照不被轮询退出”的反例/修复回归由正式浏览器模块门禁另供证据，本矩阵没有冒称实际模型重测这两个异常分支。
- 浏览器：`Chrome/154.0.8037.98`，headless Chrome + `pipe:true`，单前台标签，原生时钟/原生 RAF，无 fake clock。实际 Vue 页面未替换。
- 每次独立 loopback PostgreSQL、合成用户/合成题，实际 Nest Controller、PhotoReferenceService/Recognition/Study/Collection、Coaching、Notebook 与真实 PG。旧 v11 的 SourceFirstAdapter/业务 monkeypatch 已完全移除。
- 认证是夹具生成的 synthetic bearer token，并由 middleware 填入唯一合成学生；正式业务 owner/CAS 仍执行。**未验收生产 JWT、真实学生账号、生产网络或线上部署。**
- 启动时只读镜像既有模型配置 17/19，模型选择器、prompt、调用参数、解析与保存由正式服务执行；全部实际调用均选中 `17/deepseek/deepseek-flash`，不是固定文本模型桩。密钥只由运行时加载，未输出或存入证据。

### 原样调用参数

| 阶段 | 模型 | temperature | max_tokens | top_p / thinking |
|---|---|---:|---:|---|
| 看图定位/识题 | deepseek-flash | 0.2 | 4096 | 1 / disabled |
| 独立文本参考 | deepseek-flash | 0.2 | 6000 | 1 / disabled |
| 实际教练回复 | deepseek-flash | 0.3 | 3000 | 1 / disabled |

主矩阵 78 次＝29 次源图请求（含多题定位和裁剪识别）＋27 次独立参考＋22 次教学，模型失败 **0/78**。A～D 四轮共 90 次＝34 源图＋32 参考＋24 教学，失败 **0/90**；两个 runner 失败仍计入各自页面分母。没有 validation reuse 或隐形补请求。主矩阵 27 个参考 receipt 的 `attempt` 均为 1。E/F 另有 20 次真实调用＝8 源图＋8 参考＋4 教学，全部成功，8 个参考 attempt=1；六轮共 36 次页面尝试、34 通过、2 页面失败，另保留 E 的一次命令清理失败。零模型诊断回放不计入这些分母，也不参与性能。

## 命令

夹具根目录：`/Users/daoer/Documents/个人只是/拍题benchmark-v12-production-source-first`。执行前复制未修改正式源码并冻结；A 完成后，补测使用同 commit 的独立 detached 工作树，D 使用 `6696eeef` 工作树。依赖只读链接稳定的旧依赖目录，未与主工作树 npm ci 互相覆盖。

```sh
# A：70d 完整 23 条
PHOTO_BENCH_EXECUTE=1 PHOTO_BENCH_BASE_REPO=/private/tmp/xiangyang-source-first-pr bash isolated.sh
# B/C：70d 单独收录；B 暴露 reload dialog 缺口，C 修复测试驱动后通过
PHOTO_BENCH_EXECUTE=1 PHOTO_BENCH_BASE_REPO=/private/tmp/xiangyang-v12-retest-70d3f5bd PHOTO_BENCH_TARGETS=factorization:390:productionSourceFirst:collect bash isolated.sh
# D：6696 阶段三条增量
PHOTO_BENCH_EXECUTE=1 PHOTO_BENCH_BASE_REPO=/private/tmp/xiangyang-v12-final-6696eeef PHOTO_BENCH_TARGETS=factorization:390:productionSourceFirst:immediate,factorization:1440:productionSourceFirst:immediate,factorization:390:productionSourceFirst:collect bash isolated.sh
```

## 逐题事实和完整数学核查

每份原图的数量、数值、符号、选项顺序、图形必要条件及“没有原作答”均核对。新图直接目视；已审图复用相同字节的图像事实。所有新模型输出由独立 Agent 全文重新读审。

| 题 | 图中必要事实 | 正确答案与核查推导 | 主矩阵份数 |
|---|---|---|---:|
| q1 | x²−6x+9；A(x−3)²/B(x+3)²/Cx(x−6)/D(x−9)² | a=x,b=3 的完全平方公式，选 A；教练提到的错误选项展开亦正确 | 3 |
| q2 | ∠C=90°、AC=6、BC=8，求斜边 AB | AB²=36+64=100，长度取正根 AB=10 | 2 |
| q3 | 2x+5=17 | 2x=12，x=6 | 2 |
| q4 | 60千米/小时、2.5小时，求路程 | 60×2.5=150千米 | 2 |
| q5 | (x²−9)/(x−3)，x≠3 | 因式分解为(x−3)(x+3)，在x≠3下约分得x+3；条件仍在题干/推导 | 2 |
| q6 | (x−1)/3+(x+2)/2=4 | 乘6：2x−2+3x+6=24，5x=20，x=4；代回1+3=4 | 4 |
| q7 | 标价80元，按75%出售，成本48元 | 售价60、利润12，以成本为分母：12/48=25% | 2 |
| q8 | 不透明袋、红3白2蓝1、除颜色相同、随机取1，求非白 | 非白4/总6=2/3；没有漏等可能前提 | 2 |
| q9 | 2x+y=7、x−y=2 | 相加3x=9，x=3，再求y=1 | 2 |
| q10 | y=kx+b经过(1,2)、(3,6)，求k,b及x=−2时y | k+b=2、3k+b=6，k=2,b=0,y=−4 | 2 |
| q11 | 扇形半径6厘米、圆心角60°，求面积和周长保留π | 面积6π平方厘米，弧长2π厘米，周长12+2π厘米 | 2 |
| q12 | 多选：√9=3；(−2)²=−4；2⁻¹=1/2；绝对值(−5)=5 | A/C/D真，B应为4；选A,C,D | 2 |

- q3/q4 两宽共四个候选仅验证完整识题、参考与实际 DOM，未进入教学，不宣称有教练回复或已持久业务核对；同页最后一题 q5 进入真实教学并完成正式核对。
- q11 部分源模型 `diagramDescription` 为空，但题干完整保留半径、圆心角和任务，原图保持，独立 solver 原样收到这些事实；未冒称补齐了图形描述字段。
- A～D 的 32 份参考（含失败补测）和 24 份真实教练全文均由独立 Agent 逐条数学复核，没有数学实质错误；文字冗余不计为数学错误。完整原文、理由及逐条哈希见各运行 `independent-audit/full-math-review.json`。

## 主矩阵实际计时

从真实文件上传开始，源题指标要求当前源题 DOM 已完整绑定，题干进入视口、所有选项排版且原图解码；不以标题字符串闭合、接口返回或未上屏内容计时。完整源题可能需要手机滚动查看，未声称所有选项和原图同时塞入一屏。

首字与完整首句从真实教练 DOM 分别记录，等待字体加载与两个不同原生 RAF；首句包括完整数学公式原子，并与最终保存正文重新渲染的第一句相符。上传→题面与点击→AI 首字/首句分开。所有采集开销计入，不从端到端扣除。

| 指标 | n | P50 ms | P75 ms | P95 ms | 最大 ms | ≤3s | ≤6s |
|---|---:|---:|---:|---:|---:|---:|---:|
| 单题立即学习：上传→完整源题 | 18 | 2315 | 2443.75 | 3215 | 3827 | 16 | 18 |
| 全部学习：点击→AI首字 | 22 | 1533.5 | 1785 | 2797.9 | 3132 | 21 | 22 |
| 全部学习：点击→完整首句 | 22 | 1891 | 2117.75 | 2881.05 | 3384 | 21 | 22 |
| 全部学习：点击→完整回复 | 22 | 2294 | 2487 | 3631.7 | 3785 | 20 | 22 |
| 全部学习：教练请求开始→完整首句 | 22 | 1067.5 | 1174.75 | 1323.7 | 2140 | 22 | 22 |

20 条立即学习（含两条多题的最后一题）在真实 teacher HTTP 入口仍见 pending/running receipt，随后等待当前参考完成再创建学习。两条 q6 停留约 2 秒后入口已 ready，teacher HTTP 为 **17/16 ms**。这是等待路径正确性的实证，不把两种自然生成结果当公平 A/B 速度因果对比。

三题同页手机完整首题 **4191 ms**、全部源题 **9044 ms**；桌面 **3390/6941 ms**。保留原顺序逐题识别，未宣称多题总等待消失。

### 每个主矩阵路径

| 样本/宽度/场景 | 题数 | 源题首现 ms | 全源题 ms | 点击→首字 ms | 点击→完整首句 ms | runner |
|---|---:|---:|---:|---:|---:|---|
| factorization/390/immediate | 1 | 2540 | 2540 | 1797 | 2247 | passed |
| geometry/390/immediate | 1 | 2404 | 2404 | 1483 | 1683 | passed |
| three-questions/390/immediate | 3 | 4191 | 9044 | 1749 | 1900 | passed |
| fraction-equation/390/immediate | 1 | 2261 | 2261 | 1831 | 2032 | passed |
| percent-profit/390/immediate | 1 | 2343 | 2343 | 1448 | 1816 | passed |
| probability/390/immediate | 1 | 2216 | 2215 | 1333 | 1585 | passed |
| simultaneous-equations/390/immediate | 1 | 2383 | 2383 | 1285 | 1485 | passed |
| linear-function/390/immediate | 1 | 2128 | 2128 | 1447 | 1666 | passed |
| sector-geometry/390/immediate | 1 | 2229 | 2229 | 2812 | 2896 | passed |
| multiple-choice/390/immediate | 1 | 3827 | 3827 | 2177 | 2379 | passed |
| factorization/1440/immediate | 1 | 3107 | 3107 | 3132 | 3384 | passed |
| geometry/1440/immediate | 1 | 2180 | 2180 | 2530 | 2597 | passed |
| three-questions/1440/immediate | 3 | 3390 | 6941 | 1632 | 1816 | passed |
| fraction-equation/1440/immediate | 1 | 2514 | 2514 | 1522 | 2073 | passed |
| percent-profit/1440/immediate | 1 | 2253 | 2253 | 1480 | 2081 | passed |
| probability/1440/immediate | 1 | 2142 | 2142 | 1498 | 1732 | passed |
| simultaneous-equations/1440/immediate | 1 | 2457 | 2457 | 1681 | 1882 | passed |
| linear-function/1440/immediate | 1 | 2180 | 2180 | 1681 | 2033 | passed |
| sector-geometry/1440/immediate | 1 | 2287 | 2287 | 1545 | 2130 | passed |
| multiple-choice/1440/immediate | 1 | 2376 | 2376 | 1464 | 1700 | passed |
| fraction-equation/390/review2s | 1 | 2354 | 2354 | 813 | 1216 | passed |
| fraction-equation/1440/review2s | 1 | 2403 | 2403 | 998 | 1433 | passed |
| factorization/390/collect | 1 | 2361 | 2361 | — | — | failed |

最大单题源题首现 **3827 ms**，并非所有样本都在3秒内；18条中16条≤3秒。完整首句最大 **3384 ms**。样本量较小，P95为线性插值分位数，仅描述本机这次观测。

### 修复后收录和 6696 阶段增量

| 版本/场景 | 源题首现 ms | 点击→首字 ms | 点击→完整首句 ms | 点击→收录结果 ms | 保存刷新 |
|---|---:|---:|---:|---:|---|
| 70d3f5bd/390/collect | 2194 | — | — | 51 | True |
| 6696eeef/390/immediate | 2961 | 1974 | 2328 | — | True |
| 6696eeef/1440/immediate | 2679 | 1298 | 1584 | — | True |
| 6696eeef/390/collect | 2457 | — | — | 65 | True |

D 三条是 `6696eeef` 阶段功能增量，未并入 A 主矩阵分位数；可能与模块 CI 并行，不用于性能比较。该旧版本收录按钮等参考 ready 后启用，因此 D 没有覆盖 pending 收录；此缺口由下面 `4938b547` 的 E/F 单独补齐。

### 最新 4938 pending 收录与学习增量 E/F

完整原文、数学复核、PG 回读和冻结清单见 [E/F 证据索引](source-first-production-20261007-pending-evidence.md)、[E 原始轮](source-first-production-20261007-evidence-e.md)、[F 正常退出补测](source-first-production-20261007-evidence-f.md)。两轮各 4 个 q1 路径：390/1440 立即学习与预选合成目标本后的立即收录。两轮的两宽 collect/teacher 入口均为真实 `running`，参考模型实际完成晚于入口，未伪造状态、延迟 provider 或等 ready 后才点。8 份参考、4 份教学全文和4份收录权威卡均经独立 Agent 逐条数学复核通过，保存和刷新无重复请求。

E 页面4/4后专用 browser Node悬留，终止后完成 freeze/PG 清理，命令exit143；F仅增加可选退出资源诊断，页面4/4且自然exit0，退出时无ref timer。结论为“重测通过，原悬留未定因”，不宣称未知原因已修复。中间无模型回放只用于诊断，不是模型验收。

F 两宽学习源题首现 2230/2146 ms，点击到首字 1524/1331 ms、完整首句 1710/1616 ms；两宽收录源题首现 2027/1988 ms，点击到收录结果 863/1030 ms。均为功能增量的逐次绝对时延，不并入 A 或历史 v10 对照；**30% 架构收益仍仅指原 v10 的同模型配对实验**，不能混算不同版本/阶段。后端测试和构建可能并行，也不把本次当无竞争性能测试。

E/F 使用独立夹具目录 `/Users/daoer/Documents/个人只是/拍题benchmark-v12-production-source-first-4938b547` 与固定 detached checkout `/private/tmp/xiangyang-v12-final-4938b547`。F 命令如下（E省略诊断环境项）：

```sh
PHOTO_BENCH_EXECUTE=1 PHOTO_BENCH_DIAGNOSE_EXIT=1 PHOTO_BENCH_BASE_REPO=/private/tmp/xiangyang-v12-final-4938b547 PHOTO_BENCH_TARGETS=factorization:390:productionSourceFirst:collectPending,factorization:1440:productionSourceFirst:collectPending,factorization:390:productionSourceFirst:immediate,factorization:1440:productionSourceFirst:immediate bash isolated.sh
```

## A/B 两条页面失败与修复边界（E 命令退出异常另见上节）

1. A 收录：真实 `WrongQuestion.correctAnswer=A`、`uploadCoachCard.analysis` 完整、candidate=collected、verification完整、batch=completed。公共待审核 Question 的 `analysis=null`/`correctAnswer=""` 是正式存储设计。测试最初误比较公共解析列，在刷新之前失败。只修夹具断言，不改业务或原报告。
2. B 收录补测：正确权威字段已通过，结果截图“已加入1题”，PG无等待锁。随后刷新触发 `beforeunload`，Puppeteer未注册dialog处理，导航超时且清理等待挂住。终止该专用Chrome后保留失败。夹具只在主动reload期间接受beforeunload并记录，其他dialog仍dismiss，不关闭产品保护。C和D均实际记录 `accept-explicit-reload` 后通过刷新，未重复模型或收录。

## 哈希、持久化和不变性

- A 的78个 application request、78个provider body和78个output全部重算 SHA-256/字节数；所有图片artifact恢复为原base64后再算请求hash。A～D 四轮合计90+90+90项均一致；E/F 另20+20+20项均一致。A引用15个去重图像artifact。
- A 的27个参考Receipt均真实PG ready、sourceEpoch与该模型观察绑定一致、attempt=1；solver输入逐字等于原始rawCard的题干/题型/选项/图形说明，没有把显示公式修饰偷偷传入solver。
- 参考只补答案/解析；最终源题的title/type/subject/options/userAnswer与当时已显示源题一致。22份教学完整输出与实际coaching API保存learningMap正文逐字一致（包括首尾空白），刷新未再请求教学生成。
- 受教/收录候选的业务verification为真；未进入教学的多题候选保留实际false。派生effectiveCard和持久化card分别保存，不把后台参考投影冒充candidate已写列。
- A～D 四轮source snapshot前后未漂移；E/F 亦单独通过。冻结文件列表、HTTP时序、实际source/reference/coaching输入/输出、DB回读、原始状态与失败原样保留。

### 原始证据清单（SHA-256）

根目录：`/Users/daoer/Documents/个人只是/拍题benchmark-v12-production-source-first/runs`。A/B/C/D 对应前述完整 run ID；文件路径均在对应目录，哈希为完整64位。

| Run | 文件 | SHA-256 |
|---|---|---|
| A | `browser-report.json` | `19a1bdc158e6ad9e0d2a334e5c119304205be282771c07b32f66f9d041f52bf9` |
| A | `observations.json` | `5d8b58d0ff17ebb67fc39b84481d09a2b267f65b315e8fd5f9c16b527012acf0` |
| A | `snapshot-manifest.json` | `047b6a6bfe42a4e309874a05d316fa53cea301db8232354ad62558ced9daeccb` |
| A | `snapshot-source.tar.gz` | `a469a320e5723b9a6b1c9e278e5e98d10feb0847ed4952f5a8f0d57e3a4f1ca5` |
| A | `snapshot-integrity-after.json` | `53c79f7c764a12845222f2969fd09201b9b5444b075baf5802cedf3c684bd775` |
| A | `independent-audit/full-math-review.json` | `3734e82555b8f5adf2157789c16bab24571fdf1fe3e7c09b6b46787da6ba43bb` |
| A | `independent-audit/trace-audit.json` | `dcbc69970065fc68471123bd4c9ddd61994cc7ffe2386e737bed485049d0c2b4` |
| B | `browser-report.json` | `d3d80cdf650ac6762adf35171313ad40ba9485d9251b1d98d94d07d5c43b535e` |
| B | `observations.json` | `feab677cfefba64e97ede5f6f11ea4d1b0ecd3a4999cf032fe6a9ab0e5031dd7` |
| B | `snapshot-manifest.json` | `333264e79e6dc5b6d3b2da1d17b0e1a2ee404d493e5e0129d63f9a343709254e` |
| B | `snapshot-source.tar.gz` | `db25b7cce9cbf1ff2e329f4f63391a1ab6877b9facd6fe711735abbe767a2ce0` |
| B | `snapshot-integrity-after.json` | `53c79f7c764a12845222f2969fd09201b9b5444b075baf5802cedf3c684bd775` |
| B | `independent-audit/full-math-review.json` | `67f797781a4d8c0eb6577b9ad49bd8e2a8ae03e25fce25cb8c9ae9bfbd0b1bfe` |
| B | `independent-audit/trace-audit.json` | `52b7e884f188b20c2f2ffe07d638613fdd1aea0e8950c03c674a2b40f780eec9` |
| C | `browser-report.json` | `b2d6d862b53345ddbad9a4f1db8e114a8a0d2a1e03d0663f42a17a985df9918c` |
| C | `observations.json` | `7569669e8a222c5fb9db7856f6393a37cc4d3ca7bb1d559a8af3dccde16d5f49` |
| C | `snapshot-manifest.json` | `0454edc2a5d44c63d15439585ace3ee06fbc24e934758db7172784002484d093` |
| C | `snapshot-source.tar.gz` | `b14d8bedce6d3271834863ae14d3c0e538e0fc9a22416793e02cb1037139a72e` |
| C | `snapshot-integrity-after.json` | `53c79f7c764a12845222f2969fd09201b9b5444b075baf5802cedf3c684bd775` |
| C | `independent-audit/full-math-review.json` | `13dffdd1f9c533098406fcc29204387e768b4177f75e4b896fa6d97ed4d6f2a9` |
| C | `independent-audit/trace-audit.json` | `1129c3ea36d05597ee57bda3ff522e1506891279cf379d840f88d0f9add07734` |
| D | `browser-report.json` | `ccaa63162823395e29a90c4af5c91dcf0a805eddf6f950f1c352834c8f293fd7` |
| D | `observations.json` | `3c454ffbf9a7e0cd94e72026a395558c3915d613420c0fa479ab252ea185f7a3` |
| D | `snapshot-manifest.json` | `5cd792379c4da6dc90326a921a74c7c735d12d83ab5748c7ed06f6ddf8e6871e` |
| D | `snapshot-source.tar.gz` | `247c538e6e0c13679554a176c113d1289c9fa96de7b968d12b8f5c517ec62c27` |
| D | `snapshot-integrity-after.json` | `53c79f7c764a12845222f2969fd09201b9b5444b075baf5802cedf3c684bd775` |
| D | `independent-audit/full-math-review.json` | `28ca4b4f4ff0c554e10690ec1dab8cadff978fb436bf40eb1433a53aca6726ca` |
| D | `independent-audit/trace-audit.json` | `2b4f985892fb89c15d5ff199dc801df08ebb3b4ec0499e45753ae25520a32ec2` |

### 截图清单（SHA-256）

| Run | 截图 | SHA-256 |
|---|---|---|
| A | `failure-factorization-390-productionSourceFirst-collect.png` | `ed97b05612071f676548838016dbc3e28ca2ec559e4f08572578e0c151370c80` |
| A | `study-factorization-1440-productionSourceFirst-immediate.png` | `7365f706c58d819696ce20549c5cd93218490067e92d0100c3397c44baf183ee` |
| A | `study-factorization-390-productionSourceFirst-immediate.png` | `cb103e70cb1d8692d6335780168bd3d06165e20c6e349b57ab919d0a3f4ed5b5` |
| A | `study-fraction-equation-1440-productionSourceFirst-immediate.png` | `b0689cc95da1b6c2c314986149361e60fde98a94d6f6bf8d1ceb65e8821eebc7` |
| A | `study-fraction-equation-1440-productionSourceFirst-review2s.png` | `66de86ef68b246407decfc9ab5d008fa853e0b0bcb0922bbce340ae489132e2b` |
| A | `study-fraction-equation-390-productionSourceFirst-immediate.png` | `530916b53acee17774d9af93a77ed45ff2915cd167a05d6b3d27131de34264f3` |
| A | `study-fraction-equation-390-productionSourceFirst-review2s.png` | `019c2c0152613541a91c8569dd64a0c9f42343414732e67fd2cb0f189df9a344` |
| A | `study-geometry-1440-productionSourceFirst-immediate.png` | `a4cc384733d38b0484e8145f2f1c9986a637ae4fdfa8bd50bf8d1a0b171df5dc` |
| A | `study-geometry-390-productionSourceFirst-immediate.png` | `81300c5c8353c14522c6d8c34b93f138e20279ee0f959319f5357317174775fe` |
| A | `study-linear-function-1440-productionSourceFirst-immediate.png` | `6e399c8f6623fc7f239df8890a25a7e8321a3db13562195d139458aa5fd0b989` |
| A | `study-linear-function-390-productionSourceFirst-immediate.png` | `a3f6d8f843bb58d28fd316bffc5e1d7ba741bb3fe353722a4d8653ca7daa45d8` |
| A | `study-multiple-choice-1440-productionSourceFirst-immediate.png` | `027b32b093a03048146b2519c6c27db4422c6b33b48f01271bcfdc3a8ec55c61` |
| A | `study-multiple-choice-390-productionSourceFirst-immediate.png` | `25a7d145778ecadef2457805a3dce6ab60b5361b47fa7bf0325b05830771e394` |
| A | `study-percent-profit-1440-productionSourceFirst-immediate.png` | `f79592f9f47beaad0a3815eb1a2dc4cab235935a1f9e7dae8a1e7ea7091b9983` |
| A | `study-percent-profit-390-productionSourceFirst-immediate.png` | `8878e0c9c1bcd55d9e86ab64917966bc30ce932f4754109ce7a3b403bc94268c` |
| A | `study-probability-1440-productionSourceFirst-immediate.png` | `312276c55ac92050812a61e77c5d41dfc6c3631512d14efc4ebf31c68827ef95` |
| A | `study-probability-390-productionSourceFirst-immediate.png` | `229a750633a3cb37db680930675f2ca01b17f15c5e6111b38f5230e34bb419bd` |
| A | `study-sector-geometry-1440-productionSourceFirst-immediate.png` | `6922c54e7c544fb0adf0fcd433ec0755fb1cea39f7c588726b62ac38259edc62` |
| A | `study-sector-geometry-390-productionSourceFirst-immediate.png` | `102b549a86ccb9c0bc70c6c5018ddc7589482efeb088a846b582f80b60f9eb88` |
| A | `study-simultaneous-equations-1440-productionSourceFirst-immediate.png` | `d185557940e0b50620fc936206c7c2e9b4c32d8fcad25a98fadc25d83f8172d3` |
| A | `study-simultaneous-equations-390-productionSourceFirst-immediate.png` | `d83f7d7a5b28b2b00347ebc2fe5b9cf2045230a891267fdf1333ca8206ae71f6` |
| A | `study-three-questions-1440-productionSourceFirst-immediate.png` | `14d28aecdc08b92ce819476ed36ee1e5a5111b0e6476096cb61dce1ed8db5dd0` |
| A | `study-three-questions-390-productionSourceFirst-immediate.png` | `af6cb62e53e265387732a62b905897ccf0afde04641d180983001384f446b239` |
| B | `collection-factorization-390-productionSourceFirst-collect.png` | `ed97b05612071f676548838016dbc3e28ca2ec559e4f08572578e0c151370c80` |
| C | `collection-factorization-390-productionSourceFirst-collect.png` | `ed97b05612071f676548838016dbc3e28ca2ec559e4f08572578e0c151370c80` |
| D | `collection-factorization-390-productionSourceFirst-collect.png` | `ed97b05612071f676548838016dbc3e28ca2ec559e4f08572578e0c151370c80` |
| D | `study-factorization-1440-productionSourceFirst-immediate.png` | `77cb17474b0702ebfce02d9715c7a219ba3d78c8f5b59041ec651a5609e4a33e` |
| D | `study-factorization-390-productionSourceFirst-immediate.png` | `ab26c6927551685915603b2a2ce62da35551a09df61c7bcc3f9a0350734c6216` |

## 采集开销与范围限制

- A 模型日志（每调用）：P75 30.71 ms、P95 41.45 ms、最大 49.85 ms；均保留在实际总时长内。
- A HTTP关联查询（每请求）：P75 1.66 ms、P95 4.32 ms、最大 23.51 ms；均保留在实际总时长内。
- 本轮只用合成图片和本机HTTP/数据库；未纳入摄像头取景、移动运营商上传或生产排队波动。不能保证任意题目、任意时刻都几秒返回。
- 本轮没有重跑v10同模型A/B九十对，不把本轮绝对时延重新包装成三成架构收益；历史原型证据另行保留。
- 正式持久reference服务确实运行，但本浏览器矩阵只验证正常存取和等待；重启恢复、租约竞争、取消/截止、越权、V1兼容和异常编辑恢复由对应正式PG/模块测试分别提供，不能用此矩阵替代。
- 原型v11的进程内监督器未用于本轮。没有生产部署、生产账号、真实ASR验收；语音availability在该性能夹具中关闭，相关语音/草稿行为需正式模块门禁证据。
- 未删除失败、未修改原始report，不将某次补测覆盖原23条分母。本验收结论为本地正式源码正常路径通过加明确分支/版本边界。
