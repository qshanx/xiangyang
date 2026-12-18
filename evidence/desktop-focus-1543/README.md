# 向阳 #1543　电脑端题卡定位

在错题本和拍题练习中，分别检查长对话刷新、换成长题后第一空的位置，以及暂停继续、回看历史和延迟回读。

- 基线提交为 6e81ddbf4。
- 候选提交为 7c2ad1e3dacb7fa284910b2589dc86f279549ebc，代码树为 88d460ca2442349ecd39f3224f741ca942b78e85。
- 本机浏览器使用合成会话和模拟接口。错题本视口为 1920 × 1080，拍题练习为 1366 × 768。
- 本材料不涵盖线上账户、真实网络故障、真实后端或手机端。
- 拍题练习使用合成题目，未提供原题图片，因此左侧显示“原图暂时无法读取”。超长题优先定位到第一空，可向上滚动查看完整题干。
- 拍题的“再练一道”“暂停”“继续练习”由脚本调用按钮的 DOM click()。连续触发用于检查结果和请求次数，未模拟鼠标连点的命中范围。
- 部分操作快于录屏的采样间隔，视频从结果画面开始。离线页中提供操作前的截图。
- 错题本仅有截图。原始基线未执行到重进和切回变式的截图步骤。拍题练习另有三项候选补测，没有基线对照。

## 查看完整验收

下载 [离线页面 review.html](review.html) 后在浏览器中打开。页面已内嵌所有列明的截图和 MP4，可按章节播放、放大截图和保存文件。

[查看关键对照图](comparison.png)　·　[查看原速录屏](recording.mp4)

![电脑端长对话刷新与长题换题对照](comparison.png)

## 逐步截图

- **错题本 · 长对话刷新与重进**　基线刷新后显示历史开头，候选版直接显示当前题卡。在候选版填入 38 和追问，离开后重进，回看讲解再切回变式。两项草稿仍在。
- **拍题练习 · 第 5 题刷新、暂停与继续**　在第 5 题第一空填入 18 并写下追问。两版刷新后均可见第一空，基线暂停或继续时会跳到题尾。候选版在暂停、关页重进及继续时都能看到第一空和追问。
- **长题切换 · 第一空在哪里**　错题本用 14 空题，拍题练习用 16 空题。基线出题或换题后显示题尾，候选版可见第一空。拍题练习另用脚本连续触发七次“再练一道”，只产生一次换题请求。
- **弱网模拟 · 回看历史时，迟到的回读会把页面拉走吗**　模拟换题已生效但接口返回 504。直接回读时，候选版定位到新题第一空。延迟回读时，先用滚轮上翻到历史顶部，再放行响应。基线跳到新题，候选版仍停在历史顶部。
- **候选补测 · 切换页面和暂停时回看历史**　以下三个场景是在首轮修复后追加的测试，初次基线没有对应记录。只展示候选版，不作前后对比。

基线未留存对应画面的步骤仅列候选截图，包括 `native-reopen.png`、`native-return.png`、`desktop-focus-map-before.png`、`desktop-focus-map-result.png`、`desktop-focus-return-before.png`、`desktop-focus-return-result.png`、`desktop-focus-pauseHistory-before.png`、`desktop-focus-pauseHistory-reading.png`、`desktop-focus-pauseHistory-result.png`。

## 录屏章节

拍题练习共有 11 段独立录屏，共 9.583 秒。画面上方增加章节标题，保留完整浏览器视口和原速。前四项逐项对照，末三段只展示候选补测。刷新、重进及暂停继续的完整流程以逐步截图呈现。

|起点|版本|操作|原片时长（秒）|
|---|---|---|---|
|00:00.00|基线　6e81ddbf4|从讲解进入变式练习|0.833|
|00:00.83|本次候选|从讲解进入变式练习|0.833|
|00:01.67|基线　6e81ddbf4|快速换题|0.833|
|00:02.50|本次候选|快速换题|0.833|
|00:03.33|基线　6e81ddbf4|模拟 504 后回读|0.833|
|00:04.17|本次候选|模拟 504 后回读|0.833|
|00:05.00|基线　6e81ddbf4|等待时上翻历史|1.000|
|00:06.00|本次候选|等待时上翻历史|1.000|
|00:07.00|候选补测|长讲解切入变式|0.833|
|00:07.83|候选补测|切回已有题卡|0.833|
|00:08.67|候选补测|暂停时上翻|0.917|

