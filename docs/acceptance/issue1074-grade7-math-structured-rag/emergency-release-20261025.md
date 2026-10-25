# 七上数学本次 CI 例外发布

关联 #1074；Spec AC-09 的一次性授权取代本次剩余 CI 前提，不替代独立审查或 AC-08 线上验收。阿磊针对完整 CI 例外问题回答“直接部署”，记录见 https://github.com/qshanx/xiangyang/issues/1074#issuecomment-6397289253 。

干净 da5a5bd5 的默认 backend/config/frontend 部分 CI：repository 16秒、migrations 51秒、backend 691秒、config 88秒、frontend 653秒及前后端生产构建均通过。35文件串行浏览器组在1083秒被18分钟外层 watchdog 截断；已输出具名 ok422，没有 not ok，但缺最终汇总，整组失败，不能算通过。原始报告 `.runtime/local-ci/20261025-181616-43648/`；脱敏摘要见 browser-watchdog-budget-20261025.md。

随后2bc72f59仅修正外层预算为30分钟并补13/13计时契约；其重跑仍排队时因本次授权取消，退出143，不能算通过。`git diff da5a5bd5..2bc72f59 -- backend frontend deploy scripts/local-ci-build.mjs` 为空，应用源码、依赖及构建输入没有变化，可复用实际后端/前端阶段结果，不签发当前提交的完整 CI 成功证明。

教材专项实际通过：检索/历史/意图65/65；两代复核页面15/15，五种宽度正常与失败恢复；既有九年级五宽1/1；来源消费27/27、正式Vue来源导航五宽1/1；最终8f646861的实际Nest HTTP/隔离PostgreSQL1/1；计时契约13/13。原始记录与源码指纹见 review-bare-filename-20261025.md、review-final-focus-filters-20261025.md、review-entry-source-browser-20261025.md。浏览器来源窗口为HTML夹具，不是生产PDF解码证据。

本次采用受限服务器固定发布入口，目标必须是最新 origin/main 精确40位SHA；不重导已ready教材、不创建通用SSH/SQL权限、不改任何人工审核与评分状态。生产备份、迁移、健康、文档522内容不变及实际入口/教练来源结果在发布后继续写入Issue。完整浏览器组、生产语义核准和人工验收保持未完成，不关闭Issue。

合并期间主干推进至7b9f27e0（PR1112语音修复/两个隔离浏览器进程）；保留双方业务代码和文档，预算仍30分钟，数据库浏览器串行。合并配置最小检查57/57、0跳过通过，日志`.runtime/v18-production-acceptance/emergency-merge-config.log`。首轮沙箱禁止loopback监听造成4失败，未算产品回归；同组在允许监听环境全通过。原有da5后端结果只覆盖教材部分，最终合并后端构建另记录。
