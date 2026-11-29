# 桌面拍题选图与换图

候选版本 `cc9e325be48f41ff6009759abeb15fae0cb42056`。使用本地 Chrome 和合成题图，浏览器测试在识别请求发出后有意停止模型调用。

1. 选择无法解码的 PNG。旧版创建了空批次，显示「尚未确认上传」，还给出「重新识别」。候选版直接提示重选，未创建批次或调用上传。
2. 在「识别题目」立即选择一张内容为 PNG、浏览器报 JPEG 的测试图片。提交文件名为 `screenshot.png`、类型为 `image/png`，源字节大小保持一致。原图进入框选预览，页面发出整页识别请求。
3. 在「拍题」的「解题」模式重复换图，选择一张浏览器未提供文件类型的 WebP。提交文件名为 `scan.webp`、类型为 `image/webp`，同样进入识别请求。
4. 录屏末尾的英文提示来自测试接口主动停止模型调用。用户录屏原先选择的两份 Windows 文件没有可复用的原件。

[选图错误对照](comparison.png) · [识别题目换图后](format-collect-accepted.png) · [解题换图后](format-teacher-accepted.png) · [Chrome 操作录屏](replace-flow.mp4)
