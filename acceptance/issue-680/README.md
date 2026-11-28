# #680 旧上传题干验收

在独立 Chrome 用旧兼容接口上传同一张合成题图，打开向阳错题本「待订正」，查看列表首卡，刷新后再核对。后端为真实 Nest，数据存入一次性 PostgreSQL，模型回包受控。

- 改前 91116a66569a50ba2646f4209302267af783ed49。列表首卡显示未分类和原图，缺可读题干。
- 改后 be1fd46bce2819ae7b120423408a797c66181469。列表首卡显示「分解 x² − 6x + 9」、数学和原图。刷新后仍读到同一道题，知识点没有被自动归档。

![左为改前，右为改后](comparison.png)

[播放改后实录](recording.mp4) · [GitHub 复测记录](https://github.com/qshanx/xiangyang/issues/680#issuecomment-7240223873)
