# 本地验收环境归属与交接

关联 #1012。完整服务仍只通过 `bash scripts/local-staging.sh <sync|start|status|stop>` 操作。租约登记在当前用户的 `~/.codex/local-staging-leases`；同一用户的不同 worktree 共用登记，按 launchd label 和实际监听端口检查冲突。一个命令取得占用后才能触及 PostgreSQL、服务停止、构建或快照恢复。

## 任务身份与并行工作

优先使用明确且稳定的任务身份，协作同一 Issue 的聊天可以复用该身份。未指定时依次取 `LOCAL_STAGING_OWNER`、`CODEX_THREAD_ID`、worktree 绝对路径。

```bash
bash scripts/local-staging.sh status --owner issue:1012
bash scripts/local-staging.sh start --owner issue:1012
```

同一身份可以串行操作同一实例；正在执行的命令阻止重叠操作。其他身份不能启动、刷新或停止该环境。占用没有自动到期或超时抢占：即使命令退出或验收耗时较长，也保留任务归属。持有任务可在失败后重试；更换任务或 worktree 不能把过期进程当作接管授权。

不同 worktree 的并行验收必须在各自私有 `.local-staging/instance.env` 中设置不同的 `LOCAL_STAGING_INSTANCE` 和 PostgreSQL/backend/frontend/OCR 端口。不同端口仍共用受管 gateway 的固定 `33107` 时，该端口也受到独占检查。

独立实例可显式配置本地 staging 快照路径及 SHA256，经同一 `sync` 入口校验和恢复，使用方式见[隔离环境手册](../README-dev.md)。该输入不跳过租约，不继承源实例占用，也不停止源实例；只读快照的生成不得改变源数据库。目标恢复前校验失败保留原有效来源，进入恢复后失败继续标记“恢复未完成”。本地来源不能表述为本轮生产同步。

需要复用已存在的 loopback gateway，可以明确配置：

```dotenv
LOCAL_STAGING_INSTANCE=issue-1012
LOCAL_STAGING_PG_PORT=55441
LOCAL_STAGING_BACKEND_PORT=3021
LOCAL_STAGING_FRONTEND_PORT=5191
LOCAL_STAGING_OCR_PORT=3101
LOCAL_STAGING_SHARED_GATEWAY=1
```

此模式要求后端 `AI_GATEWAY_URL=http://127.0.0.1:33107`，启动只等待该地址健康；不创建、认领或停止 SSH/launchd 转发，租约不持有该 gateway label 或端口。`status` 明确显示它是共享外部依赖。共享 gateway 不可用会阻断启动，需要由该依赖的实际持有任务处理。默认 `LOCAL_STAGING_SHARED_GATEWAY=0` 继续管理自己的转发并对固定端口执行独占检查。

## 已在运行但未登记的旧环境

先运行 `status` 核对资源和来源。检测到活资源却没有租约时，`start`、`sync`、`stop` 都拒绝执行。确认该 checkout 对应现有环境后，显式登记：

```bash
bash scripts/local-staging.sh status --owner issue:1012 --claim-unowned
```

该动作只写归属元数据，状态为 `claimed-unverified`；不启动或停止服务，不恢复数据库，也不把旧环境改称为已验证版本。未记录的历史构建或恢复来源仍显示未知。命令探测失败、租约损坏或资源配置发生变化都阻断变更，保留现有环境供人工核对。

普通 `start` 也必须具有完整恢复身份；旧环境只有占用登记而没有来源时，需要持有任务主动 `sync`，不能仅凭 migrations 表存在认定数据库有效。`sync` 在终止连接、删除或重建数据库前，原子写入“恢复未完成”状态使旧来源失效；只有恢复和迁移记录检查都成功才原子登记新快照。失败状态会显示在 `status`，并阻断普通启动、释放和继承；原持有任务可重新 `sync` 完成恢复。下载或快照校验阶段失败尚未触及数据库时，保留原有效来源。

## 停止、释放与继承

普通 `stop` 停止应用和该实例受管 gateway，保留常驻 PostgreSQL；只要该数据库还运行，任务占用也保留。显式释放需要确认应用/gateway 均已停下，且仍运行的数据库具有完整恢复快照身份：

```bash
bash scripts/local-staging.sh stop --owner issue:1012 --release
```

释放不会停止或删除 PostgreSQL。记录保留原任务及恢复快照路径、SHA256、恢复时间。缺少来源或仍有应用运行时，释放失败并保留原任务，失败原因显示在 `status`，不留下假“执行中”状态。

新持有者在同一 staging checkout 可以明确继承，或主动重新同步真实快照：

```bash
bash scripts/local-staging.sh start --owner issue:1013 --inherit
# 或主动重置验收数据：
bash scripts/local-staging.sh sync --owner issue:1013
```

普通 `start` 不能默默继承。入口会显示继承快照的来源与恢复时间；这些信息证明恢复来源，不能证明恢复后数据从未改变。不同 worktree 不能接管仍运行且位于另一目录的 PostgreSQL；它应使用独立实例，或先明确停止旧实例全部资源后另行建立自己的环境。若 PostgreSQL 本来已停且没有任何活资源，成功 `stop` 会移除无运行资源的占用，避免永久锁住闲置端口。

如果需要改变 gateway 共享/受管模式，先以旧配置成功执行 `stop --release`，再修改私有配置并执行 `start --inherit` 或主动 `sync`。只允许同一 root/staging、相同四个业务端口的 gateway label/33107 资源变化；入口核对释放记录与当前完整快照身份一致，并分别探测旧、新资源，除保留的 PostgreSQL 外有任何活应用、gateway 或端口都拒绝接手。持有状态不能直接切换模式，其他 worktree 或业务端口变化也不能利用此交接绕过隔离规则。

## 版本与证据边界

canonical 钩子把 `LEARNING_SOURCE_FILE_ROOT` 与 `DOCUMENT_VERSION_SOURCE_ROOT` 显式配置为同一实例的 `private-assets/document-version-source`，使学生引用原文入口能打开登记的不可变教材原件。数据库快照不包含这些二进制文件；复用原件时须逐文件核对登记的 SHA256 与大小，缺文件不能靠目录或状态标记称验收通过。此配置不改变生产读取器的默认值或来源权限。

`status` 显示持有环境的 checkout、提交树、分支及脏状态，后端实际构建时记录的提交、时间和源文件指纹，以及成功恢复后记录的数据库快照身份。前端另外记录启动时源码与配置指纹；Vite/HMR 后文件漂移时会显示不匹配，旧记录缺字段不能推断版本。请求来自另一 checkout 时，明确提示下面展示的是持有环境来源。后端或前端来源不匹配、未记录或无法读取，都不能作为该版本的验收证据；来源匹配也不代表浏览器路径已验收。

这套登记约束正常脚本入口，不能阻止手工修改登记文件或直接操作系统进程。租约、健康页、构建来源也不构成业务路径验收、线上验收或生产发布批准。当前回归使用临时目录与命令 stub，没有接触正在运行的数据库和共享服务；真实 macOS launchd/端口联调由具体验收任务另行验证。
