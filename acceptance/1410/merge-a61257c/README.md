# #1410 主线同步后的拍题验收

[PR #1412](https://github.com/qshanx/xiangyang/pull/1412) 当前候选 `3187906df2df88c43285e2eb15c8793ca44a6d35`，主线 `a61257c0cfff69d6340746018aa4ae387dc50995`。拍题识别、桌面题卡、独立验算与单选判分相对原候选一致。普通教练保留主线同版原页行为。

## 本次实操

- 本地 Chrome、真实 Nest、隔离 PostgreSQL 和受控模型。桌面「拍题 → 解题」上传、选题进入练习、只提交一次、看到判对、完成后返回原批次重进。[PHOTO-04 实操录屏](photo-practice.mp4?raw=true) · [同题重进](restore.png)
- 「提交前 → 首次判对」对照来自已核验单选专项，与 PHOTO-04 录屏使用各自的受控用例。[作答对照](comparison.png)
- 登记微信第 23 题使用原验收文件上传，完成首答、同题完成和重进。项目签名回执单独绑定当前候选。第 23 题是原图门禁样本。
- 两端构建和桌面定向的实际数字见 [回执摘要](results.txt)。普通教练同版来源、流式及保留行为在单组件测试复核。

## 固定五题与速度边界

PHOTO-01、PHOTO-02、PHOTO-03 共用同一登记九题原卷，分别对应第 4、5、8 题。本轮在现有获准来源中未找到符合登记校验值的可用文件，最早卡在选图。历史 5/5 对应旧版 `5f707d5d6d2fef6fa2f3a4ad4b2ac3245405bb24)。原卷路径历史可追溯到本机下载目录。[旧版五题回执](https://github.com/qshanx/xiangyang/issues/1233#issuecomment-6879128826) · [登记原卷历史来源](https://github.com/qshanx/xiangyang/issues/1139#issuecomment-6525387563)

受控本地结果和原受控性能对照均保留各自版本。正式站从选图、出题到可用结果，以及提交到对错反馈的真实模型端到端耗时仍待单独验收。[原候选回执](https://github.com/qshanx/xiangyang/issues/1410#issuecomment-7320744637) · [受控测速](https://github.com/qshanx/xiangyang/issues/1410#issuecomment-7311039309)
