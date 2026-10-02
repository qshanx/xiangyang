# 隔离 HTTP 补充回归证据

关联 #995、#1000。以下为开发时先复现失败、修复后通过的隔离 PostgreSQL 公开 HTTP 回归摘要，测试模型是受控替身，不构成真实模型识题质量或真实页面证明。真实浏览器与真实模型证据见 acceptance-matrix.md。正式本地 CI 以最终提交的唯一 local-ci 入口记录及 PR 公示为准。

## 收录补参考解析不重建地图

修复前，原日志：`/private/tmp/photo-h-map-red.log`。

```text
not ok 1 - public enrollment revision replaces two effective mistakes with one while retaining history and fencing old entries
# pass 0
# fail 1
# skipped 0
```

修复后，原日志：`/private/tmp/photo-h-map-green.log`。

```text
ok 1 - public enrollment revision replaces two effective mistakes with one while retaining history and fencing old entries
# pass 1
# fail 0
# skipped 0
```

## 部分收录保留其他题

修复前，原日志：`/private/tmp/photo-partial-completion-red.log`。

```text
not ok 1 - public enrollment revision replaces two effective mistakes with one while retaining history and fencing old entries
# pass 0
# fail 1
# skipped 0
```

修复后，原日志：`/private/tmp/photo-partial-completion-green.log`。

```text
ok 1 - public enrollment revision replaces two effective mistakes with one while retaining history and fencing old entries
# pass 1
# fail 0
# skipped 0
```

地图回归保留同会话、同地图、草稿与学习版本；答案变化、已有非空解析变化及原已失效地图仍要求刷新。后两种负例在一次性隔离库构造既有持久状态，仅验证公开接口保护。部分收录回归验证未选题可再核对/收录/首次学习、全部当前题收录后完成，superseded不计当前；错误completed恢复的历史前置也由隔离库构造，真实原批次恢复另有浏览器证据。

本地CI入口修复的便宜合同测试2/2通过，证明普通backend部分范围和backend-student-learning模块会执行独立拍照数据库门禁；专项失败阻止签发证明，同一轮不会重复调用。该合同的昂贵检查使用合成脚本，不代替实际SQL迁移与HTTP测试。

## 正式 CI 首轮与收尾修复

`b1d4223153ca667427928d2a382473b4cf365b7c` 的自动部分 CI 计划为 backend、config、frontend（本地可信基线 `7789e527`）。记录 `.runtime/local-ci/20261002-194257-96769`：迁移/独立 PostgreSQL 专项、配置、前后端构建及前端单测通过；backend 和 browser 失败，未签发通过证明。

- 本次引入的状态归属失败：保护修订直接写 canonical WrongQuestion，迁移到既有 PHOTO_COLLECTION_OWNER，并继续使用同一事务，边界测试不加例外。
- 10 项 Nest 装配失败来自忽略配置引用已删除的临时私有目录。修复为本 worktree 的隔离私有目录后，最小 `learning-core-nest-assembly.spec.ts` 10/10 通过，无跳过。
- 教材 bootstrap 测试类型错误在基线 `7789e527` 已存在；只增加 fixture 字段存在性收窄，保留业务断言，不改变生产教材代码。最小测试 5/5 通过，无跳过。
- 浏览器首轮 131/132 通过；唯一旧移动发布测试仍断言三模式及上传自动识别，与新双入口/显式结束采集规则冲突。更新该测试以保留相机拒绝、布局、原图和刷新恢复断言。

上述收尾不重新归属历史真实模型输出。最终正式门禁和精确提交以关联 PR / Issue #995 的记录为准；本节不提前声明最终通过。

状态归属修复的最小复验：边界/定位识别/解题 9/9，通过且无跳过；既有隔离 PostgreSQL 迁移和公开 HTTP 专项 24/24，通过且无跳过，包括两旧错题到一后继的有效投影、历史保留和旧入口版本保护。学习记录写入移到既有 owner，没有改变产品路径或模型请求合同。

旧移动浏览器测试更新后最小确定性复验 1/1 通过、无跳过：两张不同 PNG 的相册多选，采集时不调用模型或跳转，明确开始识别，双选项与原图核对，320/390/667 横屏和桌面布局，刷新不重复识别。此测试使用受控 API fixture；真实模型质量仍由分阶段原始回执独立评价。
