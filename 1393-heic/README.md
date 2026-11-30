# #1393 拍题图片格式

候选 `c9f91901ddf1b64fa3ba3bb906013a3d29b65845`。Chrome 1440 px 和 390 px，真实浏览器、Nest HTTP、隔离 PostgreSQL、受控识别模型。

- 用真实 JPEG、PNG、WebP、HEIC 跑桌面和手机视口的「解题」与「识别题目」，16/16 通过。回读验证 HEIC 已保存为 JPEG，长方形题的方向、尺寸和题卡正确。
- JPEG 被错误声明为 PNG 或留空时正常上传。损坏的 JPEG 可重新选择，未创建空批次。
- 旧版生产用相同合成 HEIC 在选择后提示「请选择 JPEG、PNG 或 WebP 图片」。候选不需要手动另存。
- 来源签名回执来自候选同轮实际上传的已登记 WX-1898。截图和录像使用合成长方形题。iPhone 相册原图真机验收仍待补。

![HEIC 选图前后](comparison.png)

[电脑解题与识别题目录像](heic-entries.mp4?raw=true)
