# 拍题图片请求副本：服务器十图对照（2026-10-09）

关联 #1038；[Spec](../../specs/2026-10-09-photo-image-transfer.md)。状态：正式候选代码模型试验、默认后端模块 CI 及补充前端/语音模块诊断均通过；尚未替换线上进程或进行真实学生端到端验收。

## 结果与边界

| 正式两轮指标 | 原 PNG | 后端同尺寸 JPEG 副本 | 改善 |
|---|---:|---:|---:|
| 完整识题 P50 | 3559.0 ms | 1642.5 ms | 53.85% |
| 完整识题 P95 | 4255.55 ms | 2196.85 ms | 48.38% |
| 最大值 | 5767 ms | 2422 ms | — |
| 请求发出至响应头中位数 | 2300.5 ms | 230.0 ms | — |
| 图片字节中位数 | 2002545.5 | 220280.5 | — |
| 成功/尝试 | 20/20 | 20/20 | 零删除 |

十张固定合成图，每张两轮，轮内交错 original/jpeg 顺序，第二轮反转。P95 使用 (n-1)*p 线性插值，仅描述 n=20 的这个样本。所有题的配对耗时均改善超过 30%。计时从正式服务调用前开始，包含图片元数据、JPEG 编码、模型请求与题面解析；不包含浏览器上传、数据库保存、用户核对、后台参考或完整题面 DOM 上屏。响应头等待包含传输及上游处理，不能等同于纯上传时间，也没有证明早先某个 11 秒请求的每一段耗时。

先行探索使用同一正式基线服务，外部转换副本：10+10 次，中位数 3912→1674.5ms。正式实验改为传入原 PNG，由候选正式服务自行生成副本；两类结果没有混算。随后单独执行正式 cropRegions→recognizePhotoStudyQuestionSource 核验四份三题定位（两轮两组）共 12 道裁剪题，全部保留 2x+5=17、60千米/小时与2.5小时及求路程、(x²−9)/(x−3)与x≠3。裁剪核验耗时不计入整页首次判读性能。

## 模型和代码身份

- 模型配置 17，provider=deepseek，modelCode=deepseek-flash，官方 https://api.deepseek.com/v1/chat/completions；40 次实际上游响应 model 均为 deepseek-flash。
- 基线使用服务器正在部署的编译模块，SHA256 `d9326add713be28f6df655dfdea7a12994990c21069f1301e99df667068b6c7e`；没有改写该模块。
- 候选取自基线 `112f0c3a220dc556a12007ca193c07ec74a4a850` 的任务差异，正式 TS SHA256 `56e0169c38388c0dcb17994bfb8172e5de96fb4c1762b20086185ad91a8980b3`。
- 使用仓库 TypeScript 对候选 TS 做 ES2021/CommonJS/decorators transpile，编译副本 SHA256 `68f27ab451409dc5f3bd876a6c86b10c3ce5e6bb4ff9aed04cb4025ccf996bdd`，在独立临时 Node 进程按原模块路径解析依赖。不是替换线上 dist，不是整套发布构建；正式构建另由模块 CI 验证。
- 本次只改变送往模型的图片编码；实际请求模型、messages 文本、temperature、max_tokens、thinking 均来自正式服务/适配器。候选不改存储、不改题框尺寸、不缩放、不换模型、不改变提示词。

## 质量核对

36 份单题完整题面逐条对照原十图既有人工核对事实与选项：公式符号、数字、单选/多选、条件和全部小问一致，无模型解题答案被填入源题；题号及空格存在正常差异。四份三题定位均为三个独立框；其框边界有模型波动，额外的 12 份真实裁剪识别均保留题设与关键条件。未据此保证任意新图均正确，也未重跑独立参考/教学的数学质量矩阵，因为本次未改这些输入契约与生成逻辑。十图原始文件及预期复用 [既有完整证据](source-first-production-20261007-evidence.md)。

- [逐次完整结果、统计和裁剪回读](image-transfer-20261009-results.md)
- [完整独立测试脚本](image-transfer-20261009-runners.md)
- 后端定向 `node --test -r ts-node/register test/photo-recognition.spec.ts`：19/19。新增大 PNG 测试在修复前失败于 `large PNG must not be transferred unchanged`，修复后通过；原图字节、千分坐标投影、小图/透明图/JPEG、取消和编码失败回退均覆盖。
- frontend 运行源码和交互未修改。AC-03 的模块/语音门禁状态以追加记录为准。

## 复现与原始文件

本地固定夹具为 `拍题benchmark-v13-image-transfer`，原图与 cases.json 复用 v12，图片 SHA256 在 cases.json。运行前将十图和上述脚本放入服务器 `/tmp/xiangyang-photo-transfer-bench-20261009`；以部署环境启动独立进程，复用已有运行时凭据、不输出凭据。正式两轮命令：`node --env-file=.env /tmp/xiangyang-photo-transfer-bench-20261009/formal-benchmark.cjs`，cwd 为后端部署目录。没有并发压测，只顺序调用。

候选由当前 TS 生成，脚本通过已有服务的 public 方法调用；Prisma 查询以 READ ONLY 事务读取模型，随后断开。业务数据库操作使用测试 stub，绝不创建真实学生、候选、学习或错题记录。测量 native fetch 响应头与 proxyFetch 完整返回，不改变发送 body；响应 clone 用于记录上游 model/usage，其解析开销计入总耗时。

- `server-run-1.jsonl` SHA256 `9a524ca545664f5edbd63ee2ca327d32442cb7f20d6f4e74730df4963c7115e6`。
- `server-formal-2-rounds.jsonl` SHA256 `bd87ed2a303de0d47f2a17edfcc02bfb7975bfa07b5fc2f578beb60179c9cf0c`。
- `server-crop-check.jsonl` SHA256 `89a865bce5a55b374902da50acbabf3e1c1f76df88e35fa169fcaa8ef9bb18e1`。
- `cases.json` SHA256 `c1b36f6b173f19333068c476d94b5e31f122d3a3524ce286a5d006c0ee917433`。

## 模块门禁完成

受测版本 `e19cfa3ac284ff330860886211fd33e5cbec7d32`，生产 TS 与上方真实模型候选源哈希相同。默认后端学习模块700 pass/0 fail/16条件skip，数据库专项36/36，后端构建通过。补充前端学习诊断276/276、浏览器274/274及构建通过，语音入口/录音上传/回填/发送/取消及切阶段草稿保护覆盖在浏览器门禁中；未冒称真实ASR质量已重测。两次命令退出0，完整日志见[模块执行证据](image-transfer-20261009-ci.md)。本期AC-01/02/03在所定义的验证范围内完成；本轮未进行生产学生端到端测试或关闭总Issue。
