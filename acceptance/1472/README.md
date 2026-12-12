# 普通 AI 教练 · 教材原页预览

[关联 #1472](https://github.com/qshanx/xiangyang/issues/1472) · [播放桌面实录](recording.mp4)

隔离桌面 Chrome，1440 × 1000。使用合成引用、合成示意页与受控 HTTP 响应。仅展现交互和恢复。原书实测留在私有验收环境。

## 查看来源卡

旧版在浏览器阅读器报错后需要重新找回原页。新版本先在会话内显示同版单页，失败可以就地重试。下图依次展示旧阅读器失败、站内失败提示和重试成功。

![原页恢复前后对照](comparison.png)

## 重试与刷新

1. 选中会话中的第一个来源，核对 [503 后可重试](current-synthetic-failed.png)。
2. 第一次重试返回损坏的图片，核对 [图片无法显示的提示](current-synthetic-damaged.png)。
3. 再次重试，实际看见 [第 24 页](current-synthetic-24.png)。
4. 关闭预览，选中第二个来源，打开 [第 94 页](current-synthetic-94.png)。
5. 刷新同一会话，重开 [第 24 页](current-synthetic-refreshed.png)。五次读取携带对应版本和文件摘要，未请求整册。

实录对应源码树 `38b99c6b8f66fb4ed62a2c7c025c261c62ab2591`，后续仅调整隔离的英语追问测试，前端和业务源码不变。

当前验证提交 `eddbc98c0ce1709fecb1bd694f4402181d57d3c2`，候选树 `8266af8000ed1659b8d084b39a2cd1c0339b4541`。独立复验证实非桌面维持原阅读器，过期加载回报不会覆盖当前图片。
