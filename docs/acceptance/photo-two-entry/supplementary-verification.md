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
