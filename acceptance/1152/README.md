# #1152 前端源码发布归档验收

旧版 `07821e337007b24d41c7b3eec0ad1424cd725181` 的服务器构建报 TS2307，缺少 `photo-choice-options.ts`。修复由 #1153 合入，`e28626e25a75cbee5e5bc9271c8c2bcb36d123bb` 的正式发布实际执行 `vue-tsc -b && vite build`，替换前端静态资源。该次发布未提供签名产物 digest，走服务器源码编译。[旧版失败日志](https://github.com/qshanx/xiangyang/actions/runs/42229134655/job/127930382151) · [修复后正式构建日志](https://github.com/qshanx/xiangyang/actions/runs/42236638980/job/127956093914)

当前已部署 `56f32c90bdf64bdbe13860f156ee0a85a9d0ebbc` 与核验时主线 `9897043c68b6cb4ee043cfdc86987d46cae06245` 的归档脚本和防漏检查一致。两版分别执行 `node --test deploy/scripts/frontend-build-context.spec.mjs`：

1. 只归档前端时，测试能复现共享依赖遗漏。
2. 真实发布归档中，共享文件来自同一提交，拍题前端消费者加载成功。

两版均 2/2。独立子 Agent 固定现行已发布提交复跑 2/2，并实查上面两次正式服务器日志。当前部署未再触发发布或正式 CI。[当前发布](https://github.com/qshanx/xiangyang/actions/runs/45679862586)

[验收回执图](verification.png) · [已部署提交测试输出](56f32c90-archive.tap) · [主线提交测试输出](9897043c-archive.tap)
