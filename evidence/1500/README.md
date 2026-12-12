# 03B 双教练阅读样式 · #1500

本地 Chrome 实拍。以固定合成回复比较 V1 与单题教练，调整前截图来自 02C 基线，与 5294b6698 的前端源码相同。调整后截图在 a9d242182 上叠加 03B（a631b52e5）重新实测，98 份页面采样通过，六张截图与旧候选 e0aa95ed8 逐字节一致。新主干另含教材预览功能，截图未打开弹窗。前端模拟服务，未用于证明线上效果或模型能力。

从学习教练和错题单题入口分别查看助手消息，滚动到表格与公式，缩小窗口并左右滚动。1280、1440、1920 下实测七列完整，1024 及手机视口内容可在表内滚动，小数保持单行。列表恢复原生序号，三级标题为 26、22、20px（桌面）。

## 错题教练 · 编号与项目标记

| 调整前 | 调整后 |
|---|---|
| ![before](before-wrong-1440-1-list.jpg) | ![after](after-wrong-1440-1-list.jpg) |

## 学习教练 · 标题层次

| 调整前 | 调整后 |
|---|---|
| ![before](before-learn-1440-1-title.jpg) | ![after](after-learn-1440-1-title.jpg) |

## 错题教练 · 标题层次

| 调整前 | 调整后 |
|---|---|
| ![before](before-wrong-1440-1-title.jpg) | ![after](after-wrong-1440-1-title.jpg) |

## 学习教练 · 七列数据

| 调整前 | 调整后 |
|---|---|
| ![before](before-learn-1440-1-wide.jpg) | ![after](after-learn-1440-1-wide.jpg) |

## 错题教练 · 表格内公式

| 调整前 | 调整后 |
|---|---|
| ![before](before-wrong-1440-1-formula.jpg) | ![after](after-wrong-1440-1-formula.jpg) |

## 错题教练 · 手机宽表

| 调整前 | 调整后 |
|---|---|
| ![before](before-wrong-390-1-wide.jpg) | ![after](after-wrong-390-1-wide.jpg) |
