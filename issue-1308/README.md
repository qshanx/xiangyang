# A5 题号判定的视觉验收

候选版本 `2ce4f79e5d4e05c70a88e38f2e29742db7ed98d0`。Chrome 桌面 1440 × 900，使用合成题图和可重放的识别回执。原始实拍样本在生产另验。

![两个入口的题号改前改后](comparison.png)

| 入口 | 改前 | 改后 | 选中未判断 |
| --- | --- | --- | --- |
| 拍题 | [全页](teacher-before.png) | [全页](teacher-after.png) | [白底加粗边框](teacher-pending-selected.png) |
| 识别题目 | [全页](collect-before.png) | [全页](collect-after.png) | [白底加粗边框](collect-pending-selected.png) |

Chrome 按两个入口上传后切换各判定题。颜色、统计、题卡一致，边框是选中时唯一改变的外观属性。旧组件两条新断言失败，修改后 9/9 通过。