## 文件校验

|文件|SHA-256|
|---|---|
|comparison.png|d14e4a1cbb9ee1387d56f19c9264bd592292901e533f2024662c6dbfb977f12d|
|recording.mp4|1bade9fd584ee52a08baca4ab38d52652943648217a011aa790e9cd48fb36a63|
|review.html|a6d53183808d5533f79ac5152cfc82187c885507c691ab5947ca3d94e9752b80|

<details><summary>合成素材清单</summary>

|原始素材|SHA-256|
|---|---|
|before/native-refresh.png|d040b5e5d855c44e22e53276e6d8f3c854c0eab8fe4e678f43071afa84b4b448|
|after/native-refresh.png|bc647048a60f38a2a9262ff6feafa616dcaba610b026d0bde2f8b92a17682480|
|after/native-reopen.png|7a0f5da8ae8914f2ea8cc22e2bbe79e0bfaa15765093d2dc199ed6445ff2e663|
|after/native-return.png|7a0f5da8ae8914f2ea8cc22e2bbe79e0bfaa15765093d2dc199ed6445ff2e663|
|before/desktop-focus-resume-before.png|8db7ed691477f7d667f6b70c25ceda8192e5276f23cdd7630bd08d361dbbda4f|
|after/desktop-focus-resume-before.png|8db7ed691477f7d667f6b70c25ceda8192e5276f23cdd7630bd08d361dbbda4f|
|before/desktop-focus-resume-reload.png|9689643e23ff70c2069b7fa0b3d92dd86432ec9aa378b7e6d699fb5d66a25f5a|
|after/desktop-focus-resume-reload.png|9689643e23ff70c2069b7fa0b3d92dd86432ec9aa378b7e6d699fb5d66a25f5a|
|before/desktop-focus-resume-paused.png|570a0c0ee8d597a9d63eb9c43e8c8bcf98275369677566b1d4d1cb459fd053ac|
|after/desktop-focus-resume-paused.png|cc03253ac444c01f989cb34629862fa321816ebb2498fa760624ae8993d555c8|
|before/desktop-focus-resume-reopened.png|262a223ab68f956150b00ddfce2139c0b6c84810be888e4df4d804e3b23421b2|
|after/desktop-focus-resume-reopened.png|262a223ab68f956150b00ddfce2139c0b6c84810be888e4df4d804e3b23421b2|
|before/desktop-focus-resume-resumed.png|6a30709ca0ef253c4f8cb39cf64b36006f970bb8aded142c5021fe1f83543bea|
|after/desktop-focus-resume-resumed.png|3aa387401a3ab8d4caeb6a30ac2261888d1d14131d2602cfa95621208c2e2040|
|before/native-first.png|96b6d9286bdfbf895f45922eb9dfbde3126c63f467b9d33c921a620197e96263|
|after/native-first.png|3fe656f32f0660148af3f0f7cea482c2660b117969613b7b9f9ce7a434912f40|
|before/native-change.png|e279fda500468ab0ceedc99d85bdf94fa0443e3577aaad3def64b3b12e80d360|
|after/native-change.png|15cc3b54583ab2467f595d93a761e13987279498ed012e973577c4a94bf41306|
|before/desktop-focus-generate-before.png|1e60594789077e28d986f5c87fa3f8fc5af82d70b8162a3c4628314800a55680|
|after/desktop-focus-generate-before.png|1e60594789077e28d986f5c87fa3f8fc5af82d70b8162a3c4628314800a55680|
|before/desktop-focus-generate-result.png|dd1f2dff73c7b54310ca1158ce7d97da959d0b244e123ccf7088958578ea2543|
|after/desktop-focus-generate-result.png|f62523f78c876758e63cbde3b387b0dbe7c0c0411a68333f9614f0b138a47cda|
|before/desktop-focus-rapid-before.png|4cdd37a6c6eccfa8de8e34f1b051197dd4de595ce43b230209f1844d27204191|
|after/desktop-focus-rapid-before.png|4cdd37a6c6eccfa8de8e34f1b051197dd4de595ce43b230209f1844d27204191|
|before/desktop-focus-rapid-result.png|aa5a43948f77455ad035381df5abe1ce7fe7e11f527be07688a98c5d82130146|
|after/desktop-focus-rapid-result.png|be8f1d7a1534d4bf6170c15519d91bd3809b6b6df2f60bf9424b3c4ed203b765|
|before/desktop-focus-recover-before.png|4cdd37a6c6eccfa8de8e34f1b051197dd4de595ce43b230209f1844d27204191|
|after/desktop-focus-recover-before.png|4cdd37a6c6eccfa8de8e34f1b051197dd4de595ce43b230209f1844d27204191|
|before/desktop-focus-recover-result.png|d525d91ebf5d26c0d51e04f12a999dbedeb32415a8d0eff9f3791d480b2ddada|
|after/desktop-focus-recover-result.png|be8f1d7a1534d4bf6170c15519d91bd3809b6b6df2f60bf9424b3c4ed203b765|
|before/desktop-focus-history-before.png|4cdd37a6c6eccfa8de8e34f1b051197dd4de595ce43b230209f1844d27204191|
|after/desktop-focus-history-before.png|4cdd37a6c6eccfa8de8e34f1b051197dd4de595ce43b230209f1844d27204191|
|before/desktop-focus-history-reading.png|c1873a7b8b480e75ce53758e610ef5a7ab7c30d1f4494f119b5bcbd2539f6d1e|
|after/desktop-focus-history-reading.png|c1873a7b8b480e75ce53758e610ef5a7ab7c30d1f4494f119b5bcbd2539f6d1e|
|before/desktop-focus-history-result.png|049592740148bc40f5e38dc10f31b32b4323e4989f2883af58e0cf2f238c1135|
|after/desktop-focus-history-result.png|f10355542e507d3b01ac4da18bd43499c2885f159dd9b0df8238fd16287e1b0a|
|after/desktop-focus-map-before.png|eae4fd662bb8b4365202d2430ff97763efde874e4f7ae551596f6a9d5a22ced6|
|after/desktop-focus-map-result.png|f62523f78c876758e63cbde3b387b0dbe7c0c0411a68333f9614f0b138a47cda|
|after/desktop-focus-return-before.png|eaae99ef4eca50b74152e5a22da552b86090a01deedcfe624bc3da804238ca95|
|after/desktop-focus-return-result.png|8db7ed691477f7d667f6b70c25ceda8192e5276f23cdd7630bd08d361dbbda4f|
|after/desktop-focus-pauseHistory-before.png|8db7ed691477f7d667f6b70c25ceda8192e5276f23cdd7630bd08d361dbbda4f|
|after/desktop-focus-pauseHistory-reading.png|906df03915cc8193787285fd04701ef442af5cb57803f9cfd62709acc3e822b1|
|after/desktop-focus-pauseHistory-result.png|298fc4c0056ef67122ee81dc72a4e52a1991b418b7626369aa23ac8058ab339c|
|before/desktop-focus-generate.webm|ea8ae27f2f7207f0d94f2a2c4cec2243f5f8e097a39357b69c30afccd2969005|
|after/desktop-focus-generate.webm|6e5e0f85ead0262582929b5bc3a6145c577cf3beeb98f0d377ead5bd5c9199db|
|before/desktop-focus-rapid.webm|efc0cee619a6a04a8cd718c48d6c5ae4389a968fa6b3329f7582597f0a550c6d|
|after/desktop-focus-rapid.webm|3e3eb25d56a75ff8fbeb55177e36d77192de58487d2929e2f8b5414b8dcb4964|
|before/desktop-focus-recover.webm|f852c005b3b704193ae39ac7da4d76e1ee2740f168e2bc0c06281c64212c1146|
|after/desktop-focus-recover.webm|16e87254bccbfc470cbb9b09facf62ca411e9605b8a10f140d320906e9d5238f|
|before/desktop-focus-history.webm|bed5f7e77497ce4d5eeea3ef0217ee97001d2eae8d24712d6688716f1e6c142c|
|after/desktop-focus-history.webm|07d781b027b4a5a01cf0e2d3f1718c79210f0b431a1464edc1521eb2fcf246f2|
|after/desktop-focus-map.webm|ff6a910336f4a520c81f6d1b9d89ead29091e72b842c1b5dc409832206fa77b3|
|after/desktop-focus-return.webm|72c0571b1bffff15fe5b33b49e8473c1637f9d22c58dc560002f37be35fad3d6|
|after/desktop-focus-pauseHistory.webm|ddb2ddde50384a55a86080eb0ad6f50dc57897ddf16608bb91c9ff1f5e6b9c2a|

</details>
