# 向阳学习 · 双教练回答排版演示

[播放或下载 44 秒电脑端录屏](preview.mp4?raw=true) · [返回需求 #1500](https://github.com/qshanx/xiangyang/issues/1500)

受测提交 `b98730dd178dedc173968d2f5fc94cac48efbe46`。以下是本机 Chrome 159 操作 Vue 演示页的画面。左侧 03C 只截取 [#1516](https://github.com/qshanx/xiangyang/pull/1516) 本地合成测试中的回答区域。问题按图拟写，GPT 风格参考和向阳优化稿均为人工设计示例。本轮没有接入真实模型或学习记录。

在该提交的 `frontend` 目录准备项目锁定的依赖，运行 `npm run preview:student-ui`，打开 [本地排版对照页](http://127.0.0.1:5198/prototype/coach-answers)。从「数据表格」开始，切换「只换排版」，展开计算过程，再切到窄栏查看末列。使用顶部七个场景切换回答。仅供本地 UI 预览。

| 录屏位置 | 查看内容 |
| --- | --- |
| 00:00 | 七列数据表、只换排版、计算过程和 GPT 风格参考 |
| 00:12 | 窄栏定位与返回 |
| 00:18 | 面积和周长、具体算例 |
| 00:24 | 分步提示 |
| 00:28 | 数学公式、英语词汇 |
| 00:33 | 自测进度、阅读趋势与单栏阅读 |

专项测试用 `node --test frontend/test/coach-answer-layout.browser.integration.spec.mjs` 覆盖七个示例，包括模拟剪贴板允许和拒绝两种结果。另用本地浏览器逐一核对 1024 和 1440 像素、电脑和窄栏、七种示例、三种展示组合，共 84 组。检查了对照图加载、回答容器溢出、公式渲染错误和开关状态。窄栏模拟不代表手机实机验收。

## 逐项对照

### 数据表格

先给出差值 1.95，再列出两组的七列明细。所有数值保留两位小数。

![数据表格 · 完整回答](comparison.png)

<details>
<summary>只换排版</summary>

移除示例结论和推导，保留数据与列序，单独比较行距、字重和数字对齐。

![只换排版](layout.png)

</details>

<details>
<summary>展开计算</summary>

核对两组平均值 12.45 和 10.50，再看相减的结果。

![展开计算](steps.png)

</details>

<details>
<summary>GPT 风格参考</summary>

左侧是按相同题意撰写的参考示例，右侧保留刚展开的计算过程。

![GPT 风格参考](reference.png)

</details>

<details>
<summary>窄栏起点</summary>

窄栏保留列宽和小数位，可以定位到平均值。

![窄栏起点](narrow.png)

</details>

<details>
<summary>窄栏末列</summary>

平均值和组别同时可见。选择「回到开头」可以回到第一列。

![窄栏末列](end.png)

</details>

### 概念对比

用同一张桌面比较铺满整个面和沿着四边绕一圈，分别配上公式与单位。

![概念对比 · 图文对照](concepts.png)

<details>
<summary>具体算例</summary>

长 4 米、宽 3 米的桌面，面积为 12 平方米，周长为 14 米。

![具体算例](example.png)

</details>

### 分步提示

第一屏只引导学生检查单位，不展开完整换算。

![分步提示 · 先给一步](hint.png)

<details>
<summary>再看一步</summary>

主动展开后再提示统一单位，具体换算仍留给学生。

![再看一步](hint-next.png)

</details>

### 数学公式

表内展示单个图形的面积，长公式单独保留六项，注明各块不能重叠。

![数学公式 · 公式和表格](formula.png)

### 英语词汇

保留六个单词的顺序、词性和释义，阅读时容易沿行核对。

![英语词汇 · 六个单词](words.png)

### 学习进度

练习 8/10，订正 2/4。阅读只有 20 分钟，未补造目标或百分比。

![学习进度 · 分别核算](metrics.png)

### 阅读趋势

3 月没有记录，折线断开。只在有记录的月份中比较篇数。

![阅读趋势 · 缺失月份](trend.png)

<details>
<summary>单看优化稿</summary>

用独立阅读宽度检查留白、数值标签以及 3 月的缺口。

![单看优化稿](solo.png)

</details>
