# #1154 错题本整页识别诊断复验

候选 `4c1adcbf6b40c81ae454a2ac81d92855ee90b439` 同步正式主线 `218924564e3e44cbf2128f76166ecd5c861859ef`，保留 #1287 的整页等待上限与同批读回。新近正式 SHA 的原行为与候选分别进行了检查。[正式发布](https://github.com/qshanx/xiangyang/actions/runs/45745435740) · [关联单](https://github.com/qshanx/xiangyang/issues/1154)

- 从桌面错题本进入整页识别。打开既有诊断后，首候选可查看时模型仍在运行。同一次识别的首候选、终态和浏览器记录按 trace 对上。注入模型失败后，另一个 trace 的重试成功，刷新保留原批次、唯一收录及手工修改的原作答。
- 关闭开关后，另一合成批次正常完成和收录。请求未带诊断标记，响应和浏览器均无诊断记录。
- Chrome、真实 Nest 和隔离 PostgreSQL 专项 5/5。固定 PHOTO-01～05 全部走完首答、同题完成和重进，原图与回执留在专用验收目录。Controller 基线诊断为 0 帧，候选 6/6；独立 SSE 定向验证 4/4。
- 异步模型输出使用受控替身。首完整题卡能否稳定在 4 秒内可见，仍待原卷和真实模型实测。

[首题出现时识别仍在进行](01-candidate-visible.png) · [受控失败后重试并收录](02-retry-saved.png) · [刷新同一批次](03-refresh-same-batch.png) · [关闭诊断仍可正常收录](04-diagnostics-off.png) · [脱敏时序回执](trace-summary.json)

## 50 秒等待与同批读回

受控 Chrome 单文件回归 43/43，无跳过。加速测试时钟记录的实际设定为 50,000 毫秒。SSE 心跳不延长等待，超时后原图保留，仍可手动停止。JSON 场景的同批读回在迟回后显示原作答 B、参考 A，刷新仍在原批次，识别和上传没有重发。

[SSE 超时保留原图](05-stream-deadline.png) · [JSON 同批迟回](06-deadline-readback.png) · [JSON 刷新回读](07-deadline-refresh.png)
