# 前端发布归档补齐共享选项依赖

关联 #1152。发布 #1151 时，服务器构建报 TS2307；合并前主干已引用 `photo-choice-options.ts`，但前端发布归档遗漏该文件。

## 本次范围与验收

- AC-01：既有前端源码发布归档包含同一发布提交的 `photo-choice-options.ts`，归档内实际前端消费者可以加载；保持其他共享契约、部署路径、备份及回滚逻辑不变，不引入其他后端服务、私有配置或数据库。
- AC-02：合并后使用既有国内前端部署入口发布；构建与公开静态资源检查成功。此项在部署后验收，发布失败保留旧资源，记录日志，不声称交互完整验收。

## 验证合同

合并前通过官方本地 CI 的配置归档检查，实际归档当前 HEAD、扫描前端外部导入、加载实际消费者、检查文件白名单及来源提交。旧版失败证据为运行 42229134655 的 TS2307 构建日志；不再重跑交互测试。

合并后记录准确版本及正式发布运行结果。真实收录与辅导路径由阿磊上线试用，沿用 #1149 已接受限制。不升级服务器固定发布入口，不修复独立 #1150，不改业务源码。

## 既有原始验证证据

受测提交 `99f9914b076eb16e2b16dba3ed55abe5adaf6de3`；报告 `.runtime/local-ci/20261106-221718-96789`。以下为 configuration-archive.log 原文，未重新运行测试：

```text
TAP version 13
# Subtest: a frontend-only release archive reproduces the missing public type dependency
ok 1 - a frontend-only release archive reproduces the missing public type dependency
  ---
  duration_ms: 481.802875
  type: 'test'
  ...
# Subtest: the actual frontend release archive resolves shared imports without backend services or private inputs
ok 2 - the actual frontend release archive resolves shared imports without backend services or private inputs
  ---
  duration_ms: 553.406042
  type: 'test'
  ...
1..2
# tests 2
# suites 0
# pass 2
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 1073.321125
```

同一测试的旧版红绿对照：未执行。阿磊明确要求不再重复跑测试，本次采用真实生产旧版运行 42229134655 的 TS2307 失败日志作为替代事故证据，以及以上修复后真实归档、消费者加载与白名单检查作为修复证据。它们不是同一测试的红绿对照，不能声称已完成该对照；原源码发布遗漏已由旧主干文件核对确认。线上正式部署与完整业务仍待验。
