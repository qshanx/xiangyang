# PR #1418 合批后同版验收

当前 head **006d86c7fee5069aa93bdc889df65efbf0f3461b**，当前基线 **042178842f49bb6c68e8bde46ec81df3cf5b00fd**，代码树 `7518fcced4962557b66a38acac0ebc93e9999e6a`。原候选 `8ae15229c8411f997ef21dfab9fcb1bc165d0687`。同步仅含用户已批准的较前变更。

同步后的代码树与独立预合树逐字一致。重建该树的前端产物，在真实 Chrome 用受控 SSE 重跑三项重连用例，完整恢复并保留教材引用、不同正文拒绝、完成帧覆盖拒绝均通过。旧版图和录像用于对照。

[原候选的详细验收、环境和适用范围](https://github.com/qshanx/xiangyang/blob/8b57a4ca94e2953bc3ffac69ab5720152da5be9d/docs/acceptance/issue1417-reconnect-done/README.md) · [原候选录屏](https://github.com/qshanx/xiangyang/blob/8b57a4ca94e2953bc3ffac69ab5720152da5be9d/docs/acceptance/issue1417-reconnect-done/reconnect.mp4?raw=true)

本记录用于本次合并门禁，生产验收另行记录。
