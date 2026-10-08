# source-first ff44ef09 最终部分 CI、4938 失败与修复回归原始证据

## 版本与范围

- 最终 CI HEAD：`ff44ef09553d6918d63af7c4a4eb968cccaa456a`；Git tree：`762b066c8f13f51d45a854d19990676ca32e4eb7`。
- 生产源码版本：`4938b5472148fbff19df2186b9b8cab8b910fc74`；生产基准 tree：`6ec2fc7531e3918c75a21ca68747d4b79a8d3e62`。两提交差异仅为 `PROJECT_LOG.md` 与浏览器测试一条原图就绪等待；生产实现逐文件保持不变。
- 最终默认部分 CI run：`.runtime/local-ci/20261007-234233-70434`，开始 `2026-10-07T23:42:33+08:00`，summary mtime `2026-10-07T23:51:01.630513+08:00`。
- 本轮实际组件：`backend-student-learning`、`frontend-student-learning`；配置 **247 tests / 247 passed / 0 failed / 0 skipped** 覆盖沿用基线 `ca618f5694c2e4ccaa21d3178d13bc34d3f424a2` 的成功证明（原 configuration.log SHA-256 `884ce765ea958955f43ffce13854abfb1fdb6bfcd0d0db085973349f4aa0ac1b`），原文已完整保存于 [ca618 CI 证据](source-first-production-ci-evidence.md)。计数逐个累加 12 个 TAP 子套件，未冒称本轮重新执行 configuration。原始 plan/summary 全文在下方。
- success/coverage 均绑定以上 HEAD/tree；scope `partial`，Node `v22.22.3`。本轮 browser **264 tests / 264 passed / 0 failed / 0 skipped**，原始 JSON 与完整日志均保留。
- 此文档与 20 图是只追加的证据归档；生产源码仍与 `4938b5472148fbff19df2186b9b8cab8b910fc74` 一致，最终测试/CI 提交为 `ff44ef09553d6918d63af7c4a4eb968cccaa456a`。以前的 [ca618 CI 原始证据](source-first-production-ci-evidence.md) 完整保留。真实模型验收版本与分母见 [独立真实模型证据](source-first-production-20261007.md)，不能用本轮受控 API 回归替代。

### 定向修复：红 3/3 → 绿 14/14

收录入口修复前，ca618 正式 dist 的三条新测试全部按预期失败（0 pass / 3 fail / 0 skip），原因均为 pending/running 无法点击原收录按钮。修复后重新执行 vue-tsc + Vite build，通过后生产 preview 的 14 条回归全部通过（14 pass / 0 fail / 0 skip）；保留原 10 场景，原 pending 必须禁用断言改为已经批准的“完整题面先核对、同一次收录等待参考”合同。新增 pending/running 原收录 loading/同请求成功、参考失败零入库、cancelled/unsolvable/missing 拒绝未编辑收录；既有 source 编辑恢复、dirty/checks、迟到响应和相机保持回归保留。

该定向运行发生在 `ca618f5694c2e4ccaa21d3178d13bc34d3f424a2` 之后的未提交工作树；verification.json 中三份前端源码/测试的哈希逐一等于 `4938b5472148fbff19df2186b9b8cab8b910fc74` 与 `ff44ef09553d6918d63af7c4a4eb968cccaa456a` 中对应文件，证明最终提交包含相同修复，不能把当时 baseHead 当作绿测生产源码。旧 dist 的原始 index 哈希、命令、浏览器配置和边界均保留在 verification.json。定向 preview 为 5379，完成后已停止；此记录本身没有真实后端或模型/ASR 调用。

### 提交前最小真实 PG 扩展

`/private/tmp/photo-source-first-options-merge-pg.log` 原始 TAP 为 **10 tests / 10 passed / 0 failed / 0 skipped**，验证选项修改与合并的任务失效保护。日志的 mtime 在最终 CI 之前；这是提交前定向工作树证据，不将其单独伪装为在提交后执行。最终 CI 对已提交 `ff44ef09553d6918d63af7c4a4eb968cccaa456a` 的模块测试重新验证；完整日志保留以便逐项审阅。

| 最终提交文件 | SHA-256 |
|---|---|
| `frontend/src/components/photo-study/PhotoBatchReview.vue` | `6b4e7961145e3c706490aeccce007762fa14bd77ca023076827ff5e1a1e75e71` |
| `frontend/src/views/student/PhotoStudy.vue` | `fcc0cb734068e83630d66e1531579836ef4bfe89faecbd38effe66ecb162b476` |
| `frontend/test/photo-source-first.browser.integration.spec.mjs` | `5777a2e7f0c5c318890a8291ebb580f90c383e847e242b75ebce06ff068aa7d2` |
| `backend/test/photo-source-first.postgres.integration.spec.ts` | `0929f6b6cbccb6291e9a9bba6a095021a7dd1fa79ec26f3d02720d7516ae0e4a` |

## 4938 失败轮与仅测试同步修复

前一默认 CI `.runtime/local-ci/20261007-232034-80666`（commit `4938b5472148fbff19df2186b9b8cab8b910fc74`）浏览器 **264 tests / 263 passed / 1 failed / 0 skipped**，没有签发成功证明。原 browser.json、browser.log、plan.json、summary.txt 在最终重跑之前以原字节复制至 `.runtime/source-first-4938b547-evidence/failed-final-ci`；snapshot.json 保留原路径、mtime、大小和 SHA-256。此处只封装该轮失败相关原件，后端成功日志不重复封装第二套。最终 ff44 原始模块日志另见下方。

唯一失败在 `photo-two-entry.browser.integration.spec.mjs` 的 `second-incomplete` 场景、保存/识别/收录之前：旧测试先调用一次 scrollIntoView，原图稍后加载把按钮从 top/bottom **553.77/597.77** 推至 **767.45/811.45**，固定底栏 top **775**，命中元素变为收录按钮；没有业务写入（calls=[]）。原样单例正常时序复跑通过 **1/1**，该结果未被用来否认原 CI 失败；随后受控延迟原图稳定复现 **0/1**，保留 8000ms 超时。

修复仅增加“原图 img complete 且 naturalWidth > 0”的测试等待，再按原逻辑滚动和检查遮挡/命中；没有延长超时、删除断言或修改生产 Vue。相同受控迟图变为 **1/1**，共享夹具三个分支 **3/3**、source-first 回归 **14/14**，均零跳过。复现/修复脚本、原始 TAP、几何日志、生产哈希和 test-readiness-repair.json 全文在下方。两份诊断脚本只在 .runtime 操控合成 /image 响应，用于还原测试驱动竞态；不是新增生产逻辑或正式 CI 替代。

## 隐私、编码与复算

所有证据来自合成输入/用户。日志经凭证值、Bearer、私钥、数据库连接串、手机号、邮箱模式检查及命中复核；20 图逐张目视检查，未发现实际学生身份信息或实际凭证。没有内容脱敏或删行。含行尾空白的原文使用可逆 JSON 行数组（splitlines(keepends=True)）全文编码，其余保持原始代码块；编码派生均以 `JSON LINES` 标记。拼接数组再 UTF-8 编码即可原样恢复原日志；下表均为原始字节哈希。PNG 是原始复制，无压缩、缩放、裁切。

27/27 原文归档反提取与原文件及 SHA-256 一致；20/20 PNG 与原字节一致。审查者可仅凭 Git 快照执行下列恢复校验，无需本地 .runtime：

```python
from pathlib import Path
import hashlib, json, re
text = Path('docs/acceptance/photo-study-latency/source-first-production-ci-ff44ef09-evidence.md').read_bytes().decode('utf-8')
pattern = r'<!-- BEGIN (RAW|JSON LINES) (.*?) -->\n````(?:text|json)\n(.*?)````\n<!-- END \1 \2 -->'
items = re.findall(pattern, text, re.S)
assert len(items) == 27
for mode, path, body in items:
    raw = (''.join(json.loads(body)) if mode == 'JSON LINES' else body).encode('utf-8')
    expected = re.search(r'\| `' + re.escape(path) + r'` \| (\d+) \| `[^`]+` \| `([0-9a-f]{64})`', text)
    assert expected and len(raw) == int(expected[1])
    assert hashlib.sha256(raw).hexdigest() == expected[2]
    print(path, len(raw), expected[2], 'PASS')
```

## 固定 ASR 与真实 ASR

本轮浏览器语音门禁的实际 MediaRecorder、HTTP multipart 上传、草稿追加、手动发送及取消/切阶段路径使用**固定 ASR 接收夹具**。完整 browser.log 保留各语音用例结果，双主题五宽截图在下方；不是源码接线或截图代替语音测试。**本轮没有真实 ASR 识别服务验收**，也不把真实教学模型验收当作真实 ASR。

## 五宽双主题 20 张原图

来源 `.runtime/photo-layout-ff44ef09`，仅 photo-locating/photo-session × garden/smart-blue × 320/390/430/1024/1440。每张源 mtime 必须严格晚于本轮 23:42:33 开始且早于 browser 汇总完成；原始字节与源 mtime 均保留，无旧图或额外截图。

| 原图链接 | PNG 尺寸 | 字节数 | 源 mtime（Asia/Shanghai） | 原始 SHA-256 | 本轮时间检查 |
|---|---|---:|---|---|---|
| [photo-locating-320-garden.png](source-first-ff44ef09-ci-photo-locating-320-garden.png) | 320×844 | 134912 | `2026-10-07T23:46:43.353886+08:00` | `f366a54f6920a1141cf6b5e8e1a0fbf1702f621cee4b00b050a18784aea58ad1` | PASS |
| [photo-session-320-garden.png](source-first-ff44ef09-ci-photo-session-320-garden.png) | 320×844 | 69096 | `2026-10-07T23:46:44.679091+08:00` | `9f4b97adf4855245c81ea16fe5ba1982e2a48e0d14888961e9d6e80d636698c6` | PASS |
| [photo-locating-390-garden.png](source-first-ff44ef09-ci-photo-locating-390-garden.png) | 390×844 | 211000 | `2026-10-07T23:46:45.504814+08:00` | `be01231ae95f52f52f947b21e002ec24957b8a9a580be4c126a75c7dca1e26aa` | PASS |
| [photo-session-390-garden.png](source-first-ff44ef09-ci-photo-session-390-garden.png) | 390×844 | 68826 | `2026-10-07T23:46:48.309886+08:00` | `168311d589cb40cf0f60772fdec66c279648128ac247b8cb76e788e14d460f0d` | PASS |
| [photo-locating-430-garden.png](source-first-ff44ef09-ci-photo-locating-430-garden.png) | 430×844 | 231477 | `2026-10-07T23:46:49.265352+08:00` | `10b2ff99075f4a65754d69ef73e0c5b92a286c410c213454a47644178690e987` | PASS |
| [photo-session-430-garden.png](source-first-ff44ef09-ci-photo-session-430-garden.png) | 430×844 | 99629 | `2026-10-07T23:46:50.460683+08:00` | `46c4c0be1a2c885758b6aa34755104a4972fefb625dc82cb962b5bc47a832560` | PASS |
| [photo-locating-1024-garden.png](source-first-ff44ef09-ci-photo-locating-1024-garden.png) | 1024×900 | 309333 | `2026-10-07T23:46:51.348547+08:00` | `0f642dd706ff11aa2b2c0384640555a1a49ecdb0d385cd5d064a69ca96b91d1b` | PASS |
| [photo-session-1024-garden.png](source-first-ff44ef09-ci-photo-session-1024-garden.png) | 1024×900 | 206061 | `2026-10-07T23:46:52.202258+08:00` | `e0b4da13316a5de78e831a428385465b1afab853e4c243a9494bc4cc377a0c4a` | PASS |
| [photo-locating-1440-garden.png](source-first-ff44ef09-ci-photo-locating-1440-garden.png) | 1440×900 | 318057 | `2026-10-07T23:46:53.232932+08:00` | `2f27d3ed817b086a800dfbc69e9f646399db36b0dbb968ff3127c6dcd27a4f80` | PASS |
| [photo-session-1440-garden.png](source-first-ff44ef09-ci-photo-session-1440-garden.png) | 1440×900 | 212368 | `2026-10-07T23:46:54.011103+08:00` | `29e55ff6ce422a448b66d82713288402eedf1a338ee69d652582930742879d9a` | PASS |
| [photo-locating-320-smart-blue.png](source-first-ff44ef09-ci-photo-locating-320-smart-blue.png) | 320×844 | 135051 | `2026-10-07T23:46:54.827921+08:00` | `75244e31f6442a17d5e3d7d38a4990e3b8182b7d951abcf17afd9f2f18124e3f` | PASS |
| [photo-session-320-smart-blue.png](source-first-ff44ef09-ci-photo-session-320-smart-blue.png) | 320×844 | 69311 | `2026-10-07T23:46:56.271092+08:00` | `d13565129c4c80b0f967ea24fab7bc2293902d7f3967f99b7cfddf11b767c92f` | PASS |
| [photo-locating-390-smart-blue.png](source-first-ff44ef09-ci-photo-locating-390-smart-blue.png) | 390×844 | 211200 | `2026-10-07T23:46:57.637708+08:00` | `e95525eb2ef814ca5fba5aa54eede3e3d72d79728ad49d088fd7a3834ed6b794` | PASS |
| [photo-session-390-smart-blue.png](source-first-ff44ef09-ci-photo-session-390-smart-blue.png) | 390×844 | 76188 | `2026-10-07T23:46:58.825837+08:00` | `eb26401049ab997f40df37168ad72b9f6efaedde8204698900c082b3f3c667cf` | PASS |
| [photo-locating-430-smart-blue.png](source-first-ff44ef09-ci-photo-locating-430-smart-blue.png) | 430×844 | 231614 | `2026-10-07T23:46:59.714985+08:00` | `dee869cd66ca395d4b417bf5e3656ca370fc71aff4cc7426fec2b16769c2c11a` | PASS |
| [photo-session-430-smart-blue.png](source-first-ff44ef09-ci-photo-session-430-smart-blue.png) | 430×844 | 100130 | `2026-10-07T23:47:00.904381+08:00` | `d9fbaa4788a866076724520ed0c0fe1a561ef2085a6e783037289612bbfe30aa` | PASS |
| [photo-locating-1024-smart-blue.png](source-first-ff44ef09-ci-photo-locating-1024-smart-blue.png) | 1024×900 | 309405 | `2026-10-07T23:47:01.771471+08:00` | `47fab256536bcf3da795120ff92c87033c225f5c3670ae4d6b6cfa709f251e4b` | PASS |
| [photo-session-1024-smart-blue.png](source-first-ff44ef09-ci-photo-session-1024-smart-blue.png) | 1024×900 | 206645 | `2026-10-07T23:47:02.553743+08:00` | `f45dbc6af9dcea86072e3817af130df0ca1ef4bee132ac194d032529d46239f5` | PASS |
| [photo-locating-1440-smart-blue.png](source-first-ff44ef09-ci-photo-locating-1440-smart-blue.png) | 1440×900 | 318181 | `2026-10-07T23:47:03.357910+08:00` | `e50dc70d8deb5af6152b4d2af03d7985e40616c8b6b42d659eae094f30ca8eb9` | PASS |
| [photo-session-1440-smart-blue.png](source-first-ff44ef09-ci-photo-session-1440-smart-blue.png) | 1440×900 | 212989 | `2026-10-07T23:47:04.142065+08:00` | `389079099124a2fb5fb24bce9d0ebcc65495dd6c92da585a3f57769d7dd4ddac` | PASS |

## 全部原始日志元数据

最终 CI 九份、收录修复/PG 五份、4938 失败快照五份及测试同步诊断八份分开命名；时间和版本按上方归属。27 份完整正文在下方，不以摘要替代。

| 原始路径 | 字节数 | 原始 mtime（Asia/Shanghai） | 原始 SHA-256 |
|---|---:|---|---|
| `.runtime/local-ci/20261007-234233-70434/plan.json` | 3894 | `2026-10-07T23:42:33.727369+08:00` | `c62bc1dd8cf2ab86dbfe0965c0ccb5ee36d4b2f9787f21eccb677be2c4eda406` |
| `.runtime/local-ci/20261007-234233-70434/summary.txt` | 257 | `2026-10-07T23:51:01.630513+08:00` | `78fba1410ade62393f60bf5fe41c07ae6c0956b25c9a67bdf9e6e47f4b192e15` |
| `.runtime/local-ci/20261007-234233-70434/photo-study-migration.log` | 21382 | `2026-10-07T23:43:14.318749+08:00` | `2c0c3a2bdbcad4da519b43deed242a4e223cc23bbf169bfb9a007b8b825fdbaf` |
| `.runtime/local-ci/20261007-234233-70434/backend-student-learning.log` | 351178 | `2026-10-07T23:45:12.900095+08:00` | `deb2f0a8f31d767a4b4558ae63bf57cf47b4be1259ed4bfef9712b048a6f643e` |
| `.runtime/local-ci/20261007-234233-70434/frontend-student-learning.log` | 58698 | `2026-10-07T23:45:24.279758+08:00` | `a87048cceffe1bb474ab041d397164b6839f91111b9420aa6e3d512cd78799b5` |
| `.runtime/local-ci/20261007-234233-70434/backend-build.log` | 71 | `2026-10-07T23:45:13.437338+08:00` | `bd27f98fa73101e1b25755d1a78c320d20f90669327c735a954b51dd004b398f` |
| `.runtime/local-ci/20261007-234233-70434/frontend-build.log` | 27092 | `2026-10-07T23:45:34.567571+08:00` | `c05962c5c50461bf46a51991070a72054e244a8600189b11df0a0a3623ac8ed0` |
| `artifacts/core-learning/browser.json` | 171 | `2026-10-07T23:51:01.618237+08:00` | `14679349528e41fae3c273708d87cbe37cb9c798b6fee5633ff943ffa8a34ea9` |
| `artifacts/core-learning/browser.log` | 58149 | `2026-10-07T23:51:01.617871+08:00` | `8eb0843a19e39b78632d86a4787f19737459854ba3e03baa3698af54af9669bc` |
| `.runtime/frontend-source-first-collect-review/red-ca618f56.log` | 4772 | `2026-10-07T23:12:21.567897+08:00` | `0cd737ff50f7f2e189cfd3aa0080b57f509de68f94f17ae8493639e51c087fa7` |
| `.runtime/frontend-source-first-collect-review/green-14-cases.log` | 3635 | `2026-10-07T23:14:48.744474+08:00` | `35a8dec06d78770b44f02c5114126edcdd5c39cc624fc7ae9a6427a8e31ee919` |
| `.runtime/frontend-source-first-collect-review/build-after-fix.log` | 24759 | `2026-10-07T23:13:20.146797+08:00` | `6b4e9a06573e5e89aaa7a7e5d878361879518e6a5d5262559a664ee2e88d08d0` |
| `.runtime/frontend-source-first-collect-review/verification.json` | 2192 | `2026-10-07T23:16:15.564030+08:00` | `4e78f2da4dbfb8061e7b3164ca4d3c25a7b9f9085d4a99fdf6565c0b5948c28a` |
| `/private/tmp/photo-source-first-options-merge-pg.log` | 14090 | `2026-10-07T23:08:56.722637+08:00` | `e8a68194450452b371da948e0a4c2108b7ebfb3efdf26f13d4ec32ca6a66efc8` |
| `.runtime/source-first-4938b547-evidence/failed-final-ci/browser.json` | 172 | `2026-10-07T23:29:04.865381+08:00` | `ec8684e0f4b57a0cf7f3c6941a884697faf13ec1c67961b188f6e2b54edcddac` |
| `.runtime/source-first-4938b547-evidence/failed-final-ci/browser.log` | 59410 | `2026-10-07T23:29:04.865059+08:00` | `44973afc22e5727cc176d7b07324fd5a5ca4833d4dc09f7228a6b474448e985d` |
| `.runtime/source-first-4938b547-evidence/failed-final-ci/plan.json` | 3833 | `2026-10-07T23:20:34.784769+08:00` | `2241085d8df939deb0e45ebc44313e4a4b78bb361c03d5dc428777dd9bf66d1e` |
| `.runtime/source-first-4938b547-evidence/failed-final-ci/summary.txt` | 257 | `2026-10-07T23:29:04.876373+08:00` | `85be3ceabaeef7274f67460c57087cee032d267e872f964653c0d2a1c1ee83d2` |
| `.runtime/source-first-4938b547-evidence/failed-final-ci/snapshot.json` | 1538 | `2026-10-07T23:30:39.094972+08:00` | `82616770accfb66f898f43a968c464125191ba6c421d7a663137fffa9aceaba8` |
| `.runtime/source-first-4938b547-evidence/failed-case-repro.log` | 401 | `2026-10-07T23:31:16.187634+08:00` | `470ec6d738f32debb6c6b0bf402d0b05b8d41565036a0408158449e36075f0e5` |
| `.runtime/source-first-4938b547-evidence/diagnostic-case.mjs` | 12574 | `2026-10-07T23:32:49.240338+08:00` | `d296d041c35fad3b7d895abe13c78caf30d9f383e3e9eec714d9c89a3041c08a` |
| `.runtime/source-first-4938b547-evidence/delayed-image-repro.log` | 2604 | `2026-10-07T23:33:03.513128+08:00` | `d06233106b805775fd1d75b0d49a69f424bab35e24afb45761de1dff3b423b45` |
| `.runtime/source-first-4938b547-evidence/delayed-image-fixed.mjs` | 12435 | `2026-10-07T23:35:17.265062+08:00` | `9823b654734631408ef931c01e909fdbba121e9e0fa5697074c732bca8638a15` |
| `.runtime/source-first-4938b547-evidence/delayed-image-green.log` | 1061 | `2026-10-07T23:35:23.440548+08:00` | `6597a75efd767227781e48c7f8cef20a6d2c1fe7300d6e72e5707b71bf94ff66` |
| `.runtime/source-first-4938b547-evidence/green-dirty-three-cases.log` | 952 | `2026-10-07T23:35:40.898515+08:00` | `cc442b14cd6db5a19b3a8d4ba3c537ba7dba1d619228952d8b29afed8181dba9` |
| `.runtime/source-first-4938b547-evidence/green-source-first-fourteen.log` | 3632 | `2026-10-07T23:36:47.087976+08:00` | `e84ae839d7538a070dcc7e3a6e515555ec74c4802b7ec3d8f49d82b7e20f98b4` |
| `.runtime/source-first-4938b547-evidence/test-readiness-repair.json` | 2947 | `2026-10-07T23:37:11.626530+08:00` | `d5b33f41ac2ae0ec1831e29142489a8b6f309404c158408c4d130281144e093b` |

## 原始日志全文

<details>
<summary>.runtime/local-ci/20261007-234233-70434/plan.json（3894 bytes；RAW）</summary>

<!-- BEGIN RAW .runtime/local-ci/20261007-234233-70434/plan.json -->
````json
{"scope":"partial","components":["backend-student-learning","frontend-student-learning"],"base":"ca618f5694c2e4ccaa21d3178d13bc34d3f424a2","source":"local","files":["PROJECT_LOG.md","PROJECT_STATUS.md","backend/test/photo-source-first.postgres.integration.spec.ts","docs/acceptance/photo-study-latency/source-first-final-ci-photo-locating-1024-garden.png","docs/acceptance/photo-study-latency/source-first-final-ci-photo-locating-1024-smart-blue.png","docs/acceptance/photo-study-latency/source-first-final-ci-photo-locating-1440-garden.png","docs/acceptance/photo-study-latency/source-first-final-ci-photo-locating-1440-smart-blue.png","docs/acceptance/photo-study-latency/source-first-final-ci-photo-locating-320-garden.png","docs/acceptance/photo-study-latency/source-first-final-ci-photo-locating-320-smart-blue.png","docs/acceptance/photo-study-latency/source-first-final-ci-photo-locating-390-garden.png","docs/acceptance/photo-study-latency/source-first-final-ci-photo-locating-390-smart-blue.png","docs/acceptance/photo-study-latency/source-first-final-ci-photo-locating-430-garden.png","docs/acceptance/photo-study-latency/source-first-final-ci-photo-locating-430-smart-blue.png","docs/acceptance/photo-study-latency/source-first-final-ci-photo-session-1024-garden.png","docs/acceptance/photo-study-latency/source-first-final-ci-photo-session-1024-smart-blue.png","docs/acceptance/photo-study-latency/source-first-final-ci-photo-session-1440-garden.png","docs/acceptance/photo-study-latency/source-first-final-ci-photo-session-1440-smart-blue.png","docs/acceptance/photo-study-latency/source-first-final-ci-photo-session-320-garden.png","docs/acceptance/photo-study-latency/source-first-final-ci-photo-session-320-smart-blue.png","docs/acceptance/photo-study-latency/source-first-final-ci-photo-session-390-garden.png","docs/acceptance/photo-study-latency/source-first-final-ci-photo-session-390-smart-blue.png","docs/acceptance/photo-study-latency/source-first-final-ci-photo-session-430-garden.png","docs/acceptance/photo-study-latency/source-first-final-ci-photo-session-430-smart-blue.png","docs/acceptance/photo-study-latency/source-first-independent-review-20261007.md","docs/acceptance/photo-study-latency/source-first-production-20261007-evidence-a.md","docs/acceptance/photo-study-latency/source-first-production-20261007-evidence-b.md","docs/acceptance/photo-study-latency/source-first-production-20261007-evidence-c.md","docs/acceptance/photo-study-latency/source-first-production-20261007-evidence-d.md","docs/acceptance/photo-study-latency/source-first-production-20261007-evidence.md","docs/acceptance/photo-study-latency/source-first-production-20261007.md","docs/acceptance/photo-study-latency/source-first-production-ci-evidence.md","docs/acceptance/photo-study-latency/source-first-production-input-01-factorization.png","docs/acceptance/photo-study-latency/source-first-production-input-02-geometry.png","docs/acceptance/photo-study-latency/source-first-production-input-03-three-questions.png","docs/acceptance/photo-study-latency/source-first-production-input-04-fraction-equation.png","docs/acceptance/photo-study-latency/source-first-production-input-05-percent-profit.png","docs/acceptance/photo-study-latency/source-first-production-input-06-probability.png","docs/acceptance/photo-study-latency/source-first-production-input-07-simultaneous-equations.png","docs/acceptance/photo-study-latency/source-first-production-input-08-linear-function.png","docs/acceptance/photo-study-latency/source-first-production-input-09-sector-geometry.png","docs/acceptance/photo-study-latency/source-first-production-input-10-multiple-choice.png","frontend/src/components/photo-study/PhotoBatchReview.vue","frontend/src/views/student/PhotoStudy.vue","frontend/test/photo-source-first.browser.integration.spec.mjs","frontend/test/photo-two-entry.browser.integration.spec.mjs"]}
````
<!-- END RAW .runtime/local-ci/20261007-234233-70434/plan.json -->

</details>

<details>
<summary>.runtime/local-ci/20261007-234233-70434/summary.txt（257 bytes；RAW）</summary>

<!-- BEGIN RAW .runtime/local-ci/20261007-234233-70434/summary.txt -->
````text
PASS repository-safety
PASS install-backend
PASS install-frontend
PASS prisma
PASS photo-study-migration
PASS backend-student-learning
PASS backend-build
PASS install-frontend
PASS frontend-student-learning
PASS frontend-build
PASS student-learning-browser
````
<!-- END RAW .runtime/local-ci/20261007-234233-70434/summary.txt -->

</details>

<details>
<summary>.runtime/local-ci/20261007-234233-70434/photo-study-migration.log（21382 bytes；RAW）</summary>

<!-- BEGIN RAW .runtime/local-ci/20261007-234233-70434/photo-study-migration.log -->
````text
psql:prisma/migrations/20261002220000_lesson_animation_progress/migration.sql:22: NOTICE:  identifier "lesson_animation_progress_learner_id_lesson_id_catalog_version_key" will be truncated to "lesson_animation_progress_learner_id_lesson_id_catalog_version_"
TAP version 13
# Subtest: private persisted photo batches, idempotency and revision
ok 1 - private persisted photo batches, idempotency and revision
  ---
  duration_ms: 1393.1375
  type: 'test'
  ...
1..1
# tests 1
# suites 0
# pass 1
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 4503.330708
TAP version 13
# Subtest: recognized crop handoff saves the corrected question for the existing four-step learning screen
ok 1 - recognized crop handoff saves the corrected question for the existing four-step learning screen
  ---
  duration_ms: 74.056083
  type: 'test'
  ...
1..1
# tests 1
# suites 0
# pass 1
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 2679.64725
TAP version 13
# Subtest: photo four-step private state, concurrent start/edit, attachments and linked legacy refresh
ok 1 - photo four-step private state, concurrent start/edit, attachments and linked legacy refresh
  ---
  duration_ms: 202.578125
  type: 'test'
  ...
1..1
# tests 1
# suites 0
# pass 1
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 3170.273625
TAP version 13
# Subtest: explicit collection preserves one teaching session, assigns notebook atomically and replays without duplicates
ok 1 - explicit collection preserves one teaching session, assigns notebook atomically and replays without duplicates
  ---
  duration_ms: 100.549
  type: 'test'
  ...
# Subtest: partial failure, edited titles, target races, authorization and collection before teaching
    # Subtest: item 2 failure preserves item 1 and same-request retry only retries the failure
    ok 1 - item 2 failure preserves item 1 and same-request retry only retries the failure
      ---
      duration_ms: 41.101709
      type: 'test'
      ...
    # Subtest: manual collection stays open for a second crop and completes only after pending work is cleared
    ok 2 - manual collection stays open for a second crop and completes only after pending work is cleared
      ---
      duration_ms: 40.5955
      type: 'test'
      ...
    # Subtest: foreign candidates and missing targets fail before model or content work
    ok 3 - foreign candidates and missing targets fail before model or content work
      ---
      duration_ms: 13.264917
      type: 'test'
      ...
    # Subtest: an edited invalid title cannot persist an old answer
    ok 4 - an edited invalid title cannot persist an old answer
      ---
      duration_ms: 16.743459
      type: 'test'
      ...
    # Subtest: solve then teacher seeds and reads the same reviewed private answer
    ok 5 - solve then teacher seeds and reads the same reviewed private answer
      ---
      duration_ms: 31.555625
      type: 'test'
      ...
    # Subtest: concurrent solves at one revision share the first persisted review and fence teaching once
    ok 6 - concurrent solves at one revision share the first persisted review and fence teaching once
      ---
      duration_ms: 25.444542
      type: 'test'
      ...
    # Subtest: solve changes private context without resetting history and fences an in-flight coaching reply
    ok 7 - solve changes private context without resetting history and fences an in-flight coaching reply
      ---
      duration_ms: 21.622875
      type: 'test'
      ...
    # Subtest: collect changes private context without resetting history and fences an in-flight coaching reply
    ok 8 - collect changes private context without resetting history and fences an in-flight coaching reply
      ---
      duration_ms: 22.319666
      type: 'test'
      ...
    # Subtest: private answer changes roll back an in-flight coaching image together with its reply
    ok 9 - private answer changes roll back an in-flight coaching image together with its reply
      ---
      duration_ms: 16.968334
      type: 'test'
      ...
    # Subtest: target changes during model review roll back content and placement, then requires a fresh confirmation
    ok 10 - target changes during model review roll back content and placement, then requires a fresh confirmation
      ---
      duration_ms: 37.085875
      type: 'test'
      ...
    # Subtest: collection rejects the reviewed target and candidate versions after another device changes them
    ok 11 - collection rejects the reviewed target and candidate versions after another device changes them
      ---
      duration_ms: 22.809584
      type: 'test'
      ...
    # Subtest: a confirmed request cannot replay a different request that collected the candidate first
    ok 12 - a confirmed request cannot replay a different request that collected the candidate first
      ---
      duration_ms: 22.33175
      type: 'test'
      ...
    # Subtest: every selected card revision is validated before accepting a mixed snapshot manifest
    ok 13 - every selected card revision is validated before accepting a mixed snapshot manifest
      ---
      duration_ms: 11.559292
      type: 'test'
      ...
    # Subtest: collection without teaching retains the image and cannot create a competing photo session later
    ok 14 - collection without teaching retains the image and cannot create a competing photo session later
      ---
      duration_ms: 47.401666
      type: 'test'
      ...
    # Subtest: unprocessed pages prevent completion after all selected candidates are collected
    ok 15 - unprocessed pages prevent completion after all selected candidates are collected
      ---
      duration_ms: 16.986375
      type: 'test'
      ...
    # Subtest: owner failure rolls back both content and correction rows and remains retryable
    ok 16 - owner failure rolls back both content and correction rows and remains retryable
      ---
      duration_ms: 17.63025
      type: 'test'
      ...
    # Subtest: an edit while solve is in flight cannot persist or return the superseded answer
    ok 17 - an edit while solve is in flight cannot persist or return the superseded answer
      ---
      duration_ms: 10.801875
      type: 'test'
      ...
    # Subtest: authenticated HTTP solve and collect keep private headers, ownership and both teaching entry rules
    ok 18 - authenticated HTTP solve and collect keep private headers, ownership and both teaching entry rules
      ---
      duration_ms: 121.670833
      type: 'test'
      ...
    1..18
ok 2 - partial failure, edited titles, target races, authorization and collection before teaching
  ---
  duration_ms: 566.38525
  type: 'test'
  ...
1..2
# tests 20
# suites 0
# pass 20
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 3559.196667
TAP version 13
# Subtest: manual crop: actual HTTP, image cropping and isolated PostgreSQL with deterministic AI substitute
ok 1 - manual crop: actual HTTP, image cropping and isolated PostgreSQL with deterministic AI substitute
  ---
  duration_ms: 413.688292
  type: 'test'
  ...
1..1
# tests 1
# suites 0
# pass 1
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 3630.631834
TAP version 13
# Subtest: public enrollment revision replaces two effective mistakes with one while retaining history and fencing old entries
ok 1 - public enrollment revision replaces two effective mistakes with one while retaining history and fencing old entries
  ---
  duration_ms: 736.489667
  type: 'test'
  ...
1..1
# tests 1
# suites 0
# pass 1
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 4573.594167
TAP version 13
# [Nest] 3756  - 10/07/2026, 11:43:11 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 3756  - 10/07/2026, 11:43:11 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"0ff85210-fe91-4cf2-9969-5b7bfe840d4f","attempt":1,"modelId":1,"elapsedMs":2,"outcome":"success"}
# [Nest] 3756  - 10/07/2026, 11:43:11 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"3435c2fc-532a-4f3e-a4c9-aba840de852d","attempt":1,"modelId":1,"elapsedMs":13,"outcome":"success"}
# Subtest: durable source-first services preserve PostgreSQL state, ownership and concurrent commands
    # Subtest: crop source commits before reference; early verification and repeated teaching reuse the same result through solve and collection
    ok 1 - crop source commits before reference; early verification and repeated teaching reuse the same result through solve and collection
      ---
      duration_ms: 219.423292
      type: 'test'
      ...
# [Nest] 3756  - 10/07/2026, 11:43:12 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 3756  - 10/07/2026, 11:43:12 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_page_intake","traceId":"8984cef1-8c52-42bf-ba45-4c66dc366ad4","attempt":1,"modelId":2,"elapsedMs":1,"outcome":"success"}
# [Nest] 3756  - 10/07/2026, 11:43:12 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"328cfab4-ac7f-4ee8-8f82-9e091576f5cb","attempt":1,"modelId":2,"elapsedMs":5,"outcome":"success"}
# [Nest] 3756  - 10/07/2026, 11:43:12 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_page_intake","traceId":"5231167c-6e83-4113-9a98-5a29d7b11bed","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 3756  - 10/07/2026, 11:43:12 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"b98a4584-ef96-49bf-b60f-119885a51733","attempt":1,"modelId":2,"elapsedMs":12,"outcome":"success"}
    # Subtest: full-page source supports pending solve and pending collection without duplicate provider calls
    ok 2 - full-page source supports pending solve and pending collection without duplicate provider calls
      ---
      duration_ms: 123.04925
      type: 'test'
      ...
# [Nest] 3756  - 10/07/2026, 11:43:12 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 3756  - 10/07/2026, 11:43:12 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"14b8f030-873f-46eb-9191-2a8b93c83b12","attempt":1,"modelId":3,"elapsedMs":0,"outcome":"success"}
# [Nest] 3756  - 10/07/2026, 11:43:12 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"e9446cd5-54c1-4e11-b379-dbbeb3f045cf","attempt":1,"modelId":3,"elapsedMs":20,"outcome":"success"}
    # Subtest: subject and student-answer edits keep the task and diagram but invalidate earlier verification and teaching revisions
    ok 3 - subject and student-answer edits keep the task and diagram but invalidate earlier verification and teaching revisions
      ---
      duration_ms: 163.160958
      type: 'test'
      ...
# [Nest] 3756  - 10/07/2026, 11:43:12 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 3756  - 10/07/2026, 11:43:12 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"56032bfd-e2ef-474d-9502-6194b8925dd8","attempt":1,"modelId":4,"elapsedMs":1,"outcome":"success"}
# [Nest] 3756  - 10/07/2026, 11:43:12 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"df5a2920-08d7-4e4f-b074-d047562ab817","attempt":1,"modelId":4,"elapsedMs":22,"outcome":"success"}
# [Nest] 3756  - 10/07/2026, 11:43:12 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"01948493-1c94-446b-b92f-f6d6893a1ce9","attempt":1,"modelId":4,"elapsedMs":0,"outcome":"success"}
# [Nest] 3756  - 10/07/2026, 11:43:12 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"30886af8-f202-443d-9782-2d0d1051134c","attempt":1,"modelId":4,"elapsedMs":16,"outcome":"invalid_response"}
# [Nest] 3756  - 10/07/2026, 11:43:12 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"c2fa36df-3247-4fb6-9886-9e39d554b2b8","attempt":1,"modelId":4,"elapsedMs":0,"outcome":"success"}
# [Nest] 3756  - 10/07/2026, 11:43:12 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"05fcfd54-6076-4c7c-b185-d0e9a4997cfe","attempt":1,"modelId":4,"elapsedMs":11,"outcome":"invalid_response"}
# [Nest] 3756  - 10/07/2026, 11:43:12 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"9293494a-f531-4bc4-82b9-341400754074","attempt":1,"modelId":4,"elapsedMs":0,"outcome":"success"}
# [Nest] 3756  - 10/07/2026, 11:43:12 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"ef93617d-7c06-4998-aed8-bd45198bff0d","attempt":1,"modelId":4,"elapsedMs":34,"outcome":"success"}
# [Nest] 3756  - 10/07/2026, 11:43:13 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"62510072-40a1-40b8-a2ec-34118b511c9d","attempt":1,"modelId":4,"elapsedMs":0,"outcome":"success"}
# [Nest] 3756  - 10/07/2026, 11:43:13 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"1f1c573a-3d6d-4463-a334-8235f778d3e0","attempt":1,"modelId":4,"elapsedMs":26,"outcome":"success"}
# [Nest] 3756  - 10/07/2026, 11:43:13 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"162b5ba1-8a53-46a5-9a81-ac5cecef4c2b","attempt":1,"modelId":4,"elapsedMs":0,"outcome":"success"}
# [Nest] 3756  - 10/07/2026, 11:43:13 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"0687f445-3b78-4d50-9c9d-6339cf5e880f","attempt":1,"modelId":4,"elapsedMs":33,"outcome":"success"}
# [Nest] 3756  - 10/07/2026, 11:43:13 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"b23e4355-c369-4fb5-b543-c1b443228471","attempt":1,"modelId":4,"elapsedMs":0,"outcome":"success"}
# [Nest] 3756  - 10/07/2026, 11:43:13 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"ab9193b2-57e6-4acc-bbaa-d562ba8fc750","attempt":1,"modelId":4,"elapsedMs":9,"outcome":"success"}
    # Subtest: title, option content/order, regions, split, merge and abandonment reject late reference commits
    ok 4 - title, option content/order, regions, split, merge and abandonment reject late reference commits
      ---
      duration_ms: 962.412416
      type: 'test'
      ...
# [Nest] 3756  - 10/07/2026, 11:43:13 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 3756  - 10/07/2026, 11:43:13 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"9aa65144-62a9-4389-b8cb-90011deef2e8","attempt":1,"modelId":5,"elapsedMs":1,"outcome":"success"}
# [Nest] 3756  - 10/07/2026, 11:43:13 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"e1aaf199-05e4-4076-8bb0-887b372d2cca","attempt":1,"modelId":5,"elapsedMs":11,"outcome":"success"}
# [Nest] 3756  - 10/07/2026, 11:43:13 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"89292666-e172-482d-a377-92b506cbc9f7","attempt":1,"modelId":5,"elapsedMs":0,"outcome":"success"}
# [Nest] 3756  - 10/07/2026, 11:43:13 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"4a975ebb-27ee-4e8e-a9cd-62a92106bdea","attempt":1,"modelId":5,"elapsedMs":4,"outcome":"success"}
# [Nest] 3756  - 10/07/2026, 11:43:13 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"2ca10d9c-1e2b-460d-8bd1-25ad168c3cb4","attempt":1,"modelId":5,"elapsedMs":0,"outcome":"success"}
# [Nest] 3756  - 10/07/2026, 11:43:13 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"4882b8e7-5b37-4dad-a048-0e8958745b84","attempt":1,"modelId":5,"elapsedMs":4,"outcome":"success"}
    # Subtest: candidate and batch lock ordering lets abandonment cancel teaching or solve and lets teaching fence a competing edit
    ok 5 - candidate and batch lock ordering lets abandonment cancel teaching or solve and lets teaching fence a competing edit
      ---
      duration_ms: 399.721042
      type: 'test'
      ...
# [Nest] 3756  - 10/07/2026, 11:43:13 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 3756  - 10/07/2026, 11:43:13 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"d5b3050a-5bb9-4f4b-be10-e50e890114f0","attempt":1,"modelId":6,"elapsedMs":17,"outcome":"success"}
# [Nest] 3756  - 10/07/2026, 11:43:13 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"66e18b39-764d-428f-b6d2-34ffe386cf9a","attempt":1,"modelId":6,"elapsedMs":21,"outcome":"success"}
    # Subtest: source committed after worker shutdown is recovered by one of two PostgreSQL lease contenders
    ok 6 - source committed after worker shutdown is recovered by one of two PostgreSQL lease contenders
      ---
      duration_ms: 177.629917
      type: 'test'
      ...
# [Nest] 3756  - 10/07/2026, 11:43:13 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 3756  - 10/07/2026, 11:43:13 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"ac68997b-5229-41f0-9f6b-493912035ccc","attempt":1,"modelId":7,"elapsedMs":18,"outcome":"success"}
    # Subtest: expired operation recovery cannot gain another 45 seconds or release a later budget token
    ok 7 - expired operation recovery cannot gain another 45 seconds or release a later budget token
      ---
      duration_ms: 105.230208
      type: 'test'
      ...
# [Nest] 3756  - 10/07/2026, 11:43:14 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 3756  - 10/07/2026, 11:43:14 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"4d58c8e5-86b6-4876-a30a-9750d5b48f82","attempt":1,"modelId":8,"elapsedMs":17,"outcome":"success"}
    # Subtest: foreign and stale commands reject before waking a durable task
    ok 8 - foreign and stale commands reject before waking a durable task
      ---
      duration_ms: 80.620458
      type: 'test'
      ...
# [Nest] 3756  - 10/07/2026, 11:43:14 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 3756  - 10/07/2026, 11:43:14 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"884bf6e5-c3f6-4fa2-addc-8dacf263a23c","attempt":1,"modelId":9,"elapsedMs":0,"outcome":"success"}
# [Nest] 3756  - 10/07/2026, 11:43:14 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"9c897fc6-6629-41ac-ac30-5f98b2f9614a","attempt":1,"modelId":9,"elapsedMs":9,"outcome":"invalid_response"}
# [Nest] 3756  - 10/07/2026, 11:43:14 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"ab167918-756d-45c7-8ae6-e96e57e5f26e","attempt":1,"modelId":9,"elapsedMs":0,"outcome":"success"}
# [Nest] 3756  - 10/07/2026, 11:43:14 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"7c2dba36-75de-48aa-bd9f-8ffde9a40274","attempt":1,"modelId":9,"elapsedMs":6,"outcome":"invalid_response"}
    # Subtest: strict reference failures preserve complete source and block teaching and enrollment without fallback
    ok 9 - strict reference failures preserve complete source and block teaching and enrollment without fallback
      ---
      duration_ms: 154.625083
      type: 'test'
      ...
    1..9
ok 1 - durable source-first services preserve PostgreSQL state, ownership and concurrent commands
  ---
  duration_ms: 2387.669833
  type: 'test'
  ...
1..1
# tests 10
# suites 0
# pass 10
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 5342.461042
````
<!-- END RAW .runtime/local-ci/20261007-234233-70434/photo-study-migration.log -->

</details>

<details>
<summary>.runtime/local-ci/20261007-234233-70434/backend-student-learning.log（351178 bytes；JSON LINES）</summary>

<!-- BEGIN JSON LINES .runtime/local-ci/20261007-234233-70434/backend-student-learning.log -->
````json
[
  "npm notice run xiangyang-backend@1.0.0 test:ci\n",
  "npm notice run node scripts/run-ci-tests.js\n",
  "CI 代码回归: 90 个文件；教材数据验收: 10 个文件转交发布后门禁\n",
  "TAP version 13\n",
  "# Subtest: role controller accepts only the role bound to the current token\n",
  "ok 1 - role controller accepts only the role bound to the current token\n",
  "  ---\n",
  "  duration_ms: 0.785833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: role controller fails closed when activeRole is missing even if roles contains the target role\n",
  "ok 2 - role controller fails closed when activeRole is missing even if roles contains the target role\n",
  "  ---\n",
  "  duration_ms: 0.07075\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: public routes are not forced through active-role authorization\n",
  "ok 3 - public routes are not forced through active-role authorization\n",
  "  ---\n",
  "  duration_ms: 0.041208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: every student and parent HTTP controller declares its required active role\n",
  "ok 4 - every student and parent HTTP controller declares its required active role\n",
  "  ---\n",
  "  duration_ms: 2.42575\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: client report accepts visible frame after response completion and drops arbitrary content\n",
  "ok 5 - client report accepts visible frame after response completion and drops arbitrary content\n",
  "  ---\n",
  "  duration_ms: 1.002333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: only owned sessions can report and metric persistence does not hold the response\n",
  "ok 6 - only owned sessions can report and metric persistence does not hold the response\n",
  "  ---\n",
  "  duration_ms: 0.406292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: retention deletes only old journey timing rows\n",
  "ok 7 - retention deletes only old journey timing rows\n",
  "  ---\n",
  "  duration_ms: 0.086416\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 4168  - 10/07/2026, 11:43:20 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 4168  - 10/07/2026, 11:43:20 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 4168  - 10/07/2026, 11:43:20 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 4168  - 10/07/2026, 11:43:20 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4168  - 10/07/2026, 11:43:20 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=layout\n",
  "# [Nest] 4168  - 10/07/2026, 11:43:20 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=layout latencyMs=0 responseLength=5\n",
  "# Subtest: 错题教练 guide 模型请求包含排版规范但不改变答案披露规则\n",
  "ok 8 - 错题教练 guide 模型请求包含排版规范但不改变答案披露规则\n",
  "  ---\n",
  "  duration_ms: 1.642\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 错题教练 explain 模型请求包含排版规范但不改变答案披露规则\n",
  "ok 9 - 错题教练 explain 模型请求包含排版规范但不改变答案披露规则\n",
  "  ---\n",
  "  duration_ms: 0.219292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 错题教练 practice 模型请求包含排版规范但不改变答案披露规则\n",
  "ok 10 - 错题教练 practice 模型请求包含排版规范但不改变答案披露规则\n",
  "  ---\n",
  "  duration_ms: 0.188708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 未选教材但启用富内容的普通教练也收到排版规范\n",
  "ok 11 - 未选教材但启用富内容的普通教练也收到排版规范\n",
  "  ---\n",
  "  duration_ms: 0.498625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 停用的发布验收不能发起注册或其他网络请求\n",
  "ok 12 - 停用的发布验收不能发起注册或其他网络请求\n",
  "  ---\n",
  "  duration_ms: 0.478291\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 4217  - 10/07/2026, 11:43:22 PM     LOG [AuthService] ✅ 登录成功: shared-user\n",
  "# [Nest] 4217  - 10/07/2026, 11:43:22 PM     LOG [AuthService] ✅ 登录成功: shared-user\n",
  "# [Nest] 4217  - 10/07/2026, 11:43:22 PM     LOG [AuthService] ✅ 登录成功: shared-user\n",
  "# [Nest] 4217  - 10/07/2026, 11:43:22 PM     LOG [AuthService] ✅ 注册成功: new-student (student)\n",
  "# Subtest: multi-role login binds both credentials to the server-confirmed requested role\n",
  "ok 13 - multi-role login binds both credentials to the server-confirmed requested role\n",
  "  ---\n",
  "  duration_ms: 3.986333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: multi-role login fails closed when the requested role is absent or not owned\n",
  "ok 14 - multi-role login fails closed when the requested role is absent or not owned\n",
  "  ---\n",
  "  duration_ms: 2.54975\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: switching active role revalidates membership and replaces both credentials\n",
  "ok 15 - switching active role revalidates membership and replaces both credentials\n",
  "  ---\n",
  "  duration_ms: 0.195084\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a local three-role demo identity can log in and switch across student, parent, and teacher\n",
  "ok 16 - a local three-role demo identity can log in and switch across student, parent, and teacher\n",
  "  ---\n",
  "  duration_ms: 1.408958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: refresh rejects credentials whose bound role is no longer assigned\n",
  "ok 17 - refresh rejects credentials whose bound role is no longer assigned\n",
  "  ---\n",
  "  duration_ms: 0.144166\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: refresh accepts only role-bound refresh credentials\n",
  "ok 18 - refresh accepts only role-bound refresh credentials\n",
  "  ---\n",
  "  duration_ms: 0.083292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: JWT validation accepts only role-bound access credentials\n",
  "ok 19 - JWT validation accepts only role-bound access credentials\n",
  "  ---\n",
  "  duration_ms: 0.377666\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: password tokenVersion change invalidates both role sessions and a new login restores access\n",
  "ok 20 - password tokenVersion change invalidates both role sessions and a new login restores access\n",
  "  ---\n",
  "  duration_ms: 1.293166\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: student registration creates one shared account with student and parent roles but no guardian binding\n",
  "ok 21 - student registration creates one shared account with student and parent roles but no guardian binding\n",
  "  ---\n",
  "  duration_ms: 69.542875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: public registration does not create a new independent parent account\n",
  "ok 22 - public registration does not create a new independent parent account\n",
  "  ---\n",
  "  duration_ms: 1.49575\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: HTTP Chat Adapter forwards GPT/Kimi-compatible image blocks through the existing chat endpoint\n",
  "ok 23 - HTTP Chat Adapter forwards GPT/Kimi-compatible image blocks through the existing chat endpoint\n",
  "  ---\n",
  "  duration_ms: 1.766375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 4252  - 10/07/2026, 11:43:23 PM     LOG [HttpSpeechSynthesisAdapter] {\"event\":\"speech_gateway_request_finished\",\"requestId\":\"speech-task-1\",\"outcome\":\"success\",\"status\":200,\"durationMs\":0}\n",
  "# [Nest] 4252  - 10/07/2026, 11:43:23 PM     LOG [HttpSpeechSynthesisAdapter] {\"event\":\"speech_gateway_request_finished\",\"requestId\":\"speech-task-2\",\"outcome\":\"upstream_timeout\",\"status\":504,\"durationMs\":0}\n",
  "# [Nest] 4252  - 10/07/2026, 11:43:23 PM     LOG [HttpSpeechSynthesisAdapter] {\"event\":\"speech_gateway_request_finished\",\"requestId\":\"speech-task-2\",\"outcome\":\"upstream_rate_limited\",\"status\":429,\"durationMs\":0}\n",
  "# [Nest] 4252  - 10/07/2026, 11:43:23 PM     LOG [HttpSpeechSynthesisAdapter] {\"event\":\"speech_gateway_request_finished\",\"requestId\":\"speech-task-2\",\"outcome\":\"speech_not_configured\",\"status\":401,\"durationMs\":0}\n",
  "# [Nest] 4252  - 10/07/2026, 11:43:23 PM     LOG [HttpSpeechSynthesisAdapter] {\"event\":\"speech_gateway_request_finished\",\"requestId\":\"speech-task-2\",\"outcome\":\"speech_not_configured\",\"status\":503,\"durationMs\":1}\n",
  "# [Nest] 4252  - 10/07/2026, 11:43:23 PM     LOG [HttpSpeechSynthesisAdapter] {\"event\":\"speech_gateway_request_finished\",\"requestId\":\"speech-task-2\",\"outcome\":\"unsupported_audio_format\",\"status\":502,\"durationMs\":0}\n",
  "# [Nest] 4252  - 10/07/2026, 11:43:23 PM     LOG [HttpSpeechSynthesisAdapter] {\"event\":\"speech_gateway_request_finished\",\"requestId\":\"speech-task-3\",\"outcome\":\"upstream_timeout\",\"durationMs\":0}\n",
  "# [Nest] 4252  - 10/07/2026, 11:43:23 PM     LOG [HttpSpeechSynthesisAdapter] {\"event\":\"speech_gateway_request_finished\",\"requestId\":\"speech-task-audio-validation\",\"outcome\":\"unsupported_audio_format\",\"status\":200,\"durationMs\":0}\n",
  "# [Nest] 4252  - 10/07/2026, 11:43:23 PM     LOG [HttpSpeechSynthesisAdapter] {\"event\":\"speech_gateway_request_finished\",\"requestId\":\"speech-task-audio-validation\",\"outcome\":\"invalid_gateway_response\",\"status\":200,\"durationMs\":1}\n",
  "# [Nest] 4252  - 10/07/2026, 11:43:23 PM     LOG [HttpSpeechSynthesisAdapter] {\"event\":\"speech_gateway_request_finished\",\"requestId\":\"speech-task-audio-validation\",\"outcome\":\"invalid_gateway_response\",\"status\":200,\"durationMs\":0}\n",
  "# Subtest: HTTP Chat Adapter sends only a business alias and generation inputs to AI Gateway\n",
  "ok 24 - HTTP Chat Adapter sends only a business alias and generation inputs to AI Gateway\n",
  "  ---\n",
  "  duration_ms: 2.05075\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: HTTP Speech Adapter sends only a visible English block and a gateway model alias\n",
  "ok 25 - HTTP Speech Adapter sends only a visible English block and a gateway model alias\n",
  "  ---\n",
  "  duration_ms: 0.904458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: HTTP Speech Adapter preserves timeout, rate-limit, and configuration failures\n",
  "ok 26 - HTTP Speech Adapter preserves timeout, rate-limit, and configuration failures\n",
  "  ---\n",
  "  duration_ms: 1.2275\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: HTTP Speech Adapter classifies its own deadline as a timeout\n",
  "ok 27 - HTTP Speech Adapter classifies its own deadline as a timeout\n",
  "  ---\n",
  "  duration_ms: 0.146709\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: HTTP Speech Adapter rejects unsupported and corrupted audio before returning success\n",
  "ok 28 - HTTP Speech Adapter rejects unsupported and corrupted audio before returning success\n",
  "  ---\n",
  "  duration_ms: 1.406459\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: HTTP Chat Adapter maps Gateway timeout and model errors to stable codes\n",
  "ok 29 - HTTP Chat Adapter maps Gateway timeout and model errors to stable codes\n",
  "  ---\n",
  "  duration_ms: 0.303\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: HTTP Chat Adapter streams Gateway deltas using only the business alias\n",
  "ok 30 - HTTP Chat Adapter streams Gateway deltas using only the business alias\n",
  "  ---\n",
  "  duration_ms: 0.353291\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: HTTP Chat Adapter maps a Gateway stream failure to a stable code\n",
  "ok 31 - HTTP Chat Adapter maps a Gateway stream failure to a stable code\n",
  "  ---\n",
  "  duration_ms: 0.179333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: HTTP Chat Adapter fails an idle Gateway stream instead of leaving the tutor pending\n",
  "ok 32 - HTTP Chat Adapter fails an idle Gateway stream instead of leaving the tutor pending\n",
  "  ---\n",
  "  duration_ms: 6.662583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 4252  - 10/07/2026, 11:43:23 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=1 chars=25 sourceFiles=[\"数学七年级下册.pdf\"]\n",
  "# [Nest] 4252  - 10/07/2026, 11:43:23 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=teacher-primary\n",
  "# [Nest] 4252  - 10/07/2026, 11:43:23 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=teacher-primary latencyMs=0 responseLength=36\n",
  "# [Nest] 4252  - 10/07/2026, 11:43:23 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4252  - 10/07/2026, 11:43:23 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=teacher-primary\n",
  "# [Nest] 4252  - 10/07/2026, 11:43:23 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=teacher-primary latencyMs=0 responseLength=3\n",
  "# [Nest] 4252  - 10/07/2026, 11:43:23 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4252  - 10/07/2026, 11:43:23 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=teacher-primary\n",
  "# [Nest] 4252  - 10/07/2026, 11:43:23 PM    WARN [LlmService] [AI_GATEWAY_CALL_FAILED] modelAlias=teacher-primary latencyMs=0 code=invalid_gateway_response\n",
  "# Subtest: HTTP Chat Adapter rejects heartbeat-only Gateway streams before the tutor appears to answer\n",
  "ok 33 - HTTP Chat Adapter rejects heartbeat-only Gateway streams before the tutor appears to answer\n",
  "  ---\n",
  "  duration_ms: 4.881416\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: in-memory Chat Adapter is deterministic and records only Port requests\n",
  "ok 34 - in-memory Chat Adapter is deterministic and records only Port requests\n",
  "  ---\n",
  "  duration_ms: 0.198042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: RAG LLM calls ChatCompletionPort with the alias and preserves answer sources\n",
  "ok 35 - RAG LLM calls ChatCompletionPort with the alias and preserves answer sources\n",
  "  ---\n",
  "  duration_ms: 0.641917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: RAG LLM accepts short replies and rejects only empty Gateway answers\n",
  "ok 36 - RAG LLM accepts short replies and rejects only empty Gateway answers\n",
  "  ---\n",
  "  duration_ms: 0.187041\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: V2 Gateway routing is default-off and resolves configured provider:modelCode aliases\n",
  "ok 37 - V2 Gateway routing is default-off and resolves configured provider:modelCode aliases\n",
  "  ---\n",
  "  duration_ms: 0.088\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: wrong-question coaching inherits the enabled student stream route unless explicitly disabled\n",
  "ok 38 - wrong-question coaching inherits the enabled student stream route unless explicitly disabled\n",
  "  ---\n",
  "  duration_ms: 0.093834\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a native card answer pins its stored source and selected option beyond the ordinary history window\n",
  "ok 39 - a native card answer pins its stored source and selected option beyond the ordinary history window\n",
  "  ---\n",
  "  duration_ms: 1.607209\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a native answer cannot select a card from a different session or an unknown option\n",
  "ok 40 - a native answer cannot select a card from a different session or an unknown option\n",
  "  ---\n",
  "  duration_ms: 0.501792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a source card with reused ID but different type cannot be rebound to the submitted type\n",
  "ok 41 - a source card with reused ID but different type cannot be rebound to the submitted type\n",
  "  ---\n",
  "  duration_ms: 0.098333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: ordinary conversation does not query a source card\n",
  "ok 42 - ordinary conversation does not query a source card\n",
  "  ---\n",
  "  duration_ms: 0.120167\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: legacy native answers bind only an unambiguous saved card\n",
  "ok 43 - legacy native answers bind only an unambiguous saved card\n",
  "  ---\n",
  "  duration_ms: 0.222292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: fill blank answers preserve the exact saved stem and student expression\n",
  "ok 44 - fill blank answers preserve the exact saved stem and student expression\n",
  "  ---\n",
  "  duration_ms: 0.222084\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a future or incomplete assistant message is not a usable source card\n",
  "ok 45 - a future or incomplete assistant message is not a usable source card\n",
  "  ---\n",
  "  duration_ms: 0.210292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: legacy duplicate question IDs outside recent history are never guessed\n",
  "ok 46 - legacy duplicate question IDs outside recent history are never guessed\n",
  "  ---\n",
  "  duration_ms: 0.117291\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: legacy binding rejects 201 queried cards even when only one matches the submitted ID\n",
  "ok 47 - legacy binding rejects 201 queried cards even when only one matches the submitted ID\n",
  "  ---\n",
  "  duration_ms: 0.343041\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: legacy binding accepts a unique legal card at the end of exactly 200 queried cards\n",
  "ok 48 - legacy binding accepts a unique legal card at the end of exactly 200 queried cards\n",
  "  ---\n",
  "  duration_ms: 2.423083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: an explicit source message ID binds directly even when over 200 saved cards exist\n",
  "ok 49 - an explicit source message ID binds directly even when over 200 saved cards exist\n",
  "  ---\n",
  "  duration_ms: 0.204125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 4313  - 10/07/2026, 11:43:25 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=123d1e82-90c4-4ce0-9f29-9bf9e5eaba18 mode=chat provider=openai modelCode=fixture-7 stage=request_sent elapsedMs=0\n",
  "# [Nest] 4313  - 10/07/2026, 11:43:25 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=123d1e82-90c4-4ce0-9f29-9bf9e5eaba18 mode=chat provider=openai modelCode=fixture-7 stage=response_headers elapsedMs=2 status=503\n",
  "# [Nest] 4313  - 10/07/2026, 11:43:25 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=5f9113a9-187d-4cc9-938f-b1ceb2cb6f64 mode=chat provider=openai modelCode=fixture-7 stage=request_sent elapsedMs=0\n",
  "# [Nest] 4313  - 10/07/2026, 11:43:25 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=1 chars=7 sourceFiles=[\"fixture.txt\"]\n",
  "# [Nest] 4313  - 10/07/2026, 11:43:25 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=bda29a21-f255-455d-b1e0-da1f37d5d5b8 mode=chat provider=openai modelCode=fixture-7 stage=request_sent elapsedMs=0\n",
  "# [Nest] 4313  - 10/07/2026, 11:43:25 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=bda29a21-f255-455d-b1e0-da1f37d5d5b8 mode=chat provider=openai modelCode=fixture-7 stage=response_headers elapsedMs=0 status=503\n",
  "# [Nest] 4313  - 10/07/2026, 11:43:25 PM    WARN [LlmService] [LLM] DB model fixture-7 failed\n",
  "# [Nest] 4313  - 10/07/2026, 11:43:25 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=1 chars=7 sourceFiles=[\"fixture.txt\"]\n",
  "# [Nest] 4313  - 10/07/2026, 11:43:25 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=9a21fde6-b5b1-4e9f-98ea-4735c6f077f5 mode=chat provider=openai modelCode=fixture-8 stage=request_sent elapsedMs=0\n",
  "# [Nest] 4313  - 10/07/2026, 11:43:25 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=9a21fde6-b5b1-4e9f-98ea-4735c6f077f5 mode=chat provider=openai modelCode=fixture-8 stage=response_headers elapsedMs=1 status=200\n",
  "# [Nest] 4313  - 10/07/2026, 11:43:25 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=9a21fde6-b5b1-4e9f-98ea-4735c6f077f5 mode=chat provider=openai modelCode=fixture-8 stage=response_body elapsedMs=1\n",
  "# [Nest] 4313  - 10/07/2026, 11:43:25 PM     LOG [LlmService] [LLM] Using DB-configured model\n",
  "# Subtest: model compares a saved card only after an independent reference, selection=C\n",
  "ok 50 - model compares a saved card only after an independent reference, selection=C\n",
  "  ---\n",
  "  duration_ms: 1.548958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: model compares a saved card only after an independent reference, selection=A\n",
  "ok 51 - model compares a saved card only after an independent reference, selection=A\n",
  "  ---\n",
  "  duration_ms: 0.255791\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: model-stream compares a saved card only after an independent reference, selection=C\n",
  "ok 52 - model-stream compares a saved card only after an independent reference, selection=C\n",
  "  ---\n",
  "  duration_ms: 0.230875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: model-stream compares a saved card only after an independent reference, selection=A\n",
  "ok 53 - model-stream compares a saved card only after an independent reference, selection=A\n",
  "  ---\n",
  "  duration_ms: 0.113292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: gateway compares a saved card only after an independent reference, selection=C\n",
  "ok 54 - gateway compares a saved card only after an independent reference, selection=C\n",
  "  ---\n",
  "  duration_ms: 0.143917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: gateway compares a saved card only after an independent reference, selection=A\n",
  "ok 55 - gateway compares a saved card only after an independent reference, selection=A\n",
  "  ---\n",
  "  duration_ms: 0.081709\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: gateway-stream compares a saved card only after an independent reference, selection=C\n",
  "ok 56 - gateway-stream compares a saved card only after an independent reference, selection=C\n",
  "  ---\n",
  "  duration_ms: 0.209083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: gateway-stream compares a saved card only after an independent reference, selection=A\n",
  "ok 57 - gateway-stream compares a saved card only after an independent reference, selection=A\n",
  "  ---\n",
  "  duration_ms: 0.134209\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: default compares a saved card only after an independent reference, selection=C\n",
  "ok 58 - default compares a saved card only after an independent reference, selection=C\n",
  "  ---\n",
  "  duration_ms: 0.401125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: default compares a saved card only after an independent reference, selection=A\n",
  "ok 59 - default compares a saved card only after an independent reference, selection=A\n",
  "  ---\n",
  "  duration_ms: 0.366833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uncertain or malformed reference stays pending: {\"answer\":null}\n",
  "ok 60 - uncertain or malformed reference stays pending: {\"answer\":null}\n",
  "  ---\n",
  "  duration_ms: 0.341458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uncertain or malformed reference stays pending: {\"answer\":\"Z\"}\n",
  "ok 61 - uncertain or malformed reference stays pending: {\"answer\":\"Z\"}\n",
  "  ---\n",
  "  duration_ms: 0.075084\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uncertain or malformed reference stays pending: {\"answer\":\"C\",\"reason\":\"先错后对\"}\n",
  "ok 62 - uncertain or malformed reference stays pending: {\"answer\":\"C\",\"reason\":\"先错后对\"}\n",
  "  ---\n",
  "  duration_ms: 0.093083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uncertain or malformed reference stays pending: C\n",
  "ok 63 - uncertain or malformed reference stays pending: C\n",
  "  ---\n",
  "  duration_ms: 0.264041\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uncertain or malformed reference stays pending: ```json\\\\n{\"answer\":\"C\"}\\\\n```\n",
  "ok 64 - uncertain or malformed reference stays pending: ```json\\\\n{\"answer\":\"C\"}\\\\n```\n",
  "  ---\n",
  "  duration_ms: 0.320833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: duplicate reference keys stay pending: {\"answer\":\"C\",\"answer\":\"C\"}\n",
  "ok 65 - duplicate reference keys stay pending: {\"answer\":\"C\",\"answer\":\"C\"}\n",
  "  ---\n",
  "  duration_ms: 0.097042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: duplicate reference keys stay pending: {\"answer\":\"A\",\"answer\":\"C\"}\n",
  "ok 66 - duplicate reference keys stay pending: {\"answer\":\"A\",\"answer\":\"C\"}\n",
  "  ---\n",
  "  duration_ms: 0.092833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: duplicate reference keys stay pending: {\"answer\":\"A\",\"\\\\u0061nswer\":\"C\"}\n",
  "ok 67 - duplicate reference keys stay pending: {\"answer\":\"A\",\"\\\\u0061nswer\":\"C\"}\n",
  "  ---\n",
  "  duration_ms: 0.052708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: duplicate reference keys stay pending: {\"\\\\u0061nswer\":\"C\",\"answer\":\"C\"}\n",
  "ok 68 - duplicate reference keys stay pending: {\"\\\\u0061nswer\":\"C\",\"answer\":\"C\"}\n",
  "  ---\n",
  "  duration_ms: 0.111\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a valid single escaped reference key and value remain usable\n",
  "ok 69 - a valid single escaped reference key and value remain usable\n",
  "  ---\n",
  "  duration_ms: 0.059333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: default native reference failure calls only the first adapter and offers a pending new card\n",
  "ok 70 - default native reference failure calls only the first adapter and offers a pending new card\n",
  "  ---\n",
  "  duration_ms: 27.552167\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: default native reference cancellation propagates and never calls a fallback adapter\n",
  "ok 71 - default native reference cancellation propagates and never calls a fallback adapter\n",
  "  ---\n",
  "  duration_ms: 0.560458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: ordinary default chat retains fallback to the next database model\n",
  "ok 72 - ordinary default chat retains fallback to the next database model\n",
  "  ---\n",
  "  duration_ms: 1.744958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: solver failure remains pending and cancellation never becomes feedback\n",
  "ok 73 - solver failure remains pending and cancellation never becomes feedback\n",
  "  ---\n",
  "  duration_ms: 0.198042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: cancellation during reference solving or before reading the stream exposes no retry card\n",
  "ok 74 - cancellation during reference solving or before reading the stream exposes no retry card\n",
  "  ---\n",
  "  duration_ms: 0.162958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: pending result offers a new attempt that binds its saved source and can be independently checked\n",
  "ok 75 - pending result offers a new attempt that binds its saved source and can be independently checked\n",
  "  ---\n",
  "  duration_ms: 0.523917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 4319  - 10/07/2026, 11:43:26 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4319  - 10/07/2026, 11:43:26 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation-stream systemChars=6244 contextChars=0 questionChars=16 historyMessages=0\n",
  "# [Nest] 4319  - 10/07/2026, 11:43:26 PM     LOG [LlmService] [answerWithModel] chunks为空，将使用LLM自身知识回答（无RAG上下文）\n",
  "# [Nest] 4319  - 10/07/2026, 11:43:26 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4319  - 10/07/2026, 11:43:26 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation systemChars=0 contextChars=0 questionChars=1 historyMessages=0\n",
  "# [Nest] 4319  - 10/07/2026, 11:43:26 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldStrictRule=false\n",
  "# [Nest] 4319  - 10/07/2026, 11:43:26 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldNotFoundRule=false\n",
  "# [Nest] 4319  - 10/07/2026, 11:43:26 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsBoundInstruction=false\n",
  "# [Nest] 4319  - 10/07/2026, 11:43:26 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesCount=1\n",
  "# [Nest] 4319  - 10/07/2026, 11:43:26 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesRoles=[\"user\"]\n",
  "# [Nest] 4319  - 10/07/2026, 11:43:26 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] questionChars=1\n",
  "# [Nest] 4319  - 10/07/2026, 11:43:26 PM     LOG [LlmService] [AI_CALL_START] modelId=1 provider=ollama modelCode=synthetic\n",
  "# [Nest] 4319  - 10/07/2026, 11:43:26 PM     LOG [LlmService] [AI_CALL_SUCCESS] modelId=1 provider=ollama modelCode=synthetic statusCode=200 latencyMs=0 responseLength=2\n",
  "# [Nest] 4319  - 10/07/2026, 11:43:26 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# Subtest: 普通教练上下文及模型分别统计，正文与学生标识不入观测\n",
  "ok 76 - 普通教练上下文及模型分别统计，正文与学生标识不入观测\n",
  "  ---\n",
  "  duration_ms: 1.926708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 普通模型非流式与网关流式各记录一次\n",
  "ok 77 - 普通模型非流式与网关流式各记录一次\n",
  "  ---\n",
  "  duration_ms: 0.748834\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 上下文失败仍抛原错，正式任务不被当成普通对话统计\n",
  "ok 78 - 上下文失败仍抛原错，正式任务不被当成普通对话统计\n",
  "  ---\n",
  "  duration_ms: 0.396333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: GLM 按顺序接收全部原图，只识别不解题\n",
  "ok 79 - GLM 按顺序接收全部原图，只识别不解题\n",
  "  ---\n",
  "  duration_ms: 0.789333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 直连识图沿用适配器及独立 60 秒总超时\n",
  "ok 80 - 直连识图沿用适配器及独立 60 秒总超时\n",
  "  ---\n",
  "  duration_ms: 27.431334\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 识图失败安全提示，取消独立统计\n",
  "ok 81 - 识图失败安全提示，取消独立统计\n",
  "  ---\n",
  "  duration_ms: 0.605583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 只读取 chat 原图，拒绝路径穿越、伪图和软链接\n",
  "ok 82 - 只读取 chat 原图，拒绝路径穿越、伪图和软链接\n",
  "  ---\n",
  "  duration_ms: 1.317708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 识图异常向上传递，已停止请求不再发起识图\n",
  "ok 83 - 识图异常向上传递，已停止请求不再发起识图\n",
  "  ---\n",
  "  duration_ms: 0.109958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 4367  - 10/07/2026, 11:43:27 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 4367  - 10/07/2026, 11:43:27 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 4367  - 10/07/2026, 11:43:27 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 4367  - 10/07/2026, 11:43:27 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 4367  - 10/07/2026, 11:43:27 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 4367  - 10/07/2026, 11:43:27 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 4367  - 10/07/2026, 11:43:27 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 4367  - 10/07/2026, 11:43:27 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 4367  - 10/07/2026, 11:43:27 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 4367  - 10/07/2026, 11:43:27 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 4367  - 10/07/2026, 11:43:27 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 4367  - 10/07/2026, 11:43:27 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 4367  - 10/07/2026, 11:43:27 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 4367  - 10/07/2026, 11:43:27 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 4367  - 10/07/2026, 11:43:27 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# Subtest: 项目指令作为受限系统配置传入，不伪装成学生历史消息\n",
  "ok 84 - 项目指令作为受限系统配置传入，不伪装成学生历史消息\n",
  "  ---\n",
  "  duration_ms: 1.81225\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 授权选库去重，每轮刷新背景和指令，保留短指令且过滤禁用项\n",
  "ok 85 - 授权选库去重，每轮刷新背景和指令，保留短指令且过滤禁用项\n",
  "  ---\n",
  "  duration_ms: 0.55575\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 历史按时间恢复、保留用户原话和模型不确定说明，只清理旧引用尾注\n",
  "ok 86 - 历史按时间恢复、保留用户原话和模型不确定说明，只清理旧引用尾注\n",
  "  ---\n",
  "  duration_ms: 0.244084\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 历史有预算，附件空消息保留占位，正式任务不混入普通聊天背景\n",
  "ok 87 - 历史有预算，附件空消息保留占位，正式任务不混入普通聊天背景\n",
  "  ---\n",
  "  duration_ms: 0.316459\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 普通聊天提示词包含教师约定、背景和资料，明确闲聊及教材依据边界\n",
  "ok 88 - 普通聊天提示词包含教师约定、背景和资料，明确闲聊及教材依据边界\n",
  "  ---\n",
  "  duration_ms: 0.092042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 识图选择按同会话及当前轮次边界读取，全文有独立预算，过长时不伪装完整题面\n",
  "ok 89 - 识图选择按同会话及当前轮次边界读取，全文有独立预算，过长时不伪装完整题面\n",
  "  ---\n",
  "  duration_ms: 0.329875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 只接受服务端用户消息 sources 的完整识别快照，附件字段与未完成结果不构成识图证据\n",
  "ok 90 - 只接受服务端用户消息 sources 的完整识别快照，附件字段与未完成结果不构成识图证据\n",
  "  ---\n",
  "  duration_ms: 0.060125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 明确首图指向才查询最初图，从最开始讲新题只使用当前图片\n",
  "ok 91 - 明确首图指向才查询最初图，从最开始讲新题只使用当前图片\n",
  "  ---\n",
  "  duration_ms: 0.684833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 4417  - 10/07/2026, 11:43:29 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4417  - 10/07/2026, 11:43:29 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation-stream systemChars=0 contextChars=0 questionChars=3 historyMessages=0\n",
  "# [Nest] 4417  - 10/07/2026, 11:43:29 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=c9594b43-daf9-48bd-85e5-8e47e9ef99c9 mode=stream provider=ollama modelCode=synthetic stage=request_sent elapsedMs=0\n",
  "# [Nest] 4417  - 10/07/2026, 11:43:29 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=c9594b43-daf9-48bd-85e5-8e47e9ef99c9 mode=stream provider=ollama modelCode=synthetic stage=response_headers elapsedMs=10 status=200\n",
  "# [Nest] 4417  - 10/07/2026, 11:43:29 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=c9594b43-daf9-48bd-85e5-8e47e9ef99c9 mode=stream provider=ollama modelCode=synthetic stage=first_content elapsedMs=11\n",
  "# [Nest] 4417  - 10/07/2026, 11:43:30 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4417  - 10/07/2026, 11:43:30 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation-stream systemChars=0 contextChars=0 questionChars=4 historyMessages=0\n",
  "# [Nest] 4417  - 10/07/2026, 11:43:30 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=26f97558-d6ce-49d9-9d7a-d9dfcb9450bc mode=stream provider=ollama modelCode=synthetic stage=request_sent elapsedMs=0\n",
  "# Subtest: 首段已输出后，回答可以超过首段等待时限继续输出；实际 HTTP 流\n",
  "ok 92 - 首段已输出后，回答可以超过首段等待时限继续输出；实际 HTTP 流\n",
  "  ---\n",
  "  duration_ms: 1218.882916\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 4417  - 10/07/2026, 11:43:30 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=26f97558-d6ce-49d9-9d7a-d9dfcb9450bc mode=stream provider=ollama modelCode=synthetic stage=response_headers elapsedMs=3 status=200\n",
  "# [Nest] 4417  - 10/07/2026, 11:43:30 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=26f97558-d6ce-49d9-9d7a-d9dfcb9450bc mode=stream provider=ollama modelCode=synthetic stage=first_content elapsedMs=3\n",
  "# [Nest] 4417  - 10/07/2026, 11:43:30 PM    WARN [LlmService] {\"event\":\"coach_provider_stream_failed\",\"requestId\":\"26f97558-d6ce-49d9-9d7a-d9dfcb9450bc\",\"provider\":\"ollama\",\"modelCode\":\"synthetic\",\"reason\":\"cancelled\",\"elapsedMs\":5}\n",
  "# Subtest: 直连停止信号关闭实际 HTTP 上游连接\n",
  "ok 93 - 直连停止信号关闭实际 HTTP 上游连接\n",
  "  ---\n",
  "  duration_ms: 6.65325\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 4417  - 10/07/2026, 11:43:30 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4417  - 10/07/2026, 11:43:30 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation-stream systemChars=0 contextChars=0 questionChars=4 historyMessages=0\n",
  "# [Nest] 4417  - 10/07/2026, 11:43:30 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=784bdedd-9111-49c2-9a04-d63dbee2efda mode=stream provider=ollama modelCode=synthetic stage=request_sent elapsedMs=0\n",
  "# Subtest: 网关停止信号关闭实际 HTTP 上游连接\n",
  "ok 94 - 网关停止信号关闭实际 HTTP 上游连接\n",
  "  ---\n",
  "  duration_ms: 2.675125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 4417  - 10/07/2026, 11:43:30 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=784bdedd-9111-49c2-9a04-d63dbee2efda mode=stream provider=ollama modelCode=synthetic stage=response_headers elapsedMs=1 status=200\n",
  "# [Nest] 4417  - 10/07/2026, 11:43:30 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=784bdedd-9111-49c2-9a04-d63dbee2efda mode=stream provider=ollama modelCode=synthetic stage=first_content elapsedMs=1\n",
  "# [Nest] 4417  - 10/07/2026, 11:43:30 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4417  - 10/07/2026, 11:43:30 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation-stream systemChars=0 contextChars=0 questionChars=4 historyMessages=0\n",
  "# [Nest] 4417  - 10/07/2026, 11:43:30 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=f00fa79b-ceaf-405e-90ad-8f7bef9eedf5 mode=stream provider=ollama modelCode=synthetic stage=request_sent elapsedMs=0\n",
  "# Subtest: 消费者结束迭代也关闭上游，不等待总超时\n",
  "ok 95 - 消费者结束迭代也关闭上游，不等待总超时\n",
  "  ---\n",
  "  duration_ms: 33.846167\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 4417  - 10/07/2026, 11:43:30 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=f00fa79b-ceaf-405e-90ad-8f7bef9eedf5 mode=stream provider=ollama modelCode=synthetic stage=response_headers elapsedMs=1 status=200\n",
  "# [Nest] 4417  - 10/07/2026, 11:43:30 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=f00fa79b-ceaf-405e-90ad-8f7bef9eedf5 mode=stream provider=ollama modelCode=synthetic stage=first_content elapsedMs=1\n",
  "# [Nest] 4417  - 10/07/2026, 11:43:30 PM    WARN [LlmService] {\"event\":\"coach_provider_stream_failed\",\"requestId\":\"f00fa79b-ceaf-405e-90ad-8f7bef9eedf5\",\"provider\":\"ollama\",\"modelCode\":\"synthetic\",\"reason\":\"stream_interrupted\",\"elapsedMs\":1}\n",
  "# [Nest] 4417  - 10/07/2026, 11:43:30 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4417  - 10/07/2026, 11:43:30 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation-stream systemChars=0 contextChars=0 questionChars=2 historyMessages=0\n",
  "# [Nest] 4417  - 10/07/2026, 11:43:30 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=28cf80bb-a46d-4abc-ad38-91e6dbbb1488 mode=stream provider=ollama modelCode=synthetic stage=request_sent elapsedMs=0\n",
  "# Subtest: 上游半段后关闭，不能作为完整回答返回\n",
  "ok 96 - 上游半段后关闭，不能作为完整回答返回\n",
  "  ---\n",
  "  duration_ms: 2.411416\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 4417  - 10/07/2026, 11:43:30 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=28cf80bb-a46d-4abc-ad38-91e6dbbb1488 mode=stream provider=ollama modelCode=synthetic stage=response_headers elapsedMs=154 status=200\n",
  "# [Nest] 4417  - 10/07/2026, 11:43:30 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=28cf80bb-a46d-4abc-ad38-91e6dbbb1488 mode=stream provider=ollama modelCode=synthetic stage=first_content elapsedMs=154\n",
  "# Subtest: 配置总期限较长时，首正文不能被适配器默认短期限提前截断\n",
  "ok 97 - 配置总期限较长时，首正文不能被适配器默认短期限提前截断\n",
  "  ---\n",
  "  duration_ms: 154.458958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: PostgreSQL: step 4 requires every correction to belong to the current assessment\n",
  "ok 98 - PostgreSQL: step 4 requires every correction to belong to the current assessment\n",
  "  ---\n",
  "  duration_ms: 124.957417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: five-step evidence: all correction rows missing\n",
  "ok 99 - five-step evidence: all correction rows missing\n",
  "  ---\n",
  "  duration_ms: 2.153291\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: five-step evidence: only some correction rows exist\n",
  "ok 100 - five-step evidence: only some correction rows exist\n",
  "  ---\n",
  "  duration_ms: 0.205166\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: five-step evidence: resolved rows from another assessment do not count\n",
  "ok 101 - five-step evidence: resolved rows from another assessment do not count\n",
  "  ---\n",
  "  duration_ms: 0.165541\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: five-step evidence: invalid snapshot entries cannot be silently filtered away\n",
  "ok 102 - five-step evidence: invalid snapshot entries cannot be silently filtered away\n",
  "  ---\n",
  "  duration_ms: 0.098833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: five-step evidence: null outcome is not all-correct evidence\n",
  "ok 103 - five-step evidence: null outcome is not all-correct evidence\n",
  "  ---\n",
  "  duration_ms: 0.175166\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: five-step evidence: empty result items cannot complete a nonempty quiz\n",
  "ok 104 - five-step evidence: empty result items cannot complete a nonempty quiz\n",
  "  ---\n",
  "  duration_ms: 0.092709\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: five-step evidence: duplicate result items are rejected\n",
  "ok 105 - five-step evidence: duplicate result items are rejected\n",
  "  ---\n",
  "  duration_ms: 0.128875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: five-step evidence: invalid question references cannot disappear from the obligation set\n",
  "ok 106 - five-step evidence: invalid question references cannot disappear from the obligation set\n",
  "  ---\n",
  "  duration_ms: 0.091375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: five-step evidence: unsafe numeric references are rejected\n",
  "ok 107 - five-step evidence: unsafe numeric references are rejected\n",
  "  ---\n",
  "  duration_ms: 0.48675\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: five-step evidence: pending written result blocks even if summary flag is false\n",
  "ok 108 - five-step evidence: pending written result blocks even if summary flag is false\n",
  "  ---\n",
  "  duration_ms: 0.395875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: five-step evidence: outcome for different questions is rejected\n",
  "ok 109 - five-step evidence: outcome for different questions is rejected\n",
  "  ---\n",
  "  duration_ms: 0.166375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: five-step evidence: all correct remains eligible without correction rows\n",
  "ok 110 - five-step evidence: all correct remains eligible without correction rows\n",
  "  ---\n",
  "  duration_ms: 0.237125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: five-step evidence: every same-assessment correction resolved unlocks reflection\n",
  "ok 111 - five-step evidence: every same-assessment correction resolved unlocks reflection\n",
  "  ---\n",
  "  duration_ms: 0.11925\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: five-step evidence: conflicting duplicate corrections remain unresolved\n",
  "ok 112 - five-step evidence: conflicting duplicate corrections remain unresolved\n",
  "  ---\n",
  "  duration_ms: 0.332208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: five-step evidence: retry after missing obligations are repaired succeeds\n",
  "ok 113 - five-step evidence: retry after missing obligations are repaired succeeds\n",
  "  ---\n",
  "  duration_ms: 0.171709\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: five-step evidence: safe projection counts missing corrections\n",
  "ok 114 - five-step evidence: safe projection counts missing corrections\n",
  "  ---\n",
  "  duration_ms: 0.101\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: post-class submission retry repairs a partial wrong-question write without duplicates\n",
  "ok 115 - post-class submission retry repairs a partial wrong-question write without duplicates\n",
  "  ---\n",
  "  duration_ms: 1.152417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: post-class evidence: CAS loser accepts the initialized current-assessment winner without another revision\n",
  "ok 116 - post-class evidence: CAS loser accepts the initialized current-assessment winner without another revision\n",
  "  ---\n",
  "  duration_ms: 0.205625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: PostgreSQL: five-step reflection is atomic, attempt-bound and concurrency safe\n",
  "ok 117 - PostgreSQL: five-step reflection is atomic, attempt-bound and concurrency safe\n",
  "  ---\n",
  "  duration_ms: 95.577417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: reflection: both writes succeed, trimmed answers persist and revision is unchanged\n",
  "ok 118 - reflection: both writes succeed, trimmed answers persist and revision is unchanged\n",
  "  ---\n",
  "  duration_ms: 2.188583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: reflection: failed answer write rolls back the newly created card and retry can save\n",
  "ok 119 - reflection: failed answer write rolls back the newly created card and retry can save\n",
  "  ---\n",
  "  duration_ms: 0.504041\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: reflection: old empty card is incomplete and retry repairs it\n",
  "ok 120 - reflection: old empty card is incomplete and retry repairs it\n",
  "  ---\n",
  "  duration_ms: 0.398541\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: reflection: an exact attempt card wins when both unbound title formats exist\n",
  "ok 121 - reflection: an exact attempt card wins when both unbound title formats exist\n",
  "  ---\n",
  "  duration_ms: 0.151541\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: reflection: a malformed existing answer record is not completion evidence\n",
  "ok 122 - reflection: a malformed existing answer record is not completion evidence\n",
  "  ---\n",
  "  duration_ms: 0.219625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: reflection: identical retry replays the saved card without a second answer record\n",
  "ok 123 - reflection: identical retry replays the saved card without a second answer record\n",
  "  ---\n",
  "  duration_ms: 0.11825\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: reflection: different retry is a conflict, not a false success or overwrite\n",
  "ok 124 - reflection: different retry is a conflict, not a false success or overwrite\n",
  "  ---\n",
  "  duration_ms: 0.2765\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: reflection: concurrent identical requests share one persisted result under serialized transactions\n",
  "ok 125 - reflection: concurrent identical requests share one persisted result under serialized transactions\n",
  "  ---\n",
  "  duration_ms: 0.138375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: reflection: stale learning state is rejected inside the write transaction\n",
  "ok 126 - reflection: stale learning state is rejected inside the write transaction\n",
  "  ---\n",
  "  duration_ms: 0.254292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: reflection: a different round cannot satisfy this five-step attempt\n",
  "ok 127 - reflection: a different round cannot satisfy this five-step attempt\n",
  "  ---\n",
  "  duration_ms: 0.28225\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: reflection: a new five-step card does not claim the coach reflection source round\n",
  "ok 128 - reflection: a new five-step card does not claim the coach reflection source round\n",
  "  ---\n",
  "  duration_ms: 0.112792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: reflection: a legacy five-step card from this attempt remains valid after upgrade\n",
  "ok 129 - reflection: a legacy five-step card from this attempt remains valid after upgrade\n",
  "  ---\n",
  "  duration_ms: 0.069541\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: reflection: a legacy five-step card from an earlier attempt cannot complete this attempt\n",
  "ok 130 - reflection: a legacy five-step card from an earlier attempt cannot complete this attempt\n",
  "  ---\n",
  "  duration_ms: 0.055666\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: isolated acceptance fixture: practice outcome persists and is absent from yesterday\n",
  "ok 131 - isolated acceptance fixture: practice outcome persists and is absent from yesterday # SKIP\n",
  "  ---\n",
  "  duration_ms: 0.4675\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: real HTTP login, role authorization, date validation and private report response\n",
  "ok 132 - real HTTP login, role authorization, date validation and private report response # SKIP\n",
  "  ---\n",
  "  duration_ms: 0.337208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: isolated PostgreSQL: durable progress, cross-day report and learner isolation\n",
  "ok 133 - isolated PostgreSQL: durable progress, cross-day report and learner isolation # SKIP\n",
  "  ---\n",
  "  duration_ms: 0.335666\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: Shanghai dates: today, exact 90 days, invalid dates, future and incomplete ranges\n",
  "ok 134 - Shanghai dates: today, exact 90 days, invalid dates, future and incomplete ranges\n",
  "  ---\n",
  "  duration_ms: 1.43825\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: navigation does not advance evidence; practice success alone awaits reflection\n",
  "ok 135 - navigation does not advance evidence; practice success alone awaits reflection\n",
  "  ---\n",
  "  duration_ms: 0.395334\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: cross-day completion is not backfilled; uploads, handled questions and backlog are separate\n",
  "ok 136 - cross-day completion is not backfilled; uploads, handled questions and backlog are separate\n",
  "  ---\n",
  "  duration_ms: 7.072875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: old mutable states cannot fabricate history or zeros; query failures propagate\n",
  "ok 137 - old mutable states cannot fabricate history or zeros; query failures propagate\n",
  "  ---\n",
  "  duration_ms: 0.687208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: history and coaching state share CAS; exact stored state can be reused by pending dialogue\n",
  "ok 138 - history and coaching state share CAS; exact stored state can be reused by pending dialogue\n",
  "  ---\n",
  "  duration_ms: 0.263208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: practice evidence is independent of completion, chronological and never inferred from navigation\n",
  "ok 139 - practice evidence is independent of completion, chronological and never inferred from navigation\n",
  "  ---\n",
  "  duration_ms: 0.265375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: dialogue requires a terminal assessment; a later failed practice can coexist with completed flow\n",
  "ok 140 - dialogue requires a terminal assessment; a later failed practice can coexist with completed flow\n",
  "  ---\n",
  "  duration_ms: 0.184042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: legacy snapshots accept explicit success, not false flags or completion alone\n",
  "ok 141 - legacy snapshots accept explicit success, not false flags or completion alone\n",
  "  ---\n",
  "  duration_ms: 0.150833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: topic labels prefer curriculum, otherwise use only bounded saved AI labels\n",
  "ok 142 - topic labels prefer curriculum, otherwise use only bounded saved AI labels\n",
  "  ---\n",
  "  duration_ms: 0.51575\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: legacy terminal assessments remain visible without being backdated or hiding confirmed activity\n",
  "ok 143 - legacy terminal assessments remain visible without being backdated or hiding confirmed activity\n",
  "  ---\n",
  "  duration_ms: 0.363667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: submitted five-question sets supply dated practice evidence; navigation and empty assessments do not\n",
  "ok 144 - submitted five-question sets supply dated practice evidence; navigation and empty assessments do not\n",
  "  ---\n",
  "  duration_ms: 0.185416\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: future submissions cannot leak into dated results, and conflicting undated outcomes stay unverified\n",
  "ok 145 - future submissions cannot leak into dated results, and conflicting undated outcomes stay unverified\n",
  "  ---\n",
  "  duration_ms: 0.073125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: guardian wrong summary authorizes before Source and returns unavailable only after an allowed Source failure\n",
  "ok 146 - guardian wrong summary authorizes before Source and returns unavailable only after an allowed Source failure\n",
  "  ---\n",
  "  duration_ms: 2.058875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: Prisma Source groups by wrongCount, not isMastered, across overlapping knowledge points without leaking IDs\n",
  "ok 147 - Prisma Source groups by wrongCount, not isMastered, across overlapping knowledge points without leaking IDs\n",
  "  ---\n",
  "  duration_ms: 7.889834\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: Source fails closed for duplicate wrong-question IDs and unsafe learner refs\n",
  "ok 148 - Source fails closed for duplicate wrong-question IDs and unsafe learner refs\n",
  "  ---\n",
  "  duration_ms: 0.25075\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: guardian wrong summary asks LearningAccess with its dedicated capability\n",
  "ok 149 - guardian wrong summary asks LearningAccess with its dedicated capability\n",
  "  ---\n",
  "  duration_ms: 0.222667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: Handler strips no Source fields: malformed or extra Source output becomes unavailable\n",
  "ok 150 - Handler strips no Source fields: malformed or extra Source output becomes unavailable\n",
  "  ---\n",
  "  duration_ms: 0.113625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: Handler fails closed when a same-name Source result belongs to another learner\n",
  "ok 151 - Handler fails closed when a same-name Source result belongs to another learner\n",
  "  ---\n",
  "  duration_ms: 0.102417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: Source fail-closes malformed question, subject, point, counter and timestamp variants\n",
  "ok 152 - Source fail-closes malformed question, subject, point, counter and timestamp variants\n",
  "  ---\n",
  "  duration_ms: 0.531375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: Source returns current empty set with canonical Clock and does not use isMastered\n",
  "ok 153 - Source returns current empty set with canonical Clock and does not use isMastered\n",
  "  ---\n",
  "  duration_ms: 0.077209\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: Source uses wrongCount, maximum updatedAt, and zh-Hans-CN names for two distinct subjects\n",
  "ok 154 - Source uses wrongCount, maximum updatedAt, and zh-Hans-CN names for two distinct subjects\n",
  "  ---\n",
  "  duration_ms: 0.970875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: Source fail-closes same display names that resolve to different subject or knowledge-point identities\n",
  "ok 155 - Source fail-closes same display names that resolve to different subject or knowledge-point identities\n",
  "  ---\n",
  "  duration_ms: 0.362\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: guardian summary rejects unbound, inactive, and unauditable access without calling Source\n",
  "ok 156 - guardian summary rejects unbound, inactive, and unauditable access without calling Source\n",
  "  ---\n",
  "  duration_ms: 0.348375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: guardian summary denies pending, rejected, and revoked bindings before Source reads\n",
  "ok 157 - guardian summary denies pending, rejected, and revoked bindings before Source reads\n",
  "  ---\n",
  "  duration_ms: 0.584667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: coach action HTTP routes bind only the current student, opaque round/action refs and command context\n",
  "ok 158 - coach action HTTP routes bind only the current student, opaque round/action refs and command context\n",
  "  ---\n",
  "  duration_ms: 0.902334\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: completed lesson reflection creates one durable action, and today-learning reminds only after three missed scheduled days\n",
  "ok 159 - completed lesson reflection creates one durable action, and today-learning reminds only after three missed scheduled days\n",
  "  ---\n",
  "  duration_ms: 10.512833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a reflection cannot be attached to another learner or an unfinished learning round\n",
  "ok 160 - a reflection cannot be attached to another learner or an unfinished learning round\n",
  "  ---\n",
  "  duration_ms: 0.606166\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: learning-core 深路径 import 只减不增（\\#474 依赖边界棘轮）\n",
  "ok 161 - learning-core 深路径 import 只减不增（\\#474 依赖边界棘轮）\n",
  "  ---\n",
  "  duration_ms: 53.664083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a resolved correction records evidence and advances to variant practice through LearningUnit\n",
  "ok 162 - a resolved correction records evidence and advances to variant practice through LearningUnit\n",
  "  ---\n",
  "  duration_ms: 7.950875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: an incorrect correction remains unresolved and asks the learner to retry\n",
  "ok 163 - an incorrect correction remains unresolved and asks the learner to retry\n",
  "  ---\n",
  "  duration_ms: 0.340541\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a correct variant practice returns the learner to a new three-question assessment\n",
  "ok 164 - a correct variant practice returns the learner to a new three-question assessment\n",
  "  ---\n",
  "  duration_ms: 0.875292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 2/3 assessment flows through wrong question, correction and variant practice via one public Interface\n",
  "ok 165 - 2/3 assessment flows through wrong question, correction and variant practice via one public Interface\n",
  "  ---\n",
  "  duration_ms: 1.286959\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: LearningUnit atomically updates a correction, review and evidence, then replays it\n",
  "ok 166 - LearningUnit atomically updates a correction, review and evidence, then replays it\n",
  "  ---\n",
  "  duration_ms: 9.588916\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a changed lifecycle question source blocks the correction before Review or Evidence is written\n",
  "ok 167 - a changed lifecycle question source blocks the correction before Review or Evidence is written\n",
  "  ---\n",
  "  duration_ms: 0.185958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a correction receipt replay revalidates its lifecycle source before reading the legacy answer\n",
  "ok 168 - a correction receipt replay revalidates its lifecycle source before reading the legacy answer\n",
  "  ---\n",
  "  duration_ms: 0.103209\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 首次学习：无历史会话时可标记第一步不适用并进入引导学习\n",
  "ok 169 - 首次学习：无历史会话时可标记第一步不适用并进入引导学习\n",
  "  ---\n",
  "  duration_ms: 0.82275\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 存在历史学习会话时不允许标记第一步不适用\n",
  "ok 170 - 存在历史学习会话时不允许标记第一步不适用\n",
  "  ---\n",
  "  duration_ms: 0.261583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 课前小测未完成不能完成第一步；完成后进入第二步\n",
  "ok 171 - 课前小测未完成不能完成第一步；完成后进入第二步\n",
  "  ---\n",
  "  duration_ms: 0.335375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 越步请求被拒绝\n",
  "ok 172 - 越步请求被拒绝\n",
  "  ---\n",
  "  duration_ms: 0.181375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 乐观并发：revision 不匹配时拒绝并提示刷新\n",
  "ok 173 - 乐观并发：revision 不匹配时拒绝并提示刷新\n",
  "  ---\n",
  "  duration_ms: 0.14375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 引导学习需有教学快照且每个知识点完成理解与应用\n",
  "ok 174 - 引导学习需有教学快照且每个知识点完成理解与应用\n",
  "  ---\n",
  "  duration_ms: 0.444708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 课后小测：简答待判定与错题未订正都会阻断第五步\n",
  "ok 175 - 课后小测：简答待判定与错题未订正都会阻断第五步\n",
  "  ---\n",
  "  duration_ms: 0.637459\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 反思保存成功后第五步完成并落完成时间\n",
  "ok 176 - 反思保存成功后第五步完成并落完成时间\n",
  "  ---\n",
  "  duration_ms: 1.460959\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 刷新/重登录后 read 恢复同一轮进度，不重复建轮\n",
  "ok 177 - 刷新/重登录后 read 恢复同一轮进度，不重复建轮\n",
  "  ---\n",
  "  duration_ms: 0.397167\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 安全投影只暴露步骤与摘要，不含私有对话或原始作答\n",
  "ok 178 - 安全投影只暴露步骤与摘要，不含私有对话或原始作答\n",
  "  ---\n",
  "  duration_ms: 0.630292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=fixture\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=fixture latencyMs=0 responseLength=7\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=fixture\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=fixture latencyMs=0 responseLength=7\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=fixture\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=fixture latencyMs=0 responseLength=7\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=fixture\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=fixture latencyMs=0 responseLength=7\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=fixture\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=fixture latencyMs=0 responseLength=7\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=fixture\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=fixture latencyMs=0 responseLength=8\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=fixture\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=fixture latencyMs=0 responseLength=8\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=fixture\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=fixture latencyMs=0 responseLength=8\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=fixture\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=fixture latencyMs=0 responseLength=8\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [answerWithModel] chunks为空，将使用LLM自身知识回答（无RAG上下文）\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation systemChars=6244 contextChars=0 questionChars=11 historyMessages=1\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldStrictRule=false\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldNotFoundRule=false\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsBoundInstruction=false\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesCount=4\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesRoles=[\"system\",\"user\",\"system\",\"user\"]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] questionChars=11\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [AI_CALL_START] modelId=7 provider=ollama modelCode=fixture\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM    WARN [LlmService] [AI_CALL_FAILED] modelId=7 provider=ollama modelCode=fixture statusCode=0 latencyMs=1\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation-stream systemChars=6244 contextChars=0 questionChars=11 historyMessages=1\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [answerWithModel] chunks为空，将使用LLM自身知识回答（无RAG上下文）\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation systemChars=6374 contextChars=0 questionChars=14 historyMessages=1\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldStrictRule=false\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldNotFoundRule=false\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsBoundInstruction=false\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesCount=4\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesRoles=[\"system\",\"user\",\"system\",\"user\"]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] questionChars=14\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [AI_CALL_START] modelId=7 provider=anthropic modelCode=fixture\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=a220d900-6437-484f-9d07-fc1c89de8df4 mode=chat provider=anthropic modelCode=fixture stage=request_sent elapsedMs=0\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=a220d900-6437-484f-9d07-fc1c89de8df4 mode=chat provider=anthropic modelCode=fixture stage=response_headers elapsedMs=2 status=200\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=a220d900-6437-484f-9d07-fc1c89de8df4 mode=chat provider=anthropic modelCode=fixture stage=response_body elapsedMs=2\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [AI_CALL_SUCCESS] modelId=7 provider=anthropic modelCode=fixture statusCode=200 latencyMs=2 responseLength=4\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [answerWithModel] chunks为空，将使用LLM自身知识回答（无RAG上下文）\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation systemChars=6374 contextChars=0 questionChars=14 historyMessages=3\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldStrictRule=false\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldNotFoundRule=false\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsBoundInstruction=false\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesCount=6\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesRoles=[\"system\",\"user\",\"assistant\",\"user\",\"system\",\"user\"]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] questionChars=14\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [AI_CALL_START] modelId=7 provider=anthropic modelCode=fixture\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=0b5908b6-3bce-4547-8a92-5cbea54d39ff mode=chat provider=anthropic modelCode=fixture stage=request_sent elapsedMs=0\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=0b5908b6-3bce-4547-8a92-5cbea54d39ff mode=chat provider=anthropic modelCode=fixture stage=response_headers elapsedMs=1 status=200\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=0b5908b6-3bce-4547-8a92-5cbea54d39ff mode=chat provider=anthropic modelCode=fixture stage=response_body elapsedMs=1\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [AI_CALL_SUCCESS] modelId=7 provider=anthropic modelCode=fixture statusCode=200 latencyMs=1 responseLength=4\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation-stream systemChars=6374 contextChars=0 questionChars=14 historyMessages=1\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=7c905c3c-ca3f-4cbf-a3f1-7681e7b59ae4 mode=stream provider=anthropic modelCode=fixture stage=request_sent elapsedMs=0\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=7c905c3c-ca3f-4cbf-a3f1-7681e7b59ae4 mode=stream provider=anthropic modelCode=fixture stage=response_headers elapsedMs=1 status=200\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=7c905c3c-ca3f-4cbf-a3f1-7681e7b59ae4 mode=stream provider=anthropic modelCode=fixture stage=first_content elapsedMs=1\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation-stream systemChars=6374 contextChars=0 questionChars=14 historyMessages=3\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=a8cb395a-ed2c-4aba-ac23-b99f1a0222d6 mode=stream provider=anthropic modelCode=fixture stage=request_sent elapsedMs=0\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=a8cb395a-ed2c-4aba-ac23-b99f1a0222d6 mode=stream provider=anthropic modelCode=fixture stage=response_headers elapsedMs=0 status=200\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=a8cb395a-ed2c-4aba-ac23-b99f1a0222d6 mode=stream provider=anthropic modelCode=fixture stage=first_content elapsedMs=1\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [answerWithModel] chunks为空，将使用LLM自身知识回答（无RAG上下文）\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation systemChars=6459 contextChars=0 questionChars=25 historyMessages=3\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldStrictRule=false\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldNotFoundRule=false\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsBoundInstruction=false\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesCount=6\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesRoles=[\"system\",\"user\",\"assistant\",\"user\",\"system\",\"user\"]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] questionChars=25\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [AI_CALL_START] modelId=7 provider=anthropic modelCode=fixture\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=47686cdb-0fcf-4c0a-9f2d-e361ee50818e mode=chat provider=anthropic modelCode=fixture stage=request_sent elapsedMs=0\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=47686cdb-0fcf-4c0a-9f2d-e361ee50818e mode=chat provider=anthropic modelCode=fixture stage=response_headers elapsedMs=1 status=200\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=47686cdb-0fcf-4c0a-9f2d-e361ee50818e mode=chat provider=anthropic modelCode=fixture stage=response_body elapsedMs=1\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [AI_CALL_SUCCESS] modelId=7 provider=anthropic modelCode=fixture statusCode=200 latencyMs=1 responseLength=7\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [answerWithModel] chunks为空，将使用LLM自身知识回答（无RAG上下文）\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=full systemChars=6487 contextChars=0 questionChars=25 historyMessages=3\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldStrictRule=false\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldNotFoundRule=false\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsBoundInstruction=false\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesCount=6\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesRoles=[\"system\",\"user\",\"assistant\",\"user\",\"system\",\"user\"]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] questionChars=25\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [AI_CALL_START] modelId=7 provider=anthropic modelCode=fixture\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=d7cfda3c-ccb0-42cc-95ac-5eec33e1f0c5 mode=chat provider=anthropic modelCode=fixture stage=request_sent elapsedMs=0\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=d7cfda3c-ccb0-42cc-95ac-5eec33e1f0c5 mode=chat provider=anthropic modelCode=fixture stage=response_headers elapsedMs=0 status=200\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=d7cfda3c-ccb0-42cc-95ac-5eec33e1f0c5 mode=chat provider=anthropic modelCode=fixture stage=response_body elapsedMs=1\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [AI_CALL_SUCCESS] modelId=7 provider=anthropic modelCode=fixture statusCode=200 latencyMs=1 responseLength=7\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation-stream systemChars=6459 contextChars=0 questionChars=25 historyMessages=3\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=db505c0e-2435-4dd1-a686-47489611371e mode=stream provider=anthropic modelCode=fixture stage=request_sent elapsedMs=0\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=db505c0e-2435-4dd1-a686-47489611371e mode=stream provider=anthropic modelCode=fixture stage=response_headers elapsedMs=0 status=200\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=db505c0e-2435-4dd1-a686-47489611371e mode=stream provider=anthropic modelCode=fixture stage=first_content elapsedMs=0\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=full-stream systemChars=6487 contextChars=0 questionChars=25 historyMessages=3\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=d7da42fe-a288-451b-bac0-b3f952cb29bc mode=stream provider=anthropic modelCode=fixture stage=request_sent elapsedMs=0\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=d7da42fe-a288-451b-bac0-b3f952cb29bc mode=stream provider=anthropic modelCode=fixture stage=response_headers elapsedMs=0 status=200\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=d7da42fe-a288-451b-bac0-b3f952cb29bc mode=stream provider=anthropic modelCode=fixture stage=first_content elapsedMs=0\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [answerWithModel] chunks为空，将使用LLM自身知识回答（无RAG上下文）\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation systemChars=6398 contextChars=0 questionChars=32 historyMessages=3\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldStrictRule=false\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldNotFoundRule=false\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsBoundInstruction=false\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesCount=6\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesRoles=[\"system\",\"user\",\"assistant\",\"user\",\"system\",\"user\"]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] questionChars=32\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [AI_CALL_START] modelId=7 provider=anthropic modelCode=fixture\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=e1baa809-7621-4904-9775-1fd5b179d5af mode=chat provider=anthropic modelCode=fixture stage=request_sent elapsedMs=0\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=e1baa809-7621-4904-9775-1fd5b179d5af mode=chat provider=anthropic modelCode=fixture stage=response_headers elapsedMs=0 status=200\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=e1baa809-7621-4904-9775-1fd5b179d5af mode=chat provider=anthropic modelCode=fixture stage=response_body elapsedMs=0\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [AI_CALL_SUCCESS] modelId=7 provider=anthropic modelCode=fixture statusCode=200 latencyMs=0 responseLength=7\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [answerWithModel] chunks为空，将使用LLM自身知识回答（无RAG上下文）\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=full systemChars=6426 contextChars=0 questionChars=32 historyMessages=3\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldStrictRule=false\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldNotFoundRule=false\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsBoundInstruction=false\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesCount=6\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesRoles=[\"system\",\"user\",\"assistant\",\"user\",\"system\",\"user\"]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] questionChars=32\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [AI_CALL_START] modelId=7 provider=anthropic modelCode=fixture\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=788eefc2-a06a-4b2b-90e8-c1c07cd4c323 mode=chat provider=anthropic modelCode=fixture stage=request_sent elapsedMs=0\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=788eefc2-a06a-4b2b-90e8-c1c07cd4c323 mode=chat provider=anthropic modelCode=fixture stage=response_headers elapsedMs=0 status=200\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=788eefc2-a06a-4b2b-90e8-c1c07cd4c323 mode=chat provider=anthropic modelCode=fixture stage=response_body elapsedMs=0\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [AI_CALL_SUCCESS] modelId=7 provider=anthropic modelCode=fixture statusCode=200 latencyMs=0 responseLength=7\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation-stream systemChars=6398 contextChars=0 questionChars=32 historyMessages=3\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=774c9d92-daed-4695-ab40-b60d8ac7c2ae mode=stream provider=anthropic modelCode=fixture stage=request_sent elapsedMs=0\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=774c9d92-daed-4695-ab40-b60d8ac7c2ae mode=stream provider=anthropic modelCode=fixture stage=response_headers elapsedMs=1 status=200\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=774c9d92-daed-4695-ab40-b60d8ac7c2ae mode=stream provider=anthropic modelCode=fixture stage=first_content elapsedMs=1\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=full-stream systemChars=6426 contextChars=0 questionChars=32 historyMessages=3\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=aa1100fe-4517-4ae0-9f6b-d4123550caf2 mode=stream provider=anthropic modelCode=fixture stage=request_sent elapsedMs=0\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=aa1100fe-4517-4ae0-9f6b-d4123550caf2 mode=stream provider=anthropic modelCode=fixture stage=response_headers elapsedMs=0 status=200\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=aa1100fe-4517-4ae0-9f6b-d4123550caf2 mode=stream provider=anthropic modelCode=fixture stage=first_content elapsedMs=0\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=fixture\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=fixture latencyMs=0 responseLength=4\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=fixture\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=fixture latencyMs=0 responseLength=17\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=fixture\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=fixture latencyMs=0 responseLength=16\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=fixture\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=fixture latencyMs=0 responseLength=4\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=1 chars=11 sourceFiles=[\"fixture.txt\"]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM    WARN [LlmService] [LLM] deepseek env key failed\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=1 chars=11 sourceFiles=[\"fixture.txt\"]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM    WARN [LlmService] [LLM] DB model fixture failed\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM] No API key available, using synthesized chunk answer\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=1 chars=11 sourceFiles=[\"fixture.txt\"]\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM    WARN [LlmService] [LLM] DB model fixture failed\n",
  "# [Nest] 4718  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM] No API key available, using synthesized chunk answer\n",
  "# Subtest: plain 教练非流式请求保留可交互题卡协议\n",
  "ok 179 - plain 教练非流式请求保留可交互题卡协议\n",
  "  ---\n",
  "  duration_ms: 2.216459\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: material 教练非流式请求保留可交互题卡协议\n",
  "ok 180 - material 教练非流式请求保留可交互题卡协议\n",
  "  ---\n",
  "  duration_ms: 0.243334\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: configured 教练非流式请求保留可交互题卡协议\n",
  "ok 181 - configured 教练非流式请求保留可交互题卡协议\n",
  "  ---\n",
  "  duration_ms: 0.780667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: builtin 教练非流式请求保留可交互题卡协议\n",
  "ok 182 - builtin 教练非流式请求保留可交互题卡协议\n",
  "  ---\n",
  "  duration_ms: 0.28375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: configured-builtin 教练非流式请求保留可交互题卡协议\n",
  "ok 183 - configured-builtin 教练非流式请求保留可交互题卡协议\n",
  "  ---\n",
  "  duration_ms: 0.532\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: plain 教练流式请求保留可交互题卡协议\n",
  "ok 184 - plain 教练流式请求保留可交互题卡协议\n",
  "  ---\n",
  "  duration_ms: 1.100875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: material 教练流式请求保留可交互题卡协议\n",
  "ok 185 - material 教练流式请求保留可交互题卡协议\n",
  "  ---\n",
  "  duration_ms: 0.190417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: configured 教练流式请求保留可交互题卡协议\n",
  "ok 186 - configured 教练流式请求保留可交互题卡协议\n",
  "  ---\n",
  "  duration_ms: 0.152208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: builtin 教练流式请求保留可交互题卡协议\n",
  "ok 187 - builtin 教练流式请求保留可交互题卡协议\n",
  "  ---\n",
  "  duration_ms: 0.343667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: configured-builtin 教练流式请求保留可交互题卡协议\n",
  "ok 188 - configured-builtin 教练流式请求保留可交互题卡协议\n",
  "  ---\n",
  "  duration_ms: 0.296875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: first-image 普通实际请求每轮保留核验提醒与原始历史\n",
  "ok 189 - first-image 普通实际请求每轮保留核验提醒与原始历史\n",
  "  ---\n",
  "  duration_ms: 0.518167\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: first-empty 普通实际请求每轮保留核验提醒与原始历史\n",
  "ok 190 - first-empty 普通实际请求每轮保留核验提醒与原始历史\n",
  "  ---\n",
  "  duration_ms: 0.112125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: follow-up 普通实际请求每轮保留核验提醒与原始历史\n",
  "ok 191 - follow-up 普通实际请求每轮保留核验提醒与原始历史\n",
  "  ---\n",
  "  duration_ms: 0.114416\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: non-coach 普通实际请求每轮保留核验提醒与原始历史\n",
  "ok 192 - non-coach 普通实际请求每轮保留核验提醒与原始历史\n",
  "  ---\n",
  "  duration_ms: 0.082208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: first-image 流式实际请求每轮保留核验提醒与原始历史\n",
  "ok 193 - first-image 流式实际请求每轮保留核验提醒与原始历史\n",
  "  ---\n",
  "  duration_ms: 0.057417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: first-empty 流式实际请求每轮保留核验提醒与原始历史\n",
  "ok 194 - first-empty 流式实际请求每轮保留核验提醒与原始历史\n",
  "  ---\n",
  "  duration_ms: 0.096208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: follow-up 流式实际请求每轮保留核验提醒与原始历史\n",
  "ok 195 - follow-up 流式实际请求每轮保留核验提醒与原始历史\n",
  "  ---\n",
  "  duration_ms: 0.171458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: non-coach 流式实际请求每轮保留核验提醒与原始历史\n",
  "ok 196 - non-coach 流式实际请求每轮保留核验提醒与原始历史\n",
  "  ---\n",
  "  duration_ms: 0.104584\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 首张题图普通直连适配器收到末尾核验提醒\n",
  "ok 197 - 首张题图普通直连适配器收到末尾核验提醒\n",
  "  ---\n",
  "  duration_ms: 0.689458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 首张题图流式直连适配器收到末尾核验提醒\n",
  "ok 198 - 首张题图流式直连适配器收到末尾核验提醒\n",
  "  ---\n",
  "  duration_ms: 0.268958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: Anthropic最终正文普通首次题图保留全部系统规则\n",
  "ok 199 - Anthropic最终正文普通首次题图保留全部系统规则\n",
  "  ---\n",
  "  duration_ms: 1.968292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: Anthropic最终正文普通后续保留全部系统规则\n",
  "ok 200 - Anthropic最终正文普通后续保留全部系统规则\n",
  "  ---\n",
  "  duration_ms: 1.000625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: Anthropic最终正文流式首次题图保留全部系统规则\n",
  "ok 201 - Anthropic最终正文流式首次题图保留全部系统规则\n",
  "  ---\n",
  "  duration_ms: 4.682791\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: Anthropic最终正文流式后续保留全部系统规则\n",
  "ok 202 - Anthropic最终正文流式后续保留全部系统规则\n",
  "  ---\n",
  "  duration_ms: 0.867375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 普通教练非流式完整请求的证据限制优先于诱导教学指令\n",
  "ok 203 - 普通教练非流式完整请求的证据限制优先于诱导教学指令\n",
  "  ---\n",
  "  duration_ms: 1.27425\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 配置教练非流式完整请求的证据限制优先于诱导教学指令\n",
  "ok 204 - 配置教练非流式完整请求的证据限制优先于诱导教学指令\n",
  "  ---\n",
  "  duration_ms: 0.613125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 普通教练流式完整请求的证据限制优先于诱导教学指令\n",
  "ok 205 - 普通教练流式完整请求的证据限制优先于诱导教学指令\n",
  "  ---\n",
  "  duration_ms: 0.389916\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 配置教练流式完整请求的证据限制优先于诱导教学指令\n",
  "ok 206 - 配置教练流式完整请求的证据限制优先于诱导教学指令\n",
  "  ---\n",
  "  duration_ms: 0.280042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 普通教练非流式答案请求优先与题卡介绍一致性传入Anthropic最终正文\n",
  "ok 207 - 普通教练非流式答案请求优先与题卡介绍一致性传入Anthropic最终正文\n",
  "  ---\n",
  "  duration_ms: 0.590083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 配置教练非流式答案请求优先与题卡介绍一致性传入Anthropic最终正文\n",
  "ok 208 - 配置教练非流式答案请求优先与题卡介绍一致性传入Anthropic最终正文\n",
  "  ---\n",
  "  duration_ms: 0.3865\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 普通教练流式答案请求优先与题卡介绍一致性传入Anthropic最终正文\n",
  "ok 209 - 普通教练流式答案请求优先与题卡介绍一致性传入Anthropic最终正文\n",
  "  ---\n",
  "  duration_ms: 0.505541\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 配置教练流式答案请求优先与题卡介绍一致性传入Anthropic最终正文\n",
  "ok 210 - 配置教练流式答案请求优先与题卡介绍一致性传入Anthropic最终正文\n",
  "  ---\n",
  "  duration_ms: 0.258958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 非教练文本含协议标签时不启用题卡提醒（false）\n",
  "ok 211 - 非教练文本含协议标签时不启用题卡提醒（false）\n",
  "  ---\n",
  "  duration_ms: 0.131791\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 非教练文本含协议标签时不启用题卡提醒（true）\n",
  "ok 212 - 非教练文本含协议标签时不启用题卡提醒（true）\n",
  "  ---\n",
  "  duration_ms: 0.051291\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 历史猜测不能在本轮核验中冒充学生过程（false）\n",
  "ok 213 - 历史猜测不能在本轮核验中冒充学生过程（false）\n",
  "  ---\n",
  "  duration_ms: 0.16725\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 历史猜测不能在本轮核验中冒充学生过程（true）\n",
  "ok 214 - 历史猜测不能在本轮核验中冒充学生过程（true）\n",
  "  ---\n",
  "  duration_ms: 0.061417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 平台答错策略不评价学生未展示的思路或猜测偏差（false）\n",
  "ok 215 - 平台答错策略不评价学生未展示的思路或猜测偏差（false）\n",
  "  ---\n",
  "  duration_ms: 0.153708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 平台答错策略不评价学生未展示的思路或猜测偏差（true）\n",
  "ok 216 - 平台答错策略不评价学生未展示的思路或猜测偏差（true）\n",
  "  ---\n",
  "  duration_ms: 0.157375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 模型实际请求保留完整已核对题目上下文（false）\n",
  "ok 217 - 模型实际请求保留完整已核对题目上下文（false）\n",
  "  ---\n",
  "  duration_ms: 0.134292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 模型实际请求保留完整已核对题目上下文（true）\n",
  "ok 218 - 模型实际请求保留完整已核对题目上下文（true）\n",
  "  ---\n",
  "  duration_ms: 0.06\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 默认env模型保留题面与题卡提醒\n",
  "ok 219 - 默认env模型保留题面与题卡提醒\n",
  "  ---\n",
  "  duration_ms: 28.014209\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 默认db模型保留题面与题卡提醒\n",
  "ok 220 - 默认db模型保留题面与题卡提醒\n",
  "  ---\n",
  "  duration_ms: 0.1715\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 4725  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=1 chars=4 sourceFiles=[\"鲁教版七年级上册.pdf\"]\n",
  "# [Nest] 4725  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=student-coach\n",
  "# [Nest] 4725  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=student-coach latencyMs=0 responseLength=17\n",
  "# [Nest] 4725  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=1 chars=5 sourceFiles=[\"教材.pdf\"]\n",
  "# [Nest] 4725  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=configured-coach\n",
  "# [Nest] 4725  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=configured-coach latencyMs=0 responseLength=14\n",
  "# [Nest] 4725  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4725  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=plain-chat\n",
  "# [Nest] 4725  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=plain-chat latencyMs=0 responseLength=21\n",
  "# [Nest] 4725  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 4725  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=1 chars=7 sourceFiles=[\"鲁教版数学.pdf\"]\n",
  "# [Nest] 4725  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=full-stream systemChars=9182 contextChars=28 questionChars=13 historyMessages=0\n",
  "# [Nest] 4725  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=fbe0994f-2da2-4286-b54b-a67994f2a37b mode=stream provider=ollama modelCode=test-model stage=request_sent elapsedMs=0\n",
  "# [Nest] 4725  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=fbe0994f-2da2-4286-b54b-a67994f2a37b mode=stream provider=ollama modelCode=test-model stage=response_headers elapsedMs=1 status=200\n",
  "# [Nest] 4725  - 10/07/2026, 11:43:42 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=fbe0994f-2da2-4286-b54b-a67994f2a37b mode=stream provider=ollama modelCode=test-model stage=first_content elapsedMs=1\n",
  "# Subtest: AI 学习教练通过独立系统提示词驱动选择题和填空题\n",
  "ok 221 - AI 学习教练通过独立系统提示词驱动选择题和填空题\n",
  "  ---\n",
  "  duration_ms: 1.353209\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 已发布的可编辑教练指令会带着当前学科和年级进入模型\n",
  "ok 222 - 已发布的可编辑教练指令会带着当前学科和年级进入模型\n",
  "  ---\n",
  "  duration_ms: 0.17825\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 未选择教材的普通对话不携带系统提示词或教材资料\n",
  "ok 223 - 未选择教材的普通对话不携带系统提示词或教材资料\n",
  "  ---\n",
  "  duration_ms: 0.536291\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 未选择教材的流式普通对话同样不携带系统提示词\n",
  "ok 224 - 未选择教材的流式普通对话同样不携带系统提示词\n",
  "  ---\n",
  "  duration_ms: 0.218458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 学生端直连流式模型实际收到完整 AI 学习教练提示词\n",
  "ok 225 - 学生端直连流式模型实际收到完整 AI 学习教练提示词\n",
  "  ---\n",
  "  duration_ms: 4.426291\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: desktop resumes existing partially collected candidates without reuploading their page\n",
  "ok 226 - desktop resumes existing partially collected candidates without reuploading their page # SKIP\n",
  "  ---\n",
  "  duration_ms: 0.345375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: collected photo session opens from the actual notebook and keeps its existing transcript\n",
  "ok 227 - collected photo session opens from the actual notebook and keeps its existing transcript # SKIP\n",
  "  ---\n",
  "  duration_ms: 0.333959\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: photo four-step private state, concurrent start/edit, attachments and linked legacy refresh\n",
  "ok 228 - photo four-step private state, concurrent start/edit, attachments and linked legacy refresh # SKIP\n",
  "  ---\n",
  "  duration_ms: 0.293125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 4852  - 10/07/2026, 11:43:48 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_first_content\",\"operation\":\"learning_map\",\"traceId\":\"d76bbd9a-b03e-4f1f-93b0-58f120be5c2e\",\"attempt\":1,\"modelId\":9,\"modelCode\":\"deepseek-flash\",\"elapsedMs\":0}\n",
  "# [Nest] 4852  - 10/07/2026, 11:43:48 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"learning_map\",\"traceId\":\"d76bbd9a-b03e-4f1f-93b0-58f120be5c2e\",\"attempt\":1,\"modelId\":9,\"modelCode\":\"deepseek-flash\",\"firstContentMs\":0,\"elapsedMs\":1,\"outcome\":\"incomplete_stream\"}\n",
  "# [Nest] 4852  - 10/07/2026, 11:43:48 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_first_content\",\"operation\":\"learning_map\",\"traceId\":\"70cf5c2d-af1f-4b81-a4f9-a932cce53163\",\"attempt\":1,\"modelId\":9,\"modelCode\":\"deepseek-flash\",\"elapsedMs\":0}\n",
  "# [Nest] 4852  - 10/07/2026, 11:43:48 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"learning_map\",\"traceId\":\"70cf5c2d-af1f-4b81-a4f9-a932cce53163\",\"attempt\":1,\"modelId\":9,\"modelCode\":\"deepseek-flash\",\"firstContentMs\":0,\"elapsedMs\":1,\"outcome\":\"success\"}\n",
  "# [Nest] 4852  - 10/07/2026, 11:43:48 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_first_content\",\"operation\":\"learning_map\",\"traceId\":\"7ff362ee-6747-4cae-9871-af0a9be5d2ee\",\"attempt\":1,\"modelId\":9,\"modelCode\":\"deepseek-flash\",\"elapsedMs\":1}\n",
  "# [Nest] 4852  - 10/07/2026, 11:43:48 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"learning_map\",\"traceId\":\"7ff362ee-6747-4cae-9871-af0a9be5d2ee\",\"attempt\":1,\"modelId\":9,\"modelCode\":\"deepseek-flash\",\"firstContentMs\":1,\"elapsedMs\":1,\"outcome\":\"incomplete_stream\"}\n",
  "# [Nest] 4852  - 10/07/2026, 11:43:48 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_first_content\",\"operation\":\"learning_map\",\"traceId\":\"e903e08b-715f-430e-a216-553ddc485cea\",\"attempt\":1,\"modelId\":9,\"modelCode\":\"deepseek-flash\",\"elapsedMs\":0}\n",
  "# [Nest] 4852  - 10/07/2026, 11:43:48 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"learning_map\",\"traceId\":\"e903e08b-715f-430e-a216-553ddc485cea\",\"attempt\":1,\"modelId\":9,\"modelCode\":\"deepseek-flash\",\"firstContentMs\":0,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 4852  - 10/07/2026, 11:43:48 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_first_content\",\"operation\":\"learning_map\",\"traceId\":\"6507dc31-970b-47d9-a1cc-5c1c42f546d6\",\"attempt\":1,\"modelId\":9,\"modelCode\":\"glm-5.3-flash\",\"elapsedMs\":0}\n",
  "# [Nest] 4852  - 10/07/2026, 11:43:48 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"learning_map\",\"traceId\":\"6507dc31-970b-47d9-a1cc-5c1c42f546d6\",\"attempt\":1,\"modelId\":9,\"modelCode\":\"glm-5.3-flash\",\"firstContentMs\":0,\"elapsedMs\":0,\"outcome\":\"incomplete_stream\"}\n",
  "# [Nest] 4852  - 10/07/2026, 11:43:48 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_first_content\",\"operation\":\"learning_map\",\"traceId\":\"97558351-2d7f-4634-bc9a-fa72ad29f058\",\"attempt\":1,\"modelId\":9,\"modelCode\":\"glm-5.3-flash\",\"elapsedMs\":0}\n",
  "# [Nest] 4852  - 10/07/2026, 11:43:48 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"learning_map\",\"traceId\":\"97558351-2d7f-4634-bc9a-fa72ad29f058\",\"attempt\":1,\"modelId\":9,\"modelCode\":\"glm-5.3-flash\",\"firstContentMs\":0,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 4852  - 10/07/2026, 11:43:48 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_first_content\",\"operation\":\"learning_map\",\"traceId\":\"ac0fdd36-03d0-4d59-8eba-3694c0cef10e\",\"attempt\":1,\"modelId\":9,\"modelCode\":\"glm-5.3-flash\",\"elapsedMs\":0}\n",
  "# [Nest] 4852  - 10/07/2026, 11:43:48 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"learning_map\",\"traceId\":\"ac0fdd36-03d0-4d59-8eba-3694c0cef10e\",\"attempt\":1,\"modelId\":9,\"modelCode\":\"glm-5.3-flash\",\"firstContentMs\":0,\"elapsedMs\":0,\"outcome\":\"incomplete_stream\"}\n",
  "# [Nest] 4852  - 10/07/2026, 11:43:48 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_first_content\",\"operation\":\"learning_map\",\"traceId\":\"674f9a1a-221c-4b47-a920-8bd59421db1f\",\"attempt\":1,\"modelId\":9,\"modelCode\":\"glm-5.3-flash\",\"elapsedMs\":0}\n",
  "# [Nest] 4852  - 10/07/2026, 11:43:48 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"learning_map\",\"traceId\":\"674f9a1a-221c-4b47-a920-8bd59421db1f\",\"attempt\":1,\"modelId\":9,\"modelCode\":\"glm-5.3-flash\",\"firstContentMs\":0,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# Subtest: 同一四步规则适用于错题及独立拍题：阶段提示、消息、两道独立正确停止和反思一致\n",
  "ok 229 - 同一四步规则适用于错题及独立拍题：阶段提示、消息、两道独立正确停止和反思一致\n",
  "  ---\n",
  "  duration_ms: 3.688875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 先收录的拍题从旧错题入口继续时图文、地图、练习、流均拒绝非官方模型\n",
  "ok 230 - 先收录的拍题从旧错题入口继续时图文、地图、练习、流均拒绝非官方模型\n",
  "  ---\n",
  "  duration_ms: 25.493209\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 独立会话保留原校验、请求重放和取消重试规则\n",
  "ok 231 - 独立会话保留原校验、请求重放和取消重试规则\n",
  "  ---\n",
  "  duration_ms: 1.074791\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 复核后旧版讲解的转义换行也不能残留为当前模型上下文，历史只在本人history中可见\n",
  "ok 232 - 复核后旧版讲解的转义换行也不能残留为当前模型上下文，历史只在本人history中可见\n",
  "  ---\n",
  "  duration_ms: 0.365708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 地图流取消不落库，同请求上下文可重新生成\n",
  "ok 233 - 地图流取消不落库，同请求上下文可重新生成\n",
  "  ---\n",
  "  duration_ms: 0.339125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 每条拍题教学模型入口拒绝非官方地址和网关；修复也使用已核验快照\n",
  "ok 234 - 每条拍题教学模型入口拒绝非官方地址和网关；修复也使用已核验快照\n",
  "  ---\n",
  "  duration_ms: 2.711375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: deepseek 拍题chat流缺结束标记不保存，原请求可重试完整回复\n",
  "ok 235 - deepseek 拍题chat流缺结束标记不保存，原请求可重试完整回复\n",
  "  ---\n",
  "  duration_ms: 10.083042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: deepseek 先收录拍题chat流缺结束标记不保存，原请求可重试完整回复\n",
  "ok 236 - deepseek 先收录拍题chat流缺结束标记不保存，原请求可重试完整回复\n",
  "  ---\n",
  "  duration_ms: 0.989916\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: deepseek 拍题map流缺结束标记不保存，原请求可重试完整回复\n",
  "ok 237 - deepseek 拍题map流缺结束标记不保存，原请求可重试完整回复\n",
  "  ---\n",
  "  duration_ms: 2.223875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: deepseek 先收录拍题map流缺结束标记不保存，原请求可重试完整回复\n",
  "ok 238 - deepseek 先收录拍题map流缺结束标记不保存，原请求可重试完整回复\n",
  "  ---\n",
  "  duration_ms: 1.546167\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: zhipu 拍题chat流缺结束标记不保存，原请求可重试完整回复\n",
  "ok 239 - zhipu 拍题chat流缺结束标记不保存，原请求可重试完整回复\n",
  "  ---\n",
  "  duration_ms: 0.930958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: zhipu 先收录拍题chat流缺结束标记不保存，原请求可重试完整回复\n",
  "ok 240 - zhipu 先收录拍题chat流缺结束标记不保存，原请求可重试完整回复\n",
  "  ---\n",
  "  duration_ms: 0.486958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: zhipu 拍题map流缺结束标记不保存，原请求可重试完整回复\n",
  "ok 241 - zhipu 拍题map流缺结束标记不保存，原请求可重试完整回复\n",
  "  ---\n",
  "  duration_ms: 0.822459\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: zhipu 先收录拍题map流缺结束标记不保存，原请求可重试完整回复\n",
  "ok 242 - zhipu 先收录拍题map流缺结束标记不保存，原请求可重试完整回复\n",
  "  ---\n",
  "  duration_ms: 0.61925\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: recognized crop handoff saves the corrected question for the existing four-step learning screen\n",
  "ok 243 - recognized crop handoff saves the corrected question for the existing four-step learning screen # SKIP\n",
  "  ---\n",
  "  duration_ms: 0.32625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"2f1c1191-80b0-46b3-b467-cfebd3449b22\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"6f612e90-198c-43ba-ab48-88eff0a036d1\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":1,\"outcome\":\"success\"}\n",
  "# Subtest: V2 intake uses Flash twice and supplies only source facts to independent calculation\n",
  "ok 244 - V2 intake uses Flash twice and supplies only source facts to independent calculation\n",
  "  ---\n",
  "  duration_ms: 2.17\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"fa15af3e-2c5b-4b20-811a-537039264549\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_page_intake\",\"traceId\":\"abdd21f5-2676-4dbf-8fcd-95e16256e470\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"20df8271-8f86-42c1-8edd-9d20eb0556b4\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"85d89de0-b3ea-4bb6-b0ee-07f8e6d10d44\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"b3f97226-575e-454b-9cfd-337e28c2dd2d\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"b60560e1-d39c-4de0-81a9-21f94b7665dc\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"f85e80d5-2e16-4507-878d-cedbab24421f\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"bab7629e-5389-475e-b509-c9f07ee3a546\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"a96b70aa-d923-4882-bed2-764f5392e948\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"f7bb97ca-1dec-4a23-8439-82768bcf6761\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"gateway_or_internal_failure\"}\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"428f23d3-28d4-4a8c-9e97-cf1fda5ab3d1\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"45922a2f-8c8c-463c-96ff-cecb9a9a0be0\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"005d9edb-e35d-49e7-babf-66301d402eb6\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"901eff9c-d5d7-4a02-b8c1-8d42a90d9937\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"11507490-2a79-495f-a9e2-09f912eda9ba\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"1d7cc440-f0b3-40d3-9fc3-fc1e65a7a1e8\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"0a6d77d9-dd94-4903-8998-5f27d7b355a6\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"d97bc82a-e32e-41e5-948e-fefcb5ee27fc\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"eccdcda1-fc96-4f02-8cf8-9323b6a4028c\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"5e8f3b2b-98e7-4581-b286-6fb1d2fe8e01\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"92dd731b-b763-41cf-b94d-8795fe8b476e\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"9ca4872d-a319-4abd-8e5a-aa0bdae6f73a\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"b2f40be6-501e-4eea-80d9-4e034378265c\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"30702e5f-8ce1-456d-9f5d-b3ffdefe14c9\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"f030e92f-e6c3-4cef-b762-063f405a464f\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"6d649690-9073-4ba1-94aa-e5111e3a873e\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"f8690808-ab00-4ee0-b11f-ff2c2401043c\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"gateway_or_internal_failure\"}\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"df0acb3e-2a32-4f3c-aaad-6aa7ee690bf6\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"gateway_or_internal_failure\"}\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"3fbce980-9339-4567-896e-1de3cd3f720a\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"362de59d-f022-4ec8-96b4-5e5f0455265a\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"f62a3464-4a25-42e8-b0bb-beec5be4253c\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"92415521-2ba7-4946-b178-8ad4cd1783bc\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"3025ad0a-0307-4029-9ee9-8d194c8b4839\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"0329bea6-6a50-4284-a3d2-eba464ddfbf1\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"e5220ea6-5098-446c-b36d-62bc9bcdcfdb\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"36e46609-5e58-4a5b-abb3-c71dbb8decbc\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"21c89c1f-f164-41f8-9df4-0aec7485b24c\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"974a4f2a-46b2-40a3-b5b0-e53f5d595e33\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"89aefb32-9ddb-4cd3-a52c-825ceec47962\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"4d47e447-b61a-4353-8e2a-87583a322b5a\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"1e5b6857-a9d8-4b47-94e4-43ddae6ea6ae\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"3907ab38-eb82-4f21-b295-e0e35cbebdb9\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"7318a05a-d9b8-4a13-b7d2-27bba432baf0\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"920f38e7-4bfc-4505-a1da-9d64f5dc41c0\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"43a94725-91db-4d4f-8d6d-b77f33cf7882\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 4929  - 10/07/2026, 11:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"94bf6add-8db1-448d-bbd0-d9fa4a81dc77\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# Subtest: single full-page V2 path waits for independent reference before returning its card\n",
  "ok 245 - single full-page V2 path waits for independent reference before returning its card\n",
  "  ---\n",
  "  duration_ms: 4.016125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: legacy recognition and subsequent edited-card review retain their original model\n",
  "ok 246 - legacy recognition and subsequent edited-card review retain their original model\n",
  "  ---\n",
  "  duration_ms: 0.322542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: V2 intake preserves original protocol when Flash is absent or inactive\n",
  "ok 247 - V2 intake preserves original protocol when Flash is absent or inactive\n",
  "  ---\n",
  "  duration_ms: 0.354333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: an unapproved Flash destination is rejected before source dispatch\n",
  "ok 248 - an unapproved Flash destination is rejected before source dispatch\n",
  "  ---\n",
  "  duration_ms: 0.299458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: V2 does not bypass an enabled gateway destination restriction\n",
  "ok 249 - V2 does not bypass an enabled gateway destination restriction\n",
  "  ---\n",
  "  duration_ms: 0.172667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: incomplete source keeps its evidence and cannot carry hallucinated references\n",
  "ok 250 - incomplete source keeps its evidence and cannot carry hallucinated references\n",
  "  ---\n",
  "  duration_ms: 0.2635\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: unsolvable independent calculation returns review evidence with source preserved\n",
  "ok 251 - unsolvable independent calculation returns review evidence with source preserved\n",
  "  ---\n",
  "  duration_ms: 0.187458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: aborting after transcription prevents independent dispatch\n",
  "ok 252 - aborting after transcription prevents independent dispatch\n",
  "  ---\n",
  "  duration_ms: 0.342125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: independent malformed, missing-field, control-character and network responses fail without retry\n",
  "ok 253 - independent malformed, missing-field, control-character and network responses fail without retry\n",
  "  ---\n",
  "  duration_ms: 1.256542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: independent choice labels must belong to the source options\n",
  "ok 254 - independent choice labels must belong to the source options\n",
  "  ---\n",
  "  duration_ms: 0.22225\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: independent reference preserves ordinary newlines\n",
  "ok 255 - independent reference preserves ordinary newlines\n",
  "  ---\n",
  "  duration_ms: 0.133916\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: verified intake delimits complete bare cases without changing the source sent for calculation\n",
  "ok 256 - verified intake delimits complete bare cases without changing the source sent for calculation\n",
  "  ---\n",
  "  duration_ms: 0.12525\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: verified intake leaves explicit math, code, nested and incomplete cases unchanged\n",
  "ok 257 - verified intake leaves explicit math, code, nested and incomplete cases unchanged\n",
  "  ---\n",
  "  duration_ms: 0.333792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: manual candidate preserves ordered material from owned pages\n",
  "ok 258 - manual candidate preserves ordered material from owned pages\n",
  "  ---\n",
  "  duration_ms: 0.966292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: manual candidate endpoint forwards caller identity and revision\n",
  "ok 259 - manual candidate endpoint forwards caller identity and revision\n",
  "  ---\n",
  "  duration_ms: 0.18225\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: manual candidate creation checks owned pages and batch revision before persistence\n",
  "ok 260 - manual candidate creation checks owned pages and batch revision before persistence\n",
  "  ---\n",
  "  duration_ms: 0.89875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 4954  - 10/07/2026, 11:43:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_locate\",\"traceId\":\"701723d0-e832-433f-bb6b-75ea48666607\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":2,\"outcome\":\"success\"}\n",
  "# [Nest] 4954  - 10/07/2026, 11:43:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_locate\",\"traceId\":\"c93fb56a-50cd-498d-a281-df1775c4e413\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 4954  - 10/07/2026, 11:43:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_locate\",\"traceId\":\"f7ce1696-1ac3-4245-bea6-bb76192ec1f5\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 4954  - 10/07/2026, 11:43:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_locate\",\"traceId\":\"2c89aa08-0356-4a8d-b82c-e5ac043f56d0\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 4954  - 10/07/2026, 11:43:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_locate\",\"traceId\":\"2c97a048-b33d-4f01-b854-44f362d425ee\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 4954  - 10/07/2026, 11:43:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_locate\",\"traceId\":\"0019b9ab-732d-4ebd-9642-2f90ea63d11a\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# Subtest: photo location sends synthetic image only to approved official endpoints\n",
  "ok 261 - photo location sends synthetic image only to approved official endpoints\n",
  "  ---\n",
  "  duration_ms: 35.75975\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 4954  - 10/07/2026, 11:43:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"32abc464-ae48-4539-af3f-e0dfe095566e\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# Subtest: photo location rejects an unapproved gateway before any image dispatch\n",
  "ok 262 - photo location rejects an unapproved gateway before any image dispatch\n",
  "  ---\n",
  "  duration_ms: 0.969875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: photo edited-card review dispatches with the checked official model snapshot\n",
  "ok 263 - photo edited-card review dispatches with the checked official model snapshot\n",
  "  ---\n",
  "  duration_ms: 0.723333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: photo recognition uses one complete card protocol with evidence in the dispatched example\n",
  "ok 264 - photo recognition uses one complete card protocol with evidence in the dispatched example\n",
  "  ---\n",
  "  duration_ms: 0.627167\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 4954  - 10/07/2026, 11:43:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_page_intake\",\"traceId\":\"24738fa7-ff28-4d68-ab12-0e4356c21bbf\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 4954  - 10/07/2026, 11:43:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_page_intake\",\"traceId\":\"ca006ef8-42c3-412f-ae94-b08cffe62ccf\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 4954  - 10/07/2026, 11:43:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_page_intake\",\"traceId\":\"6b902823-8586-46f6-bcc3-f79e267db6b7\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 4954  - 10/07/2026, 11:43:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_page_intake\",\"traceId\":\"ac6f78cf-dd3a-42bd-9a75-f94c69854f71\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# Subtest: page intake recognizes a confirmed single question in one official model call with the whole image\n",
  "ok 265 - page intake recognizes a confirmed single question in one official model call with the whole image\n",
  "  ---\n",
  "  duration_ms: 3.805834\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 4954  - 10/07/2026, 11:43:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_page_intake\",\"traceId\":\"a0964f7e-7530-453f-911d-236c815854bb\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 4954  - 10/07/2026, 11:43:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_page_intake\",\"traceId\":\"2f60e1c0-c9ed-42ae-85ba-6a908a6f70ad\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 4954  - 10/07/2026, 11:43:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_page_intake\",\"traceId\":\"edd9fc8e-eebc-422a-b041-97f4351b2af3\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 4954  - 10/07/2026, 11:43:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"0b32ea84-d852-41ca-a21f-407f5c5fe399\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 4954  - 10/07/2026, 11:43:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"059bd620-666c-4c60-8c45-71f6e51e5c51\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 4954  - 10/07/2026, 11:43:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"e3046a6e-bbba-4b38-8bc1-8dde41651ff8\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 4954  - 10/07/2026, 11:43:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"a2329c7d-56cd-417a-84f3-efd5ef255dda\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 4954  - 10/07/2026, 11:43:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"fc9d553e-e837-4eb7-ad96-8659851b0443\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 4954  - 10/07/2026, 11:43:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"20f9d941-527e-4cf3-9a67-43ce9e8840e5\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 4954  - 10/07/2026, 11:43:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"55a2780f-736e-4a96-8051-5a757f864679\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 4954  - 10/07/2026, 11:43:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"c16d2b43-58da-45aa-9b6e-b4aa3e8addb3\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 4954  - 10/07/2026, 11:43:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"77710cba-fbce-4b74-8169-51e99264bde8\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 4954  - 10/07/2026, 11:43:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"73a01523-fe94-4ff1-9d16-a8aab47079f9\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# Subtest: page intake returns multiple regions without inventing a single card or another model call\n",
  "ok 266 - page intake returns multiple regions without inventing a single card or another model call\n",
  "  ---\n",
  "  duration_ms: 3.480375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: photo recognition root JSON preserves the evidence gate without a model retry\n",
  "ok 267 - photo recognition root JSON preserves the evidence gate without a model retry\n",
  "  ---\n",
  "  duration_ms: 0.402084\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: photo recognition fenced JSON preserves the evidence gate without a model retry\n",
  "ok 268 - photo recognition fenced JSON preserves the evidence gate without a model retry\n",
  "  ---\n",
  "  duration_ms: 0.297458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: photo recognition missing evidence preserves the evidence gate without a model retry\n",
  "ok 269 - photo recognition missing evidence preserves the evidence gate without a model retry\n",
  "  ---\n",
  "  duration_ms: 0.171\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: photo recognition malformed evidence preserves the evidence gate without a model retry\n",
  "ok 270 - photo recognition malformed evidence preserves the evidence gate without a model retry\n",
  "  ---\n",
  "  duration_ms: 0.174\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: photo recognition split card and evidence preserves the evidence gate without a model retry\n",
  "ok 271 - photo recognition split card and evidence preserves the evidence gate without a model retry\n",
  "  ---\n",
  "  duration_ms: 0.195583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: photo cards reject persisted control characters instead of corrupting math or failing at PostgreSQL\n",
  "ok 272 - photo cards reject persisted control characters instead of corrupting math or failing at PostgreSQL\n",
  "  ---\n",
  "  duration_ms: 0.452\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: source commits and returns while reference owns original budget; next source waits and revisions remain untouched\n",
  "ok 273 - source commits and returns while reference owns original budget; next source waits and revisions remain untouched\n",
  "  ---\n",
  "  duration_ms: 104.055167\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: concurrent source HTTP requests reject before a reference is committed\n",
  "ok 274 - concurrent source HTTP requests reject before a reference is committed\n",
  "  ---\n",
  "  duration_ms: 0.858959\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: two recovery owners submit once; an expired old lease cannot overwrite its replacement\n",
  "ok 275 - two recovery owners submit once; an expired old lease cannot overwrite its replacement\n",
  "  ---\n",
  "  duration_ms: 78.036417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: shutdown aborts provider and leaves the same pending source and deadline for restart\n",
  "ok 276 - shutdown aborts provider and leaves the same pending source and deadline for restart\n",
  "  ---\n",
  "  duration_ms: 78.745875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: cancel rolled back with an edit leaves valid work alive; committed cancellation rejects its late result\n",
  "ok 277 - cancel rolled back with an edit leaves valid work alive; committed cancellation rejects its late result\n",
  "  ---\n",
  "  duration_ms: 1.380917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: recovery beyond the original deadline performs no request and keeps ten-minute admission start\n",
  "ok 278 - recovery beyond the original deadline performs no request and keeps ten-minute admission start\n",
  "  ---\n",
  "  duration_ms: 1.02125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: unsolvable is a reference failure and leaves complete source evidence unchanged\n",
  "ok 279 - unsolvable is a reference failure and leaves complete source evidence unchanged\n",
  "  ---\n",
  "  duration_ms: 0.943583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: source changes or changed protocol reject binding; learner answer and selection do not\n",
  "ok 280 - source changes or changed protocol reject binding; learner answer and selection do not\n",
  "  ---\n",
  "  duration_ms: 77.856042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: incomplete source cannot stage and stale terminal cleanup cannot release a successor budget\n",
  "ok 281 - incomplete source cannot stage and stale terminal cleanup cannot release a successor budget\n",
  "  ---\n",
  "  duration_ms: 0.614583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: synchronous replacement retires only cancelled tasks with fully saved new card and released budget\n",
  "ok 282 - synchronous replacement retires only cancelled tasks with fully saved new card and released budget\n",
  "  ---\n",
  "  duration_ms: 0.780208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: persisted JSON object key order does not change the reference fingerprint\n",
  "ok 283 - persisted JSON object key order does not change the reference fingerprint\n",
  "  ---\n",
  "  duration_ms: 78.137375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: rectangle validation keeps normalized pixel boundaries exact\n",
  "ok 284 - rectangle validation keeps normalized pixel boundaries exact\n",
  "  ---\n",
  "  duration_ms: 0.848458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: location validates the entire result before yielding ordered material\n",
  "ok 285 - location validates the entire result before yielding ordered material\n",
  "  ---\n",
  "  duration_ms: 0.258291\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: explicit thousandth coordinates map deterministically into natural pixels\n",
  "ok 286 - explicit thousandth coordinates map deterministically into natural pixels\n",
  "  ---\n",
  "  duration_ms: 0.096125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: crop keeps ordered material and question pixels from two normalized pages\n",
  "ok 287 - crop keeps ordered material and question pixels from two normalized pages\n",
  "  ---\n",
  "  duration_ms: 7.97175\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: crop preserves a synthetic geometry diagram and both dimension labels before its cross-page question\n",
  "ok 288 - crop preserves a synthetic geometry diagram and both dimension labels before its cross-page question\n",
  "  ---\n",
  "  duration_ms: 110.6425\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: crop preserves a synthetic bar chart and all numeric labels before its cross-page question\n",
  "ok 289 - crop preserves a synthetic bar chart and all numeric labels before its cross-page question\n",
  "  ---\n",
  "  duration_ms: 79.273625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: V2 cropped recognition without Flash retains compact multiple-choice answer normalization\n",
  "ok 290 - V2 cropped recognition without Flash retains compact multiple-choice answer normalization\n",
  "  ---\n",
  "  duration_ms: 5.205458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: V2 teaching rejects a verified ready card with an answer but no analysis\n",
  "ok 291 - V2 teaching rejects a verified ready card with an answer but no analysis\n",
  "  ---\n",
  "  duration_ms: 0.924916\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: V1 teaching retains its existing answer-only card compatibility\n",
  "ok 292 - V1 teaching retains its existing answer-only card compatibility\n",
  "  ---\n",
  "  duration_ms: 0.599625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: durable source-first services preserve PostgreSQL state, ownership and concurrent commands\n",
  "ok 293 - durable source-first services preserve PostgreSQL state, ownership and concurrent commands # SKIP\n",
  "  ---\n",
  "  duration_ms: 0.350333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 5223  - 10/07/2026, 11:43:59 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"6e9d1896-2863-4ca4-b233-912db5d8d460\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":1,\"outcome\":\"success\"}\n",
  "# [Nest] 5223  - 10/07/2026, 11:43:59 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"421b456b-6502-4d1b-9558-bad9f399c8b2\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# Subtest: source returns after one call and persists raw cases separately from rendered cases\n",
  "ok 294 - source returns after one call and persists raw cases separately from rendered cases\n",
  "  ---\n",
  "  duration_ms: 3.210375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 5223  - 10/07/2026, 11:43:59 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_page_intake\",\"traceId\":\"91cf5072-1866-497d-bf2e-42b14069064a\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 5223  - 10/07/2026, 11:43:59 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_page_intake\",\"traceId\":\"1a48d4f5-21ea-4ee9-8aee-bd75b38e0fb2\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 5223  - 10/07/2026, 11:43:59 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"8acce1b9-a1e2-4d5a-9687-11834abe30ad\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 5223  - 10/07/2026, 11:43:59 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"33cd1930-fe1d-4f83-ac31-440cb177a7a1\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 5223  - 10/07/2026, 11:43:59 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"88bbcdc3-a151-41f2-a90c-665a72c1b94a\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 5223  - 10/07/2026, 11:43:59 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"254445ad-1cea-4a55-8224-8820f9b90b6d\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 5223  - 10/07/2026, 11:43:59 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"55db1fc9-c709-4f48-b107-dca8340af363\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 5223  - 10/07/2026, 11:43:59 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"d4e064ce-a485-4370-a041-f2b1d561ff64\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 5223  - 10/07/2026, 11:43:59 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"2c9a26fb-3221-4ce1-a1b5-aaf1896ccf96\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 5223  - 10/07/2026, 11:43:59 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"0ff67f24-7589-4a32-8eea-3b429015631c\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 5223  - 10/07/2026, 11:43:59 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"e822d84a-77ea-4cb7-b41b-cafe17516036\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 5223  - 10/07/2026, 11:43:59 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"4b61e3ba-c936-4957-9092-cfc5775ea46c\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 5223  - 10/07/2026, 11:43:59 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"948a6e51-5e98-4ee6-9df2-c6c7b3c68d37\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 5223  - 10/07/2026, 11:43:59 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"2f478cc5-be62-40d2-8ec4-290ea6a8ffb4\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 5223  - 10/07/2026, 11:43:59 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"b623a367-b181-42f5-9f28-b0d18fef9955\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 5223  - 10/07/2026, 11:43:59 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"4f450aa5-3940-4e45-835e-d6bff2f62d10\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 5223  - 10/07/2026, 11:43:59 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"d8701aa5-4447-4dd4-ba9a-016884b75e76\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 5223  - 10/07/2026, 11:43:59 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"bbe51a9a-1697-4334-8028-351baba15124\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# Subtest: whole-page single returns source without reference; regions do not create source\n",
  "ok 295 - whole-page single returns source without reference; regions do not create source\n",
  "  ---\n",
  "  duration_ms: 3.963958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: model version, endpoint, activity and model identity changes fail before dispatch\n",
  "ok 296 - model version, endpoint, activity and model identity changes fail before dispatch\n",
  "  ---\n",
  "  duration_ms: 0.970542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: source evidence and strict independent protocol retain separate failure meanings\n",
  "ok 297 - source evidence and strict independent protocol retain separate failure meanings\n",
  "  ---\n",
  "  duration_ms: 0.919792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: absence of Flash preserves single-call complete-card fallback\n",
  "ok 298 - absence of Flash preserves single-call complete-card fallback\n",
  "  ---\n",
  "  duration_ms: 0.225\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: missing cropped title cannot be disguised by the readable recovery placeholder\n",
  "ok 299 - missing cropped title cannot be disguised by the readable recovery placeholder\n",
  "  ---\n",
  "  duration_ms: 0.099625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: private persisted photo batches, idempotency and revision\n",
  "ok 300 - private persisted photo batches, idempotency and revision # SKIP\n",
  "  ---\n",
  "  duration_ms: 0.34525\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: explicit collection preserves one teaching session, assigns notebook atomically and replays without duplicates\n",
  "ok 301 - explicit collection preserves one teaching session, assigns notebook atomically and replays without duplicates # SKIP\n",
  "  ---\n",
  "  duration_ms: 0.317792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: partial failure, edited titles, target races, authorization and collection before teaching\n",
  "ok 302 - partial failure, edited titles, target races, authorization and collection before teaching # SKIP\n",
  "  ---\n",
  "  duration_ms: 0.042083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 普通追问忽略模型擅自评估和改写引文，保留讲解（closed=true）\n",
  "ok 303 - 普通追问忽略模型擅自评估和改写引文，保留讲解（closed=true）\n",
  "  ---\n",
  "  duration_ms: 31.372917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 普通追问忽略模型擅自评估和改写引文，保留讲解（closed=false）\n",
  "ok 304 - 普通追问忽略模型擅自评估和改写引文，保留讲解（closed=false）\n",
  "  ---\n",
  "  duration_ms: 0.829125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 普通追问附带评估和 ask 不替换题目或宣布结束\n",
  "ok 305 - 普通追问附带评估和 ask 不替换题目或宣布结束\n",
  "  ---\n",
  "  duration_ms: 0.461334\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 普通追问附带评估和 finish 不替换题目或宣布结束\n",
  "ok 306 - 普通追问附带评估和 finish 不替换题目或宣布结束\n",
  "  ---\n",
  "  duration_ms: 0.357\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 正式提交仍拒绝模型改写本次原话作为评估证据\n",
  "ok 307 - 正式提交仍拒绝模型改写本次原话作为评估证据\n",
  "  ---\n",
  "  duration_ms: 1.092334\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 已评估题补充步骤经真实服务边界保存讲解，不新增作答、不替换题目且可继续追问\n",
  "ok 308 - 已评估题补充步骤经真实服务边界保存讲解，不新增作答、不替换题目且可继续追问\n",
  "  ---\n",
  "  duration_ms: 2.113375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 普通追问的无效讲解字段仍拒绝，不能用去掉评估绕过协议\n",
  "ok 309 - 普通追问的无效讲解字段仍拒绝，不能用去掉评估绕过协议\n",
  "  ---\n",
  "  duration_ms: 1.136958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 已结束题显式 dialogue_chat 仍以 start_practice 开始新题\n",
  "ok 310 - 已结束题显式 dialogue_chat 仍以 start_practice 开始新题\n",
  "  ---\n",
  "  duration_ms: 0.288666\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 已结束题显式 dialogue_start 仍以 start_practice 开始新题\n",
  "ok 311 - 已结束题显式 dialogue_start 仍以 start_practice 开始新题\n",
  "  ---\n",
  "  duration_ms: 0.176542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 普通追问即使模型未给评估但擅自出新题，也不替换当前题\n",
  "ok 312 - 普通追问即使模型未给评估但擅自出新题，也不替换当前题\n",
  "  ---\n",
  "  duration_ms: 0.574375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: photo latency accepts only an owned session and a valid bounded report\n",
  "ok 313 - photo latency accepts only an owned session and a valid bounded report\n",
  "  ---\n",
  "  duration_ms: 2.380125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: photo map and chat forward one trace into model attempts\n",
  "ok 314 - photo map and chat forward one trace into model attempts\n",
  "  ---\n",
  "  duration_ms: 1.097459\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: cancelled photo map records a cancelled model attempt with the same trace\n",
  "ok 315 - cancelled photo map records a cancelled model attempt with the same trace\n",
  "  ---\n",
  "  duration_ms: 0.546167\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: closing a completed map response keeps the server outcome successful\n",
  "ok 316 - closing a completed map response keeps the server outcome successful\n",
  "  ---\n",
  "  duration_ms: 5.18475\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: manual crop: actual HTTP, image cropping and isolated PostgreSQL with deterministic AI substitute\n",
  "ok 317 - manual crop: actual HTTP, image cropping and isolated PostgreSQL with deterministic AI substitute # SKIP\n",
  "  ---\n",
  "  duration_ms: 0.468542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: public enrollment revision replaces two effective mistakes with one while retaining history and fencing old entries\n",
  "ok 318 - public enrollment revision replaces two effective mistakes with one while retaining history and fencing old entries # SKIP\n",
  "  ---\n",
  "  duration_ms: 0.312292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: explicit solve returns a complete private solution without enrolling and rejects a stale revision\n",
  "ok 319 - explicit solve returns a complete private solution without enrolling and rejects a stale revision\n",
  "  ---\n",
  "  duration_ms: 1.571208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: Student chat session provider resolves the Prisma token\n",
  "ok 320 - Student chat session provider resolves the Prisma token\n",
  "  ---\n",
  "  duration_ms: 4.674166\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 配置教练指令选择透传取消信号，且不写入会话状态\n",
  "ok 321 - 配置教练指令选择透传取消信号，且不写入会话状态\n",
  "  ---\n",
  "  duration_ms: 0.164334\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 配置教练在选择指令前已经取消时不调用模型\n",
  "ok 322 - 配置教练在选择指令前已经取消时不调用模型\n",
  "  ---\n",
  "  duration_ms: 0.465459\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: Student wrong-question analysis starts without a custom fetcher provider\n",
  "ok 323 - Student wrong-question analysis starts without a custom fetcher provider\n",
  "  ---\n",
  "  duration_ms: 1.697333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 5607  - 10/07/2026, 11:44:12 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=7 totalChars=6352\n",
  "# [Nest] 5607  - 10/07/2026, 11:44:12 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=7 totalChars=9648\n",
  "# [Nest] 5607  - 10/07/2026, 11:44:12 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=8 totalChars=9664\n",
  "# [Nest] 5607  - 10/07/2026, 11:44:12 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=7 totalChars=6069\n",
  "# [Nest] 5607  - 10/07/2026, 11:44:12 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=7 totalChars=6068\n",
  "# [Nest] 5607  - 10/07/2026, 11:44:12 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=7 totalChars=6053\n",
  "# [Nest] 5607  - 10/07/2026, 11:44:12 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=7 totalChars=17865\n",
  "# [Nest] 5607  - 10/07/2026, 11:44:12 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=7 totalChars=6062\n",
  "# [Nest] 5607  - 10/07/2026, 11:44:12 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=7 totalChars=6352\n",
  "# [Nest] 5607  - 10/07/2026, 11:44:12 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=7 totalChars=9648\n",
  "# [Nest] 5607  - 10/07/2026, 11:44:12 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=8 totalChars=9664\n",
  "# [Nest] 5607  - 10/07/2026, 11:44:12 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=7 totalChars=6069\n",
  "# [Nest] 5607  - 10/07/2026, 11:44:12 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=7 totalChars=6068\n",
  "# [Nest] 5607  - 10/07/2026, 11:44:12 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=7 totalChars=6053\n",
  "# [Nest] 5607  - 10/07/2026, 11:44:12 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=7 totalChars=17865\n",
  "# [Nest] 5607  - 10/07/2026, 11:44:12 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=7 totalChars=6062\n",
  "# [Nest] 5607  - 10/07/2026, 11:44:12 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=7 totalChars=6067\n",
  "# [Nest] 5607  - 10/07/2026, 11:44:12 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=6 totalChars=6000\n",
  "# Subtest: 配置教练非流式入口绑定超出最近12条的服务端题卡\n",
  "ok 324 - 配置教练非流式入口绑定超出最近12条的服务端题卡\n",
  "  ---\n",
  "  duration_ms: 3.391541\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 配置教练非流式入口在历史裁剪后保留完整长题面和选项\n",
  "ok 325 - 配置教练非流式入口在历史裁剪后保留完整长题面和选项\n",
  "  ---\n",
  "  duration_ms: 0.487041\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 配置教练非流式入口拒绝另一会话的同ID题卡且不调用模型\n",
  "ok 326 - 配置教练非流式入口拒绝另一会话的同ID题卡且不调用模型\n",
  "  ---\n",
  "  duration_ms: 0.354416\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 配置教练非流式模型请求保留超12条历史之外的完整图片和题卡\n",
  "ok 327 - 配置教练非流式模型请求保留超12条历史之外的完整图片和题卡\n",
  "  ---\n",
  "  duration_ms: 0.697125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 配置教练非流式图片选择区分最初和最近且不读另一会话\n",
  "ok 328 - 配置教练非流式图片选择区分最初和最近且不读另一会话\n",
  "  ---\n",
  "  duration_ms: 0.549917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 配置教练非流式最近图片未完成时不退回旧图\n",
  "ok 329 - 配置教练非流式最近图片未完成时不退回旧图\n",
  "  ---\n",
  "  duration_ms: 0.361333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 配置教练非流式图片12000预算以内完整保留，超预算不用节选冒充完整题面\n",
  "ok 330 - 配置教练非流式图片12000预算以内完整保留，超预算不用节选冒充完整题面\n",
  "  ---\n",
  "  duration_ms: 0.661375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 配置教练流式入口绑定超出最近12条的服务端题卡\n",
  "ok 331 - 配置教练流式入口绑定超出最近12条的服务端题卡\n",
  "  ---\n",
  "  duration_ms: 1.545875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 配置教练流式入口在历史裁剪后保留完整长题面和选项\n",
  "ok 332 - 配置教练流式入口在历史裁剪后保留完整长题面和选项\n",
  "  ---\n",
  "  duration_ms: 0.507792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 配置教练流式入口拒绝另一会话的同ID题卡且不调用模型\n",
  "ok 333 - 配置教练流式入口拒绝另一会话的同ID题卡且不调用模型\n",
  "  ---\n",
  "  duration_ms: 0.446416\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 配置教练流式模型请求保留超12条历史之外的完整图片和题卡\n",
  "ok 334 - 配置教练流式模型请求保留超12条历史之外的完整图片和题卡\n",
  "  ---\n",
  "  duration_ms: 0.330958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 配置教练流式图片选择区分最初和最近且不读另一会话\n",
  "ok 335 - 配置教练流式图片选择区分最初和最近且不读另一会话\n",
  "  ---\n",
  "  duration_ms: 0.401833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 配置教练流式最近图片未完成时不退回旧图\n",
  "ok 336 - 配置教练流式最近图片未完成时不退回旧图\n",
  "  ---\n",
  "  duration_ms: 0.284542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 配置教练流式图片12000预算以内完整保留，超预算不用节选冒充完整题面\n",
  "ok 337 - 配置教练流式图片12000预算以内完整保留，超预算不用节选冒充完整题面\n",
  "  ---\n",
  "  duration_ms: 0.726584\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 配置教练流式图片快照排除当前轮和之后的消息\n",
  "ok 338 - 配置教练流式图片快照排除当前轮和之后的消息\n",
  "  ---\n",
  "  duration_ms: 0.24525\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 配置教练普通聊天不查题卡，保留原有历史预算\n",
  "ok 339 - 配置教练普通聊天不查题卡，保留原有历史预算\n",
  "  ---\n",
  "  duration_ms: 0.218291\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: published lesson without knowledge points uses the configured textbook, not unrelated materials\n",
  "ok 340 - published lesson without knowledge points uses the configured textbook, not unrelated materials\n",
  "  ---\n",
  "  duration_ms: 0.90925\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: assigned course without a default textbook uses only its project bindings\n",
  "ok 341 - assigned course without a default textbook uses only its project bindings\n",
  "  ---\n",
  "  duration_ms: 0.383417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: inaccessible or unavailable textbooks cannot leak through the course binding\n",
  "ok 342 - inaccessible or unavailable textbooks cannot leak through the course binding\n",
  "  ---\n",
  "  duration_ms: 0.107417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: unassigned unbound lessons, archived lessons and non-student actors are rejected\n",
  "ok 343 - unassigned unbound lessons, archived lessons and non-student actors are rejected\n",
  "  ---\n",
  "  duration_ms: 0.360417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=0 chars=9 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessageStream] 完成: 9 字符\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[11] subject=语文 grade=七年级\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 selectedKnowledgeBaseCount=1\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] selectedKbIds=[11]\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=0 chars=9 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessageStream] 完成: 9 字符\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[11] subject=语文 grade=七年级\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 selectedKnowledgeBaseCount=1\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] selectedKbIds=[11]\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=1 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=1 chars=9 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessageStream] 完成: 9 字符\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[11] subject=语文 grade=七年级\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 selectedKnowledgeBaseCount=1\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] selectedKbIds=[11]\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=1 chars=9 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessageStream] 完成: 9 字符\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[11] subject=语文 grade=七年级\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 selectedKnowledgeBaseCount=1\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] selectedKbIds=[11]\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=0 chars=9 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessageStream] 完成: 9 字符\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[11] subject=语文 grade=七年级\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 selectedKnowledgeBaseCount=1\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] selectedKbIds=[11]\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM    WARN [StudentService] [sendMessage] 选库对话模型调用失败\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM    WARN [StudentService] [sendMessage] 模型 7 调用失败，已切换备用模型 19\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] fallbackUsed=true\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] responseLength=14\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[11] subject=语文 grade=七年级\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 selectedKnowledgeBaseCount=1\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] selectedKbIds=[11]\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=1 totalChars=26\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[11] subject=语文 grade=七年级\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 selectedKnowledgeBaseCount=1\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] selectedKbIds=[11]\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[11] subject=语文 grade=七年级\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 selectedKnowledgeBaseCount=1\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] selectedKbIds=[11]\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[11] subject=语文 grade=七年级\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 selectedKnowledgeBaseCount=1\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] selectedKbIds=[11]\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[11] subject=语文 grade=七年级\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 selectedKnowledgeBaseCount=1\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] selectedKbIds=[11]\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[11] subject=语文 grade=七年级\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 selectedKnowledgeBaseCount=1\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] selectedKbIds=[11]\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=0 chars=9 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [sendMessageStream] 完成: 9 字符\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM    WARN [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=stream_failed elapsedMs=0 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=1 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:15 PM    WARN [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=stream_failed elapsedMs=1 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM    WARN [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=stream_failed elapsedMs=0 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM    WARN [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=stream_failed elapsedMs=0 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=0 chars=9 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessageStream] 完成: 9 字符\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[11] subject=语文 grade=七年级\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 selectedKnowledgeBaseCount=1\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedKbIds=[11]\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[11] subject=语文 grade=七年级\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 selectedKnowledgeBaseCount=1\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedKbIds=[11]\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=0 chars=9 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessageStream] 完成: 9 字符\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=0 chars=9 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessageStream] 完成: 9 字符\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=0 chars=9 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessageStream] 完成: 9 字符\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=0 chars=9 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessageStream] 完成: 9 字符\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM    WARN [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=stream_failed elapsedMs=0 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM    WARN [StudentService] [sendMessage] ordinary_chat_model_failed\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM    WARN [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=stream_failed elapsedMs=0 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] totalLatencyMs=1\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=0 chars=9 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessageStream] 完成: 9 字符\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=0 chars=9 route=direct\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessageStream] 完成: 9 字符\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 5661  - 10/07/2026, 11:44:16 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# Subtest: 未选教材的普通消息直接调用模型，不检索教材也不附加教练提示词\n",
  "ok 344 - 未选教材的普通消息直接调用模型，不检索教材也不附加教练提示词\n",
  "  ---\n",
  "  duration_ms: 2.8125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 未选教材的问候也交给普通模型，而不是本地教练话术\n",
  "ok 345 - 未选教材的问候也交给普通模型，而不是本地教练话术\n",
  "  ---\n",
  "  duration_ms: 0.515625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 未选教材的流式消息直接调用模型，不检索教材也不附加教练提示词\n",
  "ok 346 - 未选教材的流式消息直接调用模型，不检索教材也不附加教练提示词\n",
  "  ---\n",
  "  duration_ms: 0.938958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 选库空检索仍调用模型：你好\n",
  "ok 347 - 选库空检索仍调用模型：你好\n",
  "  ---\n",
  "  duration_ms: 0.312917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 流式选库空检索仍调用模型：你好\n",
  "ok 348 - 流式选库空检索仍调用模型：你好\n",
  "  ---\n",
  "  duration_ms: 0.308167\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 选库空检索仍调用模型：这么快\n",
  "ok 349 - 选库空检索仍调用模型：这么快\n",
  "  ---\n",
  "  duration_ms: 0.22075\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 流式选库空检索仍调用模型：这么快\n",
  "ok 350 - 流式选库空检索仍调用模型：这么快\n",
  "  ---\n",
  "  duration_ms: 0.255541\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 选库空检索仍调用模型：上一句是什么意思？\n",
  "ok 351 - 选库空检索仍调用模型：上一句是什么意思？\n",
  "  ---\n",
  "  duration_ms: 0.314458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 流式选库空检索仍调用模型：上一句是什么意思？\n",
  "ok 352 - 流式选库空检索仍调用模型：上一句是什么意思？\n",
  "  ---\n",
  "  duration_ms: 0.758125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 选库空检索仍调用模型：讲一个教材外的科学例子\n",
  "ok 353 - 选库空检索仍调用模型：讲一个教材外的科学例子\n",
  "  ---\n",
  "  duration_ms: 0.446959\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 流式选库空检索仍调用模型：讲一个教材外的科学例子\n",
  "ok 354 - 流式选库空检索仍调用模型：讲一个教材外的科学例子\n",
  "  ---\n",
  "  duration_ms: 0.320125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 选库对话模型失败返回可重试提示，不冒充教材无内容\n",
  "ok 355 - 选库对话模型失败返回可重试提示，不冒充教材无内容\n",
  "  ---\n",
  "  duration_ms: 0.376333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 普通对话主模型过载时切换到下一位可用老师，并保存新的选择\n",
  "ok 356 - 普通对话主模型过载时切换到下一位可用老师，并保存新的选择\n",
  "  ---\n",
  "  duration_ms: 0.230791\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 选库普通聊天不会因后台配置而隐式转入配置教练\n",
  "ok 357 - 选库普通聊天不会因后台配置而隐式转入配置教练\n",
  "  ---\n",
  "  duration_ms: 2.808417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 配置教练的历史清理不删除学生提到引用来源的原话\n",
  "ok 358 - 配置教练的历史清理不删除学生提到引用来源的原话\n",
  "  ---\n",
  "  duration_ms: 0.273708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 默认日志和学生成功响应不携带合成敏感标记\n",
  "ok 359 - 默认日志和学生成功响应不携带合成敏感标记\n",
  "  ---\n",
  "  duration_ms: 0.312875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 选库连续对话每轮携带背景和上一轮消息\n",
  "ok 360 - 选库连续对话每轮携带背景和上一轮消息\n",
  "  ---\n",
  "  duration_ms: 0.404958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 教师指令和历史在普通连续对话中一起传给模型\n",
  "ok 361 - 教师指令和历史在普通连续对话中一起传给模型\n",
  "  ---\n",
  "  duration_ms: 0.433417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 教师指令和历史在流式连续对话中一起传给模型\n",
  "ok 362 - 教师指令和历史在流式连续对话中一起传给模型\n",
  "  ---\n",
  "  duration_ms: 0.553291\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 普通流中途失败不重调模型、保存半段但不标成功\n",
  "ok 363 - 普通流中途失败不重调模型、保存半段但不标成功\n",
  "  ---\n",
  "  duration_ms: 0.262958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 停止传到模型并阻止完成落库\n",
  "ok 364 - 停止传到模型并阻止完成落库\n",
  "  ---\n",
  "  duration_ms: 0.531625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: HTTP 断开经 LearningUnit 路由与兼容适配传到普通聊天模型，响应不再写完成事件\n",
  "ok 365 - HTTP 断开经 LearningUnit 路由与兼容适配传到普通聊天模型，响应不再写完成事件\n",
  "  ---\n",
  "  duration_ms: 484.491625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 只有空白的流式回复保存失败过程，不记成功回答\n",
  "ok 366 - 只有空白的流式回复保存失败过程，不记成功回答\n",
  "  ---\n",
  "  duration_ms: 0.332792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 识图结果交给选择的老师，识图失败不继续无图回答 streaming=false\n",
  "ok 367 - 识图结果交给选择的老师，识图失败不继续无图回答 streaming=false\n",
  "  ---\n",
  "  duration_ms: 0.520583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 识图结果交给选择的老师，识图失败不继续无图回答 streaming=true\n",
  "ok 368 - 识图结果交给选择的老师，识图失败不继续无图回答 streaming=true\n",
  "  ---\n",
  "  duration_ms: 0.231458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 同会话后续追问重读服务端识图快照，保留用户原话 streaming=false withKb=false\n",
  "ok 369 - 同会话后续追问重读服务端识图快照，保留用户原话 streaming=false withKb=false\n",
  "  ---\n",
  "  duration_ms: 1.0655\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 同会话后续追问重读服务端识图快照，保留用户原话 streaming=false withKb=true\n",
  "ok 370 - 同会话后续追问重读服务端识图快照，保留用户原话 streaming=false withKb=true\n",
  "  ---\n",
  "  duration_ms: 0.496416\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 同会话后续追问重读服务端识图快照，保留用户原话 streaming=true withKb=false\n",
  "ok 371 - 同会话后续追问重读服务端识图快照，保留用户原话 streaming=true withKb=false\n",
  "  ---\n",
  "  duration_ms: 0.392125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 同会话后续追问重读服务端识图快照，保留用户原话 streaming=true withKb=true\n",
  "ok 372 - 同会话后续追问重读服务端识图快照，保留用户原话 streaming=true withKb=true\n",
  "  ---\n",
  "  duration_ms: 0.25675\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 图片识别完成后回答失败仍保存快照，刷新后可追问；识别失败不留成功快照\n",
  "ok 373 - 图片识别完成后回答失败仍保存快照，刷新后可追问；识别失败不留成功快照\n",
  "  ---\n",
  "  duration_ms: 0.661959\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 停止发生在识别成功之后仍可刷新读取该图，非流式模型失败也保留快照\n",
  "ok 374 - 停止发生在识别成功之后仍可刷新读取该图，非流式模型失败也保留快照\n",
  "  ---\n",
  "  duration_ms: 1.215292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 超过12条历史后仍可选择最初题图，完整条件不按1500字截断，新图不覆盖首图\n",
  "ok 375 - 超过12条历史后仍可选择最初题图，完整条件不按1500字截断，新图不覆盖首图\n",
  "  ---\n",
  "  duration_ms: 1.513625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 客户端伪造的识别快照不能变成已读题图\n",
  "ok 376 - 客户端伪造的识别快照不能变成已读题图\n",
  "  ---\n",
  "  duration_ms: 0.248709\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 讲新题要求从最开始一步讲不绑定旧首图 streaming=false\n",
  "ok 377 - 讲新题要求从最开始一步讲不绑定旧首图 streaming=false\n",
  "  ---\n",
  "  duration_ms: 0.339958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 讲新题要求从最开始一步讲不绑定旧首图 streaming=true\n",
  "ok 378 - 讲新题要求从最开始一步讲不绑定旧首图 streaming=true\n",
  "  ---\n",
  "  duration_ms: 0.238834\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 报告工具判断为普通聊天后，非流式入口仍使用原普通模型路径\n",
  "ok 379 - 报告工具判断为普通聊天后，非流式入口仍使用原普通模型路径\n",
  "  ---\n",
  "  duration_ms: 0.208125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: upload recognition reads the original picture into the GPT/Kimi coach without calling OCR\n",
  "ok 380 - upload recognition reads the original picture into the GPT/Kimi coach without calling OCR\n",
  "  ---\n",
  "  duration_ms: 4.808959\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: streamed upload persists a private draft only after the recognized card is complete\n",
  "ok 381 - streamed upload persists a private draft only after the recognized card is complete\n",
  "  ---\n",
  "  duration_ms: 1.335333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: stream endpoint forwards display previews before the final card without raw model deltas\n",
  "ok 382 - stream endpoint forwards display previews before the final card without raw model deltas\n",
  "  ---\n",
  "  duration_ms: 1.211333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: an interrupted preview never creates a draft or source image\n",
  "ok 383 - an interrupted preview never creates a draft or source image\n",
  "  ---\n",
  "  duration_ms: 1.009333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 学习地图流在展示片段后才发送已保存的最终快照\n",
  "ok 384 - 学习地图流在展示片段后才发送已保存的最终快照\n",
  "  ---\n",
  "  duration_ms: 0.279542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 精简识别卡必须由教练生成完整讲解，不能把短提示当解析\n",
  "ok 385 - 精简识别卡必须由教练生成完整讲解，不能把短提示当解析\n",
  "  ---\n",
  "  duration_ms: 1.358709\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: confirmation accepts 0 prepared variants without creating an empty training set\n",
  "ok 386 - confirmation accepts 0 prepared variants without creating an empty training set\n",
  "  ---\n",
  "  duration_ms: 0.880625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: confirmation accepts 5 prepared variants without creating an empty training set\n",
  "ok 387 - confirmation accepts 5 prepared variants without creating an empty training set\n",
  "  ---\n",
  "  duration_ms: 0.390125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: only a complete five-question submission can mark the uploaded wrong question mastered\n",
  "ok 388 - only a complete five-question submission can mark the uploaded wrong question mastered\n",
  "  ---\n",
  "  duration_ms: 0.552667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a partial five-question submission is rejected before changing training state\n",
  "ok 389 - a partial five-question submission is rejected before changing training state\n",
  "  ---\n",
  "  duration_ms: 0.368292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: closing the upload stream aborts its recognition request and removes staging image\n",
  "ok 390 - closing the upload stream aborts its recognition request and removes staging image\n",
  "  ---\n",
  "  duration_ms: 8.215333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 校正的选项、标准答案和原作答一致写入题库及辅导上下文\n",
  "ok 391 - 校正的选项、标准答案和原作答一致写入题库及辅导上下文\n",
  "  ---\n",
  "  duration_ms: 0.468583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 缺选项草稿可补齐，未补齐不能入库；无编辑不调用模型\n",
  "ok 392 - 缺选项草稿可补齐，未补齐不能入库；无编辑不调用模型\n",
  "  ---\n",
  "  duration_ms: 0.426959\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 无效核对输入不写库：{\"options\":[{\"label\":\"A\",\"content\":\"\"},{\"label\":\"B\",\"content\":\"b\"}]}\n",
  "ok 393 - 无效核对输入不写库：{\"options\":[{\"label\":\"A\",\"content\":\"\"},{\"label\":\"B\",\"content\":\"b\"}]}\n",
  "  ---\n",
  "  duration_ms: 0.075292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 无效核对输入不写库：{\"options\":[{\"label\":\"A\",\"content\":\"a\"},{\"label\":\"A\",\"content\":\"b\"}]}\n",
  "ok 394 - 无效核对输入不写库：{\"options\":[{\"label\":\"A\",\"content\":\"a\"},{\"label\":\"A\",\"content\":\"b\"}]}\n",
  "  ---\n",
  "  duration_ms: 0.050125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 无效核对输入不写库：{\"options\":[{\"label\":\"A\",\"content\":\"a\"}]}\n",
  "ok 395 - 无效核对输入不写库：{\"options\":[{\"label\":\"A\",\"content\":\"a\"}]}\n",
  "  ---\n",
  "  duration_ms: 0.093584\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 无效核对输入不写库：{\"userAnswer\":\"C\"}\n",
  "ok 396 - 无效核对输入不写库：{\"userAnswer\":\"C\"}\n",
  "  ---\n",
  "  duration_ms: 0.064834\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 无效核对输入不写库：{\"userAnswer\":\"A,B\"}\n",
  "ok 397 - 无效核对输入不写库：{\"userAnswer\":\"A,B\"}\n",
  "  ---\n",
  "  duration_ms: 0.057041\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 无效核对输入不写库：{\"title\":\"\"}\n",
  "ok 398 - 无效核对输入不写库：{\"title\":\"\"}\n",
  "  ---\n",
  "  duration_ms: 0.112875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 核验失败保留草稿，未抢占或创建题目\n",
  "ok 399 - 核验失败保留草稿，未抢占或创建题目\n",
  "  ---\n",
  "  duration_ms: 0.195625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 多选原作答和正确选项标记不会按单选处理\n",
  "ok 400 - 多选原作答和正确选项标记不会按单选处理\n",
  "  ---\n",
  "  duration_ms: 0.145667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 旧短提示地图重新生成且保留对话与阶段（stream=false）\n",
  "ok 401 - 旧短提示地图重新生成且保留对话与阶段（stream=false）\n",
  "  ---\n",
  "  duration_ms: 0.421084\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 旧短提示地图重新生成且保留对话与阶段（stream=true）\n",
  "ok 402 - 旧短提示地图重新生成且保留对话与阶段（stream=true）\n",
  "  ---\n",
  "  duration_ms: 0.439792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 追问流先展示后保存，断流不改变对话（failure=false）\n",
  "ok 403 - 追问流先展示后保存，断流不改变对话（failure=false）\n",
  "  ---\n",
  "  duration_ms: 0.482042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 追问流先展示后保存，断流不改变对话（failure=true）\n",
  "ok 404 - 追问流先展示后保存，断流不改变对话（failure=true）\n",
  "  ---\n",
  "  duration_ms: 0.069916\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_first_content\",\"operation\":\"learning_map\",\"traceId\":\"b346a962-bbef-4d13-a4cd-9d036b9e8137\",\"attempt\":1,\"modelId\":1,\"modelCode\":\"glm-5.3-flash\",\"elapsedMs\":0}\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"learning_map\",\"traceId\":\"b346a962-bbef-4d13-a4cd-9d036b9e8137\",\"attempt\":1,\"modelId\":1,\"modelCode\":\"glm-5.3-flash\",\"firstContentMs\":0,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM    WARN [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_guidance_repair\",\"traceId\":\"15ab09a9-8f93-446a-b7bb-5c84d88292c3\",\"phase\":\"guide\",\"reason\":\"invalid_json\",\"modelId\":9}\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"15ab09a9-8f93-446a-b7bb-5c84d88292c3\",\"attempt\":1,\"modelId\":9,\"elapsedMs\":1,\"outcome\":\"success_text_fallback\"}\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"ce1d4d5d-a823-4cb9-9a2f-1d535d0230d1\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"upstream_timeout\",\"upstreamStatus\":504}\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"ce1d4d5d-a823-4cb9-9a2f-1d535d0230d1\",\"attempt\":2,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition\",\"traceId\":\"6ce6dc98-b098-4485-8287-b53ae8763b04\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition\",\"traceId\":\"97502a92-8ac0-4ca7-a160-886a27302ee6\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition\",\"traceId\":\"a0e73604-c91d-4674-93c0-112a30c08d00\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":0,\"outcome\":\"upstream_http\",\"upstreamStatus\":400}\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition\",\"traceId\":\"18d4fe3b-3ec8-44cc-82cf-76b8dfd63099\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition\",\"traceId\":\"13a1d018-4920-4569-8ebe-83c39560d4bb\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition\",\"traceId\":\"307117b6-ecbe-4259-9e1d-4172cac99249\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition\",\"traceId\":\"e4c4858b-6da2-4842-b094-4ea24ea2631e\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition\",\"traceId\":\"5e133bac-3adb-4ad8-bdc1-4543c6445751\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition\",\"traceId\":\"f677b1bb-7a38-47b9-b4aa-998ade875dd2\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":9,\"outcome\":\"success\"}\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition\",\"traceId\":\"9625aa8b-eeaa-4526-b134-22fd9655a8b3\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition\",\"traceId\":\"16329433-6451-4cde-a163-8be73e2caada\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":0,\"outcome\":\"empty_content\",\"upstreamStatus\":200}\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition\",\"traceId\":\"b063961e-31a6-48aa-bfa9-eafd45060fc9\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition\",\"traceId\":\"57725f73-750c-459b-a3bc-549140dcedef\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition\",\"traceId\":\"5777e5b2-5db5-409a-b431-aca13dc47bbf\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition\",\"traceId\":\"1344d86b-1618-4c68-b994-f622fe1daf90\",\"attempt\":1,\"modelId\":6,\"elapsedMs\":0,\"outcome\":\"cancelled\"}\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5802  - 10/07/2026, 11:44:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition\",\"traceId\":\"78986230-fe2f-4cc9-b31e-9c5a0dd5386c\",\"attempt\":1,\"modelId\":6,\"elapsedMs\":0,\"outcome\":\"cancelled\"}\n",
  "# Subtest: 简单错题地图只保留必要步骤和具体错因，复杂题仍保留分段\n",
  "ok 405 - 简单错题地图只保留必要步骤和具体错因，复杂题仍保留分段\n",
  "  ---\n",
  "  duration_ms: 1.814375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 简单错题的流式旧标题输出在保存前压缩为两段\n",
  "ok 406 - 简单错题的流式旧标题输出在保存前压缩为两段\n",
  "  ---\n",
  "  duration_ms: 0.76725\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 图片识别只记录已选 GLM Flash 的一次尝试，且不记录题目、凭据或上游错误正文\n",
  "ok 407 - 图片识别只记录已选 GLM Flash 的一次尝试，且不记录题目、凭据或上游错误正文\n",
  "  ---\n",
  "  duration_ms: 29.273584\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: wrong-question analysis uses the configured Gateway alias and scopes the record to its learner\n",
  "ok 408 - wrong-question analysis uses the configured Gateway alias and scopes the record to its learner\n",
  "  ---\n",
  "  duration_ms: 0.586583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: wrong-question analysis rejects another learner record before calling AI\n",
  "ok 409 - wrong-question analysis rejects another learner record before calling AI\n",
  "  ---\n",
  "  duration_ms: 0.323875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 互动辅导可使用已启用的 DeepSeek 文本模型，并安全降级可读但非 JSON 的回复\n",
  "ok 410 - 互动辅导可使用已启用的 DeepSeek 文本模型，并安全降级可读但非 JSON 的回复\n",
  "  ---\n",
  "  duration_ms: 1.086625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 互动辅导的网关首选模型失败时，会继续尝试下一个已启用模型\n",
  "ok 411 - 互动辅导的网关首选模型失败时，会继续尝试下一个已启用模型\n",
  "  ---\n",
  "  duration_ms: 0.484958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: Student V1 HTTP adapter delegates wrong-question analysis to the dedicated deep module\n",
  "ok 412 - Student V1 HTTP adapter delegates wrong-question analysis to the dedicated deep module\n",
  "  ---\n",
  "  duration_ms: 0.661167\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uploaded image recognition selects a tested GLM Flash model instead of the first unrelated active model\n",
  "ok 413 - uploaded image recognition selects a tested GLM Flash model instead of the first unrelated active model\n",
  "  ---\n",
  "  duration_ms: 0.346084\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uploaded image recognition reuses the configured GPT/Kimi model endpoint when no Gateway alias exists\n",
  "ok 414 - uploaded image recognition reuses the configured GPT/Kimi model endpoint when no Gateway alias exists\n",
  "  ---\n",
  "  duration_ms: 0.682583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uploaded coach uses the standard proxy-aware transport used by ordinary student chat\n",
  "ok 415 - uploaded coach uses the standard proxy-aware transport used by ordinary student chat\n",
  "  ---\n",
  "  duration_ms: 0.347333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uploaded image recognition exposes a safe 503 diagnostic when the model endpoint rejects the request\n",
  "ok 416 - uploaded image recognition exposes a safe 503 diagnostic when the model endpoint rejects the request\n",
  "  ---\n",
  "  duration_ms: 0.464417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uploaded image recognition accepts a valid JSON card wrapped in model prose and a code fence\n",
  "ok 417 - uploaded image recognition accepts a valid JSON card wrapped in model prose and a code fence\n",
  "  ---\n",
  "  duration_ms: 0.225875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uploaded image recognition retries once with a compact JSON instruction after an incomplete model reply\n",
  "ok 418 - uploaded image recognition retries once with a compact JSON instruction after an incomplete model reply\n",
  "  ---\n",
  "  duration_ms: 0.248458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uploaded image recognition returns the reviewable card without waiting for variant generation\n",
  "ok 419 - uploaded image recognition returns the reviewable card without waiting for variant generation\n",
  "  ---\n",
  "  duration_ms: 0.20675\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uploaded image recognition prefers the complete card over an earlier reasoning JSON object\n",
  "ok 420 - uploaded image recognition prefers the complete card over an earlier reasoning JSON object\n",
  "  ---\n",
  "  duration_ms: 0.201333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uploaded image recognition selects GLM Flash directly and leaves enough output for a complete card\n",
  "ok 421 - uploaded image recognition selects GLM Flash directly and leaves enough output for a complete card\n",
  "  ---\n",
  "  duration_ms: 0.206167\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uploaded image recognition sends a real first-content signal before the final validated card\n",
  "ok 422 - uploaded image recognition sends a real first-content signal before the final validated card\n",
  "  ---\n",
  "  duration_ms: 8.874083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: streaming recognition retries once when the streamed JSON is incomplete\n",
  "ok 423 - streaming recognition retries once when the streamed JSON is incomplete\n",
  "  ---\n",
  "  duration_ms: 0.458625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uploaded image recognition turns empty provider content into a safe 503 instead of a 500\n",
  "ok 424 - uploaded image recognition turns empty provider content into a safe 503 instead of a 500\n",
  "  ---\n",
  "  duration_ms: 0.498\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uploaded choice recognition preserves available options including incomplete editable drafts\n",
  "ok 425 - uploaded choice recognition preserves available options including incomplete editable drafts\n",
  "  ---\n",
  "  duration_ms: 0.3325\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 校正题面的标准答案核验：{\"solvable\":true,\"correctAnswer\":\"A\",\"analysis\":\"重新求解依据\"}\n",
  "ok 426 - 校正题面的标准答案核验：{\"solvable\":true,\"correctAnswer\":\"A\",\"analysis\":\"重新求解依据\"}\n",
  "  ---\n",
  "  duration_ms: 0.207042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 校正题面的标准答案核验：{\"solvable\":true,\"correctAnswer\":\"Z\",\"analysis\":\"无效标签\"}\n",
  "ok 427 - 校正题面的标准答案核验：{\"solvable\":true,\"correctAnswer\":\"Z\",\"analysis\":\"无效标签\"}\n",
  "  ---\n",
  "  duration_ms: 0.103542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 校正题面的标准答案核验：{\"solvable\":false,\"correctAnswer\":\"A\",\"analysis\":\"条件不足\"}\n",
  "ok 428 - 校正题面的标准答案核验：{\"solvable\":false,\"correctAnswer\":\"A\",\"analysis\":\"条件不足\"}\n",
  "  ---\n",
  "  duration_ms: 0.123334\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 追问兼容流必须正常结束，不能将EOF当作完成（completed=false）\n",
  "ok 429 - 追问兼容流必须正常结束，不能将EOF当作完成（completed=false）\n",
  "  ---\n",
  "  duration_ms: 0.544209\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 追问兼容流必须正常结束，不能将EOF当作完成（completed=true）\n",
  "ok 430 - 追问兼容流必须正常结束，不能将EOF当作完成（completed=true）\n",
  "  ---\n",
  "  duration_ms: 0.308667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uploaded recognition cancellation before-content reaches the gateway and never repairs or completes\n",
  "ok 431 - uploaded recognition cancellation before-content reaches the gateway and never repairs or completes\n",
  "  ---\n",
  "  duration_ms: 0.261333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uploaded recognition cancellation after-content reaches the gateway and never repairs or completes\n",
  "ok 432 - uploaded recognition cancellation after-content reaches the gateway and never repairs or completes\n",
  "  ---\n",
  "  duration_ms: 0.210375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uploaded recognition cancellation before-start reaches the gateway and never repairs or completes\n",
  "ok 433 - uploaded recognition cancellation before-start reaches the gateway and never repairs or completes\n",
  "  ---\n",
  "  duration_ms: 0.0425\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: legacy mastery Adapter owns only the deprecated isMastered field and preserves the HTTP response\n",
  "ok 434 - legacy mastery Adapter owns only the deprecated isMastered field and preserves the HTTP response\n",
  "  ---\n",
  "  duration_ms: 0.746542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: legacy mastery Adapter does not write another learner's wrong question\n",
  "ok 435 - legacy mastery Adapter does not write another learner's wrong question\n",
  "  ---\n",
  "  duration_ms: 0.284708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 5852  - 10/07/2026, 11:44:18 PM     LOG [StudentReadAloudService] {\"event\":\"read_aloud_wait_started\",\"taskId\":\"6bad3ee1-c2cc-4411-a74e-cbee86ff8594\",\"cacheStatus\":\"miss\"}\n",
  "# [Nest] 5852  - 10/07/2026, 11:44:18 PM     LOG [StudentReadAloudService] {\"event\":\"read_aloud_wait_finished\",\"taskId\":\"6bad3ee1-c2cc-4411-a74e-cbee86ff8594\",\"cacheStatus\":\"miss\",\"outcome\":\"success\",\"durationMs\":1}\n",
  "# [Nest] 5852  - 10/07/2026, 11:44:18 PM     LOG [StudentReadAloudService] {\"event\":\"read_aloud_wait_started\",\"taskId\":\"6bad3ee1-c2cc-4411-a74e-cbee86ff8594\",\"cacheStatus\":\"hit\"}\n",
  "# [Nest] 5852  - 10/07/2026, 11:44:18 PM     LOG [StudentReadAloudService] {\"event\":\"read_aloud_wait_finished\",\"taskId\":\"6bad3ee1-c2cc-4411-a74e-cbee86ff8594\",\"cacheStatus\":\"hit\",\"outcome\":\"success\",\"durationMs\":0}\n",
  "# [Nest] 5852  - 10/07/2026, 11:44:18 PM     LOG [StudentReadAloudService] {\"event\":\"read_aloud_wait_started\",\"taskId\":\"5a49014c-09fe-4884-b55d-eeb8e1479d1d\",\"cacheStatus\":\"miss\"}\n",
  "# [Nest] 5852  - 10/07/2026, 11:44:18 PM     LOG [StudentReadAloudService] {\"event\":\"read_aloud_wait_finished\",\"taskId\":\"5a49014c-09fe-4884-b55d-eeb8e1479d1d\",\"cacheStatus\":\"miss\",\"outcome\":\"success\",\"durationMs\":0}\n",
  "# Subtest: wrongbook map and complete coach prose resolve saved English and share the synthesis cache\n",
  "ok 436 - wrongbook map and complete coach prose resolve saved English and share the synthesis cache\n",
  "  ---\n",
  "  duration_ms: 2.856958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: wrongbook denies other owners, user messages, incomplete replies and arbitrary references before TTS\n",
  "ok 437 - wrongbook denies other owners, user messages, incomplete replies and arbitrary references before TTS\n",
  "  ---\n",
  "  duration_ms: 0.484417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: wrongbook rejects changed content and invalid block/source types before synthesis\n",
  "ok 438 - wrongbook rejects changed content and invalid block/source types before synthesis\n",
  "  ---\n",
  "  duration_ms: 0.288083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: photo learning reads only the linked owned saved assistant and validates changed content\n",
  "ok 439 - photo learning reads only the linked owned saved assistant and validates changed content\n",
  "  ---\n",
  "  duration_ms: 0.548834\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uploaded knowledge matching is normalized, subject-scoped, and exact\n",
  "ok 440 - uploaded knowledge matching is normalized, subject-scoped, and exact\n",
  "  ---\n",
  "  duration_ms: 0.679041\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uploaded knowledge matching leaves ambiguous and missing labels unbound\n",
  "ok 441 - uploaded knowledge matching leaves ambiguous and missing labels unbound\n",
  "  ---\n",
  "  duration_ms: 0.072292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uploaded knowledge matching does not bind without a subject\n",
  "ok 442 - uploaded knowledge matching does not bind without a subject\n",
  "  ---\n",
  "  duration_ms: 0.041334\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 5881  - 10/07/2026, 11:44:20 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5881  - 10/07/2026, 11:44:20 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"5bca0487-0870-40c5-a1f7-a4a8b10a9338\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":1,\"outcome\":\"unauthorized\",\"upstreamStatus\":401}\n",
  "# [Nest] 5881  - 10/07/2026, 11:44:20 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5881  - 10/07/2026, 11:44:20 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"07243901-b103-458f-9fef-228bb0997d5e\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"upstream_timeout\",\"upstreamStatus\":504}\n",
  "# [Nest] 5881  - 10/07/2026, 11:44:20 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5881  - 10/07/2026, 11:44:20 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"07243901-b103-458f-9fef-228bb0997d5e\",\"attempt\":2,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"upstream_timeout\",\"upstreamStatus\":504}\n",
  "# [Nest] 5881  - 10/07/2026, 11:44:20 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5881  - 10/07/2026, 11:44:20 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"93264de1-cfd3-4385-92a2-37c636b21ecb\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"upstream_unavailable\",\"upstreamStatus\":503}\n",
  "# [Nest] 5881  - 10/07/2026, 11:44:20 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=0dfd5eee-e524-404a-b5b9-b3c446c53c3d mode=chat provider=ollama modelCode=test stage=request_sent elapsedMs=0\n",
  "# Subtest: gateway authentication failure cannot fall through to direct credentials or another model\n",
  "ok 443 - gateway authentication failure cannot fall through to direct credentials or another model\n",
  "  ---\n",
  "  duration_ms: 1.751333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: transient gateway failures try at most two distinct candidates without direct fallback\n",
  "ok 444 - transient gateway failures try at most two distinct candidates without direct fallback\n",
  "  ---\n",
  "  duration_ms: 0.458583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: models routed to one gateway alias are not retried as separate targets\n",
  "ok 445 - models routed to one gateway alias are not retried as separate targets\n",
  "  ---\n",
  "  duration_ms: 0.168666\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: existing LlmService compatibility call forwards cancellation to its actual fetch\n",
  "ok 446 - existing LlmService compatibility call forwards cancellation to its actual fetch\n",
  "  ---\n",
  "  duration_ms: 1.252792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: gateway: cancellation before-content aborts transport and closes the stream\n",
  "ok 447 - gateway: cancellation before-content aborts transport and closes the stream\n",
  "  ---\n",
  "  duration_ms: 4.749125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: gateway: cancellation after-content aborts transport and closes the stream\n",
  "ok 448 - gateway: cancellation after-content aborts transport and closes the stream\n",
  "  ---\n",
  "  duration_ms: 0.446\n",
  "  type: 'test'\n",
  "  ...\n",
  "# (node:5910) ExperimentalWarning: The MockTimers API is an experimental feature and might change at any time\n",
  "# (Use `node --trace-warnings ...` to show where the warning was created)\n",
  "# Subtest: gateway: successful terminal closes without waiting for remote EOF\n",
  "ok 449 - gateway: successful terminal closes without waiting for remote EOF\n",
  "  ---\n",
  "  duration_ms: 0.475375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: gateway: recognition first-content deadline is enforced\n",
  "ok 450 - gateway: recognition first-content deadline is enforced\n",
  "  ---\n",
  "  duration_ms: 0.756541\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: gateway: guidance accepts a first answer after the former 12-second cutoff\n",
  "ok 451 - gateway: guidance accepts a first answer after the former 12-second cutoff\n",
  "  ---\n",
  "  duration_ms: 0.414458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: gateway: silent guidance still aborts at the total deadline\n",
  "ok 452 - gateway: silent guidance still aborts at the total deadline\n",
  "  ---\n",
  "  duration_ms: 0.3185\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: gateway: total deadline survives receipt of the first content\n",
  "ok 453 - gateway: total deadline survives receipt of the first content\n",
  "  ---\n",
  "  duration_ms: 0.339042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: compatibility: cancellation before-content aborts transport and closes the stream\n",
  "ok 454 - compatibility: cancellation before-content aborts transport and closes the stream\n",
  "  ---\n",
  "  duration_ms: 3.666791\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: compatibility: cancellation after-content aborts transport and closes the stream\n",
  "ok 455 - compatibility: cancellation after-content aborts transport and closes the stream\n",
  "  ---\n",
  "  duration_ms: 1.173666\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: compatibility: successful terminal closes without waiting for remote EOF\n",
  "ok 456 - compatibility: successful terminal closes without waiting for remote EOF\n",
  "  ---\n",
  "  duration_ms: 0.621583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: compatibility: recognition first-content deadline is enforced\n",
  "ok 457 - compatibility: recognition first-content deadline is enforced\n",
  "  ---\n",
  "  duration_ms: 0.447\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: compatibility: guidance accepts a first answer after the former 12-second cutoff\n",
  "ok 458 - compatibility: guidance accepts a first answer after the former 12-second cutoff\n",
  "  ---\n",
  "  duration_ms: 0.412417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: compatibility: silent guidance still aborts at the total deadline\n",
  "ok 459 - compatibility: silent guidance still aborts at the total deadline\n",
  "  ---\n",
  "  duration_ms: 0.837958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: compatibility: total deadline survives receipt of the first content\n",
  "ok 460 - compatibility: total deadline survives receipt of the first content\n",
  "  ---\n",
  "  duration_ms: 0.748792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: guidance legacy completion receives the same cancellation lifecycle\n",
  "ok 461 - guidance legacy completion receives the same cancellation lifecycle\n",
  "  ---\n",
  "  duration_ms: 0.22875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: retry classification preserves terminal failures and stops after visible content\n",
  "ok 462 - retry classification preserves terminal failures and stops after visible content\n",
  "  ---\n",
  "  duration_ms: 0.227708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: caller break releases an upstream iterator without another read\n",
  "ok 463 - caller break releases an upstream iterator without another read\n",
  "  ---\n",
  "  duration_ms: 0.343208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: compatibility stream EOF without its completion frame is not successful\n",
  "ok 464 - compatibility stream EOF without its completion frame is not successful\n",
  "  ---\n",
  "  duration_ms: 0.701292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: original recognition stream keeps its existing EOF semantics\n",
  "ok 465 - original recognition stream keeps its existing EOF semantics\n",
  "  ---\n",
  "  duration_ms: 0.535542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: empty gateway stream is a terminal empty-content failure\n",
  "ok 466 - empty gateway stream is a terminal empty-content failure\n",
  "  ---\n",
  "  duration_ms: 0.089042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: completion deadline aborts an in-flight gateway request\n",
  "ok 467 - completion deadline aborts an in-flight gateway request\n",
  "  ---\n",
  "  duration_ms: 0.194125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 5952  - 10/07/2026, 11:44:23 PM    WARN [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_guidance_repair\",\"traceId\":\"assessment-001\",\"phase\":\"explain\",\"reason\":\"assessment_missing\",\"modelId\":1}\n",
  "# [Nest] 5952  - 10/07/2026, 11:44:23 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5952  - 10/07/2026, 11:44:23 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"assessment-001\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":2,\"outcome\":\"success\"}\n",
  "# [Nest] 5952  - 10/07/2026, 11:44:23 PM    WARN [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_guidance_repair\",\"traceId\":\"assessment-001\",\"phase\":\"explain\",\"reason\":\"assessment_format\",\"modelId\":1}\n",
  "# [Nest] 5952  - 10/07/2026, 11:44:23 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5952  - 10/07/2026, 11:44:23 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"assessment-001\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":1,\"outcome\":\"success\"}\n",
  "# [Nest] 5952  - 10/07/2026, 11:44:23 PM    WARN [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_guidance_repair\",\"traceId\":\"assessment-001\",\"phase\":\"explain\",\"reason\":\"assessment_format\",\"modelId\":1}\n",
  "# [Nest] 5952  - 10/07/2026, 11:44:23 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5952  - 10/07/2026, 11:44:23 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"assessment-001\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 5952  - 10/07/2026, 11:44:23 PM    WARN [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_guidance_repair\",\"traceId\":\"assessment-001\",\"phase\":\"explain\",\"reason\":\"assessment_gap_missing\",\"modelId\":1}\n",
  "# [Nest] 5952  - 10/07/2026, 11:44:23 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5952  - 10/07/2026, 11:44:23 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"assessment-001\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":1,\"outcome\":\"success\"}\n",
  "# [Nest] 5952  - 10/07/2026, 11:44:23 PM    WARN [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_guidance_repair\",\"traceId\":\"assessment-001\",\"phase\":\"explain\",\"reason\":\"assessment_ready_evidence\",\"modelId\":1}\n",
  "# [Nest] 5952  - 10/07/2026, 11:44:23 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5952  - 10/07/2026, 11:44:23 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"assessment-001\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 5952  - 10/07/2026, 11:44:23 PM    WARN [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_guidance_repair\",\"traceId\":\"assessment-001\",\"phase\":\"explain\",\"reason\":\"assessment_quote_source\",\"modelId\":1}\n",
  "# [Nest] 5952  - 10/07/2026, 11:44:23 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5952  - 10/07/2026, 11:44:23 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"assessment-001\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 5952  - 10/07/2026, 11:44:23 PM    WARN [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_guidance_repair\",\"traceId\":\"assessment-001\",\"phase\":\"explain\",\"reason\":\"invalid_json\",\"modelId\":1}\n",
  "# [Nest] 5952  - 10/07/2026, 11:44:23 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5952  - 10/07/2026, 11:44:23 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"assessment-001\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 5952  - 10/07/2026, 11:44:23 PM    WARN [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_guidance_repair\",\"traceId\":\"assessment-001\",\"phase\":\"explain\",\"reason\":\"invalid_json\",\"modelId\":1}\n",
  "# [Nest] 5952  - 10/07/2026, 11:44:23 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5952  - 10/07/2026, 11:44:23 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"assessment-001\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 5952  - 10/07/2026, 11:44:23 PM    WARN [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_guidance_repair\",\"traceId\":\"assessment-001\",\"phase\":\"explain\",\"reason\":\"assessment_missing\",\"modelId\":1}\n",
  "# [Nest] 5952  - 10/07/2026, 11:44:23 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5952  - 10/07/2026, 11:44:23 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"assessment-001\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"teach_back_assessment_missing\"}\n",
  "# [Nest] 5952  - 10/07/2026, 11:44:23 PM    WARN [StudentUploadedWrongQuestionService] {\"event\":\"wrong_question_coaching_evaluation_failed\",\"wrongQuestionId\":7,\"requestId\":\"assessment-001\",\"version\":3,\"phase\":\"explain\",\"protocolVersion\":\"wrong-question-teachback.v2\"}\n",
  "# [Nest] 5952  - 10/07/2026, 11:44:23 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5952  - 10/07/2026, 11:44:23 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"assessment-001\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 5952  - 10/07/2026, 11:44:23 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5952  - 10/07/2026, 11:44:23 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"assessment-001\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 5952  - 10/07/2026, 11:44:23 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5952  - 10/07/2026, 11:44:23 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"assessment-001\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 5952  - 10/07/2026, 11:44:23 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5952  - 10/07/2026, 11:44:23 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"assessment-001\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 5952  - 10/07/2026, 11:44:23 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5952  - 10/07/2026, 11:44:23 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"assessment-001\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 5952  - 10/07/2026, 11:44:23 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5952  - 10/07/2026, 11:44:23 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"assessment-001\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 5952  - 10/07/2026, 11:44:23 PM    WARN [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_guidance_repair\",\"traceId\":\"assessment-001\",\"phase\":\"explain\",\"reason\":\"assessment_quote_source\",\"modelId\":1}\n",
  "# [Nest] 5952  - 10/07/2026, 11:44:23 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5952  - 10/07/2026, 11:44:23 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"assessment-001\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# Subtest: 缺失费曼评估会补评估，复用同轮证据后推进，回复与过关一致\n",
  "ok 468 - 缺失费曼评估会补评估，复用同轮证据后推进，回复与过关一致\n",
  "  ---\n",
  "  duration_ms: 9.602375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 字段格式错误不当作学生不合格，补评估后正常通过\n",
  "ok 469 - 字段格式错误不当作学生不合格，补评估后正常通过\n",
  "  ---\n",
  "  duration_ms: 1.607208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 判定类型错误不当作学生不合格，补评估后正常通过\n",
  "ok 470 - 判定类型错误不当作学生不合格，补评估后正常通过\n",
  "  ---\n",
  "  duration_ms: 1.614041\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 缺失具体缺口不当作学生不合格，补评估后正常通过\n",
  "ok 471 - 缺失具体缺口不当作学生不合格，补评估后正常通过\n",
  "  ---\n",
  "  duration_ms: 1.101208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 通过但仍有缺口不当作学生不合格，补评估后正常通过\n",
  "ok 472 - 通过但仍有缺口不当作学生不合格，补评估后正常通过\n",
  "  ---\n",
  "  duration_ms: 0.607\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 引用被改写不当作学生不合格，补评估后正常通过\n",
  "ok 473 - 引用被改写不当作学生不合格，补评估后正常通过\n",
  "  ---\n",
  "  duration_ms: 0.338542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 非结构化回复不当作学生不合格，补评估后正常通过\n",
  "ok 474 - 非结构化回复不当作学生不合格，补评估后正常通过\n",
  "  ---\n",
  "  duration_ms: 1.042958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 空回复不当作学生不合格，补评估后正常通过\n",
  "ok 475 - 空回复不当作学生不合格，补评估后正常通过\n",
  "  ---\n",
  "  duration_ms: 0.428375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 补评估仍失败返回503，保留原状态和同请求重试能力，不写入通用提示\n",
  "ok 476 - 补评估仍失败返回503，保留原状态和同请求重试能力，不写入通用提示\n",
  "  ---\n",
  "  duration_ms: 1.222958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 有效评估不增加调用，ready优先于相反的nextStep和聊天话术\n",
  "ok 477 - 有效评估不增加调用，ready优先于相反的nextStep和聊天话术\n",
  "  ---\n",
  "  duration_ms: 0.451333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: incomplete只显示具体缺口，即使话术和nextStep声称通过\n",
  "ok 478 - incomplete只显示具体缺口，即使话术和nextStep声称通过\n",
  "  ---\n",
  "  duration_ms: 0.394584\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 后来出现错误时用新的错误判断覆盖早先完整证据\n",
  "ok 479 - 后来出现错误时用新的错误判断覆盖早先完整证据\n",
  "  ---\n",
  "  duration_ms: 0.201375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 保存可复核证据定位与决定，但不把内部评估暴露到页面快照\n",
  "ok 480 - 保存可复核证据定位与决定，但不把内部评估暴露到页面快照\n",
  "  ---\n",
  "  duration_ms: 0.441625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 并发冲突不能单独保存评估或推进\n",
  "ok 481 - 并发冲突不能单独保存评估或推进\n",
  "  ---\n",
  "  duration_ms: 0.366417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 正常评估和协议修复的末尾都重新限定本轮证据，不能从历史或草稿补齐引文\n",
  "ok 482 - 正常评估和协议修复的末尾都重新限定本轮证据，不能从历史或草稿补齐引文\n",
  "  ---\n",
  "  duration_ms: 1.242084\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: the student HTTP Adapter preserves the wrong-question list while calling the reusable book\n",
  "ok 483 - the student HTTP Adapter preserves the wrong-question list while calling the reusable book\n",
  "  ---\n",
  "  duration_ms: 0.693625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: the student HTTP Adapter serves the count-only summary without touching answer rows\n",
  "ok 484 - the student HTTP Adapter serves the count-only summary without touching answer rows\n",
  "  ---\n",
  "  duration_ms: 0.095375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: the student wrong-question Adapter rejects a non-student before reading the book\n",
  "ok 485 - the student wrong-question Adapter rejects a non-student before reading the book\n",
  "  ---\n",
  "  duration_ms: 0.264334\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a future Module reads the learner correction book through stable references\n",
  "ok 486 - a future Module reads the learner correction book through stable references\n",
  "  ---\n",
  "  duration_ms: 1.164833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: the correction book summary exposes counts and the next pending ref without answer data\n",
  "ok 487 - the correction book summary exposes counts and the next pending ref without answer data\n",
  "  ---\n",
  "  duration_ms: 0.45825\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: the correction book summary rejects non-student and malformed actor references\n",
  "ok 488 - the correction book summary rejects non-student and malformed actor references\n",
  "  ---\n",
  "  duration_ms: 0.316458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: the correction book rejects non-student and malformed actor references\n",
  "ok 489 - the correction book rejects non-student and malformed actor references\n",
  "  ---\n",
  "  duration_ms: 0.108792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: the correction book closes dependency failures behind one stable error\n",
  "ok 490 - the correction book closes dependency failures behind one stable error\n",
  "  ---\n",
  "  duration_ms: 0.130875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: the correction book rejects malformed dependency output\n",
  "ok 491 - the correction book rejects malformed dependency output\n",
  "  ---\n",
  "  duration_ms: 0.304208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 5993  - 10/07/2026, 11:44:25 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5993  - 10/07/2026, 11:44:25 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"variants\",\"traceId\":\"4ec9a616-b749-4f7a-92d0-dc0ad889814a\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":2,\"outcome\":\"success\"}\n",
  "# [Nest] 5993  - 10/07/2026, 11:44:25 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5993  - 10/07/2026, 11:44:25 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"b7f6b761-b9be-4092-876e-331670ebf90b\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 5993  - 10/07/2026, 11:44:25 PM    WARN [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_guidance_repair\",\"traceId\":\"6114be25-8a07-466d-b283-0e238d4395e2\",\"phase\":\"guide\",\"reason\":\"invalid_json\",\"modelId\":null}\n",
  "# [Nest] 5993  - 10/07/2026, 11:44:25 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5993  - 10/07/2026, 11:44:25 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"6114be25-8a07-466d-b283-0e238d4395e2\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 5993  - 10/07/2026, 11:44:25 PM    WARN [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_guidance_repair\",\"traceId\":\"46869c42-516b-4403-b81f-556a41ec889d\",\"phase\":\"guide\",\"reason\":\"invalid_json\",\"modelId\":null}\n",
  "# [Nest] 5993  - 10/07/2026, 11:44:25 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 5993  - 10/07/2026, 11:44:25 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"46869c42-516b-4403-b81f-556a41ec889d\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":1,\"outcome\":\"success_text_fallback\"}\n",
  "# Subtest: 辅导后首次生成五题仍保留已识别但尚未映射教材的知识点和提示\n",
  "ok 492 - 辅导后首次生成五题仍保留已识别但尚未映射教材的知识点和提示\n",
  "  ---\n",
  "  duration_ms: 5.401291\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 未开始辅导可读取题目和第一问，但不泄露正确答案与完整解析\n",
  "ok 493 - 未开始辅导可读取题目和第一问，但不泄露正确答案与完整解析\n",
  "  ---\n",
  "  duration_ms: 0.2715\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 越权与直接跳到练习在调用 AI 前失败\n",
  "ok 494 - 越权与直接跳到练习在调用 AI 前失败\n",
  "  ---\n",
  "  duration_ms: 0.530167\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 引导到讲解再到练习，重读恢复同一对话，请求重放不重复 AI 或消息\n",
  "ok 495 - 引导到讲解再到练习，重读恢复同一对话，请求重放不重复 AI 或消息\n",
  "  ---\n",
  "  duration_ms: 1.222625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 旧版本和并发写入不覆盖已经保存的对话\n",
  "ok 496 - 旧版本和并发写入不覆盖已经保存的对话\n",
  "  ---\n",
  "  duration_ms: 0.226291\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 学生思路不足时保持引导阶段，未完成练习不能保存完成反思\n",
  "ok 497 - 学生思路不足时保持引导阶段，未完成练习不能保存完成反思\n",
  "  ---\n",
  "  duration_ms: 0.495791\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 五道变式提交后即使有错题也进入反思回顾，并保留待巩固状态\n",
  "ok 498 - 五道变式提交后即使有错题也进入反思回顾，并保留待巩固状态\n",
  "  ---\n",
  "  duration_ms: 3.534208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 未配置指令库时互动辅导使用固定指令和现有模型，对话正文不改变系统指令\n",
  "ok 499 - 未配置指令库时互动辅导使用固定指令和现有模型，对话正文不改变系统指令\n",
  "  ---\n",
  "  duration_ms: 0.7125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 非 JSON 的辅导草稿会先修复为可持久化的阶段回复\n",
  "ok 500 - 非 JSON 的辅导草稿会先修复为可持久化的阶段回复\n",
  "  ---\n",
  "  duration_ms: 0.643917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 格式修复仍失败时不展示“已进入练习”的假进度\n",
  "ok 501 - 格式修复仍失败时不展示“已进入练习”的假进度\n",
  "  ---\n",
  "  duration_ms: 0.997333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: collected photo conversations use only their crop and official routes in every stage and collection\n",
  "ok 502 - collected photo conversations use only their crop and official routes in every stage and collection\n",
  "  ---\n",
  "  duration_ms: 20.803333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: photo collector forwards official-only policy to its existing validated model boundary\n",
  "ok 503 - photo collector forwards official-only policy to its existing validated model boundary\n",
  "  ---\n",
  "  duration_ms: 0.339792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: photo session authority and uncollected candidates reject natural commands without writes\n",
  "ok 504 - photo session authority and uncollected candidates reject natural commands without writes\n",
  "  ---\n",
  "  duration_ms: 0.478083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: natural practice streams and saves plain speech despite legacy pending JSON\n",
  "ok 505 - natural practice streams and saves plain speech despite legacy pending JSON\n",
  "  ---\n",
  "  duration_ms: 0.682\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: source image is kept for the first learning map and omitted after its complete guide reply\n",
  "ok 506 - source image is kept for the first learning map and omitted after its complete guide reply\n",
  "  ---\n",
  "  duration_ms: 0.844709\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: after a learning map, drawing the original parallelogram reattaches the source image\n",
  "ok 507 - after a learning map, drawing the original parallelogram reattaches the source image\n",
  "  ---\n",
  "  duration_ms: 0.744667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: an initial free guide reply does not remove the source image before a learning map exists\n",
  "ok 508 - an initial free guide reply does not remove the source image before a learning map exists\n",
  "  ---\n",
  "  duration_ms: 0.544875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: long history keeps the latest learning map but sends a bounded coach context\n",
  "ok 509 - long history keeps the latest learning map but sends a bounded coach context\n",
  "  ---\n",
  "  duration_ms: 1.521625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: switching stage keeps partial reply and draft; late completion cannot change stage\n",
  "ok 510 - switching stage keeps partial reply and draft; late completion cannot change stage\n",
  "  ---\n",
  "  duration_ms: 0.636083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: broken stream preserves text; retry reuses student message and retains interrupted reply\n",
  "ok 511 - broken stream preserves text; retry reuses student message and retains interrupted reply\n",
  "  ---\n",
  "  duration_ms: 0.960875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: client cancellation exits even if model stalls indefinitely\n",
  "ok 512 - client cancellation exits even if model stalls indefinitely\n",
  "  ---\n",
  "  duration_ms: 0.262708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: control idempotency binds action, destination and draft\n",
  "ok 513 - control idempotency binds action, destination and draft\n",
  "  ---\n",
  "  duration_ms: 0.489667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: collection failure cannot block chat; retries preserve source/image coverage and identity\n",
  "ok 514 - collection failure cannot block chat; retries preserve source/image coverage and identity\n",
  "  ---\n",
  "  duration_ms: 1.323958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: background validates exact coverage and source quotes, rejects fabricated/partial matches\n",
  "ok 515 - background validates exact coverage and source quotes, rejects fabricated/partial matches\n",
  "  ---\n",
  "  duration_ms: 1.26025\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: background collection repairs one invalid model payload without changing its evidence\n",
  "ok 516 - background collection repairs one invalid model payload without changing its evidence\n",
  "  ---\n",
  "  duration_ms: 1.109666\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: successful image transcription checkpoints survive later summary failure\n",
  "ok 517 - successful image transcription checkpoints survive later summary failure\n",
  "  ---\n",
  "  duration_ms: 0.872083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: vision conversation routes images and forwards cancellation to the existing stream port\n",
  "ok 518 - vision conversation routes images and forwards cancellation to the existing stream port\n",
  "  ---\n",
  "  duration_ms: 0.930875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: small model chunks coalesce durable writes while preserving all displayed text\n",
  "ok 519 - small model chunks coalesce durable writes while preserving all displayed text\n",
  "  ---\n",
  "  duration_ms: 0.946583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: malformed, empty and stale-stage commands cannot alter saved state\n",
  "ok 520 - malformed, empty and stale-stage commands cannot alter saved state\n",
  "  ---\n",
  "  duration_ms: 1.607375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: simultaneous duplicate send runs one model; a different active send is rejected\n",
  "ok 521 - simultaneous duplicate send runs one model; a different active send is rejected\n",
  "  ---\n",
  "  duration_ms: 0.796375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: CAS collision retries without duplicate messages; exhausted writes do not call AI\n",
  "ok 522 - CAS collision retries without duplicate messages; exhausted writes do not call AI\n",
  "  ---\n",
  "  duration_ms: 0.594084\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: empty model reply remains failed and can recover under the same request identity\n",
  "ok 523 - empty model reply remains failed and can recover under the same request identity\n",
  "  ---\n",
  "  duration_ms: 0.422875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: expired streaming lock recovers after restart without manual JSON repair\n",
  "ok 524 - expired streaming lock recovers after restart without manual JSON repair\n",
  "  ---\n",
  "  duration_ms: 0.633166\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: collector lease prevents duplicate work; new messages remain pending for a following batch\n",
  "ok 525 - collector lease prevents duplicate work; new messages remain pending for a following batch\n",
  "  ---\n",
  "  duration_ms: 0.727083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: three collection failures stop automatic retries; explicit retry preserves all evidence\n",
  "ok 526 - three collection failures stop automatic retries; explicit retry preserves all evidence\n",
  "  ---\n",
  "  duration_ms: 0.935792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: history includes natural messages and image references without exposing internal receipts\n",
  "ok 527 - history includes natural messages and image references without exposing internal receipts\n",
  "  ---\n",
  "  duration_ms: 0.430792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: long sessions collect in bounded batches and resume an expired worker lease\n",
  "ok 528 - long sessions collect in bounded batches and resume an expired worker lease\n",
  "  ---\n",
  "  duration_ms: 14.336375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: hint-only turn selects narrow guidance without restricting answer grading\n",
  "ok 529 - hint-only turn selects narrow guidance without restricting answer grading\n",
  "  ---\n",
  "  duration_ms: 0.511\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: accepted current input reaches the final model boundary intact, including retries and images\n",
  "ok 530 - accepted current input reaches the final model boundary intact, including retries and images\n",
  "  ---\n",
  "  duration_ms: 42840.654042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 6067  - 10/07/2026, 11:44:29 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# Subtest: 错题评估要求分别核验最终答案与等价步骤，不把最终错答归因给每一步\n",
  "ok 531 - 错题评估要求分别核验最终答案与等价步骤，不把最终错答归因给每一步\n",
  "  ---\n",
  "  duration_ms: 2.146333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 提交答案最后一条数据绑定当前题号题干与原话，不从相似历史题猜测当前题\n",
  "ok 532 - 提交答案最后一条数据绑定当前题号题干与原话，不从相似历史题猜测当前题\n",
  "  ---\n",
  "  duration_ms: 0.269125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 生产评估 explain 附带旧题不应让有效评估整体失败，也不能覆盖当前题\n",
  "ok 533 - 生产评估 explain 附带旧题不应让有效评估整体失败，也不能覆盖当前题\n",
  "  ---\n",
  "  duration_ms: 0.157\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 开放题评估从题干独立判断，不把生成时可能错误的答案当作判分依据\n",
  "ok 534 - 开放题评估从题干独立判断，不把生成时可能错误的答案当作判分依据\n",
  "  ---\n",
  "  duration_ms: 0.183208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 生产首题含 options 数组时保留完整协议对象（fenced=false）\n",
  "ok 535 - 生产首题含 options 数组时保留完整协议对象（fenced=false）\n",
  "  ---\n",
  "  duration_ms: 0.437334\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 生产首题含 options 数组时保留完整协议对象（fenced=true）\n",
  "ok 536 - 生产首题含 options 数组时保留完整协议对象（fenced=true）\n",
  "  ---\n",
  "  duration_ms: 0.175709\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 几何图校验失败时修复请求指出图形问题，而不是重复要求 JSON 字段\n",
  "ok 537 - 几何图校验失败时修复请求指出图形问题，而不是重复要求 JSON 字段\n",
  "  ---\n",
  "  duration_ms: 0.39025\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 开始动作收到合法 JSON 但只有解释时必须修复出题\n",
  "ok 538 - 开始动作收到合法 JSON 但只有解释时必须修复出题\n",
  "  ---\n",
  "  duration_ms: 0.384417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 换题重复历史题干时给模型明确反馈并修复成新题，保留历史\n",
  "ok 539 - 换题重复历史题干时给模型明确反馈并修复成新题，保留历史\n",
  "  ---\n",
  "  duration_ms: 0.64875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 已有一次独立正确时换题返回选择题必须修复为开放题\n",
  "ok 540 - 已有一次独立正确时换题返回选择题必须修复为开放题\n",
  "  ---\n",
  "  duration_ms: 0.371583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 换题连续重复时有界失败，不返回重复题或改变历史\n",
  "ok 541 - 换题连续重复时有界失败，不返回重复题或改变历史\n",
  "  ---\n",
  "  duration_ms: 0.3075\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 对话变式保存有效几何图，拒绝缺图和引用不存在的点\n",
  "ok 542 - 对话变式保存有效几何图，拒绝缺图和引用不存在的点\n",
  "  ---\n",
  "  duration_ms: 0.276166\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 进入变式时合法 JSON 漏题目会按当前练习协议修复一次\n",
  "ok 543 - 进入变式时合法 JSON 漏题目会按当前练习协议修复一次\n",
  "  ---\n",
  "  duration_ms: 0.1495\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 练习协议连续两次不完整时只修复一次且不写入题目\n",
  "ok 544 - 练习协议连续两次不完整时只修复一次且不写入题目\n",
  "  ---\n",
  "  duration_ms: 0.199625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 字段校验原因进入一次有界修复，正确修复稿保持完整约束\n",
  "ok 545 - 字段校验原因进入一次有界修复，正确修复稿保持完整约束\n",
  "  ---\n",
  "  duration_ms: 0.1895\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 两稿不同字段失败保留安全原因码、503与待处理请求，不增加进度或再换模型\n",
  "ok 546 - 两稿不同字段失败保留安全原因码、503与待处理请求，不增加进度或再换模型\n",
  "  ---\n",
  "  duration_ms: 1.221083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 两稿评估引文不匹配时保留原题和学生待处理作答，不累计评估\n",
  "ok 547 - 两稿评估引文不匹配时保留原题和学生待处理作答，不累计评估\n",
  "  ---\n",
  "  duration_ms: 0.407459\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 选项答案与选项编号约束提供固定原因码且继续拒绝无效值\n",
  "ok 548 - 选项答案与选项编号约束提供固定原因码且继续拒绝无效值\n",
  "  ---\n",
  "  duration_ms: 0.108458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 截断 JSON 修复原因区分语法失败，修复后仍需完整练习校验\n",
  "ok 549 - 截断 JSON 修复原因区分语法失败，修复后仍需完整练习校验\n",
  "  ---\n",
  "  duration_ms: 0.282875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 严格练习整包：初稿嵌套截断且修复稿同坏保留待处理原答案和阶段进度\n",
  "ok 550 - 严格练习整包：初稿嵌套截断且修复稿同坏保留待处理原答案和阶段进度\n",
  "  ---\n",
  "  duration_ms: 0.295542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 严格练习整包：修复稿嵌套截断不能抽取内部评估保留待处理原答案和阶段进度\n",
  "ok 551 - 严格练习整包：修复稿嵌套截断不能抽取内部评估保留待处理原答案和阶段进度\n",
  "  ---\n",
  "  duration_ms: 0.238417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 严格练习整包：完整外层包装不能替代练习整包协议保留待处理原答案和阶段进度\n",
  "ok 552 - 严格练习整包：完整外层包装不能替代练习整包协议保留待处理原答案和阶段进度\n",
  "  ---\n",
  "  duration_ms: 0.344875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 严格练习整包：JSON围栏内部嵌套截断保留待处理原答案和阶段进度\n",
  "ok 553 - 严格练习整包：JSON围栏内部嵌套截断保留待处理原答案和阶段进度\n",
  "  ---\n",
  "  duration_ms: 0.22475\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 严格练习整包：完整JSON围栏外仍有额外解释保留待处理原答案和阶段进度\n",
  "ok 554 - 严格练习整包：完整JSON围栏外仍有额外解释保留待处理原答案和阶段进度\n",
  "  ---\n",
  "  duration_ms: 0.221791\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 严格练习整包：初稿嵌套截断只经一次完整合法修复后才写评估\n",
  "ok 555 - 严格练习整包：初稿嵌套截断只经一次完整合法修复后才写评估\n",
  "  ---\n",
  "  duration_ms: 0.875042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 变式判分及费曼实际请求复用反馈核验规则，纯图片转录不混入教学规则\n",
  "ok 556 - 变式判分及费曼实际请求复用反馈核验规则，纯图片转录不混入教学规则\n",
  "  ---\n",
  "  duration_ms: 0.537\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 流式教学请求只附加一次反馈核验规则（mode=guide）\n",
  "ok 557 - 流式教学请求只附加一次反馈核验规则（mode=guide）\n",
  "  ---\n",
  "  duration_ms: 0.331416\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 流式教学请求只附加一次反馈核验规则（mode=explain）\n",
  "ok 558 - 流式教学请求只附加一次反馈核验规则（mode=explain）\n",
  "  ---\n",
  "  duration_ms: 0.106375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 本题作答完整性：绑定原题和本轮原话，缺步骤及检验使用 unclear 保留同题\n",
  "ok 559 - 本题作答完整性：绑定原题和本轮原话，缺步骤及检验使用 unclear 保留同题\n",
  "  ---\n",
  "  duration_ms: 0.655167\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 本题作答完整性：unclear ask 必须有界修复为 explain，不能换题或结束\n",
  "ok 560 - 本题作答完整性：unclear ask 必须有界修复为 explain，不能换题或结束\n",
  "  ---\n",
  "  duration_ms: 0.305167\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 本题作答完整性：unclear finish 必须有界修复为 explain，不能换题或结束\n",
  "ok 561 - 本题作答完整性：unclear finish 必须有界修复为 explain，不能换题或结束\n",
  "  ---\n",
  "  duration_ms: 0.219041\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 本题作答完整性：unclear 连续违规只修复一次并保留 pending 原话与原题\n",
  "ok 562 - 本题作答完整性：unclear 连续违规只修复一次并保留 pending 原话与原题\n",
  "  ---\n",
  "  duration_ms: 0.222625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 本题作答完整性：unclear 同键幂等，暂停追问后补齐不追溯首答独立正确（hint=false）\n",
  "ok 563 - 本题作答完整性：unclear 同键幂等，暂停追问后补齐不追溯首答独立正确（hint=false）\n",
  "  ---\n",
  "  duration_ms: 2.4815\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 本题作答完整性：unclear 同键幂等，暂停追问后补齐不追溯首答独立正确（hint=true）\n",
  "ok 564 - 本题作答完整性：unclear 同键幂等，暂停追问后补齐不追溯首答独立正确（hint=true）\n",
  "  ---\n",
  "  duration_ms: 1.704958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 本题作答完整性：unclear 后显式调题保留原反馈且不增加已评估不同题数\n",
  "ok 565 - 本题作答完整性：unclear 后显式调题保留原反馈且不增加已评估不同题数\n",
  "  ---\n",
  "  duration_ms: 0.780208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 本题作答完整性：只要求数值的 correct 仍关闭原题并保持既有计数\n",
  "ok 566 - 本题作答完整性：只要求数值的 correct 仍关闭原题并保持既有计数\n",
  "  ---\n",
  "  duration_ms: 0.351708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 本题作答完整性：只要求数值的 incorrect 仍关闭原题并保持既有计数\n",
  "ok 567 - 本题作答完整性：只要求数值的 incorrect 仍关闭原题并保持既有计数\n",
  "  ---\n",
  "  duration_ms: 0.190042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 暂停未提交的答案会保存草稿，恢复不调用模型也不增加评估\n",
  "ok 568 - 暂停未提交的答案会保存草稿，恢复不调用模型也不增加评估\n",
  "  ---\n",
  "  duration_ms: 0.562583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 用此前原话出题，答案私有，刷新暂停继续不改变变式\n",
  "ok 569 - 用此前原话出题，答案私有，刷新暂停继续不改变变式\n",
  "  ---\n",
  "  duration_ms: 0.45025\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 失败保留回答且可重试，同键幂等，旧版本和改写请求拒绝\n",
  "ok 570 - 失败保留回答且可重试，同键幂等，旧版本和改写请求拒绝\n",
  "  ---\n",
  "  duration_ms: 0.593333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 一次答对不能提前结束，连续两题独立答对由后端结束并丢弃下一题\n",
  "ok 571 - 一次答对不能提前结束，连续两题独立答对由后端结束并丢弃下一题\n",
  "  ---\n",
  "  duration_ms: 0.558\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 错误引用及无当前题评估拒绝\n",
  "ok 572 - 错误引用及无当前题评估拒绝\n",
  "  ---\n",
  "  duration_ms: 0.066333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 取消不提交题目，保留可恢复请求\n",
  "ok 573 - 取消不提交题目，保留可恢复请求\n",
  "  ---\n",
  "  duration_ms: 0.092542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 评估失败后可暂停，保留未评估回答，恢复后能重新提交\n",
  "ok 574 - 评估失败后可暂停，保留未评估回答，恢复后能重新提交\n",
  "  ---\n",
  "  duration_ms: 0.420083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 停止规则按不同题计数：三错、五题上限、提示/追问及重试\n",
  "ok 575 - 停止规则按不同题计数：三错、五题上限、提示/追问及重试\n",
  "  ---\n",
  "  duration_ms: 0.079708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 第五题满足两连对优先记通过\n",
  "ok 576 - 第五题满足两连对优先记通过\n",
  "  ---\n",
  "  duration_ms: 0.032584\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 模型提前建议结束不能代替后端标准，暂停恢复保留一次正确\n",
  "ok 577 - 模型提前建议结束不能代替后端标准，暂停恢复保留一次正确\n",
  "  ---\n",
  "  duration_ms: 0.565833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 三错或五题后丢弃模型的新题，再开一轮重置计数并保留历史\n",
  "ok 578 - 三错或五题后丢弃模型的新题，再开一轮重置计数并保留历史\n",
  "  ---\n",
  "  duration_ms: 2.552625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 正确作答后的讲解不反向算提示，第一题正确后禁止继续猜选项\n",
  "ok 579 - 正确作答后的讲解不反向算提示，第一题正确后禁止继续猜选项\n",
  "  ---\n",
  "  duration_ms: 0.329292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 同次关键提示后给出的新题答对不算独立正确\n",
  "ok 580 - 同次关键提示后给出的新题答对不算独立正确\n",
  "  ---\n",
  "  duration_ms: 0.245084\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 模型漏报首题方法提示时服务端仍不把答对算独立正确\n",
  "ok 581 - 模型漏报首题方法提示时服务端仍不把答对算独立正确\n",
  "  ---\n",
  "  duration_ms: 0.2395\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 进入反思调用阶段提示词，保存对话且不修改掌握事实，重试不重复提问\n",
  "ok 582 - 进入反思调用阶段提示词，保存对话且不修改掌握事实，重试不重复提问\n",
  "  ---\n",
  "  duration_ms: 0.219417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 进入变式自动出题，离开暂停，返回恢复同题\n",
  "ok 583 - 进入变式自动出题，离开暂停，返回恢复同题\n",
  "  ---\n",
  "  duration_ms: 0.355792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 费曼切入变式生成失败后可留在当前阶段，不创建空练习\n",
  "ok 584 - 费曼切入变式生成失败后可留在当前阶段，不创建空练习\n",
  "  ---\n",
  "  duration_ms: 2.640333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 调题保留旧题但不评估，失败重试保留原题\n",
  "ok 585 - 调题保留旧题但不评估，失败重试保留原题\n",
  "  ---\n",
  "  duration_ms: 0.418375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 选择题提供结构化选项，答案不泄露，拒绝过期题目提交\n",
  "ok 586 - 选择题提供结构化选项，答案不泄露，拒绝过期题目提交\n",
  "  ---\n",
  "  duration_ms: 0.2605\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 新选择题不能缺选项或重复编号，多选可超过四项\n",
  "ok 587 - 新选择题不能缺选项或重复编号，多选可超过四项\n",
  "  ---\n",
  "  duration_ms: 0.085\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 客观题按已保存答案核验，重复提交不重复计数\n",
  "ok 588 - 客观题按已保存答案核验，重复提交不重复计数\n",
  "  ---\n",
  "  duration_ms: 0.436834\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 解题图片保存后能恢复且不作为独立作答，重复请求幂等\n",
  "ok 589 - 解题图片保存后能恢复且不作为独立作答，重复请求幂等\n",
  "  ---\n",
  "  duration_ms: 8.998375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 新版普通对话不作为提交，即使模型给评估也不累计作答\n",
  "ok 590 - 新版普通对话不作为提交，即使模型给评估也不累计作答\n",
  "  ---\n",
  "  duration_ms: 0.330375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 6154  - 10/07/2026, 11:44:31 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6154  - 10/07/2026, 11:44:31 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6154  - 10/07/2026, 11:44:31 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6154  - 10/07/2026, 11:44:31 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6154  - 10/07/2026, 11:44:31 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# Subtest: deepseek alone supports image coaching and retains image payload\n",
  "ok 591 - deepseek alone supports image coaching and retains image payload\n",
  "  ---\n",
  "  duration_ms: 43.131417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: deepseek image coaching uses its configured gateway alias only\n",
  "ok 592 - deepseek image coaching uses its configured gateway alias only\n",
  "  ---\n",
  "  duration_ms: 1.039792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: zhipu alone supports image coaching and retains image payload\n",
  "ok 593 - zhipu alone supports image coaching and retains image payload\n",
  "  ---\n",
  "  duration_ms: 1.416042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: zhipu image coaching uses its configured gateway alias only\n",
  "ok 594 - zhipu image coaching uses its configured gateway alias only\n",
  "  ---\n",
  "  duration_ms: 0.663084\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: Zhipu alone supports subsequent text coaching\n",
  "ok 595 - Zhipu alone supports subsequent text coaching\n",
  "  ---\n",
  "  duration_ms: 1.101958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: missing image model produces actionable configuration error\n",
  "ok 596 - missing image model produces actionable configuration error\n",
  "  ---\n",
  "  duration_ms: 0.435958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: enabled gateway with no matching alias never falls back to direct provider\n",
  "ok 597 - enabled gateway with no matching alias never falls back to direct provider\n",
  "  ---\n",
  "  duration_ms: 0.17925\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 6206  - 10/07/2026, 11:44:33 PM    WARN [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_guidance_repair\",\"traceId\":\"feynman-002\",\"phase\":\"explain\",\"reason\":\"assessment_missing\",\"modelId\":null}\n",
  "# [Nest] 6206  - 10/07/2026, 11:44:33 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6206  - 10/07/2026, 11:44:33 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"feynman-002\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":1,\"outcome\":\"teach_back_assessment_missing\"}\n",
  "# [Nest] 6206  - 10/07/2026, 11:44:33 PM    WARN [StudentUploadedWrongQuestionService] {\"event\":\"wrong_question_coaching_evaluation_failed\",\"wrongQuestionId\":7,\"requestId\":\"feynman-002\",\"version\":1,\"phase\":\"explain\",\"protocolVersion\":\"wrong-question-teachback.v2\"}\n",
  "# [Nest] 6206  - 10/07/2026, 11:44:33 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6206  - 10/07/2026, 11:44:33 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"feynman-003\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 6206  - 10/07/2026, 11:44:33 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6206  - 10/07/2026, 11:44:33 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"feynman-004\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 6206  - 10/07/2026, 11:44:33 PM    WARN [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_guidance_repair\",\"traceId\":\"feynman-005\",\"phase\":\"explain\",\"reason\":\"assessment_quote_source\",\"modelId\":null}\n",
  "# [Nest] 6206  - 10/07/2026, 11:44:33 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6206  - 10/07/2026, 11:44:33 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"feynman-005\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":0,\"outcome\":\"teach_back_assessment_quote_source\"}\n",
  "# [Nest] 6206  - 10/07/2026, 11:44:33 PM    WARN [StudentUploadedWrongQuestionService] {\"event\":\"wrong_question_coaching_evaluation_failed\",\"wrongQuestionId\":7,\"requestId\":\"feynman-005\",\"version\":1,\"phase\":\"explain\",\"protocolVersion\":\"wrong-question-teachback.v2\"}\n",
  "# [Nest] 6206  - 10/07/2026, 11:44:33 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6206  - 10/07/2026, 11:44:33 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"feynman-006\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 6206  - 10/07/2026, 11:44:33 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6206  - 10/07/2026, 11:44:33 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"feynman-007\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# Subtest: 费曼复述只说懂了时，即使模型建议通过也不进入练习\n",
  "ok 598 - 费曼复述只说懂了时，即使模型建议通过也不进入练习\n",
  "  ---\n",
  "  duration_ms: 1.564583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 费曼复述缺少可核对的理由证据时，模型的练习建议不能放行\n",
  "ok 599 - 费曼复述缺少可核对的理由证据时，模型的练习建议不能放行\n",
  "  ---\n",
  "  duration_ms: 1.6495\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 费曼复述有错误时返回补讲，并指出本次的具体错误\n",
  "ok 600 - 费曼复述有错误时返回补讲，并指出本次的具体错误\n",
  "  ---\n",
  "  duration_ms: 0.44025\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 正确的口语做法、理由和自检说明可通过，并在重新读取时保持进度\n",
  "ok 601 - 正确的口语做法、理由和自检说明可通过，并在重新读取时保持进度\n",
  "  ---\n",
  "  duration_ms: 0.802625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 模型引用学生未说过的理由时不能通过\n",
  "ok 602 - 模型引用学生未说过的理由时不能通过\n",
  "  ---\n",
  "  duration_ms: 0.679042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 同次费曼复述可分轮补充，不要求一次背完整段落\n",
  "ok 603 - 同次费曼复述可分轮补充，不要求一次背完整段落\n",
  "  ---\n",
  "  duration_ms: 0.776416\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 只报选项时不能用重复的答案充当三项解释证据\n",
  "ok 604 - 只报选项时不能用重复的答案充当三项解释证据\n",
  "  ---\n",
  "  duration_ms: 0.331417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 6265  - 10/07/2026, 11:44:35 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6265  - 10/07/2026, 11:44:35 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition\",\"traceId\":\"3183bbba-c07f-4a03-965c-3ac132922d5b\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":1,\"outcome\":\"success\"}\n",
  "# [Nest] 6265  - 10/07/2026, 11:44:35 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6265  - 10/07/2026, 11:44:35 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"variants\",\"traceId\":\"15f94e31-5ee4-4141-a176-e92744374ca0\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 6265  - 10/07/2026, 11:44:35 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6265  - 10/07/2026, 11:44:35 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition\",\"traceId\":\"50e61fc5-7944-4ff7-be9c-56e2521d388f\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# Subtest: 无指令库仍可识别并再生成五题，固定协议与学生数据分开传递\n",
  "ok 605 - 无指令库仍可识别并再生成五题，固定协议与学生数据分开传递\n",
  "  ---\n",
  "  duration_ms: 2.343833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 几何示意图格式不安全时丢弃示意图，不阻断错题识别\n",
  "ok 606 - 几何示意图格式不安全时丢弃示意图，不阻断错题识别\n",
  "  ---\n",
  "  duration_ms: 0.277125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 用户图片经过上传、学习地图、费曼、变式、反思的完整后端流程\n",
  "ok 607 - 用户图片经过上传、学习地图、费曼、变式、反思的完整后端流程 # SKIP\n",
  "  ---\n",
  "  duration_ms: 0.322458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 6366  - 10/07/2026, 11:44:39 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_first_content\",\"operation\":\"learning_map\",\"traceId\":\"02478fe6-0f3b-4fa1-a508-56bc5c573433\",\"attempt\":1,\"modelId\":17,\"modelCode\":\"deepseek-flash\",\"elapsedMs\":2}\n",
  "# [Nest] 6366  - 10/07/2026, 11:44:39 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6366  - 10/07/2026, 11:44:39 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"learning_map\",\"traceId\":\"02478fe6-0f3b-4fa1-a508-56bc5c573433\",\"attempt\":1,\"modelId\":17,\"modelCode\":\"deepseek-flash\",\"firstContentMs\":2,\"elapsedMs\":8,\"outcome\":\"success\"}\n",
  "# [Nest] 6366  - 10/07/2026, 11:44:39 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6366  - 10/07/2026, 11:44:39 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# (node:6366) ExperimentalWarning: The MockTimers API is an experimental feature and might change at any time\n",
  "# (Use `node --trace-warnings ...` to show where the warning was created)\n",
  "# Subtest: single-practice explicitly injects the standard student chat service\n",
  "ok 608 - single-practice explicitly injects the standard student chat service\n",
  "  ---\n",
  "  duration_ms: 0.389208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: live DeepSeek Flash configuration reaches the real streamed explanation request\n",
  "ok 609 - live DeepSeek Flash configuration reaches the real streamed explanation request\n",
  "  ---\n",
  "  duration_ms: 31.91875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: wrong-question coaching never falls through from a failed gateway alias to direct Flash\n",
  "ok 610 - wrong-question coaching never falls through from a failed gateway alias to direct Flash\n",
  "  ---\n",
  "  duration_ms: 0.702791\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: single-practice reuses the standard student chat completion path\n",
  "ok 611 - single-practice reuses the standard student chat completion path\n",
  "  ---\n",
  "  duration_ms: 0.549416\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: wrong-question tasks stay on DeepSeek V4.1 Flash while image recognition stays on GLM\n",
  "ok 612 - wrong-question tasks stay on DeepSeek V4.1 Flash while image recognition stays on GLM\n",
  "  ---\n",
  "  duration_ms: 0.545958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a stale V4 Pro connection record still calls V4.1 Flash for wrong-question text work\n",
  "ok 613 - a stale V4 Pro connection record still calls V4.1 Flash for wrong-question text work\n",
  "  ---\n",
  "  duration_ms: 0.3495\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: Flash uses low reasoning for connection, chat and streaming while retaining image payload\n",
  "ok 614 - Flash uses low reasoning for connection, chat and streaming while retaining image payload\n",
  "  ---\n",
  "  duration_ms: 0.177292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: first-content deadline stops applying after first content and still rejects silent streams\n",
  "ok 615 - first-content deadline stops applying after first content and still rejects silent streams\n",
  "  ---\n",
  "  duration_ms: 2.958208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: current map, discussion, variant and assessment paths each record one model attempt\n",
  "ok 616 - current map, discussion, variant and assessment paths each record one model attempt\n",
  "  ---\n",
  "  duration_ms: 0.948292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 6426  - 10/07/2026, 11:44:42 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# Subtest: monotonic checkpoints retain first content and accumulate saves without message body\n",
  "ok 617 - monotonic checkpoints retain first content and accumulate saves without message body\n",
  "  ---\n",
  "  duration_ms: 0.67975\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: client metric validates timing and drops arbitrary content\n",
  "ok 618 - client metric validates timing and drops arbitrary content\n",
  "  ---\n",
  "  duration_ms: 0.429666\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: owned question required; stalled metric insertion does not hold response\n",
  "ok 619 - owned question required; stalled metric insertion does not hold response\n",
  "  ---\n",
  "  duration_ms: 0.249708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: model stream completes even while metric insertion is stalled\n",
  "ok 620 - model stream completes even while metric insertion is stalled\n",
  "  ---\n",
  "  duration_ms: 0.384667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: photo recognition returns its validated card without waiting for model metrics\n",
  "ok 621 - photo recognition returns its validated card without waiting for model metrics\n",
  "  ---\n",
  "  duration_ms: 0.625875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: learning map iterator finishes without waiting for model metrics\n",
  "ok 622 - learning map iterator finishes without waiting for model metrics\n",
  "  ---\n",
  "  duration_ms: 0.318292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: recognition stream finishes without waiting for model metrics\n",
  "ok 623 - recognition stream finishes without waiting for model metrics\n",
  "  ---\n",
  "  duration_ms: 0.372583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: failed photo recognition propagates the original model error despite stalled metrics\n",
  "ok 624 - failed photo recognition propagates the original model error despite stalled metrics\n",
  "  ---\n",
  "  duration_ms: 0.13475\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: rejected model metric insertion cannot replace a validated photo card\n",
  "ok 625 - rejected model metric insertion cannot replace a validated photo card\n",
  "  ---\n",
  "  duration_ms: 2.78475\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 6476  - 10/07/2026, 11:44:44 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6476  - 10/07/2026, 11:44:44 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6476  - 10/07/2026, 11:44:44 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6476  - 10/07/2026, 11:44:44 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6476  - 10/07/2026, 11:44:44 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6476  - 10/07/2026, 11:44:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_first_content\",\"operation\":\"learning_map\",\"traceId\":\"0480d7ec-c56f-45fe-a80f-6734c0a9ab87\",\"attempt\":1,\"modelId\":1,\"modelCode\":\"fixture\",\"elapsedMs\":0}\n",
  "# [Nest] 6476  - 10/07/2026, 11:44:44 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6476  - 10/07/2026, 11:44:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"learning_map\",\"traceId\":\"0480d7ec-c56f-45fe-a80f-6734c0a9ab87\",\"attempt\":1,\"modelId\":1,\"modelCode\":\"fixture\",\"firstContentMs\":0,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 6476  - 10/07/2026, 11:44:44 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6476  - 10/07/2026, 11:44:44 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6476  - 10/07/2026, 11:44:44 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6476  - 10/07/2026, 11:44:44 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6476  - 10/07/2026, 11:44:44 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6476  - 10/07/2026, 11:44:44 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6476  - 10/07/2026, 11:44:44 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6476  - 10/07/2026, 11:44:44 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6476  - 10/07/2026, 11:44:44 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6476  - 10/07/2026, 11:44:44 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6476  - 10/07/2026, 11:44:44 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6476  - 10/07/2026, 11:44:44 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6476  - 10/07/2026, 11:44:44 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6476  - 10/07/2026, 11:44:44 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6476  - 10/07/2026, 11:44:44 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6476  - 10/07/2026, 11:44:44 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6476  - 10/07/2026, 11:44:44 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6476  - 10/07/2026, 11:44:44 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6476  - 10/07/2026, 11:44:44 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6476  - 10/07/2026, 11:44:44 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6476  - 10/07/2026, 11:44:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_first_content\",\"operation\":\"learning_map\",\"traceId\":\"76d5c894-6136-4880-b0e2-ab10949f2e52\",\"attempt\":1,\"modelId\":1,\"modelCode\":\"fixture\",\"elapsedMs\":0}\n",
  "# [Nest] 6476  - 10/07/2026, 11:44:44 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6476  - 10/07/2026, 11:44:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"learning_map\",\"traceId\":\"76d5c894-6136-4880-b0e2-ab10949f2e52\",\"attempt\":1,\"modelId\":1,\"modelCode\":\"fixture\",\"firstContentMs\":0,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 6476  - 10/07/2026, 11:44:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_first_content\",\"operation\":\"learning_map\",\"traceId\":\"e3808935-cb1c-42fe-81a1-38cb66c9a937\",\"attempt\":1,\"modelId\":1,\"modelCode\":\"fixture\",\"elapsedMs\":0}\n",
  "# [Nest] 6476  - 10/07/2026, 11:44:44 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6476  - 10/07/2026, 11:44:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"learning_map\",\"traceId\":\"e3808935-cb1c-42fe-81a1-38cb66c9a937\",\"attempt\":1,\"modelId\":1,\"modelCode\":\"fixture\",\"firstContentMs\":0,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 6476  - 10/07/2026, 11:44:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_first_content\",\"operation\":\"learning_map\",\"traceId\":\"c5bcac1b-2625-409f-8d52-4db71ffcfedb\",\"attempt\":1,\"modelId\":1,\"modelCode\":\"fixture\",\"elapsedMs\":0}\n",
  "# [Nest] 6476  - 10/07/2026, 11:44:44 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6476  - 10/07/2026, 11:44:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"learning_map\",\"traceId\":\"c5bcac1b-2625-409f-8d52-4db71ffcfedb\",\"attempt\":1,\"modelId\":1,\"modelCode\":\"fixture\",\"firstContentMs\":0,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 6476  - 10/07/2026, 11:44:44 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# Subtest: 没有学生过程的追问不猜具体错因，错误质疑要求重新核验而不迎合\n",
  "ok 626 - 没有学生过程的追问不猜具体错因，错误质疑要求重新核验而不迎合\n",
  "  ---\n",
  "  duration_ms: 1.784792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 流式反思与JSON追问使用同一数学核验约束，不更改阶段或结束规则\n",
  "ok 627 - 流式反思与JSON追问使用同一数学核验约束，不更改阶段或结束规则\n",
  "  ---\n",
  "  duration_ms: 0.533417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 地图字段结构必须完整，失败不降级为第一问\n",
  "ok 628 - 地图字段结构必须完整，失败不降级为第一问\n",
  "  ---\n",
  "  duration_ms: 0.569083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 学生选择补绘时，几何学习地图生成并校验受限讲解图，不让模型返回 SVG\n",
  "ok 629 - 学生选择补绘时，几何学习地图生成并校验受限讲解图，不让模型返回 SVG\n",
  "  ---\n",
  "  duration_ms: 0.700334\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 非几何学习地图不额外请求讲解图\n",
  "ok 630 - 非几何学习地图不额外请求讲解图\n",
  "  ---\n",
  "  duration_ms: 0.140583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 完整学习地图在生成中先推送可展示内容，完成后才确认完整结构\n",
  "ok 631 - 完整学习地图在生成中先推送可展示内容，完成后才确认完整结构\n",
  "  ---\n",
  "  duration_ms: 0.639459\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 变式必要图缺失或无效拒绝，有效图保留\n",
  "ok 632 - 变式必要图缺失或无效拒绝，有效图保留\n",
  "  ---\n",
  "  duration_ms: 0.923875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 几何变式漏图时复用已验证的原题关系骨架\n",
  "ok 633 - 几何变式漏图时复用已验证的原题关系骨架\n",
  "  ---\n",
  "  duration_ms: 0.248416\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 几何变式提示提供完整的受限图形协议\n",
  "ok 634 - 几何变式提示提供完整的受限图形协议\n",
  "  ---\n",
  "  duration_ms: 0.216584\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 几何图不能把错误坐标标成中点或把不平行线标成平行\n",
  "ok 635 - 几何图不能把错误坐标标成中点或把不平行线标成平行\n",
  "  ---\n",
  "  duration_ms: 0.556375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 排版等价直接通过，语义等价使用完整题目评估\n",
  "ok 636 - 排版等价直接通过，语义等价使用完整题目评估\n",
  "  ---\n",
  "  duration_ms: 0.209958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 指数括号不能错误消除，不确定不能记学生错\n",
  "ok 637 - 指数括号不能错误消除，不确定不能记学生错\n",
  "  ---\n",
  "  duration_ms: 0.108333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 多选乱序一致，选择题不调用模型\n",
  "ok 638 - 多选乱序一致，选择题不调用模型\n",
  "  ---\n",
  "  duration_ms: 0.106375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 费曼使用已有原话，禁止重述三项\n",
  "ok 639 - 费曼使用已有原话，禁止重述三项\n",
  "  ---\n",
  "  duration_ms: 0.104833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 显示修复双转义换行，不损坏LaTeX命令\n",
  "ok 640 - 显示修复双转义换行，不损坏LaTeX命令\n",
  "  ---\n",
  "  duration_ms: 0.042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 原题追问采用自由对话并保留上下文，学生原话不能进入系统指令\n",
  "ok 641 - 原题追问采用自由对话并保留上下文，学生原话不能进入系统指令\n",
  "  ---\n",
  "  duration_ms: 0.14375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 原题高效引导不污染费曼阶段，地图仍一次完整呈现\n",
  "ok 642 - 原题高效引导不污染费曼阶段，地图仍一次完整呈现\n",
  "  ---\n",
  "  duration_ms: 0.249458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 追问逐段返回正文，完整回复不要求JSON包装\n",
  "ok 643 - 追问逐段返回正文，完整回复不要求JSON包装\n",
  "  ---\n",
  "  duration_ms: 0.274959\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 错题聊天在学生明确要求画图时开放受控图示代码块\n",
  "ok 644 - 错题聊天在学生明确要求画图时开放受控图示代码块\n",
  "  ---\n",
  "  duration_ms: 0.32675\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 完整学习地图保留原预算，练习和自由追问使用较小输出预算\n",
  "ok 645 - 完整学习地图保留原预算，练习和自由追问使用较小输出预算\n",
  "  ---\n",
  "  duration_ms: 0.490666\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 已结束但公式未闭合的追问仍不算完整回复\n",
  "ok 646 - 已结束但公式未闭合的追问仍不算完整回复\n",
  "  ---\n",
  "  duration_ms: 0.245917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 简单讲解允许省略重复栏目，必要步骤与易错点仍必填\n",
  "ok 647 - 简单讲解允许省略重复栏目，必要步骤与易错点仍必填\n",
  "  ---\n",
  "  duration_ms: 0.362708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 流式简单讲解不要求内层标题，但仍拒绝缺失或空白的必要章节\n",
  "ok 648 - 流式简单讲解不要求内层标题，但仍拒绝缺失或空白的必要章节\n",
  "  ---\n",
  "  duration_ms: 0.485125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 原题转录协议要求完整题干，不能被学生步骤字段覆盖\n",
  "ok 649 - 原题转录协议要求完整题干，不能被学生步骤字段覆盖\n",
  "  ---\n",
  "  duration_ms: 0.210833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 正文完成不等待统计数据库写入\n",
  "ok 650 - 正文完成不等待统计数据库写入\n",
  "  ---\n",
  "  duration_ms: 0.25875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 确认、提问和作答都走正常模型对话，不返回固定话术\n",
  "ok 651 - 确认、提问和作答都走正常模型对话，不返回固定话术\n",
  "  ---\n",
  "  duration_ms: 0.494584\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 错题本对话在网关开启时复用学生 AI 教练的已映射模型，图片也走同一路由\n",
  "ok 652 - 错题本对话在网关开启时复用学生 AI 教练的已映射模型，图片也走同一路由\n",
  "  ---\n",
  "  duration_ms: 0.454041\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 地图保存后重读不重复调用，历史读取不触发AI，越权拒绝\n",
  "ok 653 - 地图保存后重读不重复调用，历史读取不触发AI，越权拒绝\n",
  "  ---\n",
  "  duration_ms: 1.791833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 流式地图只在完整内容到达后保存\n",
  "ok 654 - 流式地图只在完整内容到达后保存\n",
  "  ---\n",
  "  duration_ms: 0.6635\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 学习地图不自动绘图，学生选择补绘时才追加经过校验的讲解图\n",
  "ok 655 - 学习地图不自动绘图，学生选择补绘时才追加经过校验的讲解图\n",
  "  ---\n",
  "  duration_ms: 0.602541\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 一道正确结束本轮，重放不重复提交，不写长期掌握\n",
  "ok 656 - 一道正确结束本轮，重放不重复提交，不写长期掌握\n",
  "  ---\n",
  "  duration_ms: 1.787833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 答错保留反馈，再生成新题，错误历史不覆盖\n",
  "ok 657 - 答错保留反馈，再生成新题，错误历史不覆盖\n",
  "  ---\n",
  "  duration_ms: 0.5865\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 过期版本和非当前题拒绝提交\n",
  "ok 658 - 过期版本和非当前题拒绝提交\n",
  "  ---\n",
  "  duration_ms: 0.330292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 地图和追问读取本人档案年级，只投影年级名称且不泄漏档案\n",
  "ok 659 - 地图和追问读取本人档案年级，只投影年级名称且不泄漏档案\n",
  "  ---\n",
  "  duration_ms: 0.46425\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: wrong-question coordination advances only after facts bind the actual row\n",
  "ok 660 - wrong-question coordination advances only after facts bind the actual row\n",
  "  ---\n",
  "  duration_ms: 1.877792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: wrong-question coordination replays the same business input and rejects a different one\n",
  "ok 661 - wrong-question coordination replays the same business input and rejects a different one\n",
  "  ---\n",
  "  duration_ms: 0.317208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: wrong-question coordination rejects a forged pre-facts row ref and skipped phase\n",
  "ok 662 - wrong-question coordination rejects a forged pre-facts row ref and skipped phase\n",
  "  ---\n",
  "  duration_ms: 0.093458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: wrong-question coordination rejects un-fingerprinted answer and raw receipt fields\n",
  "ok 663 - wrong-question coordination rejects un-fingerprinted answer and raw receipt fields\n",
  "  ---\n",
  "  duration_ms: 0.086042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: canonical correction validates the source fence then delegates grading to LearningUnit\n",
  "ok 664 - canonical correction validates the source fence then delegates grading to LearningUnit\n",
  "  ---\n",
  "  duration_ms: 1.055375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: canonical correction rejects a retired history projection before invoking the sole LearningUnit writer\n",
  "ok 665 - canonical correction rejects a retired history projection before invoking the sole LearningUnit writer\n",
  "  ---\n",
  "  duration_ms: 0.252958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: Stage A refuses an uninitialized legacy wrong-question instead of inventing pending/count=1\n",
  "ok 666 - Stage A refuses an uninitialized legacy wrong-question instead of inventing pending/count=1\n",
  "  ---\n",
  "  duration_ms: 0.588375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: Related to \\#78: lifecycle source fence follows the approved question and formal knowledge-point links\n",
  "ok 667 - Related to \\#78: lifecycle source fence follows the approved question and formal knowledge-point links\n",
  "  ---\n",
  "  duration_ms: 1.718167\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a retired question remains readable from historical wrong-question state but cannot accept another correction\n",
  "ok 668 - a retired question remains readable from historical wrong-question state but cannot accept another correction\n",
  "  ---\n",
  "  duration_ms: 0.207\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: lifecycle receipt rejects a reused idempotency key when its source or state fence differs\n",
  "ok 669 - lifecycle receipt rejects a reused idempotency key when its source or state fence differs\n",
  "  ---\n",
  "  duration_ms: 0.347542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: the Prisma correction-book Adapter hides joins and derives canonical resolved status\n",
  "ok 670 - the Prisma correction-book Adapter hides joins and derives canonical resolved status\n",
  "  ---\n",
  "  duration_ms: 3.509291\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: the Prisma correction-book summary keeps the legacy list precedence in one ranked started read\n",
  "ok 671 - the Prisma correction-book summary keeps the legacy list precedence in one ranked started read\n",
  "  ---\n",
  "  duration_ms: 0.310958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: the Prisma correction-book summary falls back to the newest pending row when nothing started\n",
  "ok 672 - the Prisma correction-book summary falls back to the newest pending row when nothing started\n",
  "  ---\n",
  "  duration_ms: 0.145958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 手动 guide → explain 保存输入而不伪造 AI 通过或掌握\n",
  "ok 673 - 手动 guide → explain 保存输入而不伪造 AI 通过或掌握\n",
  "  ---\n",
  "  duration_ms: 1.767041\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 手动 explain → practice 保存输入而不伪造 AI 通过或掌握\n",
  "ok 674 - 手动 explain → practice 保存输入而不伪造 AI 通过或掌握\n",
  "  ---\n",
  "  duration_ms: 0.419708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 无须先发送内容，相同请求重放不再次推进\n",
  "ok 675 - 无须先发送内容，相同请求重放不再次推进\n",
  "  ---\n",
  "  duration_ms: 0.720167\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 后续阶段推进后重放旧请求返回当前状态，不回退或跳步\n",
  "ok 676 - 后续阶段推进后重放旧请求返回当前状态，不回退或跳步\n",
  "  ---\n",
  "  duration_ms: 0.612792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 版本或阶段过期、跨学生和并发冲突不能覆盖进度\n",
  "ok 677 - 版本或阶段过期、跨学生和并发冲突不能覆盖进度\n",
  "  ---\n",
  "  duration_ms: 0.238084\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 不能手动从 practice 跳过五题或写完成反思\n",
  "ok 678 - 不能手动从 practice 跳过五题或写完成反思\n",
  "  ---\n",
  "  duration_ms: 0.080167\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 不能手动从 review 跳过五题或写完成反思\n",
  "ok 679 - 不能手动从 review 跳过五题或写完成反思\n",
  "  ---\n",
  "  duration_ms: 0.049083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 格式错误与和聊天共用请求号不能写入\n",
  "ok 680 - 格式错误与和聊天共用请求号不能写入\n",
  "  ---\n",
  "  duration_ms: 0.247541\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 6727  - 10/07/2026, 11:44:55 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=b175c3a4-447c-4b9e-a14d-0b86d6302925 mode=chat provider=ollama modelCode=test stage=request_sent elapsedMs=0\n",
  "# [Nest] 6727  - 10/07/2026, 11:44:55 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=b175c3a4-447c-4b9e-a14d-0b86d6302925 mode=chat provider=ollama modelCode=test stage=response_headers elapsedMs=1 status=400\n",
  "# [Nest] 6727  - 10/07/2026, 11:44:55 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6727  - 10/07/2026, 11:44:55 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=a678596d-3f5c-4adb-8fa1-868b7213fc22 mode=chat provider=ollama modelCode=test stage=request_sent elapsedMs=0\n",
  "# [Nest] 6727  - 10/07/2026, 11:44:55 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=a678596d-3f5c-4adb-8fa1-868b7213fc22 mode=chat provider=ollama modelCode=test stage=response_headers elapsedMs=0 status=401\n",
  "# [Nest] 6727  - 10/07/2026, 11:44:55 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6727  - 10/07/2026, 11:44:55 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=077f631e-c80a-4c87-8861-540ad44a7cbd mode=chat provider=ollama modelCode=test stage=request_sent elapsedMs=0\n",
  "# [Nest] 6727  - 10/07/2026, 11:44:55 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=077f631e-c80a-4c87-8861-540ad44a7cbd mode=chat provider=ollama modelCode=test stage=response_headers elapsedMs=0 status=429\n",
  "# [Nest] 6727  - 10/07/2026, 11:44:55 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6727  - 10/07/2026, 11:44:55 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=40037878-41e0-42dc-8417-dd2118fe1f4d mode=chat provider=ollama modelCode=test stage=request_sent elapsedMs=0\n",
  "# [Nest] 6727  - 10/07/2026, 11:44:55 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=40037878-41e0-42dc-8417-dd2118fe1f4d mode=chat provider=ollama modelCode=test stage=response_headers elapsedMs=0 status=502\n",
  "# [Nest] 6727  - 10/07/2026, 11:44:55 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6727  - 10/07/2026, 11:44:55 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=b682c7db-939e-4dfa-91d7-5ecc1b20b79b mode=chat provider=ollama modelCode=test stage=request_sent elapsedMs=0\n",
  "# [Nest] 6727  - 10/07/2026, 11:44:55 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=b682c7db-939e-4dfa-91d7-5ecc1b20b79b mode=chat provider=ollama modelCode=test stage=response_headers elapsedMs=0 status=200\n",
  "# [Nest] 6727  - 10/07/2026, 11:44:55 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6727  - 10/07/2026, 11:44:55 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=3d65710e-1566-4885-abd3-f6d1b3abf94c mode=chat provider=ollama modelCode=test stage=request_sent elapsedMs=0\n",
  "# [Nest] 6727  - 10/07/2026, 11:44:55 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=3d65710e-1566-4885-abd3-f6d1b3abf94c mode=chat provider=ollama modelCode=test stage=response_headers elapsedMs=0 status=200\n",
  "# [Nest] 6727  - 10/07/2026, 11:44:55 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6727  - 10/07/2026, 11:44:55 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=6de2656b-53fd-4e99-9ffd-794bf42541e8 mode=chat provider=ollama modelCode=test stage=request_sent elapsedMs=0\n",
  "# [Nest] 6727  - 10/07/2026, 11:44:55 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=6de2656b-53fd-4e99-9ffd-794bf42541e8 mode=chat provider=ollama modelCode=test stage=response_headers elapsedMs=0 status=200\n",
  "# [Nest] 6727  - 10/07/2026, 11:44:55 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 6727  - 10/07/2026, 11:44:55 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=825d705a-f149-4a41-832a-e43ca9ff40df mode=chat provider=ollama modelCode=test stage=request_sent elapsedMs=0\n",
  "# [Nest] 6727  - 10/07/2026, 11:44:55 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=825d705a-f149-4a41-832a-e43ca9ff40df mode=chat provider=ollama modelCode=test stage=response_headers elapsedMs=1 status=200\n",
  "# [Nest] 6727  - 10/07/2026, 11:44:55 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# Subtest: single variant preserves safe failure category: HTTP 400 \n",
  "ok 681 - single variant preserves safe failure category: HTTP 400 \n",
  "  ---\n",
  "  duration_ms: 3.02475\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: single variant preserves safe failure category: HTTP 401 \n",
  "ok 682 - single variant preserves safe failure category: HTTP 401 \n",
  "  ---\n",
  "  duration_ms: 0.469459\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: single variant preserves safe failure category: HTTP 429 \n",
  "ok 683 - single variant preserves safe failure category: HTTP 429 \n",
  "  ---\n",
  "  duration_ms: 0.5925\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: single variant preserves safe failure category: HTTP 502 \n",
  "ok 684 - single variant preserves safe failure category: HTTP 502 \n",
  "  ---\n",
  "  duration_ms: 0.425917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: single variant preserves safe failure category: HTTP 200 html\n",
  "ok 685 - single variant preserves safe failure category: HTTP 200 html\n",
  "  ---\n",
  "  duration_ms: 0.946209\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: single variant preserves safe failure category: HTTP 200 sse\n",
  "ok 686 - single variant preserves safe failure category: HTTP 200 sse\n",
  "  ---\n",
  "  duration_ms: 0.390625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: single variant preserves safe failure category: HTTP 200 json\n",
  "ok 687 - single variant preserves safe failure category: HTTP 200 json\n",
  "  ---\n",
  "  duration_ms: 0.337083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: single variant preserves safe failure category: HTTP 200 empty\n",
  "ok 688 - single variant preserves safe failure category: HTTP 200 empty\n",
  "  ---\n",
  "  duration_ms: 0.281833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: unfinished title is visible before the rest of the JSON arrives\n",
  "ok 689 - unfinished title is visible before the rest of the JSON arrives\n",
  "  ---\n",
  "  duration_ms: 0.62\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: all chunk boundaries preserve JSON escapes and do not expose nested or unknown fields\n",
  "ok 690 - all chunk boundaries preserve JSON escapes and do not expose nested or unknown fields\n",
  "  ---\n",
  "  duration_ms: 0.413083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: split unicode escapes, surrogate pairs and fenced JSON stay display-safe\n",
  "ok 691 - split unicode escapes, surrogate pairs and fenced JSON stay display-safe\n",
  "  ---\n",
  "  duration_ms: 0.125583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 核对卡编辑、补齐、保存和失败恢复经过真实 PostgreSQL\n",
  "ok 692 - 核对卡编辑、补齐、保存和失败恢复经过真实 PostgreSQL # SKIP\n",
  "  ---\n",
  "  duration_ms: 0.325292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: the common learning Interface delegates legacy commands without rewriting request identity\n",
  "ok 693 - the common learning Interface delegates legacy commands without rewriting request identity\n",
  "  ---\n",
  "  duration_ms: 1.182125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a resolved photo target rejects legacy conversation writes before touching its Adapter\n",
  "ok 694 - a resolved photo target rejects legacy conversation writes before touching its Adapter\n",
  "  ---\n",
  "  duration_ms: 0.246167\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: PostgreSQL: 上传到辅导跨连接恢复原图、隔离权限、旧题补图、过期与并发确认\n",
  "ok 695 - PostgreSQL: 上传到辅导跨连接恢复原图、隔离权限、旧题补图、过期与并发确认 # SKIP\n",
  "  ---\n",
  "  duration_ms: 0.3495\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 原图在普通识别清理临时文件后仍可恢复，且只允许题目本人读取\n",
  "ok 696 - 原图在普通识别清理临时文件后仍可恢复，且只允许题目本人读取\n",
  "  ---\n",
  "  duration_ms: 5.6925\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 原图在流式识别清理临时文件后仍可恢复，且只允许题目本人读取\n",
  "ok 697 - 原图在流式识别清理临时文件后仍可恢复，且只允许题目本人读取\n",
  "  ---\n",
  "  duration_ms: 1.662791\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 7025  - 10/07/2026, 11:45:06 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 7025  - 10/07/2026, 11:45:06 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 7025  - 10/07/2026, 11:45:06 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 7025  - 10/07/2026, 11:45:06 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 7025  - 10/07/2026, 11:45:06 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 7025  - 10/07/2026, 11:45:06 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 7025  - 10/07/2026, 11:45:06 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 7025  - 10/07/2026, 11:45:06 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# Subtest: 阶段提问的非法 JSON 有一次格式修复机会，仍保留上下文\n",
  "ok 698 - 阶段提问的非法 JSON 有一次格式修复机会，仍保留上下文\n",
  "  ---\n",
  "  duration_ms: 1.628\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 连续非法 JSON 有界失败，阶段对话不再误报重新上传错题卡\n",
  "ok 699 - 连续非法 JSON 有界失败，阶段对话不再误报重新上传错题卡\n",
  "  ---\n",
  "  duration_ms: 0.471375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 合法 JSON 缺少 reply 不伪造回复\n",
  "ok 700 - 合法 JSON 缺少 reply 不伪造回复\n",
  "  ---\n",
  "  duration_ms: 0.14625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 有效阶段回复不额外调用模型\n",
  "ok 701 - 有效阶段回复不额外调用模型\n",
  "  ---\n",
  "  duration_ms: 0.315208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: HTML 上游错误保持接口分类，不进行格式修复\n",
  "ok 702 - HTML 上游错误保持接口分类，不进行格式修复\n",
  "  ---\n",
  "  duration_ms: 0.291792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 格式修复失败后停止，不再换模型叠加请求\n",
  "ok 703 - 格式修复失败后停止，不再换模型叠加请求\n",
  "  ---\n",
  "  duration_ms: 0.378792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 真实阶段入口经过 JSON 解析：修复成功只保存一次\n",
  "ok 704 - 真实阶段入口经过 JSON 解析：修复成功只保存一次\n",
  "  ---\n",
  "  duration_ms: 1.348\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 真实阶段入口经过 JSON 解析：修复失败不改变状态\n",
  "ok 705 - 真实阶段入口经过 JSON 解析：修复失败不改变状态\n",
  "  ---\n",
  "  duration_ms: 0.409292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: \\#538: 上传错题五题训练的判分忽略 LaTeX 包裹与大小写，且不删小数点、不压上标\n",
  "ok 706 - \\#538: 上传错题五题训练的判分忽略 LaTeX 包裹与大小写，且不删小数点、不压上标\n",
  "  ---\n",
  "  duration_ms: 1.112666\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: \\#538: 上传错题五题训练将全角小数和半角小数判为同一答案\n",
  "ok 707 - \\#538: 上传错题五题训练将全角小数和半角小数判为同一答案\n",
  "  ---\n",
  "  duration_ms: 0.202667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: wrongbook eval rejects transport, persistence and unsupported scoring evidence\n",
  "ok 708 - wrongbook eval rejects transport, persistence and unsupported scoring evidence\n",
  "  ---\n",
  "  duration_ms: 167.087416\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 7149  - 10/07/2026, 11:45:12 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters\n",
  "# Subtest: student edits private knowledge tags and refreshes without changing another owner of the same question\n",
  "ok 709 - student edits private knowledge tags and refreshes without changing another owner of the same question\n",
  "  ---\n",
  "  duration_ms: 520.854292\n",
  "  type: 'test'\n",
  "  ...\n",
  "1..709\n",
  "# tests 709\n",
  "# suites 0\n",
  "# pass 693\n",
  "# fail 0\n",
  "# cancelled 0\n",
  "# skipped 16\n",
  "# todo 0\n",
  "# duration_ms 116128.995833\n"
]
````
<!-- END JSON LINES .runtime/local-ci/20261007-234233-70434/backend-student-learning.log -->

</details>

<details>
<summary>.runtime/local-ci/20261007-234233-70434/frontend-student-learning.log（58698 bytes；JSON LINES）</summary>

<!-- BEGIN JSON LINES .runtime/local-ci/20261007-234233-70434/frontend-student-learning.log -->
````json
[
  "npm notice run xiangyang-frontend@1.0.0 test:ci\n",
  "npm notice run node scripts/run-ci-tests.js\n",
  "TAP version 13\n",
  "# Subtest: one turn records user wait milestones without answer content\n",
  "ok 1 - one turn records user wait milestones without answer content\n",
  "  ---\n",
  "  duration_ms: 1.992375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: fallback and missing content retain separate outcome and null milestones\n",
  "ok 2 - fallback and missing content retain separate outcome and null milestones\n",
  "  ---\n",
  "  duration_ms: 0.075125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 完整 short_answer 解答题按普通正文呈现而不是题卡失败\n",
  "ok 3 - 完整 short_answer 解答题按普通正文呈现而不是题卡失败\n",
  "  ---\n",
  "  duration_ms: 1.145\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 完整 essay 解答题按普通正文呈现而不是题卡失败\n",
  "ok 4 - 完整 essay 解答题按普通正文呈现而不是题卡失败\n",
  "  ---\n",
  "  duration_ms: 0.191708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 完整 open 解答题按普通正文呈现而不是题卡失败\n",
  "ok 5 - 完整 open 解答题按普通正文呈现而不是题卡失败\n",
  "  ---\n",
  "  duration_ms: 0.150125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 完整 open_ended 解答题按普通正文呈现而不是题卡失败\n",
  "ok 6 - 完整 open_ended 解答题按普通正文呈现而不是题卡失败\n",
  "  ---\n",
  "  duration_ms: 0.074458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 完整 written_response 解答题按普通正文呈现而不是题卡失败\n",
  "ok 7 - 完整 written_response 解答题按普通正文呈现而不是题卡失败\n",
  "  ---\n",
  "  duration_ms: 0.079917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 开放题保留前面的配图且不读取协议后的额外题目或答案\n",
  "ok 8 - 开放题保留前面的配图且不读取协议后的额外题目或答案\n",
  "  ---\n",
  "  duration_ms: 0.089917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 缺失题干、残缺选择题、未知类型或未完成协议不能降级成完整解答题\n",
  "ok 9 - 缺失题干、残缺选择题、未知类型或未完成协议不能降级成完整解答题\n",
  "  ---\n",
  "  duration_ms: 0.680917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 普通解答题正文无需协议也能保持原样\n",
  "ok 10 - 普通解答题正文无需协议也能保持原样\n",
  "  ---\n",
  "  duration_ms: 0.078542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: AI 教练选择题协议只接受 A-D 四个选项\n",
  "ok 11 - AI 教练选择题协议只接受 A-D 四个选项\n",
  "  ---\n",
  "  duration_ms: 4.070875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: AI 教练填空题协议可渲染输入框\n",
  "ok 12 - AI 教练填空题协议可渲染输入框\n",
  "  ---\n",
  "  duration_ms: 0.175667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: AI 教练作答以可见文字和可统计标记一起进入现有聊天记录\n",
  "ok 13 - AI 教练作答以可见文字和可统计标记一起进入现有聊天记录\n",
  "  ---\n",
  "  duration_ms: 0.501375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: AI 教练题目协议失真时不生成可交互题卡\n",
  "ok 14 - AI 教练题目协议失真时不生成可交互题卡\n",
  "  ---\n",
  "  duration_ms: 0.083041\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: AI 教练回复出现多道题或无效协议时，只保留第一道有效题且不泄露协议原文\n",
  "ok 15 - AI 教练回复出现多道题或无效协议时，只保留第一道有效题且不泄露协议原文\n",
  "  ---\n",
  "  duration_ms: 0.230875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 流式题卡标记尚未收齐时不泄露协议前缀\n",
  "ok 16 - 流式题卡标记尚未收齐时不泄露协议前缀\n",
  "  ---\n",
  "  duration_ms: 0.070875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 真实题卡缺少公式结束符时仍完整渲染选项，不显示裸美元符号\n",
  "ok 17 - 真实题卡缺少公式结束符时仍完整渲染选项，不显示裸美元符号\n",
  "  ---\n",
  "  duration_ms: 36.172583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 真实旧会话文字题与卡片重复时仅删除相同题目，保留讲解和提示\n",
  "ok 18 - 真实旧会话文字题与卡片重复时仅删除相同题目，保留讲解和提示\n",
  "  ---\n",
  "  duration_ms: 1.694\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 题干或选项不同、协议未完成时不误删文字内容\n",
  "ok 19 - 题干或选项不同、协议未完成时不误删文字内容\n",
  "  ---\n",
  "  duration_ms: 2.763209\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 旧题去重兼容题干和选项折行，仍保留讲解与提示\n",
  "ok 20 - 旧题去重兼容题干和选项折行，仍保留讲解与提示\n",
  "  ---\n",
  "  duration_ms: 0.529417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 旧题去重兼容常见问法改写，仍保留讲解与提示\n",
  "ok 21 - 旧题去重兼容常见问法改写，仍保留讲解与提示\n",
  "  ---\n",
  "  duration_ms: 0.179333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 旧题去重兼容同行选项，仍保留讲解与提示\n",
  "ok 22 - 旧题去重兼容同行选项，仍保留讲解与提示\n",
  "  ---\n",
  "  duration_ms: 0.157041\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 旧题去重兼容强调列表和Unicode指数，仍保留讲解与提示\n",
  "ok 23 - 旧题去重兼容强调列表和Unicode指数，仍保留讲解与提示\n",
  "  ---\n",
  "  duration_ms: 0.193292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 否定、量词、数值和不同题意不因同组选项被删除\n",
  "ok 24 - 否定、量词、数值和不同题意不因同组选项被删除\n",
  "  ---\n",
  "  duration_ms: 0.424208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 代码和图示内容不作为题目正文删除\n",
  "ok 25 - 代码和图示内容不作为题目正文删除\n",
  "  ---\n",
  "  duration_ms: 0.052209\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 同一回复中多份相同旧题均去重，保留中间讲解\n",
  "ok 26 - 同一回复中多份相同旧题均去重，保留中间讲解\n",
  "  ---\n",
  "  duration_ms: 3.927584\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 题干中的数字、坐标和数学条件变化必须保留正文\n",
  "ok 27 - 题干中的数字、坐标和数学条件变化必须保留正文\n",
  "  ---\n",
  "  duration_ms: 0.615792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 删除题目正文不改变其余代码与图示的原始空行\n",
  "ok 28 - 删除题目正文不改变其余代码与图示的原始空行\n",
  "  ---\n",
  "  duration_ms: 0.773875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: Markdown缩进代码中的题目示例不参与去重\n",
  "ok 29 - Markdown缩进代码中的题目示例不参与去重\n",
  "  ---\n",
  "  duration_ms: 0.19025\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 题干与全部选项在同一行时也只展示题卡\n",
  "ok 30 - 题干与全部选项在同一行时也只展示题卡\n",
  "  ---\n",
  "  duration_ms: 0.196458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 重复编号按消息恢复，刷新对象和插入历史不改变归属\n",
  "ok 31 - 重复编号按消息恢复，刷新对象和插入历史不改变归属\n",
  "  ---\n",
  "  duration_ms: 1.266959\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 旧格式答案不越过下一道同编号题，仍恢复紧随原题的答案\n",
  "ok 32 - 旧格式答案不越过下一道同编号题，仍恢复紧随原题的答案\n",
  "  ---\n",
  "  duration_ms: 0.269959\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 未保存消息按对象定位，不匹配其他题目的显式答案\n",
  "ok 33 - 未保存消息按对象定位，不匹配其他题目的显式答案\n",
  "  ---\n",
  "  duration_ms: 0.219875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: coach late responses are stale during and after an identity transition\n",
  "ok 34 - coach late responses are stale during and after an identity transition\n",
  "  ---\n",
  "  duration_ms: 5.23225\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: auth store treats server activeRole as authority across login, restore and switch\n",
  "ok 35 - auth store treats server activeRole as authority across login, restore and switch\n",
  "  ---\n",
  "  duration_ms: 2.382167\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: router restores the server session before checking exact active role\n",
  "ok 36 - router restores the server session before checking exact active role\n",
  "  ---\n",
  "  duration_ms: 0.260542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 401 invalidation clears both browser credentials and live auth state\n",
  "ok 37 - 401 invalidation clears both browser credentials and live auth state\n",
  "  ---\n",
  "  duration_ms: 0.8325\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: ordinary registration no longer offers an independent parent account\n",
  "ok 38 - ordinary registration no longer offers an independent parent account\n",
  "  ---\n",
  "  duration_ms: 0.541792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 登录和注册页面不再提供短信验证码流程\n",
  "ok 39 - 登录和注册页面不再提供短信验证码流程\n",
  "  ---\n",
  "  duration_ms: 0.57875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: role switch UI replaces server credentials before reloading the new role side\n",
  "ok 40 - role switch UI replaces server credentials before reloading the new role side\n",
  "  ---\n",
  "  duration_ms: 0.417833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 角色切换有禁用与读屏状态，修改密码统一走 authStore 登出\n",
  "ok 41 - 角色切换有禁用与读屏状态，修改密码统一走 authStore 登出\n",
  "  ---\n",
  "  duration_ms: 2.947375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 会话失效后，较早的 restore、login 或角色切换响应都不能重新写回凭据\n",
  "ok 42 - 会话失效后，较早的 restore、login 或角色切换响应都不能重新写回凭据\n",
  "  ---\n",
  "  duration_ms: 1.009583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 角色切换 transition 阻断切换前和切换中资源，只有成功的新会话可提交\n",
  "ok 43 - 角色切换 transition 阻断切换前和切换中资源，只有成功的新会话可提交\n",
  "  ---\n",
  "  duration_ms: 0.50775\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: epoch gate 在 transition 和失效的同一调用栈同步通知订阅者\n",
  "ok 44 - epoch gate 在 transition 和失效的同一调用栈同步通知订阅者\n",
  "  ---\n",
  "  duration_ms: 0.314167\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 角色切换 transition 只允许 active-role 请求，完成或失效后普通请求恢复\n",
  "ok 45 - 角色切换 transition 只允许 active-role 请求，完成或失效后普通请求恢复\n",
  "  ---\n",
  "  duration_ms: 0.095416\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: drafts isolate text and attachments and stale current cache does not warn after sending\n",
  "ok 46 - drafts isolate text and attachments and stale current cache does not warn after sending\n",
  "  ---\n",
  "  duration_ms: 1.421209\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: project revision updates materials while preserving text and attachment drafts\n",
  "ok 47 - project revision updates materials while preserving text and attachment drafts\n",
  "  ---\n",
  "  duration_ms: 0.42175\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: overlapping uploads remain busy until both finish; partial failures preserve successful files\n",
  "ok 48 - overlapping uploads remain busy until both finish; partial failures preserve successful files\n",
  "  ---\n",
  "  duration_ms: 0.351667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: navigation discards late uploads and their errors\n",
  "ok 49 - navigation discards late uploads and their errors\n",
  "  ---\n",
  "  duration_ms: 0.235792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: identity discards late uploads and their errors\n",
  "ok 50 - identity discards late uploads and their errors\n",
  "  ---\n",
  "  duration_ms: 0.384666\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: dispose discards late uploads and their errors\n",
  "ok 51 - dispose discards late uploads and their errors\n",
  "  ---\n",
  "  duration_ms: 0.159167\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: account change clears every saved draft; clear conversations leaves live composer intact\n",
  "ok 52 - account change clears every saved draft; clear conversations leaves live composer intact\n",
  "  ---\n",
  "  duration_ms: 0.147333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: project/history navigation preserves instruction undefined\n",
  "ok 53 - project/history navigation preserves instruction undefined\n",
  "  ---\n",
  "  duration_ms: 0.171333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: project/history navigation preserves instruction null\n",
  "ok 54 - project/history navigation preserves instruction null\n",
  "  ---\n",
  "  duration_ms: 0.304708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: project/history navigation preserves instruction 只给提示\n",
  "ok 55 - project/history navigation preserves instruction 只给提示\n",
  "  ---\n",
  "  duration_ms: 0.178125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: project version refresh retains instruction semantics undefined\n",
  "ok 56 - project version refresh retains instruction semantics undefined\n",
  "  ---\n",
  "  duration_ms: 0.091333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: project version refresh retains instruction semantics null\n",
  "ok 57 - project version refresh retains instruction semantics null\n",
  "  ---\n",
  "  duration_ms: 0.064292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: project version refresh retains instruction semantics 只给提示\n",
  "ok 58 - project version refresh retains instruction semantics 只给提示\n",
  "  ---\n",
  "  duration_ms: 0.055125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: instruction-only drafts warn on leave and are cleared by send/account disposal\n",
  "ok 59 - instruction-only drafts warn on leave and are cleared by send/account disposal\n",
  "  ---\n",
  "  duration_ms: 0.075875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: successful creation forgets only its project override; another project draft remains\n",
  "ok 60 - successful creation forgets only its project override; another project draft remains\n",
  "  ---\n",
  "  duration_ms: 0.067375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# (node:7544) ExperimentalWarning: The MockTimers API is an experimental feature and might change at any time\n",
  "# (Use `node --trace-warnings ...` to show where the warning was created)\n",
  "# Subtest: dispose during first probe never schedules another poll or recovery\n",
  "ok 61 - dispose during first probe never schedules another poll or recovery\n",
  "  ---\n",
  "  duration_ms: 2.785417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: identity during first probe never schedules another poll or recovery\n",
  "ok 62 - identity during first probe never schedules another poll or recovery\n",
  "  ---\n",
  "  duration_ms: 0.592958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: start/retry are single-flight and schedule from completion, not fixed intervals\n",
  "ok 63 - start/retry are single-flight and schedule from completion, not fixed intervals\n",
  "  ---\n",
  "  duration_ms: 0.997458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: probe timeout aborts; late failure cannot replace a successful later recovery\n",
  "ok 64 - probe timeout aborts; late failure cannot replace a successful later recovery\n",
  "  ---\n",
  "  duration_ms: 0.7945\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: healthy probe alone does not refresh data or report recovery\n",
  "ok 65 - healthy probe alone does not refresh data or report recovery\n",
  "  ---\n",
  "  duration_ms: 0.776625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: failed data recovery stays distinct and only a successful retry announces recovery\n",
  "ok 66 - failed data recovery stays distinct and only a successful retry announces recovery\n",
  "  ---\n",
  "  duration_ms: 1.4245\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: dispose during recovery blocks late success\n",
  "ok 67 - dispose during recovery blocks late success\n",
  "  ---\n",
  "  duration_ms: 0.611333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: identity during recovery blocks late success\n",
  "ok 68 - identity during recovery blocks late success\n",
  "  ---\n",
  "  duration_ms: 0.447792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: timeout during recovery blocks late success\n",
  "ok 69 - timeout during recovery blocks late success\n",
  "  ---\n",
  "  duration_ms: 0.686459\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a later page-data failure requests recovery on the next scheduled probe\n",
  "ok 70 - a later page-data failure requests recovery on the next scheduled probe\n",
  "  ---\n",
  "  duration_ms: 0.773459\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: cancelled session refresh cannot apply late list or model changes\n",
  "ok 71 - cancelled session refresh cannot apply late list or model changes\n",
  "  ---\n",
  "  duration_ms: 1.113792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: long first questions become a readable first-clause topic; short custom titles survive\n",
  "ok 72 - long first questions become a readable first-clause topic; short custom titles survive\n",
  "  ---\n",
  "  duration_ms: 3.366875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: quoted followup preserves selected text, bounds context and requests a concise explanation\n",
  "ok 73 - quoted followup preserves selected text, bounds context and requests a concise explanation\n",
  "  ---\n",
  "  duration_ms: 0.132375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: editing preserves Shift+Enter and IME composition, only plain Enter sends\n",
  "ok 74 - editing preserves Shift+Enter and IME composition, only plain Enter sends\n",
  "  ---\n",
  "  duration_ms: 92.594292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: edited re-question preserves history and forwards original attachments without using composer draft\n",
  "ok 75 - edited re-question preserves history and forwards original attachments without using composer draft\n",
  "  ---\n",
  "  duration_ms: 16.677542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: selecting the current loaded conversation closes the narrow-screen history panel\n",
  "ok 76 - selecting the current loaded conversation closes the narrow-screen history panel\n",
  "  ---\n",
  "  duration_ms: 11.216708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: draft protection adds an unsaved edit to composer-owned drafts\n",
  "ok 77 - draft protection adds an unsaved edit to composer-owned drafts\n",
  "  ---\n",
  "  duration_ms: 3.640583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: refresh warning only prevents unloading when unsent content exists\n",
  "ok 78 - refresh warning only prevents unloading when unsent content exists\n",
  "  ---\n",
  "  duration_ms: 2.058917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: leaving stays on cancel and only proceeds after explicit confirmation\n",
  "ok 79 - leaving stays on cancel and only proceeds after explicit confirmation\n",
  "  ---\n",
  "  duration_ms: 4.929542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: coach sidebar preserves leave guards, but re-entering a history URL creates a fresh draft\n",
  "ok 80 - coach sidebar preserves leave guards, but re-entering a history URL creates a fresh draft\n",
  "  ---\n",
  "  duration_ms: 7.329583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: one identity transition invalidates both coach histories/model writes and the live wrongbook stream\n",
  "ok 81 - one identity transition invalidates both coach histories/model writes and the live wrongbook stream\n",
  "  ---\n",
  "  duration_ms: 30.5305\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: disposing coach leaves the other module's identity listener active\n",
  "ok 82 - disposing coach leaves the other module's identity listener active\n",
  "  ---\n",
  "  duration_ms: 0.570666\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: disposing stream leaves the other module's identity listener active\n",
  "ok 83 - disposing stream leaves the other module's identity listener active\n",
  "  ---\n",
  "  duration_ms: 0.601541\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: empty conversation updates normalized materials; existing history confirms and creates\n",
  "ok 84 - empty conversation updates normalized materials; existing history confirms and creates\n",
  "  ---\n",
  "  duration_ms: 1.119\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: draft selection makes no request; same selection closes as unchanged\n",
  "ok 85 - draft selection makes no request; same selection closes as unchanged\n",
  "  ---\n",
  "  duration_ms: 0.147459\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: learning round creates for existing history even with the same materials, without duplicate confirmation\n",
  "ok 86 - learning round creates for existing history even with the same materials, without duplicate confirmation\n",
  "  ---\n",
  "  duration_ms: 0.093875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: cancel leaves context intact; server conflict shares creation and does not report null as success\n",
  "ok 87 - cancel leaves context intact; server conflict shares creation and does not report null as success\n",
  "  ---\n",
  "  duration_ms: 0.284875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: navigation fences a late material update\n",
  "ok 88 - navigation fences a late material update\n",
  "  ---\n",
  "  duration_ms: 0.33\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: identity fences a late material update\n",
  "ok 89 - identity fences a late material update\n",
  "  ---\n",
  "  duration_ms: 0.153958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: dispose fences a late material update\n",
  "ok 90 - dispose fences a late material update\n",
  "  ---\n",
  "  duration_ms: 0.1065\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: update or creation failure preserves selection and releases busy state\n",
  "ok 91 - update or creation failure preserves selection and releases busy state\n",
  "  ---\n",
  "  duration_ms: 0.248417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: student labels hide only approved provider annotations\n",
  "ok 92 - student labels hide only approved provider annotations\n",
  "  ---\n",
  "  duration_ms: 1.427791\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: unconfirmed versions and meaningful variants are preserved\n",
  "ok 93 - unconfirmed versions and meaningful variants are preserved\n",
  "  ---\n",
  "  duration_ms: 0.110416\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: refresh started before model switch cannot overwrite selection or cached session\n",
  "ok 94 - refresh started before model switch cannot overwrite selection or cached session\n",
  "  ---\n",
  "  duration_ms: 3.312541\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: refresh started during model write remains stale after completion\n",
  "ok 95 - refresh started during model write remains stale after completion\n",
  "  ---\n",
  "  duration_ms: 0.4185\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: model write failure preserves previous selection and releases switch control\n",
  "ok 96 - model write failure preserves previous selection and releases switch control\n",
  "  ---\n",
  "  duration_ms: 0.635667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: older list response cannot overwrite newer refresh\n",
  "ok 97 - older list response cannot overwrite newer refresh\n",
  "  ---\n",
  "  duration_ms: 0.438792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: A history arriving after B cannot replace B messages, model or metadata\n",
  "ok 98 - A history arriving after B cannot replace B messages, model or metadata\n",
  "  ---\n",
  "  duration_ms: 0.817667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: starting a project draft invalidates old history and list\n",
  "ok 99 - starting a project draft invalidates old history and list\n",
  "  ---\n",
  "  duration_ms: 0.798667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: history failure blocks sending state until successful retry\n",
  "ok 100 - history failure blocks sending state until successful retry\n",
  "  ---\n",
  "  duration_ms: 0.304916\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: late failure from a previous conversation does not report current history failure\n",
  "ok 101 - late failure from a previous conversation does not report current history failure\n",
  "  ---\n",
  "  duration_ms: 0.159917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: model choice during history loading survives history completion\n",
  "ok 102 - model choice during history loading survives history completion\n",
  "  ---\n",
  "  duration_ms: 0.330375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: identity change clears old account state and rejects in-flight results\n",
  "ok 103 - identity change clears old account state and rejects in-flight results\n",
  "  ---\n",
  "  duration_ms: 0.303125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: dispose prevents late mutation and unsubscribes account listener\n",
  "ok 104 - dispose prevents late mutation and unsubscribes account listener\n",
  "  ---\n",
  "  duration_ms: 0.090333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: draft model selection needs no write and invalidates old refresh\n",
  "ok 105 - draft model selection needs no write and invalidates old refresh\n",
  "  ---\n",
  "  duration_ms: 0.078792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: missing selected session clears history; failed list preserves existing data\n",
  "ok 106 - missing selected session clears history; failed list preserves existing data\n",
  "  ---\n",
  "  duration_ms: 0.100667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# (node:7551) ExperimentalWarning: The MockTimers API is an experimental feature and might change at any time\n",
  "# (Use `node --trace-warnings ...` to show where the warning was created)\n",
  "# Subtest: close A then open B: stale result neither overwrites B nor ends its loading\n",
  "ok 107 - close A then open B: stale result neither overwrites B nor ends its loading\n",
  "  ---\n",
  "  duration_ms: 1.922\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: newest response wins across both readers even when older request fails last\n",
  "ok 108 - newest response wins across both readers even when older request fails last\n",
  "  ---\n",
  "  duration_ms: 0.222791\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: close isolates late docx responses\n",
  "ok 109 - close isolates late docx responses\n",
  "  ---\n",
  "  duration_ms: 0.360708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: close isolates late pdf responses\n",
  "ok 110 - close isolates late pdf responses\n",
  "  ---\n",
  "  duration_ms: 0.196042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: identity isolates late docx responses\n",
  "ok 111 - identity isolates late docx responses\n",
  "  ---\n",
  "  duration_ms: 0.373625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: identity isolates late pdf responses\n",
  "ok 112 - identity isolates late pdf responses\n",
  "  ---\n",
  "  duration_ms: 0.162166\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: dispose isolates late docx responses\n",
  "ok 113 - dispose isolates late docx responses\n",
  "  ---\n",
  "  duration_ms: 0.146625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: dispose isolates late pdf responses\n",
  "ok 114 - dispose isolates late pdf responses\n",
  "  ---\n",
  "  duration_ms: 0.111\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: historical text and PDF preserve version; PDF window reserved before I/O and URL released on disposal\n",
  "ok 115 - historical text and PDF preserve version; PDF window reserved before I/O and URL released on disposal\n",
  "  ---\n",
  "  duration_ms: 0.288709\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: HTTP 403 is visible as failed; reopening can recover\n",
  "ok 116 - HTTP 403 is visible as failed; reopening can recover\n",
  "  ---\n",
  "  duration_ms: 0.206083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: HTTP 500 is visible as failed; reopening can recover\n",
  "ok 117 - HTTP 500 is visible as failed; reopening can recover\n",
  "  ---\n",
  "  duration_ms: 0.073833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: malformed content is a failure instead of an empty successful preview\n",
  "ok 118 - malformed content is a failure instead of an empty successful preview\n",
  "  ---\n",
  "  duration_ms: 0.067208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: blocked popup reports failure without starting file request\n",
  "ok 119 - blocked popup reports failure without starting file request\n",
  "  ---\n",
  "  duration_ms: 0.056334\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: opening an image cancels text work; attachment PDF retains direct URL behavior\n",
  "ok 120 - opening an image cancels text work; attachment PDF retains direct URL behavior\n",
  "  ---\n",
  "  duration_ms: 0.079125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: PDF object URL expires once after ten minutes\n",
  "ok 121 - PDF object URL expires once after ten minutes\n",
  "  ---\n",
  "  duration_ms: 0.330083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: project:9: retries preserve command identity and accept one atomic snapshot\n",
  "ok 122 - project:9: retries preserve command identity and accept one atomic snapshot\n",
  "  ---\n",
  "  duration_ms: 2.705167\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: materials:1: retries preserve command identity and accept one atomic snapshot\n",
  "ok 123 - materials:1: retries preserve command identity and accept one atomic snapshot\n",
  "  ---\n",
  "  duration_ms: 0.281792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: scoped:project:null: retries preserve command identity and accept one atomic snapshot\n",
  "ok 124 - scoped:project:null: retries preserve command identity and accept one atomic snapshot\n",
  "  ---\n",
  "  duration_ms: 0.185375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: changed creation input gets a new command identity\n",
  "ok 125 - changed creation input gets a new command identity\n",
  "  ---\n",
  "  duration_ms: 0.227542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: identity prevents a late creation from replacing the current selection\n",
  "ok 126 - identity prevents a late creation from replacing the current selection\n",
  "  ---\n",
  "  duration_ms: 0.412875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: reset prevents a late creation from replacing the current selection\n",
  "ok 127 - reset prevents a late creation from replacing the current selection\n",
  "  ---\n",
  "  duration_ms: 0.161\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: open prevents a late creation from replacing the current selection\n",
  "ok 128 - open prevents a late creation from replacing the current selection\n",
  "  ---\n",
  "  duration_ms: 0.280833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: dispose prevents a late creation from replacing the current selection\n",
  "ok 129 - dispose prevents a late creation from replacing the current selection\n",
  "  ---\n",
  "  duration_ms: 0.127375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: old failed request cannot clear a new identity creation or surface its error\n",
  "ok 130 - old failed request cannot clear a new identity creation or surface its error\n",
  "  ---\n",
  "  duration_ms: 0.37425\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a distinct concurrent creation is not mistaken for the in-flight request\n",
  "ok 131 - a distinct concurrent creation is not mistaken for the in-flight request\n",
  "  ---\n",
  "  duration_ms: 0.185458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: latest page then older pages deduplicate without replacing newly appended replies\n",
  "ok 132 - latest page then older pages deduplicate without replacing newly appended replies\n",
  "  ---\n",
  "  duration_ms: 1.8655\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: failed older request retains content and retries same cursor; repeated cursor fails closed\n",
  "ok 133 - failed older request retains content and retries same cursor; repeated cursor fails closed\n",
  "  ---\n",
  "  duration_ms: 0.65275\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: open isolates a late older page\n",
  "ok 134 - open isolates a late older page\n",
  "  ---\n",
  "  duration_ms: 0.316875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: reset isolates a late older page\n",
  "ok 135 - reset isolates a late older page\n",
  "  ---\n",
  "  duration_ms: 0.486208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: identity isolates a late older page\n",
  "ok 136 - identity isolates a late older page\n",
  "  ---\n",
  "  duration_ms: 0.845584\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: dispose isolates a late older page\n",
  "ok 137 - dispose isolates a late older page\n",
  "  ---\n",
  "  duration_ms: 0.225042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: remove fences list reads before and during the mutation\n",
  "ok 138 - remove fences list reads before and during the mutation\n",
  "  ---\n",
  "  duration_ms: 9.28125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: clear fences list reads before and during the mutation\n",
  "ok 139 - clear fences list reads before and during the mutation\n",
  "  ---\n",
  "  duration_ms: 0.271209\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: rename fences list reads before and during the mutation\n",
  "ok 140 - rename fences list reads before and during the mutation\n",
  "  ---\n",
  "  duration_ms: 0.325166\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: failed deletion preserves selected conversation and history\n",
  "ok 141 - failed deletion preserves selected conversation and history\n",
  "  ---\n",
  "  duration_ms: 0.391125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: deleting current conversation resets history but deleting another preserves it\n",
  "ok 142 - deleting current conversation resets history but deleting another preserves it\n",
  "  ---\n",
  "  duration_ms: 0.40175\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: identity discards late mutation results and errors\n",
  "ok 143 - identity discards late mutation results and errors\n",
  "  ---\n",
  "  duration_ms: 0.213334\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: dispose discards late mutation results and errors\n",
  "ok 144 - dispose discards late mutation results and errors\n",
  "  ---\n",
  "  duration_ms: 0.12525\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: overlapping writes are not sent concurrently\n",
  "ok 145 - overlapping writes are not sent concurrently\n",
  "  ---\n",
  "  duration_ms: 0.157708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a fresh list after mutation is accepted and clears the pending flag\n",
  "ok 146 - a fresh list after mutation is accepted and clears the pending flag\n",
  "  ---\n",
  "  duration_ms: 0.314542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: an old identity success cannot clear a new identity pending mutation\n",
  "ok 147 - an old identity success cannot clear a new identity pending mutation\n",
  "  ---\n",
  "  duration_ms: 0.275083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a list that completes during a pending rename cannot replace its target\n",
  "ok 148 - a list that completes during a pending rename cannot replace its target\n",
  "  ---\n",
  "  duration_ms: 0.122209\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: deletion reports the selection at confirmation, not at request start\n",
  "ok 149 - deletion reports the selection at confirmation, not at request start\n",
  "  ---\n",
  "  duration_ms: 0.121\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 学习行动只接收服务端权威状态，并拒绝伪造提醒或额外状态\n",
  "ok 150 - 学习行动只接收服务端权威状态，并拒绝伪造提醒或额外状态\n",
  "  ---\n",
  "  duration_ms: 1.351125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 反思和行动完成以稳定引用与幂等键写入，不允许页面伪造行动状态\n",
  "ok 151 - 反思和行动完成以稳定引用与幂等键写入，不允许页面伪造行动状态\n",
  "  ---\n",
  "  duration_ms: 0.2565\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 反思卡留在已完成学习轮次，今日学习只呈现并完成服务端行动事实\n",
  "ok 152 - 反思卡留在已完成学习轮次，今日学习只呈现并完成服务端行动事实\n",
  "  ---\n",
  "  duration_ms: 1.637625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 练习完成反馈只从合法作答计数展示正确率和下一步\n",
  "ok 153 - 练习完成反馈只从合法作答计数展示正确率和下一步\n",
  "  ---\n",
  "  duration_ms: 0.570542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 非法或不完整练习计数失败关闭为中性完成反馈\n",
  "ok 154 - 非法或不完整练习计数失败关闭为中性完成反馈\n",
  "  ---\n",
  "  duration_ms: 0.139875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 课时完成反馈只展示课时事实\n",
  "ok 155 - 课时完成反馈只展示课时事实\n",
  "  ---\n",
  "  duration_ms: 0.041875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 共享学习完成反馈只依赖纯展示 Module，不拥有网络写入能力\n",
  "ok 156 - 共享学习完成反馈只依赖纯展示 Module，不拥有网络写入能力\n",
  "  ---\n",
  "  duration_ms: 0.634125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: portrait viewfinder maps the visible center of a landscape camera frame\n",
  "ok 157 - portrait viewfinder maps the visible center of a landscape camera frame\n",
  "  ---\n",
  "  duration_ms: 3.353209\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: landscape viewfinder accounts for the hidden top and bottom of a portrait camera\n",
  "ok 158 - landscape viewfinder accounts for the hidden top and bottom of a portrait camera\n",
  "  ---\n",
  "  duration_ms: 0.079417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: matching aspect ratios preserve the selected normalized rectangle\n",
  "ok 159 - matching aspect ratios preserve the selected normalized rectangle\n",
  "  ---\n",
  "  duration_ms: 0.279875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: new entry defaults to four-step learning even with a notebook and preserves explicit historical intent\n",
  "ok 160 - new entry defaults to four-step learning even with a notebook and preserves explicit historical intent\n",
  "  ---\n",
  "  duration_ms: 0.98325\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: photo errors preserve a changed-question review message and HTTP failure details\n",
  "ok 161 - photo errors preserve a changed-question review message and HTTP failure details\n",
  "  ---\n",
  "  duration_ms: 0.080208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: three photo modes choose the next real step\n",
  "ok 162 - three photo modes choose the next real step\n",
  "  ---\n",
  "  duration_ms: 0.049916\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: letterboxed image rectangles round trip in natural pixels\n",
  "ok 163 - letterboxed image rectangles round trip in natural pixels\n",
  "  ---\n",
  "  duration_ms: 0.984375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: authenticated JSON envelope is unwrapped before notebook and batch decoding\n",
  "ok 164 - authenticated JSON envelope is unwrapped before notebook and batch decoding\n",
  "  ---\n",
  "  duration_ms: 0.289\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: wrong-question notebook association accepts null and rejects foreign malformed ids\n",
  "ok 165 - wrong-question notebook association accepts null and rejects foreign malformed ids\n",
  "  ---\n",
  "  duration_ms: 0.493833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: camera shutdown stops every acquired track\n",
  "ok 166 - camera shutdown stops every acquired track\n",
  "  ---\n",
  "  duration_ms: 0.372125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: partial collection retry retains the complete reviewed manifest including successful receipts\n",
  "ok 167 - partial collection retry retains the complete reviewed manifest including successful receipts\n",
  "  ---\n",
  "  duration_ms: 1.964083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a new confirmation after editing the same selected card binds its newly reviewed revision\n",
  "ok 168 - a new confirmation after editing the same selected card binds its newly reviewed revision\n",
  "  ---\n",
  "  duration_ms: 0.414\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: pending patch blocks leaving; a late save cannot restore a discarded batch\n",
  "ok 169 - pending patch blocks leaving; a late save cannot restore a discarded batch\n",
  "  ---\n",
  "  duration_ms: 34.985709\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: failed patch retains local edit and retry drains it before leaving\n",
  "ok 170 - failed patch retains local edit and retry drains it before leaving\n",
  "  ---\n",
  "  duration_ms: 1.926375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a committed patch retry reuses the original request identity and expected revision\n",
  "ok 171 - a committed patch retry reuses the original request identity and expected revision\n",
  "  ---\n",
  "  duration_ms: 0.581417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: same-batch server refresh keeps queued edits and their retry state\n",
  "ok 172 - same-batch server refresh keeps queued edits and their retry state\n",
  "  ---\n",
  "  duration_ms: 0.839417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: enqueued save identities freeze payloads and recover receipt replay after a committed response is lost\n",
  "ok 173 - enqueued save identities freeze payloads and recover receipt replay after a committed response is lost\n",
  "  ---\n",
  "  duration_ms: 0.65075\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: delayed target snapshot preserves sequential edits, errors and the newest acknowledged state\n",
  "ok 174 - delayed target snapshot preserves sequential edits, errors and the newest acknowledged state\n",
  "  ---\n",
  "  duration_ms: 0.897416\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a save receipt older than a reconciled snapshot acknowledges the intent without rolling state back\n",
  "ok 175 - a save receipt older than a reconciled snapshot acknowledges the intent without rolling state back\n",
  "  ---\n",
  "  duration_ms: 2.12825\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: private original remains non-editable until image decode; failed decode revokes URL and retry succeeds\n",
  "ok 176 - private original remains non-editable until image decode; failed decode revokes URL and retry succeeds\n",
  "  ---\n",
  "  duration_ms: 0.338833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: same-component history navigation blocks unsaved A→B and reconciles only clean external changes\n",
  "ok 177 - same-component history navigation blocks unsaved A→B and reconciles only clean external changes\n",
  "  ---\n",
  "  duration_ms: 0.050542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: complete source permits checking while collection waits for a complete reference\n",
  "ok 178 - complete source permits checking while collection waits for a complete reference\n",
  "  ---\n",
  "  duration_ms: 0.140875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: same revision reference receipt preserves unsaved card and exact retry intent\n",
  "ok 179 - same revision reference receipt preserves unsaved card and exact retry intent\n",
  "  ---\n",
  "  duration_ms: 1.813917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: student AI entry mode has one safe build-time parser\n",
  "ok 180 - student AI entry mode has one safe build-time parser\n",
  "  ---\n",
  "  duration_ms: 0.709292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: all released learning-coach sources use V1 stable hints and V2 remains a deep-link compatibility page\n",
  "ok 181 - all released learning-coach sources use V1 stable hints and V2 remains a deep-link compatibility page\n",
  "  ---\n",
  "  duration_ms: 1.7155\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: AI coach collapses mobile history into a dismissible drawer\n",
  "ok 182 - AI coach collapses mobile history into a dismissible drawer\n",
  "  ---\n",
  "  duration_ms: 0.556208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: AI coach attaches a whole textbook or directly starts one routed knowledge point\n",
  "ok 183 - AI coach attaches a whole textbook or directly starts one routed knowledge point\n",
  "  ---\n",
  "  duration_ms: 1.052\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: AI coach only enables LearningRound for a teacher task\n",
  "ok 184 - AI coach only enables LearningRound for a teacher task\n",
  "  ---\n",
  "  duration_ms: 0.756333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: wrong-book correction remains on its working review surface when the legacy coach round is disabled\n",
  "ok 185 - wrong-book correction remains on its working review surface when the legacy coach round is disabled\n",
  "  ---\n",
  "  duration_ms: 0.745167\n",
  "  type: 'test'\n",
  "  ...\n",
  "# (node:7562) ExperimentalWarning: The MockTimers API is an experimental feature and might change at any time\n",
  "# (Use `node --trace-warnings ...` to show where the warning was created)\n",
  "# Subtest: split CRLF frames complete only on done and preserve answer metadata\n",
  "ok 186 - split CRLF frames complete only on done and preserve answer metadata\n",
  "  ---\n",
  "  duration_ms: 36.660667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: EOF without done recovers using the original identity (empty)\n",
  "ok 187 - EOF without done recovers using the original identity (empty)\n",
  "  ---\n",
  "  duration_ms: 0.257208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: EOF without done recovers using the original identity (partial)\n",
  "ok 188 - EOF without done recovers using the original identity (partial)\n",
  "  ---\n",
  "  duration_ms: 0.344833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: distinct user turns have distinct identities\n",
  "ok 189 - distinct user turns have distinct identities\n",
  "  ---\n",
  "  duration_ms: 0.362667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a supplied journey identity is reused by stream and fallback\n",
  "ok 190 - a supplied journey identity is reused by stream and fallback\n",
  "  ---\n",
  "  duration_ms: 0.160709\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: ordinary chat without a recovery Adapter rejects incomplete streams without resending\n",
  "ok 191 - ordinary chat without a recovery Adapter rejects incomplete streams without resending\n",
  "  ---\n",
  "  duration_ms: 0.268917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: done terminates a still-open connection without waiting for EOF\n",
  "ok 192 - done terminates a still-open connection without waiting for EOF\n",
  "  ---\n",
  "  duration_ms: 0.1935\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: abort of a pending read cancels the stream and never starts recovery\n",
  "ok 193 - abort of a pending read cancels the stream and never starts recovery\n",
  "  ---\n",
  "  duration_ms: 0.521708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: already-aborted turns do not make requests\n",
  "ok 194 - already-aborted turns do not make requests\n",
  "  ---\n",
  "  duration_ms: 0.235458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: hard deadline settles even when transport ignores AbortSignal\n",
  "ok 195 - hard deadline settles even when transport ignores AbortSignal\n",
  "  ---\n",
  "  duration_ms: 0.433458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: fallback has its own deadline and is attempted only once\n",
  "ok 196 - fallback has its own deadline and is attempted only once\n",
  "  ---\n",
  "  duration_ms: 0.123792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: receiving partial text does not extend the hard deadline\n",
  "ok 197 - receiving partial text does not extend the hard deadline\n",
  "  ---\n",
  "  duration_ms: 0.169792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: failed recovery preserves the error and does not retry again\n",
  "ok 198 - failed recovery preserves the error and does not retry again\n",
  "  ---\n",
  "  duration_ms: 0.131458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: error or invalid protocol invokes recovery: event: error\\\\ndata: {\"message\":\"失败\"}\n",
  "ok 199 - error or invalid protocol invokes recovery: event: error\\\\ndata: {\"message\":\"失败\"}\n",
  "  ---\n",
  "  duration_ms: 0.088167\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: error or invalid protocol invokes recovery: data: not-json\n",
  "ok 200 - error or invalid protocol invokes recovery: data: not-json\n",
  "  ---\n",
  "  duration_ms: 0.41\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: error or invalid protocol invokes recovery: event: done\\\\ndata: null\n",
  "ok 201 - error or invalid protocol invokes recovery: event: done\\\\ndata: null\n",
  "  ---\n",
  "  duration_ms: 4.578875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: persisted message identity survives done\n",
  "ok 202 - persisted message identity survives done\n",
  "  ---\n",
  "  duration_ms: 9.195958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: persisted message identity survives fallback\n",
  "ok 203 - persisted message identity survives fallback\n",
  "  ---\n",
  "  duration_ms: 0.299\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: learning projects retain legacy saved links\n",
  "ok 204 - learning projects retain legacy saved links\n",
  "  ---\n",
  "  duration_ms: 0.466459\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: project switching protects drafts and failed history prevents sending\n",
  "ok 205 - project switching protects drafts and failed history prevents sending\n",
  "  ---\n",
  "  duration_ms: 0.090875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: conversation instruction starts with an editable, grade-neutral coach template\n",
  "ok 206 - conversation instruction starts with an editable, grade-neutral coach template\n",
  "  ---\n",
  "  duration_ms: 0.351083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 识别题面默认作答，原图只在需要核对时展开\n",
  "ok 207 - 识别题面默认作答，原图只在需要核对时展开\n",
  "  ---\n",
  "  duration_ms: 3.504792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 多选题沿用已确认的识别题型与选项，不被旧题库降为单选\n",
  "ok 208 - 多选题沿用已确认的识别题型与选项，不被旧题库降为单选\n",
  "  ---\n",
  "  duration_ms: 1.098208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 单选题仅展示单选控件，不展示文本答案框\n",
  "ok 209 - 单选题仅展示单选控件，不展示文本答案框\n",
  "  ---\n",
  "  duration_ms: 0.825625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 填空题才展示文本答案框\n",
  "ok 210 - 填空题才展示文本答案框\n",
  "  ---\n",
  "  duration_ms: 0.858\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 进入待订正题目时不显示答案或解析入口\n",
  "ok 211 - 进入待订正题目时不显示答案或解析入口\n",
  "  ---\n",
  "  duration_ms: 0.49275\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 进入已订正题目时不显示答案或解析入口\n",
  "ok 212 - 进入已订正题目时不显示答案或解析入口\n",
  "  ---\n",
  "  duration_ms: 0.303916\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 加载、作答、提交中或提交失败均不解锁答案\n",
  "ok 213 - 加载、作答、提交中或提交失败均不解锁答案\n",
  "  ---\n",
  "  duration_ms: 4.476125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 收到正确或错误判定后可查看答案并按需展开解析\n",
  "ok 214 - 收到正确或错误判定后可查看答案并按需展开解析\n",
  "  ---\n",
  "  duration_ms: 0.51275\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Vue warn]: Property \"sourcesOpen\" was accessed during render but is not defined on instance. \n",
  "#   at <App>\n",
  "# [Vue warn]: Property \"toggleSources\" was accessed during render but is not defined on instance. \n",
  "#   at <App>\n",
  "# Subtest: 工具栏只保留一个可搜索错题本下拉，新建在下拉底部\n",
  "ok 215 - 工具栏只保留一个可搜索错题本下拉，新建在下拉底部\n",
  "  ---\n",
  "  duration_ms: 15.1115\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 订正详情只呈现作答所需信息，空知识点不占据操作区\n",
  "ok 216 - 订正详情只呈现作答所需信息，空知识点不占据操作区\n",
  "  ---\n",
  "  duration_ms: 0.073583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 题卡使用真实题干与选项，标签在底部，旧题占位标题让位给缩略图\n",
  "ok 217 - 题卡使用真实题干与选项，标签在底部，旧题占位标题让位给缩略图\n",
  "  ---\n",
  "  duration_ms: 2.273458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 模型写出的段内换行和段间空行都保留\n",
  "ok 218 - 模型写出的段内换行和段间空行都保留\n",
  "  ---\n",
  "  duration_ms: 3.996584\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 几何证明的中文步骤分别成段并突出步骤标签\n",
  "ok 219 - 几何证明的中文步骤分别成段并突出步骤标签\n",
  "  ---\n",
  "  duration_ms: 0.374\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 已有加粗步骤保留加粗且单独换行\n",
  "ok 220 - 已有加粗步骤保留加粗且单独换行\n",
  "  ---\n",
  "  duration_ms: 0.538917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 列表、代码、多行推导和独立选项保持结构\n",
  "ok 221 - 列表、代码、多行推导和独立选项保持结构\n",
  "  ---\n",
  "  duration_ms: 1.026667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 独立短公式与加框答案仍独立展示，句中公式保持行内\n",
  "ok 222 - 独立短公式与加框答案仍独立展示，句中公式保持行内\n",
  "  ---\n",
  "  duration_ms: 128.301875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 确认上传后，不论题目 ID 是 JSON number 还是数字字符串，都进入指定的错题辅导路由\n",
  "ok 223 - 确认上传后，不论题目 ID 是 JSON number 还是数字字符串，都进入指定的错题辅导路由\n",
  "  ---\n",
  "  duration_ms: 2.625583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 确认响应缺少有效题目 ID 时，不能导航到不确定的辅导页面\n",
  "ok 224 - 确认响应缺少有效题目 ID 时，不能导航到不确定的辅导页面\n",
  "  ---\n",
  "  duration_ms: 0.09275\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 错题本把兼容字段收口为订正状态，不允许页面手工标记掌握\n",
  "ok 225 - 错题本把兼容字段收口为订正状态，不允许页面手工标记掌握\n",
  "  ---\n",
  "  duration_ms: 0.544416\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 错题页区分空集与损坏的列表响应，并保留可读题面和来源\n",
  "ok 226 - 错题页区分空集与损坏的列表响应，并保留可读题面和来源\n",
  "  ---\n",
  "  duration_ms: 0.501292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 错题列表只接受明确的知识点关联状态，并兼容旧接口为待补充\n",
  "ok 227 - 错题列表只接受明确的知识点关联状态，并兼容旧接口为待补充\n",
  "  ---\n",
  "  duration_ms: 0.108\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 错题详情展示已有知识点，不用空占位挤占作答区\n",
  "ok 228 - 错题详情展示已有知识点，不用空占位挤占作答区\n",
  "  ---\n",
  "  duration_ms: 0.0985\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 订正读题不接收错题身份漂移，答对不覆盖后端未订正结果\n",
  "ok 229 - 订正读题不接收错题身份漂移，答对不覆盖后端未订正结果\n",
  "  ---\n",
  "  duration_ms: 0.131208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 多选保留旧接口答案编码、所有已选项及稳定次序，不在前端判分\n",
  "ok 230 - 多选保留旧接口答案编码、所有已选项及稳定次序，不在前端判分\n",
  "  ---\n",
  "  duration_ms: 0.336834\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 错题列表只信任 canonical resolved，不让旧掌握位覆盖订正事实\n",
  "ok 231 - 错题列表只信任 canonical resolved，不让旧掌握位覆盖订正事实\n",
  "  ---\n",
  "  duration_ms: 0.088541\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 订正响应优先严格 boolean resolved，并仅对旧 0/1 响应兼容\n",
  "ok 232 - 订正响应优先严格 boolean resolved，并仅对旧 0/1 响应兼容\n",
  "  ---\n",
  "  duration_ms: 0.058792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: wrong-question: stage drafts survive remount and old replies cannot replace newer history\n",
  "ok 233 - wrong-question: stage drafts survive remount and old replies cannot replace newer history\n",
  "  ---\n",
  "  duration_ms: 1.458541\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: wrong-question: the same enter/send intent crosses its production protocol Adapter\n",
  "ok 234 - wrong-question: the same enter/send intent crosses its production protocol Adapter\n",
  "  ---\n",
  "  duration_ms: 0.307417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: photo-session: stage drafts survive remount and old replies cannot replace newer history\n",
  "ok 235 - photo-session: stage drafts survive remount and old replies cannot replace newer history\n",
  "  ---\n",
  "  duration_ms: 0.207625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: photo-session: the same enter/send intent crosses its production protocol Adapter\n",
  "ok 236 - photo-session: the same enter/send intent crosses its production protocol Adapter\n",
  "  ---\n",
  "  duration_ms: 0.262792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: failed legacy send retains the original request and submitted card data across reload\n",
  "ok 237 - failed legacy send retains the original request and submitted card data across reload\n",
  "  ---\n",
  "  duration_ms: 0.557708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: photo retries retain the original version and intent\n",
  "ok 238 - photo retries retain the original version and intent\n",
  "  ---\n",
  "  duration_ms: 10.377334\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: multipart persistence restores the same image and cannot write after stop or identity change\n",
  "ok 239 - multipart persistence restores the same image and cannot write after stop or identity change\n",
  "  ---\n",
  "  duration_ms: 0.635875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: wrong-question: request cancellation hides late progress and responses, retry retains draft\n",
  "ok 240 - wrong-question: request cancellation hides late progress and responses, retry retains draft\n",
  "  ---\n",
  "  duration_ms: 0.235667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: wrong-question: identity change suppresses failure UI and later requests can retry\n",
  "ok 241 - wrong-question: identity change suppresses failure UI and later requests can retry\n",
  "  ---\n",
  "  duration_ms: 0.244667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: photo-session: request cancellation hides late progress and responses, retry retains draft\n",
  "ok 242 - photo-session: request cancellation hides late progress and responses, retry retains draft\n",
  "  ---\n",
  "  duration_ms: 0.2665\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: photo-session: identity change suppresses failure UI and later requests can retry\n",
  "ok 243 - photo-session: identity change suppresses failure UI and later requests can retry\n",
  "  ---\n",
  "  duration_ms: 0.112\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uncollected photo session retains its identity when explicitly collected\n",
  "ok 244 - uncollected photo session retains its identity when explicitly collected\n",
  "  ---\n",
  "  duration_ms: 0.063333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 登录失效、不可访问和无效链接有可执行的恢复入口\n",
  "ok 245 - 登录失效、不可访问和无效链接有可执行的恢复入口\n",
  "  ---\n",
  "  duration_ms: 1.253291\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 暂时错误可重试，并区分服务错误、连接失败与无效数据\n",
  "ok 246 - 暂时错误可重试，并区分服务错误、连接失败与无效数据\n",
  "  ---\n",
  "  duration_ms: 0.158667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 本目录保留真实本 ID，不把本名或学科当作关联键\n",
  "ok 247 - 本目录保留真实本 ID，不把本名或学科当作关联键\n",
  "  ---\n",
  "  duration_ms: 0.74075\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 等待计时按实际时钟累积，结束后保留耗时，新请求重置且卸载停止计时\n",
  "ok 248 - 等待计时按实际时钟累积，结束后保留耗时，新请求重置且卸载停止计时\n",
  "  ---\n",
  "  duration_ms: 3.2075\n",
  "  type: 'test'\n",
  "  ...\n",
  "# (node:7579) ExperimentalWarning: The MockTimers API is an experimental feature and might change at any time\n",
  "# (Use `node --trace-warnings ...` to show where the warning was created)\n",
  "# Subtest: done returns the snapshot without waiting for EOF and releases the connection\n",
  "ok 249 - done returns the snapshot without waiting for EOF and releases the connection\n",
  "  ---\n",
  "  duration_ms: 15.153917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: UTF-8, CRLF and multi-line data may be split at every byte\n",
  "ok 250 - UTF-8, CRLF and multi-line data may be split at every byte\n",
  "  ---\n",
  "  duration_ms: 1.295458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: EOF without a complete done frame is a recoverable protocol failure\n",
  "ok 251 - EOF without a complete done frame is a recoverable protocol failure\n",
  "  ---\n",
  "  duration_ms: 0.768959\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: EOF without a complete done frame is a recoverable protocol failure\n",
  "ok 252 - EOF without a complete done frame is a recoverable protocol failure\n",
  "  ---\n",
  "  duration_ms: 0.265583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: HTTP 401 preserves error classification\n",
  "ok 253 - HTTP 401 preserves error classification\n",
  "  ---\n",
  "  duration_ms: 0.441125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: HTTP 409 preserves error classification\n",
  "ok 254 - HTTP 409 preserves error classification\n",
  "  ---\n",
  "  duration_ms: 0.314375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: HTTP 503 preserves error classification\n",
  "ok 255 - HTTP 503 preserves error classification\n",
  "  ---\n",
  "  duration_ms: 0.200625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: SSE error preserves conflict status and releases an open body\n",
  "ok 256 - SSE error preserves conflict status and releases an open body\n",
  "  ---\n",
  "  duration_ms: 0.561958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 105 second deadline covers prepare and closes resources\n",
  "ok 257 - 105 second deadline covers prepare and closes resources\n",
  "  ---\n",
  "  duration_ms: 0.509916\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 105 second deadline covers headers and closes resources\n",
  "ok 258 - 105 second deadline covers headers and closes resources\n",
  "  ---\n",
  "  duration_ms: 0.572417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 105 second deadline covers first-content and closes resources\n",
  "ok 259 - 105 second deadline covers first-content and closes resources\n",
  "  ---\n",
  "  duration_ms: 0.690458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 105 second deadline covers after-content and closes resources\n",
  "ok 260 - 105 second deadline covers after-content and closes resources\n",
  "  ---\n",
  "  duration_ms: 0.349667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: cancel during a progress callback prevents remaining frames in the same chunk\n",
  "ok 261 - cancel during a progress callback prevents remaining frames in the same chunk\n",
  "  ---\n",
  "  duration_ms: 1.232875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: new run cancels old run without old cleanup cancelling the new request\n",
  "ok 262 - new run cancels old run without old cleanup cancelling the new request\n",
  "  ---\n",
  "  duration_ms: 0.487583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: identity invalidation stops the request and prevents late callbacks\n",
  "ok 263 - identity invalidation stops the request and prevents late callbacks\n",
  "  ---\n",
  "  duration_ms: 0.212208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: request during identity transition never reaches transport\n",
  "ok 264 - request during identity transition never reaches transport\n",
  "  ---\n",
  "  duration_ms: 0.134792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: dispose cancels pending work and refuses future sends\n",
  "ok 265 - dispose cancels pending work and refuses future sends\n",
  "  ---\n",
  "  duration_ms: 0.172458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: malformed known events fail rather than becoming saved content\n",
  "ok 266 - malformed known events fail rather than becoming saved content\n",
  "  ---\n",
  "  duration_ms: 0.173\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: malformed known events fail rather than becoming saved content\n",
  "ok 267 - malformed known events fail rather than becoming saved content\n",
  "  ---\n",
  "  duration_ms: 0.162583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: malformed known events fail rather than becoming saved content\n",
  "ok 268 - malformed known events fail rather than becoming saved content\n",
  "  ---\n",
  "  duration_ms: 0.111084\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: unfinished HTTP error body times out and releases its reader\n",
  "ok 269 - unfinished HTTP error body times out and releases its reader\n",
  "  ---\n",
  "  duration_ms: 0.219709\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: failed image preparation does not send a model request\n",
  "ok 270 - failed image preparation does not send a model request\n",
  "  ---\n",
  "  duration_ms: 0.168958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: telemetry correlates the attempt and separates first text from done, ignoring empty deltas\n",
  "ok 271 - telemetry correlates the attempt and separates first text from done, ignoring empty deltas\n",
  "  ---\n",
  "  duration_ms: 0.432542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: telemetry records cancellation once without fabricated first content; observer error cannot break cleanup\n",
  "ok 272 - telemetry records cancellation once without fabricated first content; observer error cannot break cleanup\n",
  "  ---\n",
  "  duration_ms: 0.175959\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: timeout is separate from retry; each attempt gets a fresh trace without changing the command request ID\n",
  "ok 273 - timeout is separate from retry; each attempt gets a fresh trace without changing the command request ID\n",
  "  ---\n",
  "  duration_ms: 0.669834\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 错题上传入口提供选择图片、粘贴图片、拍照和删除已选图片的可见动作\n",
  "ok 274 - 错题上传入口提供选择图片、粘贴图片、拍照和删除已选图片的可见动作\n",
  "  ---\n",
  "  duration_ms: 0.347625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 粘贴与拍照仍复用既有题图格式和大小校验\n",
  "ok 275 - 粘贴与拍照仍复用既有题图格式和大小校验\n",
  "  ---\n",
  "  duration_ms: 0.057958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 保存等待只说明存图，不让学生等待结构化识题\n",
  "ok 276 - 保存等待只说明存图，不让学生等待结构化识题\n",
  "  ---\n",
  "  duration_ms: 0.093083\n",
  "  type: 'test'\n",
  "  ...\n",
  "1..276\n",
  "# tests 276\n",
  "# suites 0\n",
  "# pass 276\n",
  "# fail 0\n",
  "# cancelled 0\n",
  "# skipped 0\n",
  "# todo 0\n",
  "# duration_ms 909.754167\n"
]
````
<!-- END JSON LINES .runtime/local-ci/20261007-234233-70434/frontend-student-learning.log -->

</details>

<details>
<summary>.runtime/local-ci/20261007-234233-70434/backend-build.log（71 bytes；RAW）</summary>

<!-- BEGIN RAW .runtime/local-ci/20261007-234233-70434/backend-build.log -->
````text
npm notice run xiangyang-backend@1.0.0 build
npm notice run nest build
````
<!-- END RAW .runtime/local-ci/20261007-234233-70434/backend-build.log -->

</details>

<details>
<summary>.runtime/local-ci/20261007-234233-70434/frontend-build.log（27092 bytes；RAW）</summary>

<!-- BEGIN RAW .runtime/local-ci/20261007-234233-70434/frontend-build.log -->
````text
npm notice run xiangyang-frontend@1.0.0 build
npm notice run vue-tsc -b && vite build
vite v5.4.21 building for production...
transforming...
DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.

More info: https://sass-lang.com/d/legacy-js-api

DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.

More info: https://sass-lang.com/d/legacy-js-api

node_modules/@vueuse/core/dist/index.js (3362:0): A comment

"/* #__PURE__ */"

in "node_modules/@vueuse/core/dist/index.js" contains an annotation that Rollup cannot interpret due to the position of the comment. The comment will be removed to avoid issues.
node_modules/@vueuse/core/dist/index.js (5780:22): A comment

"/* #__PURE__ */"

in "node_modules/@vueuse/core/dist/index.js" contains an annotation that Rollup cannot interpret due to the position of the comment. The comment will be removed to avoid issues.
DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.

More info: https://sass-lang.com/d/legacy-js-api

✓ 2304 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                                              0.71 kB │ gzip:   0.47 kB
dist/assets/KaTeX_Size3-Regular-CTq5MqoE.woff                4.42 kB
dist/assets/KaTeX_Size4-Regular-Dl5lxZxV.woff2               4.93 kB
dist/assets/KaTeX_Size2-Regular-Dy4dx90m.woff2               5.21 kB
dist/assets/KaTeX_Size1-Regular-mCD8mA8B.woff2               5.47 kB
dist/assets/KaTeX_Size4-Regular-BF-4gkZK.woff                5.98 kB
dist/assets/KaTeX_Size2-Regular-oD1tc_U0.woff                6.19 kB
dist/assets/KaTeX_Size1-Regular-C195tn64.woff                6.50 kB
dist/assets/KaTeX_Caligraphic-Regular-Di6jR-x-.woff2         6.91 kB
dist/assets/KaTeX_Caligraphic-Bold-Dq_IR9rO.woff2            6.91 kB
dist/assets/KaTeX_Size3-Regular-DgpXs0kz.ttf                 7.59 kB
dist/assets/KaTeX_Caligraphic-Regular-CTRA-rTL.woff          7.66 kB
dist/assets/KaTeX_Caligraphic-Bold-BEiXGLvX.woff             7.72 kB
dist/assets/KaTeX_Script-Regular-D3wIWfF6.woff2              9.64 kB
dist/assets/KaTeX_SansSerif-Regular-DDBCnlJ7.woff2          10.34 kB
dist/assets/KaTeX_Size4-Regular-DWFBv043.ttf                10.36 kB
dist/assets/KaTeX_Script-Regular-D5yQViql.woff              10.59 kB
dist/assets/KaTeX_Fraktur-Regular-CTYiF6lA.woff2            11.32 kB
dist/assets/KaTeX_Fraktur-Bold-CL6g_b3V.woff2               11.35 kB
dist/assets/KaTeX_Size2-Regular-B7gKUWhC.ttf                11.51 kB
dist/assets/KaTeX_SansSerif-Italic-C3H0VqGB.woff2           12.03 kB
dist/assets/KaTeX_SansSerif-Bold-D1sUS0GD.woff2             12.22 kB
dist/assets/KaTeX_Size1-Regular-Dbsnue_I.ttf                12.23 kB
dist/assets/KaTeX_SansSerif-Regular-CS6fqUqJ.woff           12.32 kB
dist/assets/KaTeX_Caligraphic-Regular-wX97UBjC.ttf          12.34 kB
dist/assets/KaTeX_Caligraphic-Bold-ATXxdsX0.ttf             12.37 kB
dist/assets/KaTeX_Fraktur-Regular-Dxdc4cR9.woff             13.21 kB
dist/assets/KaTeX_Fraktur-Bold-BsDP51OF.woff                13.30 kB
dist/assets/KaTeX_Typewriter-Regular-CO6r4hn1.woff2         13.57 kB
dist/assets/KaTeX_SansSerif-Italic-DN2j7dab.woff            14.11 kB
dist/assets/KaTeX_SansSerif-Bold-DbIhKOiC.woff              14.41 kB
dist/assets/KaTeX_Typewriter-Regular-C0xS9mPB.woff          16.03 kB
dist/assets/KaTeX_Math-BoldItalic-CZnvNsCZ.woff2            16.40 kB
dist/assets/KaTeX_Math-Italic-t53AETM-.woff2                16.44 kB
dist/assets/KaTeX_Script-Regular-C5JkGWo-.ttf               16.65 kB
dist/assets/KaTeX_Main-BoldItalic-DxDJ3AOS.woff2            16.78 kB
dist/assets/KaTeX_Main-Italic-NWA7e6Wa.woff2                16.99 kB
dist/assets/KaTeX_Math-BoldItalic-iY-2wyZ7.woff             18.67 kB
dist/assets/KaTeX_Math-Italic-DA0__PXp.woff                 18.75 kB
dist/assets/KaTeX_Main-BoldItalic-SpSLRI95.woff             19.41 kB
dist/assets/KaTeX_SansSerif-Regular-BNo7hRIc.ttf            19.44 kB
dist/assets/KaTeX_Fraktur-Regular-CB_wures.ttf              19.57 kB
dist/assets/KaTeX_Fraktur-Bold-BdnERNNW.ttf                 19.58 kB
dist/assets/KaTeX_Main-Italic-BMLOBm91.woff                 19.68 kB
dist/assets/KaTeX_SansSerif-Italic-YYjJ1zSn.ttf             22.36 kB
dist/assets/KaTeX_SansSerif-Bold-CFMepnvq.ttf               24.50 kB
dist/assets/KaTeX_Main-Bold-Cx986IdX.woff2                  25.32 kB
dist/assets/KaTeX_Main-Regular-B22Nviop.woff2               26.27 kB
dist/assets/KaTeX_Typewriter-Regular-D3Ib7_Hf.ttf           27.56 kB
dist/assets/KaTeX_AMS-Regular-BQhdFMY1.woff2                28.08 kB
dist/assets/KaTeX_Main-Bold-Jm3AIy58.woff                   29.91 kB
dist/assets/KaTeX_Main-Regular-Dr94JaBh.woff                30.77 kB
dist/assets/KaTeX_Math-BoldItalic-B3XSjfu4.ttf              31.20 kB
dist/assets/KaTeX_Math-Italic-flOr_0UB.ttf                  31.31 kB
dist/assets/KaTeX_Main-BoldItalic-DzxPMmG6.ttf              32.97 kB
dist/assets/KaTeX_AMS-Regular-DMm9YOAa.woff                 33.52 kB
dist/assets/KaTeX_Main-Italic-3WenGoN9.ttf                  33.58 kB
dist/assets/KaTeX_Main-Bold-waoOVXN0.ttf                    51.34 kB
dist/assets/KaTeX_Main-Regular-ypZvNtVU.ttf                 53.58 kB
dist/assets/KaTeX_AMS-Regular-DRggAlZN.ttf                  63.63 kB
dist/assets/logo-mark-UrT8RWMB.png                          71.28 kB
dist/assets/logo-Dc1vwfgE.png                              214.70 kB
dist/assets/hero-meadow-CgQ25gfj.png                       599.76 kB
dist/assets/auth-roles-v2-BKtLvCiQ.png                     980.81 kB
dist/assets/TestCenterPreview-ydZSqypV.css                   0.08 kB │ gzip:   0.10 kB
dist/assets/StudentPageHeader-Bs-dcZlP.css                   0.10 kB │ gzip:   0.11 kB
dist/assets/SubjectManage-C-0wzfSC.css                       0.13 kB │ gzip:   0.11 kB
dist/assets/TextbookManage-DliScSfR.css                      0.13 kB │ gzip:   0.11 kB
dist/assets/LessonQuestionBank-BOtch9GZ.css                  0.18 kB │ gzip:   0.16 kB
dist/assets/TutorFeedbackReview-DqpmNl8P.css                 0.25 kB │ gzip:   0.17 kB
dist/assets/LoginLogs-D_lZWhXn.css                           0.33 kB │ gzip:   0.19 kB
dist/assets/AuditLogs-CQNn3w3C.css                           0.33 kB │ gzip:   0.19 kB
dist/assets/AuthRoleArt-Kobik90V.css                         0.39 kB │ gzip:   0.21 kB
dist/assets/CollaborationReminders-D9Fu872L.css              0.40 kB │ gzip:   0.23 kB
dist/assets/PageHeader-BNJKJKFE.css                          0.42 kB │ gzip:   0.23 kB
dist/assets/VoiceInputAvailability-BovL3zPE.css              0.50 kB │ gzip:   0.32 kB
dist/assets/PrivateAsset-CTFaY0Jq.css                        0.58 kB │ gzip:   0.33 kB
dist/assets/BrandLogo-_SFjH7Jy.css                           0.60 kB │ gzip:   0.30 kB
dist/assets/Prompts-D_p8qAI9.css                             0.67 kB │ gzip:   0.34 kB
dist/assets/Questions-xAQaC_k5.css                           0.71 kB │ gzip:   0.34 kB
dist/assets/LearningCourseDetail-Dq-dkDQb.css                0.95 kB │ gzip:   0.37 kB
dist/assets/MobileBottomNavigation-DfrUcnwn.css              0.95 kB │ gzip:   0.43 kB
dist/assets/NotFound-9lV1Fmr7.css                            1.03 kB │ gzip:   0.43 kB
dist/assets/login-BDQIE5H8.css                               1.06 kB │ gzip:   0.40 kB
dist/assets/ManagementDashboard-BFM6vmhb.css                 1.10 kB │ gzip:   0.42 kB
dist/assets/LearningCourses-BQ93qQZx.css                     1.11 kB │ gzip:   0.40 kB
dist/assets/PaperAssessmentUpload-DC2b0MN3.css               1.35 kB │ gzip:   0.48 kB
dist/assets/TaskRecovery-BHJ0NEQ1.css                        1.37 kB │ gzip:   0.50 kB
dist/assets/WrongBook-VeGfoS2r.css                           1.39 kB │ gzip:   0.51 kB
dist/assets/Tokens-BfFMyxYH.css                              1.40 kB │ gzip:   0.53 kB
dist/assets/VocabularyDemo-CidgCgSs.css                      1.43 kB │ gzip:   0.52 kB
dist/assets/Notifications-rCnXHcaQ.css                       1.54 kB │ gzip:   0.45 kB
dist/assets/ReviewDetail-BKIn8Kkw.css                        1.55 kB │ gzip:   0.56 kB
dist/assets/PaperAssessments-DSGUfhdN.css                    1.59 kB │ gzip:   0.53 kB
dist/assets/MyClasses-C3whhVVc.css                           1.75 kB │ gzip:   0.60 kB
dist/assets/InstallShortcutPrompt-B2bLtnyA.css               1.79 kB │ gzip:   0.63 kB
dist/assets/SpecialPractice-CaQlfJvW.css                     1.81 kB │ gzip:   0.62 kB
dist/assets/Reviews-C3wuRb-t.css                             1.84 kB │ gzip:   0.62 kB
dist/assets/MobileTools-BufTGB_y.css                         1.85 kB │ gzip:   0.69 kB
dist/assets/AdminLogin-RaJZ5xMe.css                          1.94 kB │ gzip:   0.60 kB
dist/assets/Dashboard-CFeKSZPw.css                           2.03 kB │ gzip:   0.66 kB
dist/assets/Classes-jzWltceI.css                             2.07 kB │ gzip:   0.61 kB
dist/assets/LearningInsightCard-y1X6mKet.css                 2.08 kB │ gzip:   0.61 kB
dist/assets/SmartPractice-Cm0OVaP8.css                       2.10 kB │ gzip:   0.69 kB
dist/assets/VocabularyManage-C36z2Izh.css                    2.15 kB │ gzip:   0.73 kB
dist/assets/Students-CCtOIVHl.css                            2.25 kB │ gzip:   0.65 kB
dist/assets/ParentLayout-CV4vAM0R.css                        2.34 kB │ gzip:   0.81 kB
dist/assets/LearningLesson-DgyMn5QA.css                      2.40 kB │ gzip:   0.71 kB
dist/assets/GradeManage-BFWWcpae.css                         2.52 kB │ gzip:   0.64 kB
dist/assets/Profile-DzPTxucA.css                             2.52 kB │ gzip:   0.70 kB
dist/assets/WrongQuestionSourceImage-CzSKQHe6.css            2.69 kB │ gzip:   0.92 kB
dist/assets/CollaborationReminders-SBYyVlCM.css              2.75 kB │ gzip:   0.89 kB
dist/assets/CollaborationReminders-DIyEqNpM.css              2.81 kB │ gzip:   0.88 kB
dist/assets/StudentProfileDrawer-CBwRskIU.css                2.81 kB │ gzip:   0.84 kB
dist/assets/Users-D3Y1nIRx.css                               2.86 kB │ gzip:   0.83 kB
dist/assets/LearningReportDetail-9DE_ns6T.css                2.88 kB │ gzip:   0.88 kB
dist/assets/StudyRecords-BL1g7PyU.css                        2.96 kB │ gzip:   0.80 kB
dist/assets/CourseDetail-Czv-eOpX.css                        3.22 kB │ gzip:   0.81 kB
dist/assets/Notifications-DaibneM-.css                       3.25 kB │ gzip:   0.95 kB
dist/assets/StudyAnalysis-CUs--yqX.css                       3.75 kB │ gzip:   0.91 kB
dist/assets/AuthLayout-Cwy4HgKs.css                          3.93 kB │ gzip:   1.28 kB
dist/assets/KnowledgeLearningEntryDemo-7mcaZGw2.css          4.33 kB │ gzip:   1.22 kB
dist/assets/SyncPractice-UWe8sees.css                        4.35 kB │ gzip:   1.13 kB
dist/assets/PasswordLoginForm-wqBUiSTR.css                   4.35 kB │ gzip:   1.38 kB
dist/assets/StudentLayout-ClUxq_oF.css                       4.43 kB │ gzip:   1.28 kB
dist/assets/PaperAssessmentReview-Bc_8H-tJ.css               4.50 kB │ gzip:   0.98 kB
dist/assets/Analytics-CB530pJK.css                           4.77 kB │ gzip:   0.81 kB
dist/assets/Courses-CCHlTTr9.css                             5.37 kB │ gzip:   1.30 kB
dist/assets/aiCoachQuestion-Dn8Nb2Jz.css                     5.81 kB │ gzip:   1.67 kB
dist/assets/AiModelManage-BMJLdOJX.css                       5.84 kB │ gzip:   1.45 kB
dist/assets/Tasks-DXdjKHAh.css                               6.18 kB │ gzip:   1.36 kB
dist/assets/AiAssessmentDemo-BTkipdmJ.css                    6.41 kB │ gzip:   1.69 kB
dist/assets/LessonPractice-BKb3Le4U.css                      6.91 kB │ gzip:   1.64 kB
dist/assets/AiQuestionBankConversationDemo-CVFm31xn.css      7.14 kB │ gzip:   1.78 kB
dist/assets/Projects-n8yVNA5f.css                            7.32 kB │ gzip:   1.53 kB
dist/assets/Practice-Dp1LzmAa.css                            7.73 kB │ gzip:   1.65 kB
dist/assets/AppMainLayout-DvCcT9k_.css                       8.13 kB │ gzip:   1.87 kB
dist/assets/SelfDirectedLearning-BeRne9KG.css                8.34 kB │ gzip:   1.77 kB
dist/assets/register-8-u9iRs1.css                            8.34 kB │ gzip:   1.46 kB
dist/assets/VocabularyProgressMap-BoiWo827.css               9.24 kB │ gzip:   2.06 kB
dist/assets/TeacherLayout-DmU-2IzC.css                       9.52 kB │ gzip:   2.13 kB
dist/assets/CourseLibrary-D0RQI4i8.css                       9.75 kB │ gzip:   1.86 kB
dist/assets/LearningCoachDemo-A3d6C0v8.css                  10.17 kB │ gzip:   2.48 kB
dist/assets/ProductAnalytics-C3-4iYm9.css                   10.57 kB │ gzip:   2.36 kB
dist/assets/Profile-DNcQ_r8G.css                            11.35 kB │ gzip:   2.18 kB
dist/assets/ProgressReport-2ELLOWCi.css                     12.94 kB │ gzip:   2.47 kB
dist/assets/PhotoSessionCoach-CaO_7BNN.css                  13.40 kB │ gzip:   2.40 kB
dist/assets/VocabularyCoachIntegratedDemo-Dch1R8QY.css      14.76 kB │ gzip:   3.57 kB
dist/assets/KnowledgeBase-DzBLb2du.css                      16.36 kB │ gzip:   3.05 kB
dist/assets/TestCenter-DCRsfL77.css                         16.99 kB │ gzip:   3.26 kB
dist/assets/CourseLearningWorkspaceDemo-DwZ9cijS.css        17.53 kB │ gzip:   3.87 kB
dist/assets/TestManagement-tq4cjDYA.css                     18.08 kB │ gzip:   3.53 kB
dist/assets/TextbookKnowledgeReview-BDgF4PAw.css            18.89 kB │ gzip:   3.49 kB
dist/assets/VocabularyCoach-GwsfkKAR.css                    20.46 kB │ gzip:   4.00 kB
dist/assets/Dashboard-cnnZ_8DZ.css                          21.64 kB │ gzip:   4.12 kB
dist/assets/LessonView-CNo8kiCU.css                         24.48 kB │ gzip:   5.05 kB
dist/assets/LessonFiveStep-CSWI-vN8.css                     25.14 kB │ gzip:   4.98 kB
dist/assets/Report-C59bNwwc.css                             25.24 kB │ gzip:   4.49 kB
dist/assets/AiTeacherV2-5V8ShABo.css                        26.04 kB │ gzip:   4.58 kB
dist/assets/katex-DywYRkvg.css                              30.19 kB │ gzip:   8.06 kB
dist/assets/WrongBook-DxDMXquN.css                          31.23 kB │ gzip:   5.88 kB
dist/assets/PhotoStudyEntry-BetLKQ5z.css                    32.82 kB │ gzip:   5.55 kB
dist/assets/LearningHomeDemo-DaZrnv4X.css                   33.20 kB │ gzip:   6.09 kB
dist/assets/WrongQuestionCoach-DX8-Xkyv.css                 36.24 kB │ gzip:   5.65 kB
dist/assets/index-BUWuZBAD.css                              59.88 kB │ gzip:   9.83 kB
dist/assets/AiTeacher-B0_C0iB-.css                         138.51 kB │ gzip:  21.84 kB
dist/assets/index-B6xdynef.css                             449.80 kB │ gzip:  63.34 kB
dist/assets/logo-mark-B6E2O1ql.js                            0.06 kB │ gzip:   0.08 kB
dist/assets/learning-round-release-CmrG36u2.js               0.12 kB │ gzip:   0.13 kB
dist/assets/useNavigationReset-DBMP3iOU.js                   0.19 kB │ gzip:   0.17 kB
dist/assets/subjectColors-CMZTjxFJ.js                        0.25 kB │ gzip:   0.26 kB
dist/assets/LandingLayout-8AApjwN_.js                        0.27 kB │ gzip:   0.22 kB
dist/assets/Roles-CY8-wnjU.js                                0.42 kB │ gzip:   0.40 kB
dist/assets/Profile-qia96ukM.js                              0.43 kB │ gzip:   0.42 kB
dist/assets/coachWelcomeTasks-DTlZWoHk.js                    0.46 kB │ gzip:   0.54 kB
dist/assets/AuditLogs-C5z803ER.js                            0.46 kB │ gzip:   0.45 kB
dist/assets/LoginLogs-D70vu8us.js                            0.46 kB │ gzip:   0.45 kB
dist/assets/AuthRoleArt-BPJIDz11.js                          0.55 kB │ gzip:   0.41 kB
dist/assets/loginError-DxP4jMum.js                           0.56 kB │ gzip:   0.56 kB
dist/assets/NotFound-CbtCze95.js                             0.67 kB │ gzip:   0.49 kB
dist/assets/PageHeader-CX0Zs3sy.js                           0.68 kB │ gzip:   0.45 kB
dist/assets/parent-CP6TJUru.js                               0.70 kB │ gzip:   0.35 kB
dist/assets/AuthLayout-CU9jN9m_.js                           0.72 kB │ gzip:   0.56 kB
dist/assets/StudentPageHeader-CyquCBEj.js                    0.74 kB │ gzip:   0.47 kB
dist/assets/BrandLogo-CoGEL7Nk.js                            0.78 kB │ gzip:   0.60 kB
dist/assets/PhotoSessionStudy-CkK49xuW.js                    0.86 kB │ gzip:   0.54 kB
dist/assets/TestCenterPreview-kEKPsjQ1.js                    0.92 kB │ gzip:   0.57 kB
dist/assets/parent-task-summary-children-qLK1HKn3.js         1.11 kB │ gzip:   0.60 kB
dist/assets/batchGenerate-DSwZXUbA.js                        1.25 kB │ gzip:   0.59 kB
dist/assets/MobileBottomNavigation-CSlL9jWJ.js               1.25 kB │ gzip:   0.80 kB
dist/assets/LearningInsightCard-DxJwJeEP.js                  1.64 kB │ gzip:   0.96 kB
dist/assets/learner-course-journey-FLp4K3vL.js               1.72 kB │ gzip:   0.69 kB
dist/assets/lesson-animation-BCXTYDm9.js                     1.88 kB │ gzip:   1.03 kB
dist/assets/MobileTools-CjgEjGIm.js                          1.91 kB │ gzip:   1.06 kB
dist/assets/ParentLayout-CbS2KXGD.js                         2.11 kB │ gzip:   1.25 kB
dist/assets/LearningCourses-DZ1ORpUv.js                      2.20 kB │ gzip:   1.29 kB
dist/assets/VocabularyDemo-BZ_E4-67.js                       2.28 kB │ gzip:   1.41 kB
dist/assets/SmartPractice-BVNTG_2h.js                        2.45 kB │ gzip:   1.45 kB
dist/assets/ManagementDashboard-C0wx_KCR.js                  2.47 kB │ gzip:   1.30 kB
dist/assets/login-BBn_N3px.js                                2.53 kB │ gzip:   1.56 kB
dist/assets/SpecialPractice-C6HPTyHV.js                      2.67 kB │ gzip:   1.57 kB
dist/assets/InstallShortcutPrompt-BtOTUUnJ.js                2.79 kB │ gzip:   1.77 kB
dist/assets/learning-coach-action-BZF40FPH.js                2.90 kB │ gzip:   1.11 kB
dist/assets/teacher-workspace-context-DYU-RzUZ.js            2.91 kB │ gzip:   1.29 kB
dist/assets/AdminLogin-Bj6V29sg.js                           2.91 kB │ gzip:   1.56 kB
dist/assets/collaboration-reminders-BBsraZkz.js              3.05 kB │ gzip:   1.01 kB
dist/assets/CollaborationReminders-DUyf2n4Q.js               3.18 kB │ gzip:   1.69 kB
dist/assets/CollaborationReminders-L70hBeik.js               3.38 kB │ gzip:   1.90 kB
dist/assets/LearningLesson-DW5iE43L.js                       3.39 kB │ gzip:   1.88 kB
dist/assets/TaskRecovery-D6-2RVp7.js                         3.47 kB │ gzip:   2.01 kB
dist/assets/wrong-question-correction-Pn0Huz9m.js            3.47 kB │ gzip:   1.47 kB
dist/assets/CourseDetail-B0ztjkrl.js                         3.50 kB │ gzip:   1.77 kB
dist/assets/CollaborationReminders-TsXXCbFa.js               3.87 kB │ gzip:   2.00 kB
dist/assets/KnowledgeLearningEntryDemo-DOiXtDtA.js           3.88 kB │ gzip:   2.30 kB
dist/assets/LearningCourseDetail-DU3e66G1.js                 3.92 kB │ gzip:   2.08 kB
dist/assets/Dashboard-CvTzfJDh.js                            4.15 kB │ gzip:   2.17 kB
dist/assets/TutorFeedbackReview-C2YEJEry.js                  4.27 kB │ gzip:   2.33 kB
dist/assets/WrongBook-CBDkgJzw.js                            4.43 kB │ gzip:   2.02 kB
dist/assets/Students-BkZUYmyd.js                             4.53 kB │ gzip:   2.24 kB
dist/assets/LessonQuestionBank-DK9NDSKY.js                   4.55 kB │ gzip:   2.11 kB
dist/assets/PasswordLoginForm-DKwFyGwK.js                    4.74 kB │ gzip:   2.15 kB
dist/assets/PaperAssessmentUpload-C-jI6uZ_.js                4.77 kB │ gzip:   2.47 kB
dist/assets/StudyRecords-BqGM3wMN.js                         4.85 kB │ gzip:   2.24 kB
dist/assets/learning-assessment-D1ZaW5yA.js                  4.87 kB │ gzip:   1.40 kB
dist/assets/photo-study-B9jfqvgP.js                          4.88 kB │ gzip:   1.82 kB
dist/assets/TextbookManage-iamcAktJ.js                       5.32 kB │ gzip:   2.24 kB
dist/assets/Notifications-BmAp-Mal.js                        5.45 kB │ gzip:   2.51 kB
dist/assets/SyncPractice-0IM-24cK.js                         5.50 kB │ gzip:   2.63 kB
dist/assets/SubjectManage-Dnjv2TPE.js                        5.59 kB │ gzip:   2.29 kB
dist/assets/Notifications-C6eXm-v_.js                        5.94 kB │ gzip:   2.78 kB
dist/assets/StudentProfileDrawer-CIM0NerR.js                 5.97 kB │ gzip:   2.85 kB
dist/assets/AiAssessmentDemo-B9CB1IHk.js                     5.98 kB │ gzip:   3.29 kB
dist/assets/MyClasses-CxYwXHB8.js                            5.99 kB │ gzip:   2.81 kB
dist/assets/student-account-C4zwY5d7.js                      6.10 kB │ gzip:   2.45 kB
dist/assets/ReviewDetail-CXEk_9xf.js                         6.31 kB │ gzip:   2.80 kB
dist/assets/CourseLearningWorkspaceDemo-BEh07q3z.js          6.38 kB │ gzip:   3.28 kB
dist/assets/teacher-question-authoring-CN2b_N6p.js           6.57 kB │ gzip:   2.11 kB
dist/assets/learning-report-9TMXQGoR.js                      6.71 kB │ gzip:   2.64 kB
dist/assets/learning-materials-D_9wMoJT.js                   6.95 kB │ gzip:   1.96 kB
dist/assets/WrongQuestionSourceImage-DF1xHbQ7.js             6.96 kB │ gzip:   3.39 kB
dist/assets/student-D058Mrul.js                              7.52 kB │ gzip:   1.96 kB
dist/assets/Tokens-CuruRNWm.js                               7.69 kB │ gzip:   4.36 kB
dist/assets/learner-course-journey-ELhkurEg.js               7.86 kB │ gzip:   2.14 kB
dist/assets/StudentLayout-Cld-913K.js                        7.99 kB │ gzip:   3.61 kB
dist/assets/StudyAnalysis-Bo1atJTo.js                        7.99 kB │ gzip:   3.55 kB
dist/assets/Courses-lpw5idV7.js                              8.20 kB │ gzip:   3.57 kB
dist/assets/Analytics-1COHGVNv.js                            8.39 kB │ gzip:   3.73 kB
dist/assets/Reviews-DebWKP_w.js                              8.39 kB │ gzip:   3.66 kB
dist/assets/LearningReportDetail-D7jpdq_F.js                 8.58 kB │ gzip:   4.02 kB
dist/assets/AiQuestionBankConversationDemo-CaQFp5k4.js       8.71 kB │ gzip:   4.66 kB
dist/assets/Practice-D7lLfVZq.js                             8.83 kB │ gzip:   3.99 kB
dist/assets/VoiceInputAvailability-B0ggxuJk.js               9.35 kB │ gzip:   4.81 kB
dist/assets/VocabularyManage-B6q9MyXw.js                     9.56 kB │ gzip:   4.72 kB
dist/assets/teacher-task-v2-RYmp2Y_k.js                      9.60 kB │ gzip:   2.90 kB
dist/assets/LearningCoachDemo-CmnCtzvn.js                    9.63 kB │ gzip:   4.89 kB
dist/assets/PrivateAsset-BZy81p9x.js                         9.74 kB │ gzip:   4.91 kB
dist/assets/AppMainLayout-DKu7pZ7j.js                       10.09 kB │ gzip:   4.45 kB
dist/assets/PaperAssessmentReview-StMaBOsJ.js               10.40 kB │ gzip:   4.34 kB
dist/assets/Prompts-56uaTVW5.js                             10.52 kB │ gzip:   4.77 kB
dist/assets/register-CYiu4EYM.js                            10.77 kB │ gzip:   3.96 kB
dist/assets/Users-BK8qBRmT.js                               10.89 kB │ gzip:   4.40 kB
dist/assets/teaching-reviews-BYvJFr60.js                    10.93 kB │ gzip:   3.22 kB
dist/assets/GradeManage-uKpWasXj.js                         11.55 kB │ gzip:   4.31 kB
dist/assets/learning-insight-CYv9mdE4.js                    11.59 kB │ gzip:   3.38 kB
dist/assets/Profile-D_oHUFE0.js                             12.21 kB │ gzip:   4.57 kB
dist/assets/TestCenter-DR1byzvR.js                          12.55 kB │ gzip:   5.45 kB
dist/assets/VocabularyProgressMap-DuHEL1V_.js               13.26 kB │ gzip:   5.72 kB
dist/assets/VocabularyCoachIntegratedDemo-ChzQPA2F.js       13.72 kB │ gzip:   6.85 kB
dist/assets/LearningHomeDemo-mOPZYTPi.js                    13.98 kB │ gzip:   6.88 kB
dist/assets/Questions-D40dndt4.js                           14.45 kB │ gzip:   5.49 kB
dist/assets/Report-DVQ5GUCO.js                              14.82 kB │ gzip:   5.45 kB
dist/assets/SelfDirectedLearning-B4rXcSmW.js                16.25 kB │ gzip:   6.77 kB
dist/assets/Profile-DceLQwOf.js                             16.45 kB │ gzip:   6.59 kB
dist/assets/Classes-Chmi1KQa.js                             16.64 kB │ gzip:   5.35 kB
dist/assets/TeacherLayout-Be1EuESo.js                       16.86 kB │ gzip:   4.24 kB
dist/assets/index-DK9eC7E7.js                               18.13 kB │ gzip:   7.65 kB
dist/assets/ProgressReport-D23yoiup.js                      20.57 kB │ gzip:   8.13 kB
dist/assets/ProductAnalytics-DvP6CfH7.js                    21.30 kB │ gzip:   9.13 kB
dist/assets/PaperAssessments-CNdaEbZl.js                    21.84 kB │ gzip:   7.35 kB
dist/assets/LessonPractice-DdTzRWxL.js                      24.99 kB │ gzip:   8.04 kB
dist/assets/LessonFiveStep-DTrHQPC8.js                      25.04 kB │ gzip:   8.85 kB
dist/assets/PhotoSessionCoach-CfkQTQuI.js                   25.53 kB │ gzip:   9.99 kB
dist/assets/AiTeacherV2-02Af6PzG.js                         26.43 kB │ gzip:   9.99 kB
dist/assets/aiCoachQuestion-BhW3UFMm.js                     27.72 kB │ gzip:  11.61 kB
dist/assets/VocabularyCoach-D7TWO40R.js                     33.38 kB │ gzip:  11.51 kB
dist/assets/TestManagement-nYVy2XQQ.js                      34.79 kB │ gzip:  12.74 kB
dist/assets/Projects-CKH764XH.js                            36.16 kB │ gzip:  10.88 kB
dist/assets/TextbookKnowledgeReview-CjH7NHkM.js             36.31 kB │ gzip:  13.44 kB
dist/assets/WrongQuestionCoach-MqdnYoX7.js                  37.95 kB │ gzip:  14.08 kB
dist/assets/Dashboard-C15aGMn4.js                           38.67 kB │ gzip:  12.37 kB
dist/assets/LessonView-iKRydc-C.js                          41.02 kB │ gzip:  17.17 kB
dist/assets/Tasks-C6O7zIyl.js                               42.30 kB │ gzip:  13.88 kB
dist/assets/WrongBook-D9Z7sGwO.js                           45.28 kB │ gzip:  15.33 kB
dist/assets/KnowledgeBase-WQjq15vH.js                       51.07 kB │ gzip:  16.85 kB
dist/assets/CourseLibrary-CfzwKR6t.js                       58.97 kB │ gzip:  16.84 kB
dist/assets/AiModelManage-k2CVO2Ec.js                       63.60 kB │ gzip:  22.87 kB
dist/assets/PhotoStudyEntry-Bi1Vdi_J.js                    110.96 kB │ gzip:  34.15 kB
dist/assets/richMarkdown-Baiy3JYv.js                       153.38 kB │ gzip:  68.46 kB
dist/assets/AiTeacher-gXvB0H25.js                          162.39 kB │ gzip:  54.69 kB
dist/assets/katex-1DpKqLSe.js                              257.62 kB │ gzip:  77.53 kB
dist/assets/index-KBicpCNt.js                            1,193.43 kB │ gzip: 398.46 kB

(!) Some chunks are larger than 500 kB after minification. Consider:
- Using dynamic import() to code-split the application
- Use build.rollupOptions.output.manualChunks to improve chunking: https://rollupjs.org/configuration-options/#output-manualchunks
- Adjust chunk size limit for this warning via build.chunkSizeWarningLimit.
✓ built in 4.36s
````
<!-- END RAW .runtime/local-ci/20261007-234233-70434/frontend-build.log -->

</details>

<details>
<summary>artifacts/core-learning/browser.json（171 bytes；RAW）</summary>

<!-- BEGIN RAW artifacts/core-learning/browser.json -->
````json
{
  "name": "browser",
  "status": 0,
  "signal": null,
  "tests": 264,
  "passed": 264,
  "failed": 0,
  "skipped": 0,
  "cancelled": 0,
  "todo": 0,
  "success": true
}
````
<!-- END RAW artifacts/core-learning/browser.json -->

</details>

<details>
<summary>artifacts/core-learning/browser.log（58149 bytes；RAW）</summary>

<!-- BEGIN RAW artifacts/core-learning/browser.log -->
````text
TAP version 13
# Subtest: AI 教练题卡只展示第一道结构题，并把题干和选项渲染成 KaTeX
ok 1 - AI 教练题卡只展示第一道结构题，并把题干和选项渲染成 KaTeX
  ---
  duration_ms: 1090.678916
  type: 'test'
  ...
# Subtest: 重复选择题只显示卡片并可提交刷新（1280px）
ok 2 - 重复选择题只显示卡片并可提交刷新（1280px）
  ---
  duration_ms: 794.123334
  type: 'test'
  ...
# Subtest: 重复选择题只显示卡片并可提交刷新（390px）
ok 3 - 重复选择题只显示卡片并可提交刷新（390px）
  ---
  duration_ms: 779.575292
  type: 'test'
  ...
# Subtest: 普通 AI 教练入口有历史记录时仍展示欢迎页，历史链接正常恢复
ok 4 - 普通 AI 教练入口有历史记录时仍展示欢迎页，历史链接正常恢复
  ---
  duration_ms: 718.113542
  type: 'test'
  ...
# Subtest: 知识点深链在学科列表为空时仍只创建一次对应会话
ok 5 - 知识点深链在学科列表为空时仍只创建一次对应会话
  ---
  duration_ms: 637.243541
  type: 'test'
  ...
# Subtest: 无匹配教材范围时保留知识点 URL 并给出可重试提示
ok 6 - 无匹配教材范围时保留知识点 URL 并给出可重试提示
  ---
  duration_ms: 594.129875
  type: 'test'
  ...
# Subtest: AI 教练 single_choice 题卡提交并在刷新后保留作答
ok 7 - AI 教练 single_choice 题卡提交并在刷新后保留作答
  ---
  duration_ms: 776.347125
  type: 'test'
  ...
# Subtest: AI 教练 fill_blank 题卡提交并在刷新后保留作答
ok 8 - AI 教练 fill_blank 题卡提交并在刷新后保留作答
  ---
  duration_ms: 708.10775
  type: 'test'
  ...
# Subtest: 相同题目编号只恢复对应消息的答案，提交与刷新不串题
ok 9 - 相同题目编号只恢复对应消息的答案，提交与刷新不串题
  ---
  duration_ms: 741.16
  type: 'test'
  ...
# Subtest: 聊天完成事件保留回答身份，显示反馈入口且不触发备用请求
ok 10 - 聊天完成事件保留回答身份，显示反馈入口且不触发备用请求
  ---
  duration_ms: 672.239
  type: 'test'
  ...
# Subtest: AI 教练一轮回答只上报耗时与关联编号，上报失败不改变回答
ok 11 - AI 教练一轮回答只上报耗时与关联编号，上报失败不改变回答
  ---
  duration_ms: 625.387167
  type: 'test'
  ...
# Subtest: 首次提问把创建会话计入同一轮等待
ok 12 - 首次提问把创建会话计入同一轮等待
  ---
  duration_ms: 663.058125
  type: 'test'
  ...
# Subtest: 完成回答直接使用消息身份且不再查询历史：901
ok 13 - 完成回答直接使用消息身份且不再查询历史：901
  ---
  duration_ms: 1018.38225
  type: 'test'
  ...
# Subtest: 完成回答直接使用消息身份且不再查询历史：missing
ok 14 - 完成回答直接使用消息身份且不再查询历史：missing
  ---
  duration_ms: 902.738416
  type: 'test'
  ...
# Subtest: 完成回答直接使用消息身份且不再查询历史：-1
ok 15 - 完成回答直接使用消息身份且不再查询历史：-1
  ---
  duration_ms: 938.814667
  type: 'test'
  ...
# Subtest: 完成后的消息身份不会影响下一轮生成状态
ok 16 - 完成后的消息身份不会影响下一轮生成状态
  ---
  duration_ms: 885.38125
  type: 'test'
  ...
# Subtest: 普通聊天断流显示未完成且不自动重发：空流
ok 17 - 普通聊天断流显示未完成且不自动重发：空流
  ---
  duration_ms: 729.161083
  type: 'test'
  ...
# Subtest: 普通聊天断流显示未完成且不自动重发：部分文字
ok 18 - 普通聊天断流显示未完成且不自动重发：部分文字
  ---
  duration_ms: 639.527334
  type: 'test'
  ...
# Subtest: 跨标签切换身份后，旧 AI 教练页会重新校验会话而不拿新身份请求学生资源
ok 19 - 跨标签切换身份后，旧 AI 教练页会重新校验会话而不拿新身份请求学生资源
  ---
  duration_ms: 776.898
  type: 'test'
  ...
# Subtest: 切换历史会话后旧响应不能覆盖消息、模型与教材
ok 20 - 切换历史会话后旧响应不能覆盖消息、模型与教材
  ---
  duration_ms: 802.194958
  type: 'test'
  ...
# Subtest: 项目草稿切换历史后仍可恢复并以原项目创建和刷新会话
ok 21 - 项目草稿切换历史后仍可恢复并以原项目创建和刷新会话
  ---
  duration_ms: 1423.884334
  type: 'test'
  ...
# Subtest: 页面切换老师保留失败前模型并按既有协议重试成功
ok 22 - 页面切换老师保留失败前模型并按既有协议重试成功
  ---
  duration_ms: 680.570167
  type: 'test'
  ...
# Subtest: 对话列表 rename 保持草稿并允许继续发送
ok 23 - 对话列表 rename 保持草稿并允许继续发送
  ---
  duration_ms: 835.758416
  type: 'test'
  ...
# Subtest: 对话列表 delete-other 保持草稿并允许继续发送
ok 24 - 对话列表 delete-other 保持草稿并允许继续发送
  ---
  duration_ms: 725.8025
  type: 'test'
  ...
# Subtest: 对话列表 delete-current 保持草稿并允许继续发送
ok 25 - 对话列表 delete-current 保持草稿并允许继续发送
  ---
  duration_ms: 814.022333
  type: 'test'
  ...
# Subtest: 对话列表 clear 保持草稿并允许继续发送
ok 26 - 对话列表 clear 保持草稿并允许继续发送
  ---
  duration_ms: 738.265958
  type: 'test'
  ...
# Subtest: 历史模块按最近页打开，更早页失败可重试且不重复消息或跳动阅读位置
ok 27 - 历史模块按最近页打开，更早页失败可重试且不重复消息或跳动阅读位置
  ---
  duration_ms: 666.169583
  type: 'test'
  ...
# Subtest: 教材模块在空会话更新教材
ok 28 - 教材模块在空会话更新教材
  ---
  duration_ms: 697.338084
  type: 'test'
  ...
# Subtest: 教材模块在有历史时新建对话
ok 29 - 教材模块在有历史时新建对话
  ---
  duration_ms: 685.548917
  type: 'test'
  ...
# Subtest: 草稿模块将上传附件与文字保留在所属会话
ok 30 - 草稿模块将上传附件与文字保留在所属会话
  ---
  duration_ms: 675.53775
  type: 'test'
  ...
# Subtest: 加载更早消息后，题卡草稿仍属于原题并可提交
ok 31 - 加载更早消息后，题卡草稿仍属于原题并可提交
  ---
  duration_ms: 710.445208
  type: 'test'
  ...
# Subtest: 项目草稿指令在切换与默认更新后保持语义：undefined
ok 32 - 项目草稿指令在切换与默认更新后保持语义：undefined
  ---
  duration_ms: 1097.656417
  type: 'test'
  ...
# Subtest: 项目草稿指令在切换与默认更新后保持语义：null
ok 33 - 项目草稿指令在切换与默认更新后保持语义：null
  ---
  duration_ms: 1438.234667
  type: 'test'
  ...
# Subtest: 项目草稿指令在切换与默认更新后保持语义：只给提示，不直接给答案
ok 34 - 项目草稿指令在切换与默认更新后保持语义：只给提示，不直接给答案
  ---
  duration_ms: 1545.688792
  type: 'test'
  ...
# Subtest: 连接恢复只在页面数据刷新成功后提示，手动重试可恢复
ok 35 - 连接恢复只在页面数据刷新成功后提示，手动重试可恢复
  ---
  duration_ms: 601.125917
  type: 'test'
  ...
# Subtest: 首次健康请求未完成时离开页面，不会在迟到响应后恢复轮询
ok 36 - 首次健康请求未完成时离开页面，不会在迟到响应后恢复轮询
  ---
  duration_ms: 1005.666833
  type: 'test'
  ...
# Subtest: 连接恢复继续失败的会话深链：list ?session=31
ok 37 - 连接恢复继续失败的会话深链：list ?session=31
  ---
  duration_ms: 606.400875
  type: 'test'
  ...
# Subtest: 连接恢复继续失败的会话深链：messages ?session=31
ok 38 - 连接恢复继续失败的会话深链：messages ?session=31
  ---
  duration_ms: 692.022625
  type: 'test'
  ...
# Subtest: 连接恢复继续失败的会话深链：list ?chatSession=31
ok 39 - 连接恢复继续失败的会话深链：list ?chatSession=31
  ---
  duration_ms: 717.228084
  type: 'test'
  ...
# Subtest: 迟到的连接恢复不抢占新建草稿
ok 40 - 迟到的连接恢复不抢占新建草稿
  ---
  duration_ms: 838.1005
  type: 'test'
  ...
# Subtest: 预览关闭后打开历史来源：旧附件不串内容且完整传递文档版本
ok 41 - 预览关闭后打开历史来源：旧附件不串内容且完整传递文档版本
  ---
  duration_ms: 863.528709
  type: 'test'
  ...
# Subtest: AI 教练按住空格录音，松开经真实 multipart 上传回填草稿
ok 42 - AI 教练按住空格录音，松开经真实 multipart 上传回填草稿
  ---
  duration_ms: 3799.650625
  type: 'test'
  ...
# Subtest: 录音光晕 320x844px 保留松手转写与减少动态效果
ok 43 - 录音光晕 320x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 1245.494458
  type: 'test'
  ...
# Subtest: 录音光晕 390x844px 保留松手转写与减少动态效果
ok 44 - 录音光晕 390x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 1321.08175
  type: 'test'
  ...
# Subtest: 录音光晕 767x844px 保留松手转写与减少动态效果
ok 45 - 录音光晕 767x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 1307.512084
  type: 'test'
  ...
# Subtest: 录音光晕 768x844px 保留松手转写与减少动态效果
ok 46 - 录音光晕 768x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 1502.948166
  type: 'test'
  ...
# Subtest: 录音光晕 769x844px 保留松手转写与减少动态效果
ok 47 - 录音光晕 769x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 1329.08125
  type: 'test'
  ...
# Subtest: 录音光晕 1440x844px 保留松手转写与减少动态效果
ok 48 - 录音光晕 1440x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 1226.511334
  type: 'test'
  ...
# Subtest: 录音光晕 768x390px 保留松手转写与减少动态效果
ok 49 - 录音光晕 768x390px 保留松手转写与减少动态效果
  ---
  duration_ms: 1332.757291
  type: 'test'
  ...
# Subtest: AI 教练公式排版 ordinary：独立公式、结论框和窄屏滚动
ok 50 - AI 教练公式排版 ordinary：独立公式、结论框和窄屏滚动
  ---
  duration_ms: 1188.629917
  type: 'test'
  ...
# Subtest: AI 教练公式排版 wrong：独立公式、结论框和窄屏滚动
ok 51 - AI 教练公式排版 wrong：独立公式、结论框和窄屏滚动
  ---
  duration_ms: 909.179708
  type: 'test'
  ...
# Subtest: desktop legacy solve preserves direct answer new old-link upload
ok 52 - desktop legacy solve preserves direct answer new old-link upload
  ---
  duration_ms: 767.311625
  type: 'test'
  ...
# Subtest: desktop legacy solve preserves direct answer restored v1 batch
ok 53 - desktop legacy solve preserves direct answer restored v1 batch
  ---
  duration_ms: 607.732
  type: 'test'
  ...
# Subtest: batch restore transient failure retries original solve
ok 54 - batch restore transient failure retries original solve
  ---
  duration_ms: 797.947333
  type: 'test'
  ...
# Subtest: batch restore transient failure retries original teacher
ok 55 - batch restore transient failure retries original teacher
  ---
  duration_ms: 716.371833
  type: 'test'
  ...
# Subtest: 引导学习在桌面和手机上保留长对话、讲解顺序与输入草稿
ok 56 - 引导学习在桌面和手机上保留长对话、讲解顺序与输入草稿
  ---
  duration_ms: 986.195417
  type: 'test'
  ...
# Subtest: 引导学习请求失败时保留输入草稿
ok 57 - 引导学习请求失败时保留输入草稿
  ---
  duration_ms: 622.665334
  type: 'test'
  ...
# Subtest: 引导学习首题、讲解和提示都作为连续对话消息出现
ok 58 - 引导学习首题、讲解和提示都作为连续对话消息出现
  ---
  duration_ms: 681.2435
  type: 'test'
  ...
# Subtest: 引导学习在加载、空结果、失败重试和全部完成时始终保留课程返回入口
ok 59 - 引导学习在加载、空结果、失败重试和全部完成时始终保留课程返回入口
  ---
  duration_ms: 1894.661542
  type: 'test'
  ...
# Subtest: 没有结构化知识点的课时自动进入带课文上下文的 AI 教练
ok 60 - 没有结构化知识点的课时自动进入带课文上下文的 AI 教练
  ---
  duration_ms: 1189.578166
  type: 'test'
  ...
# Subtest: 课文读取期间改选新草稿，旧课时不得创建、发送或覆盖草稿
ok 61 - 课文读取期间改选新草稿，旧课时不得创建、发送或覆盖草稿
  ---
  duration_ms: 1002.690042
  type: 'test'
  ...
# Subtest: 错题本首屏加载失败可重试，窄屏和桌面各自保留入口
ok 62 - 错题本首屏加载失败可重试，窄屏和桌面各自保留入口
  ---
  duration_ms: 957.431459
  type: 'test'
  ...
# Subtest: 手机错题首屏拍照、状态、学科分本，进入列表后点题学习
ok 63 - 手机错题首屏拍照、状态、学科分本，进入列表后点题学习
  ---
  duration_ms: 1720.584125
  type: 'test'
  ...
# Subtest: 手机默认进入 AI 教练，四栏按教练、错题本、工具、我的排列
ok 64 - 手机默认进入 AI 教练，四栏按教练、错题本、工具、我的排列
  ---
  duration_ms: 595.252834
  type: 'test'
  ...
# Subtest: 手机从官网进入独立四栏首页，游客登录后不返回旧体验布局
ok 65 - 手机从官网进入独立四栏首页，游客登录后不返回旧体验布局
  ---
  duration_ms: 1026.113
  type: 'test'
  ...
# Subtest: 手机四栏与拍题入口复用最新流程，桌面仍为今日学习
ok 66 - 手机四栏与拍题入口复用最新流程，桌面仍为今日学习
  ---
  duration_ms: 1351.018292
  type: 'test'
  ...
# Subtest: 手机多图自动框选、点题核对与明确收录保持原图和刷新恢复可用
ok 67 - 手机多图自动框选、点题核对与明确收录保持原图和刷新恢复可用
  ---
  duration_ms: 2664.988667
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 320 garden
ok 68 - boxed review to original study, draft isolation and scrolling 320 garden
  ---
  duration_ms: 2257.578834
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 390 garden
ok 69 - boxed review to original study, draft isolation and scrolling 390 garden
  ---
  duration_ms: 3661.0655
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 430 garden
ok 70 - boxed review to original study, draft isolation and scrolling 430 garden
  ---
  duration_ms: 2145.515417
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 1024 garden
ok 71 - boxed review to original study, draft isolation and scrolling 1024 garden
  ---
  duration_ms: 1707.413666
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 1440 garden
ok 72 - boxed review to original study, draft isolation and scrolling 1440 garden
  ---
  duration_ms: 1785.22
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 320 smart-blue
ok 73 - boxed review to original study, draft isolation and scrolling 320 smart-blue
  ---
  duration_ms: 2372.397833
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 390 smart-blue
ok 74 - boxed review to original study, draft isolation and scrolling 390 smart-blue
  ---
  duration_ms: 2456.313875
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 430 smart-blue
ok 75 - boxed review to original study, draft isolation and scrolling 430 smart-blue
  ---
  duration_ms: 2103.476791
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 1024 smart-blue
ok 76 - boxed review to original study, draft isolation and scrolling 1024 smart-blue
  ---
  duration_ms: 1594.450834
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 1440 smart-blue
ok 77 - boxed review to original study, draft isolation and scrolling 1440 smart-blue
  ---
  duration_ms: 1596.979375
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and four-step route without repeat recognition 320
ok 78 - single intake card reaches existing review and four-step route without repeat recognition 320
  ---
  duration_ms: 922.665958
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and four-step route without repeat recognition 390
ok 79 - single intake card reaches existing review and four-step route without repeat recognition 390
  ---
  duration_ms: 833.775792
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and four-step route without repeat recognition 430
ok 80 - single intake card reaches existing review and four-step route without repeat recognition 430
  ---
  duration_ms: 900.539292
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and four-step route without repeat recognition 1024
ok 81 - single intake card reaches existing review and four-step route without repeat recognition 1024
  ---
  duration_ms: 734.102917
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and four-step route without repeat recognition 1440
ok 82 - single intake card reaches existing review and four-step route without repeat recognition 1440
  ---
  duration_ms: 788.961667
  type: 'test'
  ...
# Subtest: source page order capture page switching preserves original source order
ok 83 - source page order capture page switching preserves original source order
  ---
  duration_ms: 750.562458
  type: 'test'
  ...
# Subtest: source page order locked after recognition with region reading order retained
ok 84 - source page order locked after recognition with region reading order retained
  ---
  duration_ms: 733.503458
  type: 'test'
  ...
# Subtest: explicit collection followed by protected merge and automatic recognition retains successor review workspace
ok 85 - explicit collection followed by protected merge and automatic recognition retains successor review workspace
  ---
  duration_ms: 3508.264542
  type: 'test'
  ...
# Subtest: consecutive coordinate edits retain region 2 after each saved batch response
ok 86 - consecutive coordinate edits retain region 2 after each saved batch response
  ---
  duration_ms: 907.38025
  type: 'test'
  ...
# Subtest: adding a sorted-first region selects the new candidate and leaves four originals intact
ok 87 - adding a sorted-first region selects the new candidate and leaves four originals intact
  ---
  duration_ms: 664.566625
  type: 'test'
  ...
# Subtest: exclude wrong cropped region editable
ok 88 - exclude wrong cropped region editable
  ---
  duration_ms: 926.111125
  type: 'test'
  ...
# Subtest: exclude wrong cropped region learned
ok 89 - exclude wrong cropped region learned
  ---
  duration_ms: 599.066458
  type: 'test'
  ...
# Subtest: exclude wrong cropped region collected
ok 90 - exclude wrong cropped region collected
  ---
  duration_ms: 697.544833
  type: 'test'
  ...
# Subtest: independent photo session route loads math styles and hides accessible MathML visually
ok 91 - independent photo session route loads math styles and hides accessible MathML visually
  ---
  duration_ms: 652.02975
  type: 'test'
  ...
# Subtest: 拍题会话两端专注学习，返回错题本后恢复主导航
ok 92 - 拍题会话两端专注学习，返回错题本后恢复主导航
  ---
  duration_ms: 2737.562542
  type: 'test'
  ...
# Subtest: 核对后的 guide 自动生成一次学习地图，delta 在地图内展示，恢复缓存不再请求
ok 93 - 核对后的 guide 自动生成一次学习地图，delta 在地图内展示，恢复缓存不再请求
  ---
  duration_ms: 758.409875
  type: 'test'
  ...
# Subtest: 拍题独立学习保存的几何图关系完整，直接恢复 1440
ok 94 - 拍题独立学习保存的几何图关系完整，直接恢复 1440
  ---
  duration_ms: 749.44975
  type: 'test'
  ...
# Subtest: 拍题独立学习保存的几何图关系完整，SSE完成后重载 390
ok 95 - 拍题独立学习保存的几何图关系完整，SSE完成后重载 390
  ---
  duration_ms: 906.216
  type: 'test'
  ...
# Subtest: 已保存地图、本地未确认请求、待处理练习、历史和非 guide 不自动生成
ok 96 - 已保存地图、本地未确认请求、待处理练习、历史和非 guide 不自动生成
  ---
  duration_ms: 1663.129542
  type: 'test'
  ...
# Subtest: 读取失败不发地图请求，首次成功重试读取后才自动生成
ok 97 - 读取失败不发地图请求，首次成功重试读取后才自动生成
  ---
  duration_ms: 640.235334
  type: 'test'
  ...
# Subtest: 地图失败后保留显式重试，同步进度不循环自动发起
ok 98 - 地图失败后保留显式重试，同步进度不循环自动发起
  ---
  duration_ms: 631.283041
  type: 'test'
  ...
# Subtest: 主动停止地图、重试和离开页面均不会接受旧流的迟到结果
ok 99 - 主动停止地图、重试和离开页面均不会接受旧流的迟到结果
  ---
  duration_ms: 755.802459
  type: 'test'
  ...
# Subtest: 只隐藏首条准确默认介绍，真实历史与朗读原消息编号保留
ok 100 - 只隐藏首条准确默认介绍，真实历史与朗读原消息编号保留
  ---
  duration_ms: 1129.291875
  type: 'test'
  ...
# Subtest: 登录失效清除持久化会话并取消地图，不接受旧账号流结果
ok 101 - 登录失效清除持久化会话并取消地图，不接受旧账号流结果
  ---
  duration_ms: 830.192417
  type: 'test'
  ...
# Subtest: pending source can be checked immediately and keeps original loading while teacher waits
ok 102 - pending source can be checked immediately and keeps original loading while teacher waits
  ---
  duration_ms: 2105.702417
  type: 'test'
  ...
# Subtest: same revision reference refresh preserves checks and dirty text, a user save still clears checks
ok 103 - same revision reference refresh preserves checks and dirty text, a user save still clears checks
  ---
  duration_ms: 1652.456
  type: 'test'
  ...
# Subtest: a same revision complete reference can be collected without a source edit
ok 104 - a same revision complete reference can be collected without a source edit
  ---
  duration_ms: 1646.374458
  type: 'test'
  ...
# Subtest: final learning after title edit accepts source-ready recheck and reuses answer-only work
ok 105 - final learning after title edit accepts source-ready recheck and reuses answer-only work
  ---
  duration_ms: 753.748208
  type: 'test'
  ...
# Subtest: final learning after userAnswer edit accepts source-ready recheck and reuses answer-only work
ok 106 - final learning after userAnswer edit accepts source-ready recheck and reuses answer-only work
  ---
  duration_ms: 794.586291
  type: 'test'
  ...
# Subtest: a delayed old batch poll is single-flight and cannot replace the newly selected batch
ok 107 - a delayed old batch poll is single-flight and cannot replace the newly selected batch
  ---
  duration_ms: 2961.975166
  type: 'test'
  ...
# Subtest: a final collection edit rechecks the complete source and lets the same collect action wait for its reference
ok 108 - a final collection edit rechecks the complete source and lets the same collect action wait for its reference
  ---
  duration_ms: 870.460875
  type: 'test'
  ...
# Subtest: a cancelled navigation resumes current reference polling
ok 109 - a cancelled navigation resumes current reference polling
  ---
  duration_ms: 1622.488291
  type: 'test'
  ...
# Subtest: phone camera stays open when a pending reference poll returns and later completes
ok 110 - phone camera stays open when a pending reference poll returns and later completes
  ---
  duration_ms: 2852.369333
  type: 'test'
  ...
# Subtest: failed reference keeps unedited collection disabled but a source edit can use the original final action
ok 111 - failed reference keeps unedited collection disabled but a source edit can use the original final action
  ---
  duration_ms: 1638.466333
  type: 'test'
  ...
# Subtest: pending reference starts collection immediately and keeps original loading until it completes
ok 112 - pending reference starts collection immediately and keeps original loading until it completes
  ---
  duration_ms: 2884.487875
  type: 'test'
  ...
# Subtest: running reference starts collection immediately and keeps original loading until it completes
ok 113 - running reference starts collection immediately and keeps original loading until it completes
  ---
  duration_ms: 2907.746708
  type: 'test'
  ...
# Subtest: pending collection reference failure reports zero saved and keeps the original question available
ok 114 - pending collection reference failure reports zero saved and keeps the original question available
  ---
  duration_ms: 727.636334
  type: 'test'
  ...
# Subtest: cancelled, unsolvable and missing reference tasks keep unedited collection disabled
ok 115 - cancelled, unsolvable and missing reference tasks keep unedited collection disabled
  ---
  duration_ms: 4751.756416
  type: 'test'
  ...
# Subtest: new WrongBook capture defaults to solving before and after choosing a notebook
ok 116 - new WrongBook capture defaults to solving before and after choosing a notebook
  ---
  duration_ms: 898.780667
  type: 'test'
  ...
# Subtest: WrongBook notebook survives teacher upload and collection selected
ok 117 - WrongBook notebook survives teacher upload and collection selected
  ---
  duration_ms: 1157.034166
  type: 'test'
  ...
# Subtest: WrongBook notebook survives teacher upload and collection unselected
ok 118 - WrongBook notebook survives teacher upload and collection unselected
  ---
  duration_ms: 1136.21625
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification desktop
ok 119 - two-entry acquisition and explicit verification desktop
  ---
  duration_ms: 1429.012875
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification mobile
ok 120 - two-entry acquisition and explicit verification mobile
  ---
  duration_ms: 1657.876833
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification teacher-desktop
ok 121 - two-entry acquisition and explicit verification teacher-desktop
  ---
  duration_ms: 1228.538625
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification teacher-mobile
ok 122 - two-entry acquisition and explicit verification teacher-mobile
  ---
  duration_ms: 1386.365959
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification manual-desktop
ok 123 - two-entry acquisition and explicit verification manual-desktop
  ---
  duration_ms: 1026.45475
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification manual-mobile
ok 124 - two-entry acquisition and explicit verification manual-mobile
  ---
  duration_ms: 1147.102875
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification single-desktop
ok 125 - two-entry acquisition and explicit verification single-desktop
  ---
  duration_ms: 1087.428667
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification single-mobile
ok 126 - two-entry acquisition and explicit verification single-mobile
  ---
  duration_ms: 1188.900708
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification incomplete-desktop
ok 127 - two-entry acquisition and explicit verification incomplete-desktop
  ---
  duration_ms: 1124.368333
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification incomplete-mobile
ok 128 - two-entry acquisition and explicit verification incomplete-mobile
  ---
  duration_ms: 1295.079166
  type: 'test'
  ...
# Subtest: single uploaded question recognizes automatically and enters the independent learning route only after review
ok 129 - single uploaded question recognizes automatically and enters the independent learning route only after review
  ---
  duration_ms: 1114.437666
  type: 'test'
  ...
# Subtest: all upload sources restore the same learning session before collection
ok 130 - all upload sources restore the same learning session before collection
  ---
  duration_ms: 6815.962167
  type: 'test'
  ...
# Subtest: all upload sources restore the same learning session after collection
ok 131 - all upload sources restore the same learning session after collection
  ---
  duration_ms: 7163.351834
  type: 'test'
  ...
# Subtest: automatic crop layout desktop 1 images
ok 132 - automatic crop layout desktop 1 images
  ---
  duration_ms: 1382.402833
  type: 'test'
  ...
# Subtest: automatic crop layout desktop 3 images
ok 133 - automatic crop layout desktop 3 images
  ---
  duration_ms: 1559.378667
  type: 'test'
  ...
# Subtest: automatic crop layout mobile 1 images
ok 134 - automatic crop layout mobile 1 images
  ---
  duration_ms: 1413.523916
  type: 'test'
  ...
# Subtest: automatic crop layout mobile 3 images
ok 135 - automatic crop layout mobile 3 images
  ---
  duration_ms: 1781.270167
  type: 'test'
  ...
# Subtest: synthetic geometry source survives recognition, editing and original study 1440
ok 136 - synthetic geometry source survives recognition, editing and original study 1440
  ---
  duration_ms: 869.89825
  type: 'test'
  ...
# Subtest: synthetic geometry source survives recognition, editing and original study 390
ok 137 - synthetic geometry source survives recognition, editing and original study 390
  ---
  duration_ms: 1032.092625
  type: 'test'
  ...
# Subtest: synthetic chart source survives recognition, editing and original study 1440
ok 138 - synthetic chart source survives recognition, editing and original study 1440
  ---
  duration_ms: 825.840292
  type: 'test'
  ...
# Subtest: synthetic chart source survives recognition, editing and original study 390
ok 139 - synthetic chart source survives recognition, editing and original study 390
  ---
  duration_ms: 960.10925
  type: 'test'
  ...
# Subtest: synthetic geometry source survives recognition, editing and original study 390 missing essential diagram
ok 140 - synthetic geometry source survives recognition, editing and original study 390 missing essential diagram
  ---
  duration_ms: 626.146125
  type: 'test'
  ...
# Subtest: simple photo review teacher 320x700
ok 141 - simple photo review teacher 320x700
  ---
  duration_ms: 863.176125
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844
ok 142 - simple photo review teacher 390x844
  ---
  duration_ms: 920.962208
  type: 'test'
  ...
# Subtest: simple photo review teacher 667x375
ok 143 - simple photo review teacher 667x375
  ---
  duration_ms: 820.680959
  type: 'test'
  ...
# Subtest: simple photo review teacher 1440x900
ok 144 - simple photo review teacher 1440x900
  ---
  duration_ms: 870.263708
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 missing material remains blocked
ok 145 - simple photo review teacher 390x844 missing material remains blocked
  ---
  duration_ms: 719.3945
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 missing model evidence remains blocked
ok 146 - simple photo review teacher 390x844 missing model evidence remains blocked
  ---
  duration_ms: 703.563834
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 edited recheck changed cannot infer confirmation
ok 147 - simple photo review teacher 390x844 edited recheck changed cannot infer confirmation
  ---
  duration_ms: 786.707417
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 edited recheck incomplete cannot infer confirmation
ok 148 - simple photo review teacher 390x844 edited recheck incomplete cannot infer confirmation
  ---
  duration_ms: 767.368625
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 edited recheck failed cannot infer confirmation
ok 149 - simple photo review teacher 390x844 edited recheck failed cannot infer confirmation
  ---
  duration_ms: 838.534
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 edited recheck rejected cannot infer confirmation
ok 150 - simple photo review teacher 390x844 edited recheck rejected cannot infer confirmation
  ---
  duration_ms: 808.225375
  type: 'test'
  ...
# Subtest: simple photo review collect 320x700
ok 151 - simple photo review collect 320x700
  ---
  duration_ms: 818.103417
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844
ok 152 - simple photo review collect 390x844
  ---
  duration_ms: 845.690667
  type: 'test'
  ...
# Subtest: simple photo review collect 667x375
ok 153 - simple photo review collect 667x375
  ---
  duration_ms: 849.9155
  type: 'test'
  ...
# Subtest: simple photo review collect 1440x900
ok 154 - simple photo review collect 1440x900
  ---
  duration_ms: 769.008958
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 missing material remains blocked
ok 155 - simple photo review collect 390x844 missing material remains blocked
  ---
  duration_ms: 744.719958
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 missing model evidence remains blocked
ok 156 - simple photo review collect 390x844 missing model evidence remains blocked
  ---
  duration_ms: 800.697709
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 edited recheck changed cannot infer confirmation
ok 157 - simple photo review collect 390x844 edited recheck changed cannot infer confirmation
  ---
  duration_ms: 763.6825
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 edited recheck incomplete cannot infer confirmation
ok 158 - simple photo review collect 390x844 edited recheck incomplete cannot infer confirmation
  ---
  duration_ms: 716.07325
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 edited recheck failed cannot infer confirmation
ok 159 - simple photo review collect 390x844 edited recheck failed cannot infer confirmation
  ---
  duration_ms: 803.840625
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 edited recheck rejected cannot infer confirmation
ok 160 - simple photo review collect 390x844 edited recheck rejected cannot infer confirmation
  ---
  duration_ms: 806.455458
  type: 'test'
  ...
# Subtest: one final collection action saves every dirty text before rechecking selected questions complete
ok 161 - one final collection action saves every dirty text before rechecking selected questions complete
  ---
  duration_ms: 896.013792
  type: 'test'
  ...
# Subtest: one final collection action saves every dirty text before rechecking selected questions second-incomplete
ok 162 - one final collection action saves every dirty text before rechecking selected questions second-incomplete
  ---
  duration_ms: 880.667958
  type: 'test'
  ...
# Subtest: one final collection action saves every dirty text before rechecking selected questions second-unselected
ok 163 - one final collection action saves every dirty text before rechecking selected questions second-unselected
  ---
  duration_ms: 870.183959
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 320 selected
ok 164 - compact collection keeps notebook and durable receipt 320 selected
  ---
  duration_ms: 1123.467916
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 390 selected
ok 165 - compact collection keeps notebook and durable receipt 390 selected
  ---
  duration_ms: 1246.41175
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 430 selected
ok 166 - compact collection keeps notebook and durable receipt 430 selected
  ---
  duration_ms: 1156.216333
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 1024 selected
ok 167 - compact collection keeps notebook and durable receipt 1024 selected
  ---
  duration_ms: 1126.717458
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 1440 selected
ok 168 - compact collection keeps notebook and durable receipt 1440 selected
  ---
  duration_ms: 927.506959
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 390 partial
ok 169 - compact collection keeps notebook and durable receipt 390 partial
  ---
  duration_ms: 872.787458
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 390 all
ok 170 - compact collection keeps notebook and durable receipt 390 all
  ---
  duration_ms: 859.701541
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 390 read-failed
ok 171 - compact collection keeps notebook and durable receipt 390 read-failed
  ---
  duration_ms: 1243.215709
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 1440x600
ok 172 - multi-question review scroll reaches editing and collection 1440x600
  ---
  duration_ms: 2073.358792
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 1024x768
ok 173 - multi-question review scroll reaches editing and collection 1024x768
  ---
  duration_ms: 1782.741667
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 320x700
ok 174 - multi-question review scroll reaches editing and collection 320x700
  ---
  duration_ms: 1544.610458
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 390x844
ok 175 - multi-question review scroll reaches editing and collection 390x844
  ---
  duration_ms: 1799.777667
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 430x844
ok 176 - multi-question review scroll reaches editing and collection 430x844
  ---
  duration_ms: 1313.607875
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 667x375
ok 177 - multi-question review scroll reaches editing and collection 667x375
  ---
  duration_ms: 1649.125666
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 390x844 smart-blue
ok 178 - multi-question review scroll reaches editing and collection 390x844 smart-blue
  ---
  duration_ms: 1745.837541
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 1024x768 smart-blue
ok 179 - multi-question review scroll reaches editing and collection 1024x768 smart-blue
  ---
  duration_ms: 1788.27875
  type: 'test'
  ...
# Subtest: photo wait state: an in-flight upload is not a failure; rejected upload retries the same receipt
ok 180 - photo wait state: an in-flight upload is not a failure; rejected upload retries the same receipt
  ---
  duration_ms: 1133.053458
  type: 'test'
  ...
# Subtest: photo wait state: delayed locating already shows the uploaded original, page count and its own progress
ok 181 - photo wait state: delayed locating already shows the uploaded original, page count and its own progress
  ---
  duration_ms: 896.586292
  type: 'test'
  ...
# Subtest: photo wait state: delayed recognition describes the active question as recognizing
ok 182 - photo wait state: delayed recognition describes the active question as recognizing
  ---
  duration_ms: 767.815375
  type: 'test'
  ...
# Subtest: photo wait state: recognition success followed by batch-read failure retries only the canonical read
ok 183 - photo wait state: recognition success followed by batch-read failure retries only the canonical read
  ---
  duration_ms: 845.929583
  type: 'test'
  ...
# Subtest: photo wait state: an open leave dialog unlocks after recognition succeeds but batch synchronization fails
ok 184 - photo wait state: an open leave dialog unlocks after recognition succeeds but batch synchronization fails
  ---
  duration_ms: 738.991167
  type: 'test'
  ...
# Subtest: pointing at a user-edited question preserves recognition provenance
ok 185 - pointing at a user-edited question preserves recognition provenance
  ---
  duration_ms: 844.355209
  type: 'test'
  ...
# Subtest: final collection verification retries the original unknown receipt
ok 186 - final collection verification retries the original unknown receipt
  ---
  duration_ms: 705.484042
  type: 'test'
  ...
# Subtest: final collection verification reloads a changed version before creating a new receipt
ok 187 - final collection verification reloads a changed version before creating a new receipt
  ---
  duration_ms: 972.24425
  type: 'test'
  ...
# Subtest: 指定教材和单元从原书顺序入口学习，复习独立且首次学习不能跳词
ok 188 - 指定教材和单元从原书顺序入口学习，复习独立且首次学习不能跳词
  ---
  duration_ms: 1123.728959
  type: 'test'
  ...
# Subtest: 失效轮次等待修订后从明确恢复按钮进入后继轮次，暂停刷新仍保留新轮范围 · garden
ok 189 - 失效轮次等待修订后从明确恢复按钮进入后继轮次，暂停刷新仍保留新轮范围 · garden
  ---
  duration_ms: 897.974625
  type: 'test'
  ...
# Subtest: 失效轮次等待修订后从明确恢复按钮进入后继轮次，暂停刷新仍保留新轮范围 · smart-blue
ok 190 - 失效轮次等待修订后从明确恢复按钮进入后继轮次，暂停刷新仍保留新轮范围 · smart-blue
  ---
  duration_ms: 922.176833
  type: 'test'
  ...
# Subtest: 旧混合轮次只能明确继续原轮次，不能因切换到原序另开轮次
ok 191 - 旧混合轮次只能明确继续原轮次，不能因切换到原序另开轮次
  ---
  duration_ms: 604.099333
  type: 'test'
  ...
# Subtest: 正式入口可查看同模式暂停原轮次，显式继续前不恢复或另开轮次
ok 192 - 正式入口可查看同模式暂停原轮次，显式继续前不恢复或另开轮次
  ---
  duration_ms: 771.428709
  type: 'test'
  ...
# Subtest: 刷新保留原序轮次、单元、暂停状态和已保存选择
ok 193 - 刷新保留原序轮次、单元、暂停状态和已保存选择
  ---
  duration_ms: 709.811334
  type: 'test'
  ...
# Subtest: 无效教材单元在重新加载后仍明确报错，不回退到推荐教材或首单元
ok 194 - 无效教材单元在重新加载后仍明确报错，不回退到推荐教材或首单元
  ---
  duration_ms: 658.437417
  type: 'test'
  ...
# Subtest: 待发布教材仍可从独立复习入口学习当前已发布词，针对性请求保留指定单元
ok 195 - 待发布教材仍可从独立复习入口学习当前已发布词，针对性请求保留指定单元
  ---
  duration_ms: 632.609416
  type: 'test'
  ...
# Subtest: 跨单元复习题只改变题面单元，暂停和刷新仍保留轮次范围，恢复冲突不伪写继续
ok 196 - 跨单元复习题只改变题面单元，暂停和刷新仍保留轮次范围，恢复冲突不伪写继续
  ---
  duration_ms: 737.771542
  type: 'test'
  ...
# Subtest: 原序学习完成单元后进入下一待发布单元，不重新打开已完成单元
ok 197 - 原序学习完成单元后进入下一待发布单元，不重新打开已完成单元
  ---
  duration_ms: 795.638083
  type: 'test'
  ...
# Subtest: 教材词条查找控件受控 fixture：teacher 主题双端保留键盘、精确参数、清空和禁用
ok 198 - 教材词条查找控件受控 fixture：teacher 主题双端保留键盘、精确参数、清空和禁用
  ---
  duration_ms: 2314.426792
  type: 'test'
  ...
# Subtest: 教材词条查找控件受控 fixture：admin 主题双端保留键盘、精确参数、清空和禁用
ok 199 - 教材词条查找控件受控 fixture：admin 主题双端保留键盘、精确参数、清空和禁用
  ---
  duration_ms: 2252.568375
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：内容400 · 保存草稿
ok 200 - 整轮内容拒绝衔接受控 fixture：内容400 · 保存草稿
  ---
  duration_ms: 736.154333
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：内容400 · 新词提示
ok 201 - 整轮内容拒绝衔接受控 fixture：内容400 · 新词提示
  ---
  duration_ms: 620.756833
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：内容400 · 语境提示
ok 202 - 整轮内容拒绝衔接受控 fixture：内容400 · 语境提示
  ---
  duration_ms: 684.059625
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：内容400 · 辨义
ok 203 - 整轮内容拒绝衔接受控 fixture：内容400 · 辨义
  ---
  duration_ms: 628.302792
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：内容400 · 暂停
ok 204 - 整轮内容拒绝衔接受控 fixture：内容400 · 暂停
  ---
  duration_ms: 666.470625
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：内容400 · 继续
ok 205 - 整轮内容拒绝衔接受控 fixture：内容400 · 继续
  ---
  duration_ms: 664.520708
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：网络异常 · 保存草稿
ok 206 - 整轮内容拒绝衔接受控 fixture：网络异常 · 保存草稿
  ---
  duration_ms: 621.801042
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：网络异常 · 新词提示
ok 207 - 整轮内容拒绝衔接受控 fixture：网络异常 · 新词提示
  ---
  duration_ms: 664.247708
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：网络异常 · 语境提示
ok 208 - 整轮内容拒绝衔接受控 fixture：网络异常 · 语境提示
  ---
  duration_ms: 686.16625
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：网络异常 · 辨义
ok 209 - 整轮内容拒绝衔接受控 fixture：网络异常 · 辨义
  ---
  duration_ms: 659.584875
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：网络异常 · 暂停
ok 210 - 整轮内容拒绝衔接受控 fixture：网络异常 · 暂停
  ---
  duration_ms: 663.293334
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：网络异常 · 继续
ok 211 - 整轮内容拒绝衔接受控 fixture：网络异常 · 继续
  ---
  duration_ms: 662.06125
  type: 'test'
  ...
# Subtest: 整轮拒绝并发保护 fixture：重读失败关闭旧卡并保留明确重试
ok 212 - 整轮拒绝并发保护 fixture：重读失败关闭旧卡并保留明确重试
  ---
  duration_ms: 1411.575291
  type: 'test'
  ...
# Subtest: 整轮拒绝并发保护 fixture：首个草稿失效后停止旧卡后续排队写入
ok 213 - 整轮拒绝并发保护 fixture：首个草稿失效后停止旧卡后续排队写入
  ---
  duration_ms: 736.820458
  type: 'test'
  ...
# Subtest: 整轮拒绝并发保护 fixture：旧草稿迟到不改显式恢复的新轮次
ok 214 - 整轮拒绝并发保护 fixture：旧草稿迟到不改显式恢复的新轮次
  ---
  duration_ms: 1911.83175
  type: 'test'
  ...
# Subtest: 整轮拒绝并发保护 fixture：订正卡失效后不保留旧输入离开确认
ok 215 - 整轮拒绝并发保护 fixture：订正卡失效后不保留旧输入离开确认
  ---
  duration_ms: 853.756
  type: 'test'
  ...
# Subtest: 整轮拒绝并发保护 fixture：确认离开后的旧草稿不能影响重入新页面
ok 216 - 整轮拒绝并发保护 fixture：确认离开后的旧草稿不能影响重入新页面
  ---
  duration_ms: 1846.080084
  type: 'test'
  ...
# Subtest: 页面读取并发保护 fixture：旧单元选择响应不能改写重入新轮次的 URL
ok 217 - 页面读取并发保护 fixture：旧单元选择响应不能改写重入新轮次的 URL
  ---
  duration_ms: 810.679833
  type: 'test'
  ...
# Subtest: 页面读取并发保护 fixture：完成页的旧开轮响应不能覆盖重入的新页面
ok 218 - 页面读取并发保护 fixture：完成页的旧开轮响应不能覆盖重入的新页面
  ---
  duration_ms: 851
  type: 'test'
  ...
# Subtest: 错题教练去除折行改写的旧题，保留提示且可作答
ok 219 - 错题教练去除折行改写的旧题，保留提示且可作答
  ---
  duration_ms: 905.390209
  type: 'test'
  ...
# Subtest: 错题本 single_choice 题卡可操作，草稿与提交结果刷新不丢失
ok 220 - 错题本 single_choice 题卡可操作，草稿与提交结果刷新不丢失
  ---
  duration_ms: 880.909666
  type: 'test'
  ...
# Subtest: 错题本 fill_blank 题卡可操作，草稿与提交结果刷新不丢失
ok 221 - 错题本 fill_blank 题卡可操作，草稿与提交结果刷新不丢失
  ---
  duration_ms: 901.176792
  type: 'test'
  ...
# Subtest: 错题本的带图变式同时显示平行四边形图示和可作答题卡
ok 222 - 错题本的带图变式同时显示平行四边形图示和可作答题卡
  ---
  duration_ms: 596.950542
  type: 'test'
  ...
# Subtest: 完整解答题按正文展示，可通过对话作答并刷新恢复
ok 223 - 完整解答题按正文展示，可通过对话作答并刷新恢复
  ---
  duration_ms: 866.192166
  type: 'test'
  ...
# Subtest: 证明步骤分段加粗，桌面与手机均自然换行
ok 224 - 证明步骤分段加粗，桌面与手机均自然换行
  ---
  duration_ms: 662.3365
  type: 'test'
  ...
# Subtest: 损坏的题卡不会泄露协议或阻断继续对话
ok 225 - 损坏的题卡不会泄露协议或阻断继续对话
  ---
  duration_ms: 686.438958
  type: 'test'
  ...
# Subtest: 学习输入框自动增高，粘贴和拖图可预览移除，默认流式且不显示开关
ok 226 - 学习输入框自动增高，粘贴和拖图可预览移除，默认流式且不显示开关
  ---
  duration_ms: 799.803792
  type: 'test'
  ...
# Subtest: 错题学习地图显示保存的标准几何示意图
ok 227 - 错题学习地图显示保存的标准几何示意图
  ---
  duration_ms: 760.976708
  type: 'test'
  ...
# Subtest: 历史纯文字学习地图可补绘标准几何示意图
ok 228 - 历史纯文字学习地图可补绘标准几何示意图
  ---
  duration_ms: 693.649
  type: 'test'
  ...
# Subtest: 代数题不显示不可用的补绘入口
ok 229 - 代数题不显示不可用的补绘入口
  ---
  duration_ms: 556.201834
  type: 'test'
  ...
# Subtest: 只有对话讲解的几何题不显示不可用的补绘入口
ok 230 - 只有对话讲解的几何题不显示不可用的补绘入口
  ---
  duration_ms: 656.966333
  type: 'test'
  ...
# Subtest: 空白地图的几何题不显示不可用的补绘入口
ok 231 - 空白地图的几何题不显示不可用的补绘入口
  ---
  duration_ms: 548.718708
  type: 'test'
  ...
# Subtest: 四步保留右侧下一步，操作区紧凑且桌面手机不溢出
ok 232 - 四步保留右侧下一步，操作区紧凑且桌面手机不溢出
  ---
  duration_ms: 755.062208
  type: 'test'
  ...
# Subtest: 进入费曼主动开场，原讲解与未发送草稿仍可恢复
ok 233 - 进入费曼主动开场，原讲解与未发送草稿仍可恢复
  ---
  duration_ms: 934.709042
  type: 'test'
  ...
# Subtest: 首次进入变式直接出题
ok 234 - 首次进入变式直接出题
  ---
  duration_ms: 818.041917
  type: 'test'
  ...
# Subtest: 首次进入变式直接出题，失败请求历史不能阻断
ok 235 - 首次进入变式直接出题，失败请求历史不能阻断
  ---
  duration_ms: 787.605333
  type: 'test'
  ...
# Subtest: 返回已有变式不重复出题，再练一道沿用换题且保留旧题
ok 236 - 返回已有变式不重复出题，再练一道沿用换题且保留旧题
  ---
  duration_ms: 857.479916
  type: 'test'
  ...
# Subtest: 错题语音超限保留全文并禁止按钮和回车发送，缩短后恢复
ok 237 - 错题语音超限保留全文并禁止按钮和回车发送，缩短后恢复
  ---
  duration_ms: 1294.477959
  type: 'test'
  ...
# Subtest: 错题教练按住空格录音，松开经真实 multipart 上传回填草稿
ok 238 - 错题教练按住空格录音，松开经真实 multipart 上传回填草稿
  ---
  duration_ms: 3750.721458
  type: 'test'
  ...
# Subtest: 错题教练横屏手机触摸录音贴合输入区并回填草稿
ok 239 - 错题教练横屏手机触摸录音贴合输入区并回填草稿
  ---
  duration_ms: 1505.637625
  type: 'test'
  ...
# Subtest: 题卡提交接收前断网保留答案与空输入框，刷新可重试
ok 240 - 题卡提交接收前断网保留答案与空输入框，刷新可重试
  ---
  duration_ms: 969.587292
  type: 'test'
  ...
# Subtest: 题卡提交接收前断网保留答案与原文字草稿，刷新可重试
ok 241 - 题卡提交接收前断网保留答案与原文字草稿，刷新可重试
  ---
  duration_ms: 912.549125
  type: 'test'
  ...
# Subtest: 题卡提交接收后中断保留答案与空输入框，刷新可重试
ok 242 - 题卡提交接收后中断保留答案与空输入框，刷新可重试
  ---
  duration_ms: 854.469792
  type: 'test'
  ...
# Subtest: 题卡提交接收后中断保留答案与原文字草稿，刷新可重试
ok 243 - 题卡提交接收后中断保留答案与原文字草稿，刷新可重试
  ---
  duration_ms: 816.873833
  type: 'test'
  ...
# Subtest: 旧版本遗留的内部题卡草稿不会在刷新或切换步骤时泄露
ok 244 - 旧版本遗留的内部题卡草稿不会在刷新或切换步骤时泄露
  ---
  duration_ms: 862.493167
  type: 'test'
  ...
# Subtest: 快捷提示断网时保留原有文字重试方式
ok 245 - 快捷提示断网时保留原有文字重试方式
  ---
  duration_ms: 662.561584
  type: 'test'
  ...
# Subtest: 拍题四步复用语音模块，连续空格录音回填草稿并仅手动发送
ok 246 - 拍题四步复用语音模块，连续空格录音回填草稿并仅手动发送
  ---
  duration_ms: 3896.561125
  type: 'test'
  ...
# Subtest: 拍题显式语音入口从按钮录音追加草稿，短按不录音且仅手动发送
ok 247 - 拍题显式语音入口从按钮录音追加草稿，短按不录音且仅手动发送
  ---
  duration_ms: 1852.6485
  type: 'test'
  ...
# Subtest: 拍题显式语音按钮在双主题手机、电脑和横屏常驻，按住后回填
ok 248 - 拍题显式语音按钮在双主题手机、电脑和横屏常驻，按住后回填
  ---
  duration_ms: 7018.644459
  type: 'test'
  ...
# Subtest: 拍题语音按钮转写禁用失焦不会取消已完成录音
ok 249 - 拍题语音按钮转写禁用失焦不会取消已完成录音
  ---
  duration_ms: 1415.76975
  type: 'test'
  ...
# Subtest: 拍题显式语音按钮取消、切阶段和离页均不上传旧录音
ok 250 - 拍题显式语音按钮取消、切阶段和离页均不上传旧录音
  ---
  duration_ms: 2266.021667
  type: 'test'
  ...
# Subtest: 拍题显式语音入口在加载、不可用、忙和历史状态仍可见且禁用
ok 251 - 拍题显式语音入口在加载、不可用、忙和历史状态仍可见且禁用
  ---
  duration_ms: 3611.591709
  type: 'test'
  ...
# Subtest: 拍题四步长按回填，录音中切换阶段取消并保留原阶段草稿
ok 252 - 拍题四步长按回填，录音中切换阶段取消并保留原阶段草稿
  ---
  duration_ms: 1669.932917
  type: 'test'
  ...
# Subtest: 拍题语音超过4000字保留全文、阻止发送，缩短后恢复
ok 253 - 拍题语音超过4000字保留全文、阻止发送，缩短后恢复
  ---
  duration_ms: 1230.684667
  type: 'test'
  ...
# Subtest: 拍题学习补齐原记录英文朗读与粘贴拖入图片，双端保持主操作可见
ok 254 - 拍题学习补齐原记录英文朗读与粘贴拖入图片，双端保持主操作可见
  ---
  duration_ms: 840.479875
  type: 'test'
  ...
# Subtest: 拍题语音连接失败可直接重试恢复，原文字草稿不丢失
ok 255 - 拍题语音连接失败可直接重试恢复，原文字草稿不丢失
  ---
  duration_ms: 721.899583
  type: 'test'
  ...
# Subtest: 学习地图 done 无需 EOF 即结束等待，刷新只读已保存结果
ok 256 - 学习地图 done 无需 EOF 即结束等待，刷新只读已保存结果
  ---
  duration_ms: 1544.883542
  type: 'test'
  ...
# Subtest: 版本冲突保留草稿，手动重试复用命令身份且不重复写入
ok 257 - 版本冲突保留草稿，手动重试复用命令身份且不重复写入
  ---
  duration_ms: 764.157
  type: 'test'
  ...
# Subtest: 错题聊天将受控 geometry 回复渲染为图示
ok 258 - 错题聊天将受控 geometry 回复渲染为图示
  ---
  duration_ms: 691.751375
  type: 'test'
  ...
# Subtest: 聊天停止释放连接，重试复用身份，切换步骤保留服务端记录
ok 259 - 聊天停止释放连接，重试复用身份，切换步骤保留服务端记录
  ---
  duration_ms: 1529.708833
  type: 'test'
  ...
# Subtest: 超时中止连接并保留 pending，退出页面同样释放流
ok 260 - 超时中止连接并保留 pending，退出页面同样释放流
  ---
  duration_ms: 1830.668833
  type: 'test'
  ...
# Subtest: 题卡两端显示真实知识点，手机两列桌面自适应，点题仍看原详情
ok 261 - 题卡两端显示真实知识点，手机两列桌面自适应，点题仍看原详情
  ---
  duration_ms: 1708.094208
  type: 'test'
  ...
# Subtest: 一个下拉框选择与搜索错题本，搜索不改变题目范围，底部新建，两端无溢出
ok 262 - 一个下拉框选择与搜索错题本，搜索不改变题目范围，底部新建，两端无溢出
  ---
  duration_ms: 3355.924834
  type: 'test'
  ...
# Subtest: 手机新建本保留失败输入，刷新后按本查看，点题先详情再学习
ok 263 - 手机新建本保留失败输入，刷新后按本查看，点题先详情再学习
  ---
  duration_ms: 2953.200875
  type: 'test'
  ...
# Subtest: 错题本学习地图和教练英文一键朗读，中文/未完成回复无按钮，切阶段停止
ok 264 - 错题本学习地图和教练英文一键朗读，中文/未完成回复无按钮，切阶段停止
  ---
  duration_ms: 1306.368167
  type: 'test'
  ...
1..264
# tests 264
# suites 0
# pass 264
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 325779.905875
````
<!-- END RAW artifacts/core-learning/browser.log -->

</details>

<details>
<summary>.runtime/frontend-source-first-collect-review/red-ca618f56.log（4772 bytes；RAW）</summary>

<!-- BEGIN RAW .runtime/frontend-source-first-collect-review/red-ca618f56.log -->
````text
TAP version 13
# Subtest: pending reference starts collection immediately and keeps original loading until it completes
not ok 1 - pending reference starts collection immediately and keeps original loading until it completes
  ---
  duration_ms: 9178.807375
  type: 'test'
  location: '/private/tmp/xiangyang-source-first-pr/frontend/test/photo-source-first.browser.integration.spec.mjs:257:46'
  failureType: 'testCodeFailure'
  error: 'Waiting for selector `.collection-primary:not(:disabled)` failed'
  code: 'ERR_TEST_FAILURE'
  stack: |-
    CSSQueryHandler.waitFor (file:///private/tmp/xiangyang-source-first-pr/frontend/node_modules/puppeteer-core/lib/puppeteer/common/QueryHandler.js:211:46)
    async CdpFrame.waitForSelector (file:///private/tmp/xiangyang-source-first-pr/frontend/node_modules/puppeteer-core/lib/puppeteer/api/Frame.js:541:21)
    async CdpPage.waitForSelector (file:///private/tmp/xiangyang-source-first-pr/frontend/node_modules/puppeteer-core/lib/puppeteer/api/Page.js:1387:20)
    async file:///private/tmp/xiangyang-source-first-pr/frontend/test/photo-source-first.browser.integration.spec.mjs:262:5
    async withSourcePage (file:///private/tmp/xiangyang-source-first-pr/frontend/test/photo-source-first.browser.integration.spec.mjs:87:5)
    async TestContext.<anonymous> (file:///private/tmp/xiangyang-source-first-pr/frontend/test/photo-source-first.browser.integration.spec.mjs:258:3)
    async Test.run (node:internal/test_runner/test:1054:7)
    async startSubtestAfterBootstrap (node:internal/test_runner/harness:296:3)
  ...
# Subtest: running reference starts collection immediately and keeps original loading until it completes
not ok 2 - running reference starts collection immediately and keeps original loading until it completes
  ---
  duration_ms: 8981.474542
  type: 'test'
  location: '/private/tmp/xiangyang-source-first-pr/frontend/test/photo-source-first.browser.integration.spec.mjs:257:46'
  failureType: 'testCodeFailure'
  error: 'Waiting for selector `.collection-primary:not(:disabled)` failed'
  code: 'ERR_TEST_FAILURE'
  stack: |-
    CSSQueryHandler.waitFor (file:///private/tmp/xiangyang-source-first-pr/frontend/node_modules/puppeteer-core/lib/puppeteer/common/QueryHandler.js:211:46)
    async CdpFrame.waitForSelector (file:///private/tmp/xiangyang-source-first-pr/frontend/node_modules/puppeteer-core/lib/puppeteer/api/Frame.js:541:21)
    async CdpPage.waitForSelector (file:///private/tmp/xiangyang-source-first-pr/frontend/node_modules/puppeteer-core/lib/puppeteer/api/Page.js:1387:20)
    async file:///private/tmp/xiangyang-source-first-pr/frontend/test/photo-source-first.browser.integration.spec.mjs:262:5
    async withSourcePage (file:///private/tmp/xiangyang-source-first-pr/frontend/test/photo-source-first.browser.integration.spec.mjs:87:5)
    async TestContext.<anonymous> (file:///private/tmp/xiangyang-source-first-pr/frontend/test/photo-source-first.browser.integration.spec.mjs:258:3)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
# Subtest: pending collection reference failure reports zero saved and keeps the original question available
not ok 3 - pending collection reference failure reports zero saved and keeps the original question available
  ---
  duration_ms: 8765.844917
  type: 'test'
  location: '/private/tmp/xiangyang-source-first-pr/frontend/test/photo-source-first.browser.integration.spec.mjs:283:1'
  failureType: 'testCodeFailure'
  error: 'Waiting for selector `.collection-primary:not(:disabled)` failed'
  code: 'ERR_TEST_FAILURE'
  stack: |-
    CSSQueryHandler.waitFor (file:///private/tmp/xiangyang-source-first-pr/frontend/node_modules/puppeteer-core/lib/puppeteer/common/QueryHandler.js:211:46)
    async CdpFrame.waitForSelector (file:///private/tmp/xiangyang-source-first-pr/frontend/node_modules/puppeteer-core/lib/puppeteer/api/Frame.js:541:21)
    async CdpPage.waitForSelector (file:///private/tmp/xiangyang-source-first-pr/frontend/node_modules/puppeteer-core/lib/puppeteer/api/Page.js:1387:20)
    async file:///private/tmp/xiangyang-source-first-pr/frontend/test/photo-source-first.browser.integration.spec.mjs:286:5
    async withSourcePage (file:///private/tmp/xiangyang-source-first-pr/frontend/test/photo-source-first.browser.integration.spec.mjs:87:5)
    async TestContext.<anonymous> (file:///private/tmp/xiangyang-source-first-pr/frontend/test/photo-source-first.browser.integration.spec.mjs:284:3)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
1..3
# tests 3
# suites 0
# pass 0
# fail 3
# cancelled 0
# skipped 0
# todo 0
# duration_ms 27034.2585
````
<!-- END RAW .runtime/frontend-source-first-collect-review/red-ca618f56.log -->

</details>

<details>
<summary>.runtime/frontend-source-first-collect-review/green-14-cases.log（3635 bytes；RAW）</summary>

<!-- BEGIN RAW .runtime/frontend-source-first-collect-review/green-14-cases.log -->
````text
TAP version 13
# Subtest: pending source can be checked immediately and keeps original loading while teacher waits
ok 1 - pending source can be checked immediately and keeps original loading while teacher waits
  ---
  duration_ms: 2417.217417
  type: 'test'
  ...
# Subtest: same revision reference refresh preserves checks and dirty text, a user save still clears checks
ok 2 - same revision reference refresh preserves checks and dirty text, a user save still clears checks
  ---
  duration_ms: 1631.246333
  type: 'test'
  ...
# Subtest: a same revision complete reference can be collected without a source edit
ok 3 - a same revision complete reference can be collected without a source edit
  ---
  duration_ms: 1616.815375
  type: 'test'
  ...
# Subtest: final learning after title edit accepts source-ready recheck and reuses answer-only work
ok 4 - final learning after title edit accepts source-ready recheck and reuses answer-only work
  ---
  duration_ms: 841.793667
  type: 'test'
  ...
# Subtest: final learning after userAnswer edit accepts source-ready recheck and reuses answer-only work
ok 5 - final learning after userAnswer edit accepts source-ready recheck and reuses answer-only work
  ---
  duration_ms: 737.617167
  type: 'test'
  ...
# Subtest: a delayed old batch poll is single-flight and cannot replace the newly selected batch
ok 6 - a delayed old batch poll is single-flight and cannot replace the newly selected batch
  ---
  duration_ms: 2995.582625
  type: 'test'
  ...
# Subtest: a final collection edit rechecks the complete source and lets the same collect action wait for its reference
ok 7 - a final collection edit rechecks the complete source and lets the same collect action wait for its reference
  ---
  duration_ms: 830.187625
  type: 'test'
  ...
# Subtest: a cancelled navigation resumes current reference polling
ok 8 - a cancelled navigation resumes current reference polling
  ---
  duration_ms: 1724.045125
  type: 'test'
  ...
# Subtest: phone camera stays open when a pending reference poll returns and later completes
ok 9 - phone camera stays open when a pending reference poll returns and later completes
  ---
  duration_ms: 2868.271833
  type: 'test'
  ...
# Subtest: failed reference keeps unedited collection disabled but a source edit can use the original final action
ok 10 - failed reference keeps unedited collection disabled but a source edit can use the original final action
  ---
  duration_ms: 1695.829583
  type: 'test'
  ...
# Subtest: pending reference starts collection immediately and keeps original loading until it completes
ok 11 - pending reference starts collection immediately and keeps original loading until it completes
  ---
  duration_ms: 3023.661042
  type: 'test'
  ...
# Subtest: running reference starts collection immediately and keeps original loading until it completes
ok 12 - running reference starts collection immediately and keeps original loading until it completes
  ---
  duration_ms: 2862.082459
  type: 'test'
  ...
# Subtest: pending collection reference failure reports zero saved and keeps the original question available
ok 13 - pending collection reference failure reports zero saved and keeps the original question available
  ---
  duration_ms: 797.346084
  type: 'test'
  ...
# Subtest: cancelled, unsolvable and missing reference tasks keep unedited collection disabled
ok 14 - cancelled, unsolvable and missing reference tasks keep unedited collection disabled
  ---
  duration_ms: 4843.130167
  type: 'test'
  ...
1..14
# tests 14
# suites 0
# pass 14
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 28992.458083
````
<!-- END RAW .runtime/frontend-source-first-collect-review/green-14-cases.log -->

</details>

<details>
<summary>.runtime/frontend-source-first-collect-review/build-after-fix.log（24759 bytes；RAW）</summary>

<!-- BEGIN RAW .runtime/frontend-source-first-collect-review/build-after-fix.log -->
````text
npm notice run xiangyang-frontend@1.0.0 build
npm notice run vue-tsc -b && vite build
vite v5.4.21 building for production...
transforming...
DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.

More info: https://sass-lang.com/d/legacy-js-api

node_modules/@vueuse/core/dist/index.js (3362:0): A comment

"/* #__PURE__ */"

in "node_modules/@vueuse/core/dist/index.js" contains an annotation that Rollup cannot interpret due to the position of the comment. The comment will be removed to avoid issues.
node_modules/@vueuse/core/dist/index.js (5780:22): A comment

"/* #__PURE__ */"

in "node_modules/@vueuse/core/dist/index.js" contains an annotation that Rollup cannot interpret due to the position of the comment. The comment will be removed to avoid issues.
DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.

More info: https://sass-lang.com/d/legacy-js-api

✓ 2278 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                                           0.71 kB │ gzip:   0.47 kB
dist/assets/KaTeX_Size3-Regular-CTq5MqoE.woff             4.42 kB
dist/assets/KaTeX_Size4-Regular-Dl5lxZxV.woff2            4.93 kB
dist/assets/KaTeX_Size2-Regular-Dy4dx90m.woff2            5.21 kB
dist/assets/KaTeX_Size1-Regular-mCD8mA8B.woff2            5.47 kB
dist/assets/KaTeX_Size4-Regular-BF-4gkZK.woff             5.98 kB
dist/assets/KaTeX_Size2-Regular-oD1tc_U0.woff             6.19 kB
dist/assets/KaTeX_Size1-Regular-C195tn64.woff             6.50 kB
dist/assets/KaTeX_Caligraphic-Regular-Di6jR-x-.woff2      6.91 kB
dist/assets/KaTeX_Caligraphic-Bold-Dq_IR9rO.woff2         6.91 kB
dist/assets/KaTeX_Size3-Regular-DgpXs0kz.ttf              7.59 kB
dist/assets/KaTeX_Caligraphic-Regular-CTRA-rTL.woff       7.66 kB
dist/assets/KaTeX_Caligraphic-Bold-BEiXGLvX.woff          7.72 kB
dist/assets/KaTeX_Script-Regular-D3wIWfF6.woff2           9.64 kB
dist/assets/KaTeX_SansSerif-Regular-DDBCnlJ7.woff2       10.34 kB
dist/assets/KaTeX_Size4-Regular-DWFBv043.ttf             10.36 kB
dist/assets/KaTeX_Script-Regular-D5yQViql.woff           10.59 kB
dist/assets/KaTeX_Fraktur-Regular-CTYiF6lA.woff2         11.32 kB
dist/assets/KaTeX_Fraktur-Bold-CL6g_b3V.woff2            11.35 kB
dist/assets/KaTeX_Size2-Regular-B7gKUWhC.ttf             11.51 kB
dist/assets/KaTeX_SansSerif-Italic-C3H0VqGB.woff2        12.03 kB
dist/assets/KaTeX_SansSerif-Bold-D1sUS0GD.woff2          12.22 kB
dist/assets/KaTeX_Size1-Regular-Dbsnue_I.ttf             12.23 kB
dist/assets/KaTeX_SansSerif-Regular-CS6fqUqJ.woff        12.32 kB
dist/assets/KaTeX_Caligraphic-Regular-wX97UBjC.ttf       12.34 kB
dist/assets/KaTeX_Caligraphic-Bold-ATXxdsX0.ttf          12.37 kB
dist/assets/KaTeX_Fraktur-Regular-Dxdc4cR9.woff          13.21 kB
dist/assets/KaTeX_Fraktur-Bold-BsDP51OF.woff             13.30 kB
dist/assets/KaTeX_Typewriter-Regular-CO6r4hn1.woff2      13.57 kB
dist/assets/KaTeX_SansSerif-Italic-DN2j7dab.woff         14.11 kB
dist/assets/KaTeX_SansSerif-Bold-DbIhKOiC.woff           14.41 kB
dist/assets/KaTeX_Typewriter-Regular-C0xS9mPB.woff       16.03 kB
dist/assets/KaTeX_Math-BoldItalic-CZnvNsCZ.woff2         16.40 kB
dist/assets/KaTeX_Math-Italic-t53AETM-.woff2             16.44 kB
dist/assets/KaTeX_Script-Regular-C5JkGWo-.ttf            16.65 kB
dist/assets/KaTeX_Main-BoldItalic-DxDJ3AOS.woff2         16.78 kB
dist/assets/KaTeX_Main-Italic-NWA7e6Wa.woff2             16.99 kB
dist/assets/KaTeX_Math-BoldItalic-iY-2wyZ7.woff          18.67 kB
dist/assets/KaTeX_Math-Italic-DA0__PXp.woff              18.75 kB
dist/assets/KaTeX_Main-BoldItalic-SpSLRI95.woff          19.41 kB
dist/assets/KaTeX_SansSerif-Regular-BNo7hRIc.ttf         19.44 kB
dist/assets/KaTeX_Fraktur-Regular-CB_wures.ttf           19.57 kB
dist/assets/KaTeX_Fraktur-Bold-BdnERNNW.ttf              19.58 kB
dist/assets/KaTeX_Main-Italic-BMLOBm91.woff              19.68 kB
dist/assets/KaTeX_SansSerif-Italic-YYjJ1zSn.ttf          22.36 kB
dist/assets/KaTeX_SansSerif-Bold-CFMepnvq.ttf            24.50 kB
dist/assets/KaTeX_Main-Bold-Cx986IdX.woff2               25.32 kB
dist/assets/KaTeX_Main-Regular-B22Nviop.woff2            26.27 kB
dist/assets/KaTeX_Typewriter-Regular-D3Ib7_Hf.ttf        27.56 kB
dist/assets/KaTeX_AMS-Regular-BQhdFMY1.woff2             28.08 kB
dist/assets/KaTeX_Main-Bold-Jm3AIy58.woff                29.91 kB
dist/assets/KaTeX_Main-Regular-Dr94JaBh.woff             30.77 kB
dist/assets/KaTeX_Math-BoldItalic-B3XSjfu4.ttf           31.20 kB
dist/assets/KaTeX_Math-Italic-flOr_0UB.ttf               31.31 kB
dist/assets/KaTeX_Main-BoldItalic-DzxPMmG6.ttf           32.97 kB
dist/assets/KaTeX_AMS-Regular-DMm9YOAa.woff              33.52 kB
dist/assets/KaTeX_Main-Italic-3WenGoN9.ttf               33.58 kB
dist/assets/KaTeX_Main-Bold-waoOVXN0.ttf                 51.34 kB
dist/assets/KaTeX_Main-Regular-ypZvNtVU.ttf              53.58 kB
dist/assets/KaTeX_AMS-Regular-DRggAlZN.ttf               63.63 kB
dist/assets/logo-mark-UrT8RWMB.png                       71.28 kB
dist/assets/hero-meadow-CgQ25gfj.png                    599.76 kB
dist/assets/auth-roles-v2-BKtLvCiQ.png                  980.81 kB
dist/assets/TestCenterPreview-Dd8M5Fhk.css                0.08 kB │ gzip:   0.10 kB
dist/assets/StudentPageHeader-5tNWFcmx.css                0.10 kB │ gzip:   0.11 kB
dist/assets/SubjectManage-mXdXB7JT.css                    0.13 kB │ gzip:   0.11 kB
dist/assets/TextbookManage-fbcSNAxk.css                   0.13 kB │ gzip:   0.11 kB
dist/assets/LessonQuestionBank-CAvKIM-E.css               0.18 kB │ gzip:   0.16 kB
dist/assets/TutorFeedbackReview-16iJI7g1.css              0.25 kB │ gzip:   0.17 kB
dist/assets/LoginLogs-BdaGWMc4.css                        0.33 kB │ gzip:   0.19 kB
dist/assets/AuditLogs-D8EV-xVd.css                        0.33 kB │ gzip:   0.19 kB
dist/assets/AuthRoleArt-B7igXkwP.css                      0.39 kB │ gzip:   0.21 kB
dist/assets/CollaborationReminders-DbF6YiuW.css           0.40 kB │ gzip:   0.23 kB
dist/assets/PageHeader-Www0FNAd.css                       0.42 kB │ gzip:   0.23 kB
dist/assets/VoiceInputAvailability-MIibkCmg.css           0.50 kB │ gzip:   0.32 kB
dist/assets/PrivateAsset-D9UM_RQi.css                     0.58 kB │ gzip:   0.33 kB
dist/assets/BrandLogo-CyntH7nC.css                        0.60 kB │ gzip:   0.30 kB
dist/assets/Prompts-DHosAVJP.css                          0.67 kB │ gzip:   0.34 kB
dist/assets/Questions-D-ZyTrq9.css                        0.71 kB │ gzip:   0.34 kB
dist/assets/LearningCourseDetail-BdjZoRbY.css             0.95 kB │ gzip:   0.37 kB
dist/assets/MobileBottomNavigation-A4aO5gjH.css           0.95 kB │ gzip:   0.42 kB
dist/assets/NotFound-DDrN8Vaw.css                         1.03 kB │ gzip:   0.43 kB
dist/assets/login-DSqE-jvZ.css                            1.06 kB │ gzip:   0.40 kB
dist/assets/ManagementDashboard-BYCIBolj.css              1.10 kB │ gzip:   0.42 kB
dist/assets/LearningCourses-BpfNGni0.css                  1.11 kB │ gzip:   0.40 kB
dist/assets/PaperAssessmentUpload-BSVZtKBL.css            1.35 kB │ gzip:   0.48 kB
dist/assets/TaskRecovery-CEldO5hL.css                     1.37 kB │ gzip:   0.50 kB
dist/assets/WrongBook-B3X8b57i.css                        1.39 kB │ gzip:   0.51 kB
dist/assets/Tokens-CvNJRrXl.css                           1.40 kB │ gzip:   0.53 kB
dist/assets/VocabularyDemo-Cx9ZPh_u.css                   1.43 kB │ gzip:   0.52 kB
dist/assets/Notifications-C1ygeYhZ.css                    1.54 kB │ gzip:   0.45 kB
dist/assets/ReviewDetail-DSLlqKb2.css                     1.55 kB │ gzip:   0.56 kB
dist/assets/PaperAssessments-BJf2nwNj.css                 1.59 kB │ gzip:   0.53 kB
dist/assets/MyClasses-D722qMhc.css                        1.75 kB │ gzip:   0.60 kB
dist/assets/InstallShortcutPrompt-DogVC7Wk.css            1.79 kB │ gzip:   0.63 kB
dist/assets/SpecialPractice-BTCKn3Rb.css                  1.81 kB │ gzip:   0.61 kB
dist/assets/Reviews-238PwJql.css                          1.84 kB │ gzip:   0.62 kB
dist/assets/MobileTools-DYfK2t5c.css                      1.85 kB │ gzip:   0.69 kB
dist/assets/AdminLogin-IMzXjdpX.css                       1.94 kB │ gzip:   0.60 kB
dist/assets/Dashboard-BpJiQ0vD.css                        2.03 kB │ gzip:   0.66 kB
dist/assets/Classes-CLtK6lcv.css                          2.07 kB │ gzip:   0.61 kB
dist/assets/LearningInsightCard-DeHmQfxf.css              2.08 kB │ gzip:   0.61 kB
dist/assets/SmartPractice-hbgCiu0-.css                    2.10 kB │ gzip:   0.69 kB
dist/assets/VocabularyManage-BL30TMBe.css                 2.15 kB │ gzip:   0.74 kB
dist/assets/Students-DvhgnRO3.css                         2.25 kB │ gzip:   0.65 kB
dist/assets/ParentLayout-DCG08ok2.css                     2.34 kB │ gzip:   0.81 kB
dist/assets/LearningLesson-D4gPr84D.css                   2.40 kB │ gzip:   0.71 kB
dist/assets/GradeManage-vs9fpUit.css                      2.52 kB │ gzip:   0.65 kB
dist/assets/Profile-WWdyIE3e.css                          2.52 kB │ gzip:   0.70 kB
dist/assets/WrongQuestionSourceImage-tEThV7K1.css         2.69 kB │ gzip:   0.92 kB
dist/assets/CollaborationReminders-M-EMV-8m.css           2.75 kB │ gzip:   0.89 kB
dist/assets/CollaborationReminders-CkNfE1DK.css           2.81 kB │ gzip:   0.88 kB
dist/assets/StudentProfileDrawer-BzWKvVBy.css             2.81 kB │ gzip:   0.84 kB
dist/assets/Users-kipDw74S.css                            2.86 kB │ gzip:   0.83 kB
dist/assets/LearningReportDetail-DR8iASdz.css             2.88 kB │ gzip:   0.88 kB
dist/assets/StudyRecords-xqh0Z3Xv.css                     2.96 kB │ gzip:   0.80 kB
dist/assets/CourseDetail-CsgUflqW.css                     3.22 kB │ gzip:   0.81 kB
dist/assets/Notifications-DqR0Ur4d.css                    3.25 kB │ gzip:   0.95 kB
dist/assets/StudyAnalysis-Clw0rk24.css                    3.75 kB │ gzip:   0.91 kB
dist/assets/AuthLayout-CMYV9jlu.css                       3.93 kB │ gzip:   1.28 kB
dist/assets/SyncPractice-CGqQ6RWK.css                     4.35 kB │ gzip:   1.13 kB
dist/assets/PasswordLoginForm-BldleBik.css                4.35 kB │ gzip:   1.39 kB
dist/assets/StudentLayout-Iqcqh5xF.css                    4.43 kB │ gzip:   1.28 kB
dist/assets/PaperAssessmentReview--YyeXP4-.css            4.50 kB │ gzip:   0.98 kB
dist/assets/Analytics-DK2mKRur.css                        4.77 kB │ gzip:   0.81 kB
dist/assets/Courses-6YAt0_7L.css                          5.37 kB │ gzip:   1.30 kB
dist/assets/aiCoachQuestion-Ckpkt-eg.css                  5.81 kB │ gzip:   1.68 kB
dist/assets/AiModelManage-WJKHxZik.css                    5.84 kB │ gzip:   1.45 kB
dist/assets/Tasks-BAf8KljY.css                            6.18 kB │ gzip:   1.36 kB
dist/assets/LessonPractice-CUl3KkvZ.css                   6.91 kB │ gzip:   1.64 kB
dist/assets/Projects-B_wKoppP.css                         7.32 kB │ gzip:   1.53 kB
dist/assets/Practice-CHRJ-fHZ.css                         7.73 kB │ gzip:   1.65 kB
dist/assets/AppMainLayout-BxMhpmu4.css                    8.13 kB │ gzip:   1.87 kB
dist/assets/SelfDirectedLearning-B_vozAeH.css             8.34 kB │ gzip:   1.77 kB
dist/assets/register-Dz1_3m87.css                         8.34 kB │ gzip:   1.46 kB
dist/assets/VocabularyProgressMap-K_8wLNlF.css            9.24 kB │ gzip:   2.06 kB
dist/assets/TeacherLayout-Dv7Ec4BR.css                    9.52 kB │ gzip:   2.13 kB
dist/assets/CourseLibrary-DO1g-7w1.css                    9.75 kB │ gzip:   1.86 kB
dist/assets/ProductAnalytics-BaD7Goq3.css                10.57 kB │ gzip:   2.36 kB
dist/assets/Profile-D7B0zLa-.css                         11.35 kB │ gzip:   2.18 kB
dist/assets/ProgressReport-DMO-CYzK.css                  12.94 kB │ gzip:   2.47 kB
dist/assets/PhotoSessionCoach-Bf73OIKu.css               13.40 kB │ gzip:   2.40 kB
dist/assets/KnowledgeBase-BHeuuPSm.css                   16.36 kB │ gzip:   3.05 kB
dist/assets/TestCenter-DXCLS9bL.css                      16.99 kB │ gzip:   3.26 kB
dist/assets/TestManagement-CYbcdk5V.css                  18.08 kB │ gzip:   3.53 kB
dist/assets/TextbookKnowledgeReview-BB7rE8po.css         18.89 kB │ gzip:   3.49 kB
dist/assets/VocabularyCoach-BjTB53T2.css                 20.46 kB │ gzip:   4.00 kB
dist/assets/Dashboard-yN1CnSui.css                       21.64 kB │ gzip:   4.12 kB
dist/assets/LessonView-eKFmsEm3.css                      24.48 kB │ gzip:   5.05 kB
dist/assets/LessonFiveStep-blgLQZqX.css                  25.14 kB │ gzip:   4.98 kB
dist/assets/Report-CgkT99Tm.css                          25.24 kB │ gzip:   4.49 kB
dist/assets/AiTeacherV2-dfR-Mvxa.css                     26.04 kB │ gzip:   4.58 kB
dist/assets/katex-DywYRkvg.css                           30.19 kB │ gzip:   8.06 kB
dist/assets/WrongBook-BmibzES3.css                       31.23 kB │ gzip:   5.87 kB
dist/assets/PhotoStudyEntry-C9BR7Gei.css                 32.82 kB │ gzip:   5.56 kB
dist/assets/WrongQuestionCoach-CKobgr-g.css              36.24 kB │ gzip:   5.65 kB
dist/assets/index-BkYTz0gU.css                           59.88 kB │ gzip:   9.83 kB
dist/assets/AiTeacher-TfxTg9VX.css                      138.51 kB │ gzip:  21.84 kB
dist/assets/index-B6xdynef.css                          449.80 kB │ gzip:  63.34 kB
dist/assets/logo-mark-BcRZA5HW.js                         0.06 kB │ gzip:   0.08 kB
dist/assets/learning-round-release-CmrG36u2.js            0.12 kB │ gzip:   0.13 kB
dist/assets/LandingLayout-DeK4KA4B.js                     0.18 kB │ gzip:   0.16 kB
dist/assets/useNavigationReset-BOX3al5p.js                0.19 kB │ gzip:   0.17 kB
dist/assets/subjectColors-CMZTjxFJ.js                     0.25 kB │ gzip:   0.26 kB
dist/assets/AuthRoleArt-Di3kXSh3.js                       0.28 kB │ gzip:   0.24 kB
dist/assets/Roles-Dix7PVeF.js                             0.33 kB │ gzip:   0.33 kB
dist/assets/Profile-CZnnTjGo.js                           0.34 kB │ gzip:   0.35 kB
dist/assets/AuditLogs-zfZYDAJQ.js                         0.37 kB │ gzip:   0.39 kB
dist/assets/LoginLogs-Br_89E44.js                         0.37 kB │ gzip:   0.38 kB
dist/assets/PageHeader-DtScOMZr.js                        0.39 kB │ gzip:   0.29 kB
dist/assets/StudentPageHeader-B1rZPlAB.js                 0.43 kB │ gzip:   0.31 kB
dist/assets/coachWelcomeTasks-D8zsHADp.js                 0.46 kB │ gzip:   0.54 kB
dist/assets/BrandLogo-CQQabUG8.js                         0.54 kB │ gzip:   0.45 kB
dist/assets/PhotoSessionStudy-DPYzA5ZW.js                 0.54 kB │ gzip:   0.37 kB
dist/assets/loginError-DxP4jMum.js                        0.56 kB │ gzip:   0.56 kB
dist/assets/NotFound-DLp1xRjT.js                          0.58 kB │ gzip:   0.43 kB
dist/assets/TestCenterPreview-CYR7SyXG.js                 0.59 kB │ gzip:   0.40 kB
dist/assets/AuthLayout-CilaeCy2.js                        0.63 kB │ gzip:   0.51 kB
dist/assets/parent-BT4_qA55.js                            0.70 kB │ gzip:   0.35 kB
dist/assets/MobileBottomNavigation-BlG7Q2Hy.js            0.90 kB │ gzip:   0.60 kB
dist/assets/parent-task-summary-children-CkFTzBeV.js      1.11 kB │ gzip:   0.60 kB
dist/assets/batchGenerate-IgdJ1-Np.js                     1.25 kB │ gzip:   0.60 kB
dist/assets/LearningInsightCard-ByE1HutS.js               1.38 kB │ gzip:   0.80 kB
dist/assets/MobileTools-DtXTch41.js                       1.50 kB │ gzip:   0.86 kB
dist/assets/learner-course-journey-Cfe19fqT.js            1.72 kB │ gzip:   0.70 kB
dist/assets/ParentLayout-B5QtJO1e.js                      1.74 kB │ gzip:   1.08 kB
dist/assets/lesson-animation-nIiyMfZ2.js                  1.88 kB │ gzip:   1.03 kB
dist/assets/LearningCourses-BYl6Rbuo.js                   1.90 kB │ gzip:   1.13 kB
dist/assets/VocabularyDemo-BYZ52zMy.js                    1.90 kB │ gzip:   1.21 kB
dist/assets/login-BnPcu9Vh.js                             2.06 kB │ gzip:   1.32 kB
dist/assets/SmartPractice-BbvHRYcG.js                     2.08 kB │ gzip:   1.25 kB
dist/assets/ManagementDashboard-UjjKOocd.js               2.11 kB │ gzip:   1.09 kB
dist/assets/SpecialPractice-DpSeajDY.js                   2.26 kB │ gzip:   1.35 kB
dist/assets/InstallShortcutPrompt-BGgh1SH8.js             2.34 kB │ gzip:   1.53 kB
dist/assets/AdminLogin-CPDc4i2k.js                        2.52 kB │ gzip:   1.34 kB
dist/assets/LearningLesson-CxnIFdiW.js                    2.74 kB │ gzip:   1.57 kB
dist/assets/CollaborationReminders-ICctMoK-.js            2.79 kB │ gzip:   1.47 kB
dist/assets/learning-coach-action-CFHWL2Vy.js             2.90 kB │ gzip:   1.11 kB
dist/assets/teacher-workspace-context-BkvVnWOV.js         2.91 kB │ gzip:   1.29 kB
dist/assets/TaskRecovery-D-Vyykaj.js                      2.95 kB │ gzip:   1.77 kB
dist/assets/CollaborationReminders-BEpJd7q2.js            2.98 kB │ gzip:   1.68 kB
dist/assets/CourseDetail-DaXKy04R.js                      3.05 kB │ gzip:   1.56 kB
dist/assets/collaboration-reminders-6AYiNSlT.js           3.05 kB │ gzip:   1.01 kB
dist/assets/LearningCourseDetail-mfMITcsT.js              3.37 kB │ gzip:   1.83 kB
dist/assets/CollaborationReminders-B-b2JdsR.js            3.47 kB │ gzip:   1.78 kB
dist/assets/wrong-question-correction-Pn0Huz9m.js         3.47 kB │ gzip:   1.47 kB
dist/assets/Dashboard-DGOAdpXc.js                         3.53 kB │ gzip:   1.92 kB
dist/assets/TutorFeedbackReview-BfKo40XA.js               3.79 kB │ gzip:   2.08 kB
dist/assets/WrongBook-IuhJZJ-_.js                         3.80 kB │ gzip:   1.77 kB
dist/assets/PasswordLoginForm-Bz_oK_5B.js                 3.91 kB │ gzip:   1.88 kB
dist/assets/Students-S2_2eaIJ.js                          4.08 kB │ gzip:   2.01 kB
dist/assets/LessonQuestionBank-CSbVAorg.js                4.09 kB │ gzip:   1.89 kB
dist/assets/StudyRecords-DAKsnv-a.js                      4.34 kB │ gzip:   1.99 kB
dist/assets/PaperAssessmentUpload-Ced8rUwQ.js             4.35 kB │ gzip:   2.26 kB
dist/assets/TextbookManage-USCjR3t-.js                    4.76 kB │ gzip:   2.01 kB
dist/assets/SyncPractice-BdEgh3bB.js                      4.81 kB │ gzip:   2.22 kB
dist/assets/learning-assessment-qBrHjS7W.js               4.87 kB │ gzip:   1.40 kB
dist/assets/photo-study-mqxzy5dB.js                       4.88 kB │ gzip:   1.81 kB
dist/assets/Notifications-DI8gJA5X.js                     5.02 kB │ gzip:   2.30 kB
dist/assets/SubjectManage-C87px4pa.js                     5.02 kB │ gzip:   2.06 kB
dist/assets/MyClasses-HIih5pUn.js                         5.32 kB │ gzip:   2.50 kB
dist/assets/Notifications-gL9LYpt0.js                     5.36 kB │ gzip:   2.52 kB
dist/assets/StudentProfileDrawer-WJidv7qi.js              5.41 kB │ gzip:   2.62 kB
dist/assets/ReviewDetail-CGQ9RpPF.js                      5.63 kB │ gzip:   2.53 kB
dist/assets/WrongQuestionSourceImage-mT3dPDFH.js          5.72 kB │ gzip:   2.96 kB
dist/assets/student-account-CeSCYxj6.js                   6.10 kB │ gzip:   2.45 kB
dist/assets/teacher-question-authoring-BWSZ2kav.js        6.57 kB │ gzip:   2.11 kB
dist/assets/learning-report-BqKv38Ez.js                   6.71 kB │ gzip:   2.64 kB
dist/assets/StudentLayout-BoR8eZsd.js                     6.85 kB │ gzip:   3.21 kB
dist/assets/learning-materials-DLi3eMZq.js                6.95 kB │ gzip:   1.97 kB
dist/assets/Tokens-rm4v31y0.js                            6.95 kB │ gzip:   4.05 kB
dist/assets/StudyAnalysis-CjeSY5Yh.js                     7.04 kB │ gzip:   3.14 kB
dist/assets/Courses-BcWn79ag.js                           7.15 kB │ gzip:   3.10 kB
dist/assets/Analytics-Q4OZTu7o.js                         7.37 kB │ gzip:   3.37 kB
dist/assets/LearningReportDetail-DDrf5dX4.js              7.38 kB │ gzip:   3.60 kB
dist/assets/Reviews-BYjRc-q1.js                           7.45 kB │ gzip:   3.29 kB
dist/assets/student-DIRII73k.js                           7.52 kB │ gzip:   1.96 kB
dist/assets/learner-course-journey-BjGUJwwK.js            7.86 kB │ gzip:   2.14 kB
dist/assets/Practice-Djzb3O1a.js                          7.95 kB │ gzip:   3.55 kB
dist/assets/AppMainLayout-BlQpPmFh.js                     8.16 kB │ gzip:   3.88 kB
dist/assets/VocabularyManage-CAJCe4c1.js                  8.88 kB │ gzip:   4.42 kB
dist/assets/register-DYDAl_lV.js                          9.01 kB │ gzip:   3.68 kB
dist/assets/PrivateAsset-BUimOPH6.js                      9.08 kB │ gzip:   4.68 kB
dist/assets/VoiceInputAvailability-CSHO7dlZ.js            9.08 kB │ gzip:   4.67 kB
dist/assets/PaperAssessmentReview-MYdRn3-O.js             9.56 kB │ gzip:   4.02 kB
dist/assets/teacher-task-v2-DoPChbO2.js                   9.60 kB │ gzip:   2.90 kB
dist/assets/Prompts-BPi3dytK.js                           9.69 kB │ gzip:   4.44 kB
dist/assets/Users-M2X_5Znq.js                             9.88 kB │ gzip:   3.96 kB
dist/assets/GradeManage-Dt6KDIqU.js                      10.24 kB │ gzip:   3.83 kB
dist/assets/teaching-reviews-BpAG-YZs.js                 10.93 kB │ gzip:   3.21 kB
dist/assets/TestCenter-DMXijK-Z.js                       11.27 kB │ gzip:   4.89 kB
dist/assets/Profile-Bkf1USiH.js                          11.43 kB │ gzip:   4.29 kB
dist/assets/learning-insight-DvSmX56a.js                 11.59 kB │ gzip:   3.38 kB
dist/assets/VocabularyProgressMap-CvqPUcWi.js            11.83 kB │ gzip:   5.22 kB
dist/assets/Questions-DOrHkq2R.js                        12.99 kB │ gzip:   4.92 kB
dist/assets/Report-CLuzjIll.js                           13.20 kB │ gzip:   5.04 kB
dist/assets/Profile-0rfVz8dU.js                          14.12 kB │ gzip:   5.98 kB
dist/assets/SelfDirectedLearning-CjEca2kP.js             14.85 kB │ gzip:   6.21 kB
dist/assets/Classes-B5wHKCZh.js                          14.87 kB │ gzip:   4.75 kB
dist/assets/TeacherLayout-CTQ_CWq9.js                    15.08 kB │ gzip:   3.86 kB
dist/assets/index-B64KV_tL.js                            15.40 kB │ gzip:   6.87 kB
dist/assets/ProgressReport-CMb4Ska7.js                   18.48 kB │ gzip:   7.52 kB
dist/assets/ProductAnalytics-B1lwjbEh.js                 18.75 kB │ gzip:   8.35 kB
dist/assets/PaperAssessments-CIkcTaMW.js                 20.46 kB │ gzip:   6.88 kB
dist/assets/LessonPractice-CKHdsgi-.js                   22.26 kB │ gzip:   7.39 kB
dist/assets/LessonFiveStep-lmfBmgal.js                   22.42 kB │ gzip:   8.11 kB
dist/assets/PhotoSessionCoach-Ci6P4n3J.js                22.49 kB │ gzip:   9.10 kB
dist/assets/AiTeacherV2-CVZUX1fG.js                      22.92 kB │ gzip:   8.80 kB
dist/assets/aiCoachQuestion-CzBSYv4M.js                  26.67 kB │ gzip:  11.31 kB
dist/assets/VocabularyCoach-D4RV8s5d.js                  29.96 kB │ gzip:  10.33 kB
dist/assets/TestManagement-B4KjtEAp.js                   31.31 kB │ gzip:  11.53 kB
dist/assets/TextbookKnowledgeReview-DQCu4Xuv.js          31.91 kB │ gzip:  12.23 kB
dist/assets/WrongQuestionCoach-D-XtLfFd.js               32.13 kB │ gzip:  12.56 kB
dist/assets/Projects-CX8bNwcH.js                         32.34 kB │ gzip:   9.69 kB
dist/assets/Dashboard-CtW2072Z.js                        35.07 kB │ gzip:  11.49 kB
dist/assets/LessonView-BrjZme3s.js                       36.42 kB │ gzip:  15.80 kB
dist/assets/WrongBook-DHiHivTk.js                        38.91 kB │ gzip:  13.72 kB
dist/assets/Tasks-CphE1SNP.js                            39.20 kB │ gzip:  13.11 kB
dist/assets/KnowledgeBase-BzeUYQSq.js                    45.14 kB │ gzip:  14.98 kB
dist/assets/CourseLibrary-BIyCSbdv.js                    53.22 kB │ gzip:  15.24 kB
dist/assets/AiModelManage-C3mvEyx-.js                    61.39 kB │ gzip:  22.08 kB
dist/assets/PhotoStudyEntry-B56FOzah.js                  97.59 kB │ gzip:  30.73 kB
dist/assets/AiTeacher-BO74S8_c.js                       142.79 kB │ gzip:  49.90 kB
dist/assets/richMarkdown-Baiy3JYv.js                    153.38 kB │ gzip:  68.46 kB
dist/assets/katex-1DpKqLSe.js                           257.62 kB │ gzip:  77.53 kB
dist/assets/index-DJSREr8o.js                         1,137.48 kB │ gzip: 377.20 kB

(!) Some chunks are larger than 500 kB after minification. Consider:
- Using dynamic import() to code-split the application
- Use build.rollupOptions.output.manualChunks to improve chunking: https://rollupjs.org/configuration-options/#output-manualchunks
- Adjust chunk size limit for this warning via build.chunkSizeWarningLimit.
✓ built in 5.54s
````
<!-- END RAW .runtime/frontend-source-first-collect-review/build-after-fix.log -->

</details>

<details>
<summary>.runtime/frontend-source-first-collect-review/verification.json（2192 bytes；RAW）</summary>

<!-- BEGIN RAW .runtime/frontend-source-first-collect-review/verification.json -->
````json
{
  "baseHead": "ca618f5694c2e4ccaa21d3178d13bc34d3f424a2",
  "baseTree": "068cbb1168282fba772a9cea08c2d632e01465e2",
  "scope": "Working-tree pending/running collect entry fix; production Vue bundle, synthetic intercepted API. No whole/module CI, real backend/model/ASR run. Existing 10 scenarios retained; obsolete pending-disabled assertion replaced by approved source-first collection contract.",
  "sha256": {
    "frontend/src/components/photo-study/PhotoBatchReview.vue": "6b4e7961145e3c706490aeccce007762fa14bd77ca023076827ff5e1a1e75e71",
    "frontend/src/views/student/PhotoStudy.vue": "fcc0cb734068e83630d66e1531579836ef4bfe89faecbd38effe66ecb162b476",
    "frontend/test/photo-source-first.browser.integration.spec.mjs": "5777a2e7f0c5c318890a8291ebb580f90c383e847e242b75ebce06ff068aa7d2",
    "frontend/dist/index.html": "ef90fd5520ad8e7731ff5b24beca2beeabc105f87be7d4682c4d2947a7dfc4e4"
  },
  "red": {
    "productionIndexSha256": "b6de7e26c8ee72135cccd2d87956d09344e032f0269456cea8059624f728b789",
    "command": "TEST_BASE_URL=http://127.0.0.1:5379 CHROME_EXECUTABLE_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' node --test --test-name-pattern='reference starts collection|pending collection reference failure' frontend/test/photo-source-first.browser.integration.spec.mjs",
    "passed": 0,
    "failed": 3,
    "skipped": 0,
    "log": "red-ca618f56.log"
  },
  "build": {
    "command": "npm run build (frontend)",
    "exitCode": 0,
    "log": "build-after-fix.log"
  },
  "green": {
    "command": "TEST_BASE_URL=http://127.0.0.1:5379 CHROME_EXECUTABLE_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' node --test frontend/test/photo-source-first.browser.integration.spec.mjs",
    "passed": 14,
    "failed": 0,
    "skipped": 0,
    "log": "green-14-cases.log",
    "durationMs": 28992.458083
  },
  "browser": {
    "base": "http://127.0.0.1:5379",
    "executable": "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "camera": "fake device with real component/MediaStream",
    "api": "synthetic intercepted API; held collect response verifies loading until same request completes"
  },
  "noCommit": true
}
````
<!-- END RAW .runtime/frontend-source-first-collect-review/verification.json -->

</details>

<details>
<summary>/private/tmp/photo-source-first-options-merge-pg.log（14090 bytes；RAW）</summary>

<!-- BEGIN RAW /private/tmp/photo-source-first-options-merge-pg.log -->
````text
psql:prisma/migrations/20261002220000_lesson_animation_progress/migration.sql:22: NOTICE:  identifier "lesson_animation_progress_learner_id_lesson_id_catalog_version_key" will be truncated to "lesson_animation_progress_learner_id_lesson_id_catalog_version_"
TAP version 13
# [Nest] 43213  - 10/07/2026, 11:08:53 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 43213  - 10/07/2026, 11:08:53 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"3fe5f3b2-01d0-4a1c-83b6-e8d0f0bd6849","attempt":1,"modelId":1,"elapsedMs":3,"outcome":"success"}
# [Nest] 43213  - 10/07/2026, 11:08:53 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"2360321b-2200-4bd5-8422-aef522865777","attempt":1,"modelId":1,"elapsedMs":14,"outcome":"success"}
# Subtest: durable source-first services preserve PostgreSQL state, ownership and concurrent commands
    # Subtest: crop source commits before reference; early verification and repeated teaching reuse the same result through solve and collection
    ok 1 - crop source commits before reference; early verification and repeated teaching reuse the same result through solve and collection
      ---
      duration_ms: 333.22425
      type: 'test'
      ...
# [Nest] 43213  - 10/07/2026, 11:08:54 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 43213  - 10/07/2026, 11:08:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_page_intake","traceId":"ff2a0e2e-c001-49d4-b9a2-1ea86e70547d","attempt":1,"modelId":2,"elapsedMs":1,"outcome":"success"}
# [Nest] 43213  - 10/07/2026, 11:08:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"72f60bad-e503-4c97-ab89-30e5a418f750","attempt":1,"modelId":2,"elapsedMs":9,"outcome":"success"}
# [Nest] 43213  - 10/07/2026, 11:08:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_page_intake","traceId":"3646f4fc-8d3c-4700-8037-40cb6494edf7","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 43213  - 10/07/2026, 11:08:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"715538af-6546-4bc5-b7a4-72c5d7145836","attempt":1,"modelId":2,"elapsedMs":7,"outcome":"success"}
    # Subtest: full-page source supports pending solve and pending collection without duplicate provider calls
    ok 2 - full-page source supports pending solve and pending collection without duplicate provider calls
      ---
      duration_ms: 229.609292
      type: 'test'
      ...
# [Nest] 43213  - 10/07/2026, 11:08:54 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 43213  - 10/07/2026, 11:08:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"d59a0123-142d-4664-a3fb-fea3221a3ff2","attempt":1,"modelId":3,"elapsedMs":1,"outcome":"success"}
# [Nest] 43213  - 10/07/2026, 11:08:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"3092cbe6-ab37-41a8-b844-60bc0c9cb406","attempt":1,"modelId":3,"elapsedMs":43,"outcome":"success"}
    # Subtest: subject and student-answer edits keep the task and diagram but invalidate earlier verification and teaching revisions
    ok 3 - subject and student-answer edits keep the task and diagram but invalidate earlier verification and teaching revisions
      ---
      duration_ms: 197.277042
      type: 'test'
      ...
# [Nest] 43213  - 10/07/2026, 11:08:54 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 43213  - 10/07/2026, 11:08:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"df3cd7ca-a281-4d42-8c52-a3ec781fbabf","attempt":1,"modelId":4,"elapsedMs":1,"outcome":"success"}
# [Nest] 43213  - 10/07/2026, 11:08:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"b43daf6a-89e3-4aa5-8069-c621fed0a206","attempt":1,"modelId":4,"elapsedMs":20,"outcome":"success"}
# [Nest] 43213  - 10/07/2026, 11:08:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"b00dbf25-7ffb-4fc2-b6ee-c2a921609ab7","attempt":1,"modelId":4,"elapsedMs":1,"outcome":"success"}
# [Nest] 43213  - 10/07/2026, 11:08:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"465f5ab5-582f-4df6-b3b3-764a5fa90881","attempt":1,"modelId":4,"elapsedMs":12,"outcome":"invalid_response"}
# [Nest] 43213  - 10/07/2026, 11:08:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"0175d8d9-faaa-4689-9064-402e1f1bce1a","attempt":1,"modelId":4,"elapsedMs":0,"outcome":"success"}
# [Nest] 43213  - 10/07/2026, 11:08:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"31a2c732-4e20-4c6d-9c65-fac1b1244d36","attempt":1,"modelId":4,"elapsedMs":27,"outcome":"invalid_response"}
# [Nest] 43213  - 10/07/2026, 11:08:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"e2824a93-01c9-4ede-bff3-9af9fbca43e2","attempt":1,"modelId":4,"elapsedMs":0,"outcome":"success"}
# [Nest] 43213  - 10/07/2026, 11:08:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"08326661-085a-42a5-83ce-f6a3d756e8cd","attempt":1,"modelId":4,"elapsedMs":12,"outcome":"success"}
# [Nest] 43213  - 10/07/2026, 11:08:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"5cfda911-5c5f-4ce9-bf2d-60dbf4dfc22f","attempt":1,"modelId":4,"elapsedMs":0,"outcome":"success"}
# [Nest] 43213  - 10/07/2026, 11:08:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"e27defc2-b6aa-4c95-8cf6-a3f453e382a8","attempt":1,"modelId":4,"elapsedMs":12,"outcome":"success"}
# [Nest] 43213  - 10/07/2026, 11:08:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"bd0f0ed2-dc5a-42f9-a204-da30014cfbb5","attempt":1,"modelId":4,"elapsedMs":0,"outcome":"success"}
# [Nest] 43213  - 10/07/2026, 11:08:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"124da282-f60f-4f66-a439-7f016de67744","attempt":1,"modelId":4,"elapsedMs":17,"outcome":"success"}
# [Nest] 43213  - 10/07/2026, 11:08:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"f09aba88-31bd-4951-84e8-dd728562f87c","attempt":1,"modelId":4,"elapsedMs":0,"outcome":"success"}
# [Nest] 43213  - 10/07/2026, 11:08:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"6c825c4c-45eb-441d-8d0e-ce4ab89ad883","attempt":1,"modelId":4,"elapsedMs":9,"outcome":"success"}
    # Subtest: title, option content/order, regions, split, merge and abandonment reject late reference commits
    ok 4 - title, option content/order, regions, split, merge and abandonment reject late reference commits
      ---
      duration_ms: 565.031875
      type: 'test'
      ...
# [Nest] 43213  - 10/07/2026, 11:08:54 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 43213  - 10/07/2026, 11:08:55 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"51ed3a53-3e07-47b9-8f88-07723a8165ba","attempt":1,"modelId":5,"elapsedMs":0,"outcome":"success"}
# [Nest] 43213  - 10/07/2026, 11:08:55 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"3daded5f-b8e8-44a1-9977-a3355ad6cf80","attempt":1,"modelId":5,"elapsedMs":8,"outcome":"success"}
# [Nest] 43213  - 10/07/2026, 11:08:55 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"d10cda67-01b6-4ef6-a633-13f75c1f1a5a","attempt":1,"modelId":5,"elapsedMs":0,"outcome":"success"}
# [Nest] 43213  - 10/07/2026, 11:08:55 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"50be2901-1d9f-4126-9523-95e4ac955f89","attempt":1,"modelId":5,"elapsedMs":265,"outcome":"success"}
# [Nest] 43213  - 10/07/2026, 11:08:55 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"090a76ed-a4a2-4db5-b640-08f2144249dc","attempt":1,"modelId":5,"elapsedMs":0,"outcome":"success"}
# [Nest] 43213  - 10/07/2026, 11:08:55 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"075adc77-72e5-4b32-a0be-1e05d30f3aff","attempt":1,"modelId":5,"elapsedMs":14,"outcome":"success"}
    # Subtest: candidate and batch lock ordering lets abandonment cancel teaching or solve and lets teaching fence a competing edit
    ok 5 - candidate and batch lock ordering lets abandonment cancel teaching or solve and lets teaching fence a competing edit
      ---
      duration_ms: 1014.668125
      type: 'test'
      ...
# [Nest] 43213  - 10/07/2026, 11:08:56 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 43213  - 10/07/2026, 11:08:56 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"faab9220-83bf-42b0-ae11-6cd3f0aa8502","attempt":1,"modelId":6,"elapsedMs":14,"outcome":"success"}
# [Nest] 43213  - 10/07/2026, 11:08:56 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"e00c249b-c844-405e-a06c-4d62559637fd","attempt":1,"modelId":6,"elapsedMs":19,"outcome":"success"}
    # Subtest: source committed after worker shutdown is recovered by one of two PostgreSQL lease contenders
    ok 6 - source committed after worker shutdown is recovered by one of two PostgreSQL lease contenders
      ---
      duration_ms: 265.690458
      type: 'test'
      ...
# [Nest] 43213  - 10/07/2026, 11:08:56 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 43213  - 10/07/2026, 11:08:56 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"cc17f438-917c-4fee-bf98-aa08178e2408","attempt":1,"modelId":7,"elapsedMs":16,"outcome":"success"}
    # Subtest: expired operation recovery cannot gain another 45 seconds or release a later budget token
    ok 7 - expired operation recovery cannot gain another 45 seconds or release a later budget token
      ---
      duration_ms: 172.330375
      type: 'test'
      ...
# [Nest] 43213  - 10/07/2026, 11:08:56 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 43213  - 10/07/2026, 11:08:56 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"a981f83c-fabc-4d49-93b5-1ce6a5806c9d","attempt":1,"modelId":8,"elapsedMs":16,"outcome":"success"}
    # Subtest: foreign and stale commands reject before waking a durable task
    ok 8 - foreign and stale commands reject before waking a durable task
      ---
      duration_ms: 87.796875
      type: 'test'
      ...
# [Nest] 43213  - 10/07/2026, 11:08:56 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 43213  - 10/07/2026, 11:08:56 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"a7345ef5-d737-40c0-b09c-6dbc8a539860","attempt":1,"modelId":9,"elapsedMs":0,"outcome":"success"}
# [Nest] 43213  - 10/07/2026, 11:08:56 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"a8886786-9788-48fd-a03c-8638362fd8cb","attempt":1,"modelId":9,"elapsedMs":8,"outcome":"invalid_response"}
# [Nest] 43213  - 10/07/2026, 11:08:56 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"e17e50cf-22ff-43f9-a82c-54a7b8572d4a","attempt":1,"modelId":9,"elapsedMs":0,"outcome":"success"}
# [Nest] 43213  - 10/07/2026, 11:08:56 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"fa9f4143-4449-478e-8dac-9af2dfef4b9f","attempt":1,"modelId":9,"elapsedMs":5,"outcome":"invalid_response"}
    # Subtest: strict reference failures preserve complete source and block teaching and enrollment without fallback
    ok 9 - strict reference failures preserve complete source and block teaching and enrollment without fallback
      ---
      duration_ms: 158.21375
      type: 'test'
      ...
    1..9
ok 1 - durable source-first services preserve PostgreSQL state, ownership and concurrent commands
  ---
  duration_ms: 3025.890125
  type: 'test'
  ...
1..1
# tests 10
# suites 0
# pass 10
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 6842.348541
````
<!-- END RAW /private/tmp/photo-source-first-options-merge-pg.log -->

</details>

<details>
<summary>.runtime/source-first-4938b547-evidence/failed-final-ci/browser.json（172 bytes；RAW）</summary>

<!-- BEGIN RAW .runtime/source-first-4938b547-evidence/failed-final-ci/browser.json -->
````json
{
  "name": "browser",
  "status": 1,
  "signal": null,
  "tests": 264,
  "passed": 263,
  "failed": 1,
  "skipped": 0,
  "cancelled": 0,
  "todo": 0,
  "success": false
}
````
<!-- END RAW .runtime/source-first-4938b547-evidence/failed-final-ci/browser.json -->

</details>

<details>
<summary>.runtime/source-first-4938b547-evidence/failed-final-ci/browser.log（59410 bytes；RAW）</summary>

<!-- BEGIN RAW .runtime/source-first-4938b547-evidence/failed-final-ci/browser.log -->
````text
TAP version 13
# Subtest: AI 教练题卡只展示第一道结构题，并把题干和选项渲染成 KaTeX
ok 1 - AI 教练题卡只展示第一道结构题，并把题干和选项渲染成 KaTeX
  ---
  duration_ms: 798.420125
  type: 'test'
  ...
# Subtest: 重复选择题只显示卡片并可提交刷新（1280px）
ok 2 - 重复选择题只显示卡片并可提交刷新（1280px）
  ---
  duration_ms: 840.284042
  type: 'test'
  ...
# Subtest: 重复选择题只显示卡片并可提交刷新（390px）
ok 3 - 重复选择题只显示卡片并可提交刷新（390px）
  ---
  duration_ms: 786.745917
  type: 'test'
  ...
# Subtest: 普通 AI 教练入口有历史记录时仍展示欢迎页，历史链接正常恢复
ok 4 - 普通 AI 教练入口有历史记录时仍展示欢迎页，历史链接正常恢复
  ---
  duration_ms: 750.559875
  type: 'test'
  ...
# Subtest: 知识点深链在学科列表为空时仍只创建一次对应会话
ok 5 - 知识点深链在学科列表为空时仍只创建一次对应会话
  ---
  duration_ms: 599.419958
  type: 'test'
  ...
# Subtest: 无匹配教材范围时保留知识点 URL 并给出可重试提示
ok 6 - 无匹配教材范围时保留知识点 URL 并给出可重试提示
  ---
  duration_ms: 606.816584
  type: 'test'
  ...
# Subtest: AI 教练 single_choice 题卡提交并在刷新后保留作答
ok 7 - AI 教练 single_choice 题卡提交并在刷新后保留作答
  ---
  duration_ms: 744.901292
  type: 'test'
  ...
# Subtest: AI 教练 fill_blank 题卡提交并在刷新后保留作答
ok 8 - AI 教练 fill_blank 题卡提交并在刷新后保留作答
  ---
  duration_ms: 797.461375
  type: 'test'
  ...
# Subtest: 相同题目编号只恢复对应消息的答案，提交与刷新不串题
ok 9 - 相同题目编号只恢复对应消息的答案，提交与刷新不串题
  ---
  duration_ms: 733.483041
  type: 'test'
  ...
# Subtest: 聊天完成事件保留回答身份，显示反馈入口且不触发备用请求
ok 10 - 聊天完成事件保留回答身份，显示反馈入口且不触发备用请求
  ---
  duration_ms: 622.609167
  type: 'test'
  ...
# Subtest: AI 教练一轮回答只上报耗时与关联编号，上报失败不改变回答
ok 11 - AI 教练一轮回答只上报耗时与关联编号，上报失败不改变回答
  ---
  duration_ms: 830.493458
  type: 'test'
  ...
# Subtest: 首次提问把创建会话计入同一轮等待
ok 12 - 首次提问把创建会话计入同一轮等待
  ---
  duration_ms: 782.295125
  type: 'test'
  ...
# Subtest: 完成回答直接使用消息身份且不再查询历史：901
ok 13 - 完成回答直接使用消息身份且不再查询历史：901
  ---
  duration_ms: 1045.196625
  type: 'test'
  ...
# Subtest: 完成回答直接使用消息身份且不再查询历史：missing
ok 14 - 完成回答直接使用消息身份且不再查询历史：missing
  ---
  duration_ms: 1011.740917
  type: 'test'
  ...
# Subtest: 完成回答直接使用消息身份且不再查询历史：-1
ok 15 - 完成回答直接使用消息身份且不再查询历史：-1
  ---
  duration_ms: 1063.398625
  type: 'test'
  ...
# Subtest: 完成后的消息身份不会影响下一轮生成状态
ok 16 - 完成后的消息身份不会影响下一轮生成状态
  ---
  duration_ms: 1013.3445
  type: 'test'
  ...
# Subtest: 普通聊天断流显示未完成且不自动重发：空流
ok 17 - 普通聊天断流显示未完成且不自动重发：空流
  ---
  duration_ms: 715.905333
  type: 'test'
  ...
# Subtest: 普通聊天断流显示未完成且不自动重发：部分文字
ok 18 - 普通聊天断流显示未完成且不自动重发：部分文字
  ---
  duration_ms: 700.032208
  type: 'test'
  ...
# Subtest: 跨标签切换身份后，旧 AI 教练页会重新校验会话而不拿新身份请求学生资源
ok 19 - 跨标签切换身份后，旧 AI 教练页会重新校验会话而不拿新身份请求学生资源
  ---
  duration_ms: 750.112167
  type: 'test'
  ...
# Subtest: 切换历史会话后旧响应不能覆盖消息、模型与教材
ok 20 - 切换历史会话后旧响应不能覆盖消息、模型与教材
  ---
  duration_ms: 964.684042
  type: 'test'
  ...
# Subtest: 项目草稿切换历史后仍可恢复并以原项目创建和刷新会话
ok 21 - 项目草稿切换历史后仍可恢复并以原项目创建和刷新会话
  ---
  duration_ms: 1388.723041
  type: 'test'
  ...
# Subtest: 页面切换老师保留失败前模型并按既有协议重试成功
ok 22 - 页面切换老师保留失败前模型并按既有协议重试成功
  ---
  duration_ms: 799.1745
  type: 'test'
  ...
# Subtest: 对话列表 rename 保持草稿并允许继续发送
ok 23 - 对话列表 rename 保持草稿并允许继续发送
  ---
  duration_ms: 732.999
  type: 'test'
  ...
# Subtest: 对话列表 delete-other 保持草稿并允许继续发送
ok 24 - 对话列表 delete-other 保持草稿并允许继续发送
  ---
  duration_ms: 827.776291
  type: 'test'
  ...
# Subtest: 对话列表 delete-current 保持草稿并允许继续发送
ok 25 - 对话列表 delete-current 保持草稿并允许继续发送
  ---
  duration_ms: 820.002792
  type: 'test'
  ...
# Subtest: 对话列表 clear 保持草稿并允许继续发送
ok 26 - 对话列表 clear 保持草稿并允许继续发送
  ---
  duration_ms: 784.767
  type: 'test'
  ...
# Subtest: 历史模块按最近页打开，更早页失败可重试且不重复消息或跳动阅读位置
ok 27 - 历史模块按最近页打开，更早页失败可重试且不重复消息或跳动阅读位置
  ---
  duration_ms: 794.554208
  type: 'test'
  ...
# Subtest: 教材模块在空会话更新教材
ok 28 - 教材模块在空会话更新教材
  ---
  duration_ms: 717.871042
  type: 'test'
  ...
# Subtest: 教材模块在有历史时新建对话
ok 29 - 教材模块在有历史时新建对话
  ---
  duration_ms: 768.277333
  type: 'test'
  ...
# Subtest: 草稿模块将上传附件与文字保留在所属会话
ok 30 - 草稿模块将上传附件与文字保留在所属会话
  ---
  duration_ms: 691.277875
  type: 'test'
  ...
# Subtest: 加载更早消息后，题卡草稿仍属于原题并可提交
ok 31 - 加载更早消息后，题卡草稿仍属于原题并可提交
  ---
  duration_ms: 675.964292
  type: 'test'
  ...
# Subtest: 项目草稿指令在切换与默认更新后保持语义：undefined
ok 32 - 项目草稿指令在切换与默认更新后保持语义：undefined
  ---
  duration_ms: 1126.906208
  type: 'test'
  ...
# Subtest: 项目草稿指令在切换与默认更新后保持语义：null
ok 33 - 项目草稿指令在切换与默认更新后保持语义：null
  ---
  duration_ms: 1439.819041
  type: 'test'
  ...
# Subtest: 项目草稿指令在切换与默认更新后保持语义：只给提示，不直接给答案
ok 34 - 项目草稿指令在切换与默认更新后保持语义：只给提示，不直接给答案
  ---
  duration_ms: 1524.30275
  type: 'test'
  ...
# Subtest: 连接恢复只在页面数据刷新成功后提示，手动重试可恢复
ok 35 - 连接恢复只在页面数据刷新成功后提示，手动重试可恢复
  ---
  duration_ms: 599.123833
  type: 'test'
  ...
# Subtest: 首次健康请求未完成时离开页面，不会在迟到响应后恢复轮询
ok 36 - 首次健康请求未完成时离开页面，不会在迟到响应后恢复轮询
  ---
  duration_ms: 1066.797459
  type: 'test'
  ...
# Subtest: 连接恢复继续失败的会话深链：list ?session=31
ok 37 - 连接恢复继续失败的会话深链：list ?session=31
  ---
  duration_ms: 637.189958
  type: 'test'
  ...
# Subtest: 连接恢复继续失败的会话深链：messages ?session=31
ok 38 - 连接恢复继续失败的会话深链：messages ?session=31
  ---
  duration_ms: 703.087125
  type: 'test'
  ...
# Subtest: 连接恢复继续失败的会话深链：list ?chatSession=31
ok 39 - 连接恢复继续失败的会话深链：list ?chatSession=31
  ---
  duration_ms: 662.68675
  type: 'test'
  ...
# Subtest: 迟到的连接恢复不抢占新建草稿
ok 40 - 迟到的连接恢复不抢占新建草稿
  ---
  duration_ms: 855.680459
  type: 'test'
  ...
# Subtest: 预览关闭后打开历史来源：旧附件不串内容且完整传递文档版本
ok 41 - 预览关闭后打开历史来源：旧附件不串内容且完整传递文档版本
  ---
  duration_ms: 866.522708
  type: 'test'
  ...
# Subtest: AI 教练按住空格录音，松开经真实 multipart 上传回填草稿
ok 42 - AI 教练按住空格录音，松开经真实 multipart 上传回填草稿
  ---
  duration_ms: 3831.970958
  type: 'test'
  ...
# Subtest: 录音光晕 320x844px 保留松手转写与减少动态效果
ok 43 - 录音光晕 320x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 1326.543333
  type: 'test'
  ...
# Subtest: 录音光晕 390x844px 保留松手转写与减少动态效果
ok 44 - 录音光晕 390x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 1468.013625
  type: 'test'
  ...
# Subtest: 录音光晕 767x844px 保留松手转写与减少动态效果
ok 45 - 录音光晕 767x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 1367.700167
  type: 'test'
  ...
# Subtest: 录音光晕 768x844px 保留松手转写与减少动态效果
ok 46 - 录音光晕 768x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 1368.266458
  type: 'test'
  ...
# Subtest: 录音光晕 769x844px 保留松手转写与减少动态效果
ok 47 - 录音光晕 769x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 1180.682833
  type: 'test'
  ...
# Subtest: 录音光晕 1440x844px 保留松手转写与减少动态效果
ok 48 - 录音光晕 1440x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 1186.845875
  type: 'test'
  ...
# Subtest: 录音光晕 768x390px 保留松手转写与减少动态效果
ok 49 - 录音光晕 768x390px 保留松手转写与减少动态效果
  ---
  duration_ms: 1271.287208
  type: 'test'
  ...
# Subtest: AI 教练公式排版 ordinary：独立公式、结论框和窄屏滚动
ok 50 - AI 教练公式排版 ordinary：独立公式、结论框和窄屏滚动
  ---
  duration_ms: 1111.77725
  type: 'test'
  ...
# Subtest: AI 教练公式排版 wrong：独立公式、结论框和窄屏滚动
ok 51 - AI 教练公式排版 wrong：独立公式、结论框和窄屏滚动
  ---
  duration_ms: 942.823375
  type: 'test'
  ...
# Subtest: desktop legacy solve preserves direct answer new old-link upload
ok 52 - desktop legacy solve preserves direct answer new old-link upload
  ---
  duration_ms: 725.064209
  type: 'test'
  ...
# Subtest: desktop legacy solve preserves direct answer restored v1 batch
ok 53 - desktop legacy solve preserves direct answer restored v1 batch
  ---
  duration_ms: 547.1265
  type: 'test'
  ...
# Subtest: batch restore transient failure retries original solve
ok 54 - batch restore transient failure retries original solve
  ---
  duration_ms: 657.465792
  type: 'test'
  ...
# Subtest: batch restore transient failure retries original teacher
ok 55 - batch restore transient failure retries original teacher
  ---
  duration_ms: 613.394167
  type: 'test'
  ...
# Subtest: 引导学习在桌面和手机上保留长对话、讲解顺序与输入草稿
ok 56 - 引导学习在桌面和手机上保留长对话、讲解顺序与输入草稿
  ---
  duration_ms: 956.795375
  type: 'test'
  ...
# Subtest: 引导学习请求失败时保留输入草稿
ok 57 - 引导学习请求失败时保留输入草稿
  ---
  duration_ms: 603.746375
  type: 'test'
  ...
# Subtest: 引导学习首题、讲解和提示都作为连续对话消息出现
ok 58 - 引导学习首题、讲解和提示都作为连续对话消息出现
  ---
  duration_ms: 714.073875
  type: 'test'
  ...
# Subtest: 引导学习在加载、空结果、失败重试和全部完成时始终保留课程返回入口
ok 59 - 引导学习在加载、空结果、失败重试和全部完成时始终保留课程返回入口
  ---
  duration_ms: 1867.600666
  type: 'test'
  ...
# Subtest: 没有结构化知识点的课时自动进入带课文上下文的 AI 教练
ok 60 - 没有结构化知识点的课时自动进入带课文上下文的 AI 教练
  ---
  duration_ms: 732.16325
  type: 'test'
  ...
# Subtest: 课文读取期间改选新草稿，旧课时不得创建、发送或覆盖草稿
ok 61 - 课文读取期间改选新草稿，旧课时不得创建、发送或覆盖草稿
  ---
  duration_ms: 976.272416
  type: 'test'
  ...
# Subtest: 错题本首屏加载失败可重试，窄屏和桌面各自保留入口
ok 62 - 错题本首屏加载失败可重试，窄屏和桌面各自保留入口
  ---
  duration_ms: 926.678792
  type: 'test'
  ...
# Subtest: 手机错题首屏拍照、状态、学科分本，进入列表后点题学习
ok 63 - 手机错题首屏拍照、状态、学科分本，进入列表后点题学习
  ---
  duration_ms: 1766.465625
  type: 'test'
  ...
# Subtest: 手机默认进入 AI 教练，四栏按教练、错题本、工具、我的排列
ok 64 - 手机默认进入 AI 教练，四栏按教练、错题本、工具、我的排列
  ---
  duration_ms: 608.347792
  type: 'test'
  ...
# Subtest: 手机从官网进入独立四栏首页，游客登录后不返回旧体验布局
ok 65 - 手机从官网进入独立四栏首页，游客登录后不返回旧体验布局
  ---
  duration_ms: 995.693917
  type: 'test'
  ...
# Subtest: 手机四栏与拍题入口复用最新流程，桌面仍为今日学习
ok 66 - 手机四栏与拍题入口复用最新流程，桌面仍为今日学习
  ---
  duration_ms: 1320.429583
  type: 'test'
  ...
# Subtest: 手机多图自动框选、点题核对与明确收录保持原图和刷新恢复可用
ok 67 - 手机多图自动框选、点题核对与明确收录保持原图和刷新恢复可用
  ---
  duration_ms: 3124.961833
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 320 garden
ok 68 - boxed review to original study, draft isolation and scrolling 320 garden
  ---
  duration_ms: 2340.178334
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 390 garden
ok 69 - boxed review to original study, draft isolation and scrolling 390 garden
  ---
  duration_ms: 3424.94025
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 430 garden
ok 70 - boxed review to original study, draft isolation and scrolling 430 garden
  ---
  duration_ms: 2285.814375
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 1024 garden
ok 71 - boxed review to original study, draft isolation and scrolling 1024 garden
  ---
  duration_ms: 1793.3395
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 1440 garden
ok 72 - boxed review to original study, draft isolation and scrolling 1440 garden
  ---
  duration_ms: 1693.694584
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 320 smart-blue
ok 73 - boxed review to original study, draft isolation and scrolling 320 smart-blue
  ---
  duration_ms: 2155.457042
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 390 smart-blue
ok 74 - boxed review to original study, draft isolation and scrolling 390 smart-blue
  ---
  duration_ms: 2029.316042
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 430 smart-blue
ok 75 - boxed review to original study, draft isolation and scrolling 430 smart-blue
  ---
  duration_ms: 2049.213875
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 1024 smart-blue
ok 76 - boxed review to original study, draft isolation and scrolling 1024 smart-blue
  ---
  duration_ms: 1621.598
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 1440 smart-blue
ok 77 - boxed review to original study, draft isolation and scrolling 1440 smart-blue
  ---
  duration_ms: 1605.724625
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and four-step route without repeat recognition 320
ok 78 - single intake card reaches existing review and four-step route without repeat recognition 320
  ---
  duration_ms: 914.873167
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and four-step route without repeat recognition 390
ok 79 - single intake card reaches existing review and four-step route without repeat recognition 390
  ---
  duration_ms: 917.49975
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and four-step route without repeat recognition 430
ok 80 - single intake card reaches existing review and four-step route without repeat recognition 430
  ---
  duration_ms: 963.634916
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and four-step route without repeat recognition 1024
ok 81 - single intake card reaches existing review and four-step route without repeat recognition 1024
  ---
  duration_ms: 776.015125
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and four-step route without repeat recognition 1440
ok 82 - single intake card reaches existing review and four-step route without repeat recognition 1440
  ---
  duration_ms: 799.44325
  type: 'test'
  ...
# Subtest: source page order capture page switching preserves original source order
ok 83 - source page order capture page switching preserves original source order
  ---
  duration_ms: 742.572083
  type: 'test'
  ...
# Subtest: source page order locked after recognition with region reading order retained
ok 84 - source page order locked after recognition with region reading order retained
  ---
  duration_ms: 1011.959167
  type: 'test'
  ...
# Subtest: explicit collection followed by protected merge and automatic recognition retains successor review workspace
ok 85 - explicit collection followed by protected merge and automatic recognition retains successor review workspace
  ---
  duration_ms: 3509.577375
  type: 'test'
  ...
# Subtest: consecutive coordinate edits retain region 2 after each saved batch response
ok 86 - consecutive coordinate edits retain region 2 after each saved batch response
  ---
  duration_ms: 875.361916
  type: 'test'
  ...
# Subtest: adding a sorted-first region selects the new candidate and leaves four originals intact
ok 87 - adding a sorted-first region selects the new candidate and leaves four originals intact
  ---
  duration_ms: 622.2295
  type: 'test'
  ...
# Subtest: exclude wrong cropped region editable
ok 88 - exclude wrong cropped region editable
  ---
  duration_ms: 912.334709
  type: 'test'
  ...
# Subtest: exclude wrong cropped region learned
ok 89 - exclude wrong cropped region learned
  ---
  duration_ms: 676.829417
  type: 'test'
  ...
# Subtest: exclude wrong cropped region collected
ok 90 - exclude wrong cropped region collected
  ---
  duration_ms: 583.61
  type: 'test'
  ...
# Subtest: independent photo session route loads math styles and hides accessible MathML visually
ok 91 - independent photo session route loads math styles and hides accessible MathML visually
  ---
  duration_ms: 685.651917
  type: 'test'
  ...
# Subtest: 拍题会话两端专注学习，返回错题本后恢复主导航
ok 92 - 拍题会话两端专注学习，返回错题本后恢复主导航
  ---
  duration_ms: 2940.886792
  type: 'test'
  ...
# Subtest: 核对后的 guide 自动生成一次学习地图，delta 在地图内展示，恢复缓存不再请求
ok 93 - 核对后的 guide 自动生成一次学习地图，delta 在地图内展示，恢复缓存不再请求
  ---
  duration_ms: 767.046459
  type: 'test'
  ...
# Subtest: 拍题独立学习保存的几何图关系完整，直接恢复 1440
ok 94 - 拍题独立学习保存的几何图关系完整，直接恢复 1440
  ---
  duration_ms: 933.927958
  type: 'test'
  ...
# Subtest: 拍题独立学习保存的几何图关系完整，SSE完成后重载 390
ok 95 - 拍题独立学习保存的几何图关系完整，SSE完成后重载 390
  ---
  duration_ms: 871.784708
  type: 'test'
  ...
# Subtest: 已保存地图、本地未确认请求、待处理练习、历史和非 guide 不自动生成
ok 96 - 已保存地图、本地未确认请求、待处理练习、历史和非 guide 不自动生成
  ---
  duration_ms: 1766.922125
  type: 'test'
  ...
# Subtest: 读取失败不发地图请求，首次成功重试读取后才自动生成
ok 97 - 读取失败不发地图请求，首次成功重试读取后才自动生成
  ---
  duration_ms: 662.816125
  type: 'test'
  ...
# Subtest: 地图失败后保留显式重试，同步进度不循环自动发起
ok 98 - 地图失败后保留显式重试，同步进度不循环自动发起
  ---
  duration_ms: 721.047458
  type: 'test'
  ...
# Subtest: 主动停止地图、重试和离开页面均不会接受旧流的迟到结果
ok 99 - 主动停止地图、重试和离开页面均不会接受旧流的迟到结果
  ---
  duration_ms: 781.280042
  type: 'test'
  ...
# Subtest: 只隐藏首条准确默认介绍，真实历史与朗读原消息编号保留
ok 100 - 只隐藏首条准确默认介绍，真实历史与朗读原消息编号保留
  ---
  duration_ms: 1138.828417
  type: 'test'
  ...
# Subtest: 登录失效清除持久化会话并取消地图，不接受旧账号流结果
ok 101 - 登录失效清除持久化会话并取消地图，不接受旧账号流结果
  ---
  duration_ms: 711.605625
  type: 'test'
  ...
# Subtest: pending source can be checked immediately and keeps original loading while teacher waits
ok 102 - pending source can be checked immediately and keeps original loading while teacher waits
  ---
  duration_ms: 2358.581584
  type: 'test'
  ...
# Subtest: same revision reference refresh preserves checks and dirty text, a user save still clears checks
ok 103 - same revision reference refresh preserves checks and dirty text, a user save still clears checks
  ---
  duration_ms: 1601.470875
  type: 'test'
  ...
# Subtest: a same revision complete reference can be collected without a source edit
ok 104 - a same revision complete reference can be collected without a source edit
  ---
  duration_ms: 1647.463375
  type: 'test'
  ...
# Subtest: final learning after title edit accepts source-ready recheck and reuses answer-only work
ok 105 - final learning after title edit accepts source-ready recheck and reuses answer-only work
  ---
  duration_ms: 728.598208
  type: 'test'
  ...
# Subtest: final learning after userAnswer edit accepts source-ready recheck and reuses answer-only work
ok 106 - final learning after userAnswer edit accepts source-ready recheck and reuses answer-only work
  ---
  duration_ms: 857.163584
  type: 'test'
  ...
# Subtest: a delayed old batch poll is single-flight and cannot replace the newly selected batch
ok 107 - a delayed old batch poll is single-flight and cannot replace the newly selected batch
  ---
  duration_ms: 2991.9895
  type: 'test'
  ...
# Subtest: a final collection edit rechecks the complete source and lets the same collect action wait for its reference
ok 108 - a final collection edit rechecks the complete source and lets the same collect action wait for its reference
  ---
  duration_ms: 818.769875
  type: 'test'
  ...
# Subtest: a cancelled navigation resumes current reference polling
ok 109 - a cancelled navigation resumes current reference polling
  ---
  duration_ms: 1607.63625
  type: 'test'
  ...
# Subtest: phone camera stays open when a pending reference poll returns and later completes
ok 110 - phone camera stays open when a pending reference poll returns and later completes
  ---
  duration_ms: 2814.413584
  type: 'test'
  ...
# Subtest: failed reference keeps unedited collection disabled but a source edit can use the original final action
ok 111 - failed reference keeps unedited collection disabled but a source edit can use the original final action
  ---
  duration_ms: 1681.700708
  type: 'test'
  ...
# Subtest: pending reference starts collection immediately and keeps original loading until it completes
ok 112 - pending reference starts collection immediately and keeps original loading until it completes
  ---
  duration_ms: 2874.416167
  type: 'test'
  ...
# Subtest: running reference starts collection immediately and keeps original loading until it completes
ok 113 - running reference starts collection immediately and keeps original loading until it completes
  ---
  duration_ms: 2852.872459
  type: 'test'
  ...
# Subtest: pending collection reference failure reports zero saved and keeps the original question available
ok 114 - pending collection reference failure reports zero saved and keeps the original question available
  ---
  duration_ms: 768.272667
  type: 'test'
  ...
# Subtest: cancelled, unsolvable and missing reference tasks keep unedited collection disabled
ok 115 - cancelled, unsolvable and missing reference tasks keep unedited collection disabled
  ---
  duration_ms: 4780.264
  type: 'test'
  ...
# Subtest: new WrongBook capture defaults to solving before and after choosing a notebook
ok 116 - new WrongBook capture defaults to solving before and after choosing a notebook
  ---
  duration_ms: 949.421625
  type: 'test'
  ...
# Subtest: WrongBook notebook survives teacher upload and collection selected
ok 117 - WrongBook notebook survives teacher upload and collection selected
  ---
  duration_ms: 1154.023125
  type: 'test'
  ...
# Subtest: WrongBook notebook survives teacher upload and collection unselected
ok 118 - WrongBook notebook survives teacher upload and collection unselected
  ---
  duration_ms: 1098.033542
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification desktop
ok 119 - two-entry acquisition and explicit verification desktop
  ---
  duration_ms: 1391.375709
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification mobile
ok 120 - two-entry acquisition and explicit verification mobile
  ---
  duration_ms: 1626.299042
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification teacher-desktop
ok 121 - two-entry acquisition and explicit verification teacher-desktop
  ---
  duration_ms: 1093.574334
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification teacher-mobile
ok 122 - two-entry acquisition and explicit verification teacher-mobile
  ---
  duration_ms: 1381.189375
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification manual-desktop
ok 123 - two-entry acquisition and explicit verification manual-desktop
  ---
  duration_ms: 1121.190083
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification manual-mobile
ok 124 - two-entry acquisition and explicit verification manual-mobile
  ---
  duration_ms: 1123.375542
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification single-desktop
ok 125 - two-entry acquisition and explicit verification single-desktop
  ---
  duration_ms: 1110.769875
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification single-mobile
ok 126 - two-entry acquisition and explicit verification single-mobile
  ---
  duration_ms: 1135.463416
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification incomplete-desktop
ok 127 - two-entry acquisition and explicit verification incomplete-desktop
  ---
  duration_ms: 1202.050417
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification incomplete-mobile
ok 128 - two-entry acquisition and explicit verification incomplete-mobile
  ---
  duration_ms: 1226.23225
  type: 'test'
  ...
# Subtest: single uploaded question recognizes automatically and enters the independent learning route only after review
ok 129 - single uploaded question recognizes automatically and enters the independent learning route only after review
  ---
  duration_ms: 1016.16275
  type: 'test'
  ...
# Subtest: all upload sources restore the same learning session before collection
ok 130 - all upload sources restore the same learning session before collection
  ---
  duration_ms: 6838.144709
  type: 'test'
  ...
# Subtest: all upload sources restore the same learning session after collection
ok 131 - all upload sources restore the same learning session after collection
  ---
  duration_ms: 7600.698667
  type: 'test'
  ...
# Subtest: automatic crop layout desktop 1 images
ok 132 - automatic crop layout desktop 1 images
  ---
  duration_ms: 1324.753875
  type: 'test'
  ...
# Subtest: automatic crop layout desktop 3 images
ok 133 - automatic crop layout desktop 3 images
  ---
  duration_ms: 1583.995834
  type: 'test'
  ...
# Subtest: automatic crop layout mobile 1 images
ok 134 - automatic crop layout mobile 1 images
  ---
  duration_ms: 1409.8025
  type: 'test'
  ...
# Subtest: automatic crop layout mobile 3 images
ok 135 - automatic crop layout mobile 3 images
  ---
  duration_ms: 1748.39225
  type: 'test'
  ...
# Subtest: synthetic geometry source survives recognition, editing and original study 1440
ok 136 - synthetic geometry source survives recognition, editing and original study 1440
  ---
  duration_ms: 846.282542
  type: 'test'
  ...
# Subtest: synthetic geometry source survives recognition, editing and original study 390
ok 137 - synthetic geometry source survives recognition, editing and original study 390
  ---
  duration_ms: 920.028709
  type: 'test'
  ...
# Subtest: synthetic chart source survives recognition, editing and original study 1440
ok 138 - synthetic chart source survives recognition, editing and original study 1440
  ---
  duration_ms: 821.502833
  type: 'test'
  ...
# Subtest: synthetic chart source survives recognition, editing and original study 390
ok 139 - synthetic chart source survives recognition, editing and original study 390
  ---
  duration_ms: 972.953708
  type: 'test'
  ...
# Subtest: synthetic geometry source survives recognition, editing and original study 390 missing essential diagram
ok 140 - synthetic geometry source survives recognition, editing and original study 390 missing essential diagram
  ---
  duration_ms: 579.657416
  type: 'test'
  ...
# Subtest: simple photo review teacher 320x700
ok 141 - simple photo review teacher 320x700
  ---
  duration_ms: 814.611875
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844
ok 142 - simple photo review teacher 390x844
  ---
  duration_ms: 843.840416
  type: 'test'
  ...
# Subtest: simple photo review teacher 667x375
ok 143 - simple photo review teacher 667x375
  ---
  duration_ms: 744.498209
  type: 'test'
  ...
# Subtest: simple photo review teacher 1440x900
ok 144 - simple photo review teacher 1440x900
  ---
  duration_ms: 840.878917
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 missing material remains blocked
ok 145 - simple photo review teacher 390x844 missing material remains blocked
  ---
  duration_ms: 622.599083
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 missing model evidence remains blocked
ok 146 - simple photo review teacher 390x844 missing model evidence remains blocked
  ---
  duration_ms: 705.945542
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 edited recheck changed cannot infer confirmation
ok 147 - simple photo review teacher 390x844 edited recheck changed cannot infer confirmation
  ---
  duration_ms: 702.9245
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 edited recheck incomplete cannot infer confirmation
ok 148 - simple photo review teacher 390x844 edited recheck incomplete cannot infer confirmation
  ---
  duration_ms: 741.854834
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 edited recheck failed cannot infer confirmation
ok 149 - simple photo review teacher 390x844 edited recheck failed cannot infer confirmation
  ---
  duration_ms: 775.163083
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 edited recheck rejected cannot infer confirmation
ok 150 - simple photo review teacher 390x844 edited recheck rejected cannot infer confirmation
  ---
  duration_ms: 825.138709
  type: 'test'
  ...
# Subtest: simple photo review collect 320x700
ok 151 - simple photo review collect 320x700
  ---
  duration_ms: 767.609083
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844
ok 152 - simple photo review collect 390x844
  ---
  duration_ms: 786.793042
  type: 'test'
  ...
# Subtest: simple photo review collect 667x375
ok 153 - simple photo review collect 667x375
  ---
  duration_ms: 712.467917
  type: 'test'
  ...
# Subtest: simple photo review collect 1440x900
ok 154 - simple photo review collect 1440x900
  ---
  duration_ms: 798.080083
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 missing material remains blocked
ok 155 - simple photo review collect 390x844 missing material remains blocked
  ---
  duration_ms: 720.646459
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 missing model evidence remains blocked
ok 156 - simple photo review collect 390x844 missing model evidence remains blocked
  ---
  duration_ms: 706.883125
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 edited recheck changed cannot infer confirmation
ok 157 - simple photo review collect 390x844 edited recheck changed cannot infer confirmation
  ---
  duration_ms: 722.541084
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 edited recheck incomplete cannot infer confirmation
ok 158 - simple photo review collect 390x844 edited recheck incomplete cannot infer confirmation
  ---
  duration_ms: 765.069084
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 edited recheck failed cannot infer confirmation
ok 159 - simple photo review collect 390x844 edited recheck failed cannot infer confirmation
  ---
  duration_ms: 751.183541
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 edited recheck rejected cannot infer confirmation
ok 160 - simple photo review collect 390x844 edited recheck rejected cannot infer confirmation
  ---
  duration_ms: 873.837084
  type: 'test'
  ...
# Subtest: one final collection action saves every dirty text before rechecking selected questions complete
ok 161 - one final collection action saves every dirty text before rechecking selected questions complete
  ---
  duration_ms: 799.614375
  type: 'test'
  ...
# Subtest: one final collection action saves every dirty text before rechecking selected questions second-incomplete
not ok 162 - one final collection action saves every dirty text before rechecking selected questions second-incomplete
  ---
  duration_ms: 8718.199042
  type: 'test'
  location: '/private/tmp/xiangyang-source-first-pr/frontend/test/photo-two-entry.browser.integration.spec.mjs:714:79'
  failureType: 'testCodeFailure'
  error: 'Waiting failed: 8000ms exceeded'
  code: 'ERR_TEST_FAILURE'
  stack: |-
    new WaitTask (file:///private/tmp/xiangyang-source-first-pr/frontend/node_modules/puppeteer-core/lib/puppeteer/common/WaitTask.js:46:34)
    IsolatedWorld.waitForFunction (file:///private/tmp/xiangyang-source-first-pr/frontend/node_modules/puppeteer-core/lib/puppeteer/api/Realm.js:49:26)
    CdpFrame.waitForFunction (file:///private/tmp/xiangyang-source-first-pr/frontend/node_modules/puppeteer-core/lib/puppeteer/api/Frame.js:580:43)
    CdpFrame.<anonymous> (file:///private/tmp/xiangyang-source-first-pr/frontend/node_modules/puppeteer-core/lib/puppeteer/util/decorators.js:101:27)
    CdpPage.waitForFunction (file:///private/tmp/xiangyang-source-first-pr/frontend/node_modules/puppeteer-core/lib/puppeteer/api/Page.js:1447:37)
    TestContext.<anonymous> (file:///private/tmp/xiangyang-source-first-pr/frontend/test/photo-two-entry.browser.integration.spec.mjs:775:15)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
# Subtest: one final collection action saves every dirty text before rechecking selected questions second-unselected
ok 163 - one final collection action saves every dirty text before rechecking selected questions second-unselected
  ---
  duration_ms: 920.62625
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 320 selected
ok 164 - compact collection keeps notebook and durable receipt 320 selected
  ---
  duration_ms: 1002.678291
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 390 selected
ok 165 - compact collection keeps notebook and durable receipt 390 selected
  ---
  duration_ms: 1225.635542
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 430 selected
ok 166 - compact collection keeps notebook and durable receipt 430 selected
  ---
  duration_ms: 1064.033375
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 1024 selected
ok 167 - compact collection keeps notebook and durable receipt 1024 selected
  ---
  duration_ms: 1170.782333
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 1440 selected
ok 168 - compact collection keeps notebook and durable receipt 1440 selected
  ---
  duration_ms: 938.020917
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 390 partial
ok 169 - compact collection keeps notebook and durable receipt 390 partial
  ---
  duration_ms: 819.409917
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 390 all
ok 170 - compact collection keeps notebook and durable receipt 390 all
  ---
  duration_ms: 798.261708
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 390 read-failed
ok 171 - compact collection keeps notebook and durable receipt 390 read-failed
  ---
  duration_ms: 1130.020958
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 1440x600
ok 172 - multi-question review scroll reaches editing and collection 1440x600
  ---
  duration_ms: 1953.1655
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 1024x768
ok 173 - multi-question review scroll reaches editing and collection 1024x768
  ---
  duration_ms: 1846.433458
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 320x700
ok 174 - multi-question review scroll reaches editing and collection 320x700
  ---
  duration_ms: 1491.707542
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 390x844
ok 175 - multi-question review scroll reaches editing and collection 390x844
  ---
  duration_ms: 1732.999209
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 430x844
ok 176 - multi-question review scroll reaches editing and collection 430x844
  ---
  duration_ms: 1503.034958
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 667x375
ok 177 - multi-question review scroll reaches editing and collection 667x375
  ---
  duration_ms: 1560.597334
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 390x844 smart-blue
ok 178 - multi-question review scroll reaches editing and collection 390x844 smart-blue
  ---
  duration_ms: 1752.323292
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 1024x768 smart-blue
ok 179 - multi-question review scroll reaches editing and collection 1024x768 smart-blue
  ---
  duration_ms: 1746.707083
  type: 'test'
  ...
# Subtest: photo wait state: an in-flight upload is not a failure; rejected upload retries the same receipt
ok 180 - photo wait state: an in-flight upload is not a failure; rejected upload retries the same receipt
  ---
  duration_ms: 947.537
  type: 'test'
  ...
# Subtest: photo wait state: delayed locating already shows the uploaded original, page count and its own progress
ok 181 - photo wait state: delayed locating already shows the uploaded original, page count and its own progress
  ---
  duration_ms: 852.791459
  type: 'test'
  ...
# Subtest: photo wait state: delayed recognition describes the active question as recognizing
ok 182 - photo wait state: delayed recognition describes the active question as recognizing
  ---
  duration_ms: 598.415416
  type: 'test'
  ...
# Subtest: photo wait state: recognition success followed by batch-read failure retries only the canonical read
ok 183 - photo wait state: recognition success followed by batch-read failure retries only the canonical read
  ---
  duration_ms: 713.280333
  type: 'test'
  ...
# Subtest: photo wait state: an open leave dialog unlocks after recognition succeeds but batch synchronization fails
ok 184 - photo wait state: an open leave dialog unlocks after recognition succeeds but batch synchronization fails
  ---
  duration_ms: 717.516875
  type: 'test'
  ...
# Subtest: pointing at a user-edited question preserves recognition provenance
ok 185 - pointing at a user-edited question preserves recognition provenance
  ---
  duration_ms: 864.64725
  type: 'test'
  ...
# Subtest: final collection verification retries the original unknown receipt
ok 186 - final collection verification retries the original unknown receipt
  ---
  duration_ms: 639.0085
  type: 'test'
  ...
# Subtest: final collection verification reloads a changed version before creating a new receipt
ok 187 - final collection verification reloads a changed version before creating a new receipt
  ---
  duration_ms: 716.990458
  type: 'test'
  ...
# Subtest: 指定教材和单元从原书顺序入口学习，复习独立且首次学习不能跳词
ok 188 - 指定教材和单元从原书顺序入口学习，复习独立且首次学习不能跳词
  ---
  duration_ms: 759.811375
  type: 'test'
  ...
# Subtest: 失效轮次等待修订后从明确恢复按钮进入后继轮次，暂停刷新仍保留新轮范围 · garden
ok 189 - 失效轮次等待修订后从明确恢复按钮进入后继轮次，暂停刷新仍保留新轮范围 · garden
  ---
  duration_ms: 829.994792
  type: 'test'
  ...
# Subtest: 失效轮次等待修订后从明确恢复按钮进入后继轮次，暂停刷新仍保留新轮范围 · smart-blue
ok 190 - 失效轮次等待修订后从明确恢复按钮进入后继轮次，暂停刷新仍保留新轮范围 · smart-blue
  ---
  duration_ms: 795.858542
  type: 'test'
  ...
# Subtest: 旧混合轮次只能明确继续原轮次，不能因切换到原序另开轮次
ok 191 - 旧混合轮次只能明确继续原轮次，不能因切换到原序另开轮次
  ---
  duration_ms: 598.188291
  type: 'test'
  ...
# Subtest: 正式入口可查看同模式暂停原轮次，显式继续前不恢复或另开轮次
ok 192 - 正式入口可查看同模式暂停原轮次，显式继续前不恢复或另开轮次
  ---
  duration_ms: 689.332292
  type: 'test'
  ...
# Subtest: 刷新保留原序轮次、单元、暂停状态和已保存选择
ok 193 - 刷新保留原序轮次、单元、暂停状态和已保存选择
  ---
  duration_ms: 719.500667
  type: 'test'
  ...
# Subtest: 无效教材单元在重新加载后仍明确报错，不回退到推荐教材或首单元
ok 194 - 无效教材单元在重新加载后仍明确报错，不回退到推荐教材或首单元
  ---
  duration_ms: 714.02475
  type: 'test'
  ...
# Subtest: 待发布教材仍可从独立复习入口学习当前已发布词，针对性请求保留指定单元
ok 195 - 待发布教材仍可从独立复习入口学习当前已发布词，针对性请求保留指定单元
  ---
  duration_ms: 579.727292
  type: 'test'
  ...
# Subtest: 跨单元复习题只改变题面单元，暂停和刷新仍保留轮次范围，恢复冲突不伪写继续
ok 196 - 跨单元复习题只改变题面单元，暂停和刷新仍保留轮次范围，恢复冲突不伪写继续
  ---
  duration_ms: 701.9905
  type: 'test'
  ...
# Subtest: 原序学习完成单元后进入下一待发布单元，不重新打开已完成单元
ok 197 - 原序学习完成单元后进入下一待发布单元，不重新打开已完成单元
  ---
  duration_ms: 779.354959
  type: 'test'
  ...
# Subtest: 教材词条查找控件受控 fixture：teacher 主题双端保留键盘、精确参数、清空和禁用
ok 198 - 教材词条查找控件受控 fixture：teacher 主题双端保留键盘、精确参数、清空和禁用
  ---
  duration_ms: 2405.278625
  type: 'test'
  ...
# Subtest: 教材词条查找控件受控 fixture：admin 主题双端保留键盘、精确参数、清空和禁用
ok 199 - 教材词条查找控件受控 fixture：admin 主题双端保留键盘、精确参数、清空和禁用
  ---
  duration_ms: 2277.359292
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：内容400 · 保存草稿
ok 200 - 整轮内容拒绝衔接受控 fixture：内容400 · 保存草稿
  ---
  duration_ms: 637.164417
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：内容400 · 新词提示
ok 201 - 整轮内容拒绝衔接受控 fixture：内容400 · 新词提示
  ---
  duration_ms: 595.466917
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：内容400 · 语境提示
ok 202 - 整轮内容拒绝衔接受控 fixture：内容400 · 语境提示
  ---
  duration_ms: 619.176959
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：内容400 · 辨义
ok 203 - 整轮内容拒绝衔接受控 fixture：内容400 · 辨义
  ---
  duration_ms: 600.398667
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：内容400 · 暂停
ok 204 - 整轮内容拒绝衔接受控 fixture：内容400 · 暂停
  ---
  duration_ms: 666.709792
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：内容400 · 继续
ok 205 - 整轮内容拒绝衔接受控 fixture：内容400 · 继续
  ---
  duration_ms: 597.972667
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：网络异常 · 保存草稿
ok 206 - 整轮内容拒绝衔接受控 fixture：网络异常 · 保存草稿
  ---
  duration_ms: 666.865375
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：网络异常 · 新词提示
ok 207 - 整轮内容拒绝衔接受控 fixture：网络异常 · 新词提示
  ---
  duration_ms: 607.180792
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：网络异常 · 语境提示
ok 208 - 整轮内容拒绝衔接受控 fixture：网络异常 · 语境提示
  ---
  duration_ms: 588.58
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：网络异常 · 辨义
ok 209 - 整轮内容拒绝衔接受控 fixture：网络异常 · 辨义
  ---
  duration_ms: 716.207709
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：网络异常 · 暂停
ok 210 - 整轮内容拒绝衔接受控 fixture：网络异常 · 暂停
  ---
  duration_ms: 659.214833
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：网络异常 · 继续
ok 211 - 整轮内容拒绝衔接受控 fixture：网络异常 · 继续
  ---
  duration_ms: 601.914417
  type: 'test'
  ...
# Subtest: 整轮拒绝并发保护 fixture：重读失败关闭旧卡并保留明确重试
ok 212 - 整轮拒绝并发保护 fixture：重读失败关闭旧卡并保留明确重试
  ---
  duration_ms: 1346.965
  type: 'test'
  ...
# Subtest: 整轮拒绝并发保护 fixture：首个草稿失效后停止旧卡后续排队写入
ok 213 - 整轮拒绝并发保护 fixture：首个草稿失效后停止旧卡后续排队写入
  ---
  duration_ms: 632.087959
  type: 'test'
  ...
# Subtest: 整轮拒绝并发保护 fixture：旧草稿迟到不改显式恢复的新轮次
ok 214 - 整轮拒绝并发保护 fixture：旧草稿迟到不改显式恢复的新轮次
  ---
  duration_ms: 1837.0025
  type: 'test'
  ...
# Subtest: 整轮拒绝并发保护 fixture：订正卡失效后不保留旧输入离开确认
ok 215 - 整轮拒绝并发保护 fixture：订正卡失效后不保留旧输入离开确认
  ---
  duration_ms: 750.670916
  type: 'test'
  ...
# Subtest: 整轮拒绝并发保护 fixture：确认离开后的旧草稿不能影响重入新页面
ok 216 - 整轮拒绝并发保护 fixture：确认离开后的旧草稿不能影响重入新页面
  ---
  duration_ms: 1583.604917
  type: 'test'
  ...
# Subtest: 页面读取并发保护 fixture：旧单元选择响应不能改写重入新轮次的 URL
ok 217 - 页面读取并发保护 fixture：旧单元选择响应不能改写重入新轮次的 URL
  ---
  duration_ms: 744.992333
  type: 'test'
  ...
# Subtest: 页面读取并发保护 fixture：完成页的旧开轮响应不能覆盖重入的新页面
ok 218 - 页面读取并发保护 fixture：完成页的旧开轮响应不能覆盖重入的新页面
  ---
  duration_ms: 774.287583
  type: 'test'
  ...
# Subtest: 错题教练去除折行改写的旧题，保留提示且可作答
ok 219 - 错题教练去除折行改写的旧题，保留提示且可作答
  ---
  duration_ms: 876.901542
  type: 'test'
  ...
# Subtest: 错题本 single_choice 题卡可操作，草稿与提交结果刷新不丢失
ok 220 - 错题本 single_choice 题卡可操作，草稿与提交结果刷新不丢失
  ---
  duration_ms: 813.648334
  type: 'test'
  ...
# Subtest: 错题本 fill_blank 题卡可操作，草稿与提交结果刷新不丢失
ok 221 - 错题本 fill_blank 题卡可操作，草稿与提交结果刷新不丢失
  ---
  duration_ms: 892.575166
  type: 'test'
  ...
# Subtest: 错题本的带图变式同时显示平行四边形图示和可作答题卡
ok 222 - 错题本的带图变式同时显示平行四边形图示和可作答题卡
  ---
  duration_ms: 552.521334
  type: 'test'
  ...
# Subtest: 完整解答题按正文展示，可通过对话作答并刷新恢复
ok 223 - 完整解答题按正文展示，可通过对话作答并刷新恢复
  ---
  duration_ms: 826.534083
  type: 'test'
  ...
# Subtest: 证明步骤分段加粗，桌面与手机均自然换行
ok 224 - 证明步骤分段加粗，桌面与手机均自然换行
  ---
  duration_ms: 571.517084
  type: 'test'
  ...
# Subtest: 损坏的题卡不会泄露协议或阻断继续对话
ok 225 - 损坏的题卡不会泄露协议或阻断继续对话
  ---
  duration_ms: 663.265417
  type: 'test'
  ...
# Subtest: 学习输入框自动增高，粘贴和拖图可预览移除，默认流式且不显示开关
ok 226 - 学习输入框自动增高，粘贴和拖图可预览移除，默认流式且不显示开关
  ---
  duration_ms: 703.492791
  type: 'test'
  ...
# Subtest: 错题学习地图显示保存的标准几何示意图
ok 227 - 错题学习地图显示保存的标准几何示意图
  ---
  duration_ms: 544.178458
  type: 'test'
  ...
# Subtest: 历史纯文字学习地图可补绘标准几何示意图
ok 228 - 历史纯文字学习地图可补绘标准几何示意图
  ---
  duration_ms: 603.268542
  type: 'test'
  ...
# Subtest: 代数题不显示不可用的补绘入口
ok 229 - 代数题不显示不可用的补绘入口
  ---
  duration_ms: 538.090542
  type: 'test'
  ...
# Subtest: 只有对话讲解的几何题不显示不可用的补绘入口
ok 230 - 只有对话讲解的几何题不显示不可用的补绘入口
  ---
  duration_ms: 580.070042
  type: 'test'
  ...
# Subtest: 空白地图的几何题不显示不可用的补绘入口
ok 231 - 空白地图的几何题不显示不可用的补绘入口
  ---
  duration_ms: 630.821833
  type: 'test'
  ...
# Subtest: 四步保留右侧下一步，操作区紧凑且桌面手机不溢出
ok 232 - 四步保留右侧下一步，操作区紧凑且桌面手机不溢出
  ---
  duration_ms: 801.769
  type: 'test'
  ...
# Subtest: 进入费曼主动开场，原讲解与未发送草稿仍可恢复
ok 233 - 进入费曼主动开场，原讲解与未发送草稿仍可恢复
  ---
  duration_ms: 717.680333
  type: 'test'
  ...
# Subtest: 首次进入变式直接出题
ok 234 - 首次进入变式直接出题
  ---
  duration_ms: 696.221416
  type: 'test'
  ...
# Subtest: 首次进入变式直接出题，失败请求历史不能阻断
ok 235 - 首次进入变式直接出题，失败请求历史不能阻断
  ---
  duration_ms: 844.439917
  type: 'test'
  ...
# Subtest: 返回已有变式不重复出题，再练一道沿用换题且保留旧题
ok 236 - 返回已有变式不重复出题，再练一道沿用换题且保留旧题
  ---
  duration_ms: 772.543958
  type: 'test'
  ...
# Subtest: 错题语音超限保留全文并禁止按钮和回车发送，缩短后恢复
ok 237 - 错题语音超限保留全文并禁止按钮和回车发送，缩短后恢复
  ---
  duration_ms: 1240.362125
  type: 'test'
  ...
# Subtest: 错题教练按住空格录音，松开经真实 multipart 上传回填草稿
ok 238 - 错题教练按住空格录音，松开经真实 multipart 上传回填草稿
  ---
  duration_ms: 3832.269333
  type: 'test'
  ...
# Subtest: 错题教练横屏手机触摸录音贴合输入区并回填草稿
ok 239 - 错题教练横屏手机触摸录音贴合输入区并回填草稿
  ---
  duration_ms: 1470.521167
  type: 'test'
  ...
# Subtest: 题卡提交接收前断网保留答案与空输入框，刷新可重试
ok 240 - 题卡提交接收前断网保留答案与空输入框，刷新可重试
  ---
  duration_ms: 737.214
  type: 'test'
  ...
# Subtest: 题卡提交接收前断网保留答案与原文字草稿，刷新可重试
ok 241 - 题卡提交接收前断网保留答案与原文字草稿，刷新可重试
  ---
  duration_ms: 799.002834
  type: 'test'
  ...
# Subtest: 题卡提交接收后中断保留答案与空输入框，刷新可重试
ok 242 - 题卡提交接收后中断保留答案与空输入框，刷新可重试
  ---
  duration_ms: 676.26125
  type: 'test'
  ...
# Subtest: 题卡提交接收后中断保留答案与原文字草稿，刷新可重试
ok 243 - 题卡提交接收后中断保留答案与原文字草稿，刷新可重试
  ---
  duration_ms: 803.720209
  type: 'test'
  ...
# Subtest: 旧版本遗留的内部题卡草稿不会在刷新或切换步骤时泄露
ok 244 - 旧版本遗留的内部题卡草稿不会在刷新或切换步骤时泄露
  ---
  duration_ms: 754.257291
  type: 'test'
  ...
# Subtest: 快捷提示断网时保留原有文字重试方式
ok 245 - 快捷提示断网时保留原有文字重试方式
  ---
  duration_ms: 728.363125
  type: 'test'
  ...
# Subtest: 拍题四步复用语音模块，连续空格录音回填草稿并仅手动发送
ok 246 - 拍题四步复用语音模块，连续空格录音回填草稿并仅手动发送
  ---
  duration_ms: 4139.71675
  type: 'test'
  ...
# Subtest: 拍题显式语音入口从按钮录音追加草稿，短按不录音且仅手动发送
ok 247 - 拍题显式语音入口从按钮录音追加草稿，短按不录音且仅手动发送
  ---
  duration_ms: 1687.4115
  type: 'test'
  ...
# Subtest: 拍题显式语音按钮在双主题手机、电脑和横屏常驻，按住后回填
ok 248 - 拍题显式语音按钮在双主题手机、电脑和横屏常驻，按住后回填
  ---
  duration_ms: 6986.85875
  type: 'test'
  ...
# Subtest: 拍题语音按钮转写禁用失焦不会取消已完成录音
ok 249 - 拍题语音按钮转写禁用失焦不会取消已完成录音
  ---
  duration_ms: 1384.424041
  type: 'test'
  ...
# Subtest: 拍题显式语音按钮取消、切阶段和离页均不上传旧录音
ok 250 - 拍题显式语音按钮取消、切阶段和离页均不上传旧录音
  ---
  duration_ms: 2135.398333
  type: 'test'
  ...
# Subtest: 拍题显式语音入口在加载、不可用、忙和历史状态仍可见且禁用
ok 251 - 拍题显式语音入口在加载、不可用、忙和历史状态仍可见且禁用
  ---
  duration_ms: 3019.340083
  type: 'test'
  ...
# Subtest: 拍题四步长按回填，录音中切换阶段取消并保留原阶段草稿
ok 252 - 拍题四步长按回填，录音中切换阶段取消并保留原阶段草稿
  ---
  duration_ms: 1592.982334
  type: 'test'
  ...
# Subtest: 拍题语音超过4000字保留全文、阻止发送，缩短后恢复
ok 253 - 拍题语音超过4000字保留全文、阻止发送，缩短后恢复
  ---
  duration_ms: 1135.080834
  type: 'test'
  ...
# Subtest: 拍题学习补齐原记录英文朗读与粘贴拖入图片，双端保持主操作可见
ok 254 - 拍题学习补齐原记录英文朗读与粘贴拖入图片，双端保持主操作可见
  ---
  duration_ms: 756.323917
  type: 'test'
  ...
# Subtest: 拍题语音连接失败可直接重试恢复，原文字草稿不丢失
ok 255 - 拍题语音连接失败可直接重试恢复，原文字草稿不丢失
  ---
  duration_ms: 621.463583
  type: 'test'
  ...
# Subtest: 学习地图 done 无需 EOF 即结束等待，刷新只读已保存结果
ok 256 - 学习地图 done 无需 EOF 即结束等待，刷新只读已保存结果
  ---
  duration_ms: 1500.325959
  type: 'test'
  ...
# Subtest: 版本冲突保留草稿，手动重试复用命令身份且不重复写入
ok 257 - 版本冲突保留草稿，手动重试复用命令身份且不重复写入
  ---
  duration_ms: 709.649583
  type: 'test'
  ...
# Subtest: 错题聊天将受控 geometry 回复渲染为图示
ok 258 - 错题聊天将受控 geometry 回复渲染为图示
  ---
  duration_ms: 650.952792
  type: 'test'
  ...
# Subtest: 聊天停止释放连接，重试复用身份，切换步骤保留服务端记录
ok 259 - 聊天停止释放连接，重试复用身份，切换步骤保留服务端记录
  ---
  duration_ms: 1424.061416
  type: 'test'
  ...
# Subtest: 超时中止连接并保留 pending，退出页面同样释放流
ok 260 - 超时中止连接并保留 pending，退出页面同样释放流
  ---
  duration_ms: 1585.393959
  type: 'test'
  ...
# Subtest: 题卡两端显示真实知识点，手机两列桌面自适应，点题仍看原详情
ok 261 - 题卡两端显示真实知识点，手机两列桌面自适应，点题仍看原详情
  ---
  duration_ms: 1483.948542
  type: 'test'
  ...
# Subtest: 一个下拉框选择与搜索错题本，搜索不改变题目范围，底部新建，两端无溢出
ok 262 - 一个下拉框选择与搜索错题本，搜索不改变题目范围，底部新建，两端无溢出
  ---
  duration_ms: 3278.734791
  type: 'test'
  ...
# Subtest: 手机新建本保留失败输入，刷新后按本查看，点题先详情再学习
ok 263 - 手机新建本保留失败输入，刷新后按本查看，点题先详情再学习
  ---
  duration_ms: 2866.916584
  type: 'test'
  ...
# Subtest: 错题本学习地图和教练英文一键朗读，中文/未完成回复无按钮，切阶段停止
ok 264 - 错题本学习地图和教练英文一键朗读，中文/未完成回复无按钮，切阶段停止
  ---
  duration_ms: 1186.350833
  type: 'test'
  ...
1..264
# tests 264
# suites 0
# pass 263
# fail 1
# cancelled 0
# skipped 0
# todo 0
# duration_ms 326997.294208
````
<!-- END RAW .runtime/source-first-4938b547-evidence/failed-final-ci/browser.log -->

</details>

<details>
<summary>.runtime/source-first-4938b547-evidence/failed-final-ci/plan.json（3833 bytes；RAW）</summary>

<!-- BEGIN RAW .runtime/source-first-4938b547-evidence/failed-final-ci/plan.json -->
````json
{"scope":"partial","components":["backend-student-learning","frontend-student-learning"],"base":"ca618f5694c2e4ccaa21d3178d13bc34d3f424a2","source":"local","files":["PROJECT_LOG.md","PROJECT_STATUS.md","backend/test/photo-source-first.postgres.integration.spec.ts","docs/acceptance/photo-study-latency/source-first-final-ci-photo-locating-1024-garden.png","docs/acceptance/photo-study-latency/source-first-final-ci-photo-locating-1024-smart-blue.png","docs/acceptance/photo-study-latency/source-first-final-ci-photo-locating-1440-garden.png","docs/acceptance/photo-study-latency/source-first-final-ci-photo-locating-1440-smart-blue.png","docs/acceptance/photo-study-latency/source-first-final-ci-photo-locating-320-garden.png","docs/acceptance/photo-study-latency/source-first-final-ci-photo-locating-320-smart-blue.png","docs/acceptance/photo-study-latency/source-first-final-ci-photo-locating-390-garden.png","docs/acceptance/photo-study-latency/source-first-final-ci-photo-locating-390-smart-blue.png","docs/acceptance/photo-study-latency/source-first-final-ci-photo-locating-430-garden.png","docs/acceptance/photo-study-latency/source-first-final-ci-photo-locating-430-smart-blue.png","docs/acceptance/photo-study-latency/source-first-final-ci-photo-session-1024-garden.png","docs/acceptance/photo-study-latency/source-first-final-ci-photo-session-1024-smart-blue.png","docs/acceptance/photo-study-latency/source-first-final-ci-photo-session-1440-garden.png","docs/acceptance/photo-study-latency/source-first-final-ci-photo-session-1440-smart-blue.png","docs/acceptance/photo-study-latency/source-first-final-ci-photo-session-320-garden.png","docs/acceptance/photo-study-latency/source-first-final-ci-photo-session-320-smart-blue.png","docs/acceptance/photo-study-latency/source-first-final-ci-photo-session-390-garden.png","docs/acceptance/photo-study-latency/source-first-final-ci-photo-session-390-smart-blue.png","docs/acceptance/photo-study-latency/source-first-final-ci-photo-session-430-garden.png","docs/acceptance/photo-study-latency/source-first-final-ci-photo-session-430-smart-blue.png","docs/acceptance/photo-study-latency/source-first-independent-review-20261007.md","docs/acceptance/photo-study-latency/source-first-production-20261007-evidence-a.md","docs/acceptance/photo-study-latency/source-first-production-20261007-evidence-b.md","docs/acceptance/photo-study-latency/source-first-production-20261007-evidence-c.md","docs/acceptance/photo-study-latency/source-first-production-20261007-evidence-d.md","docs/acceptance/photo-study-latency/source-first-production-20261007-evidence.md","docs/acceptance/photo-study-latency/source-first-production-20261007.md","docs/acceptance/photo-study-latency/source-first-production-ci-evidence.md","docs/acceptance/photo-study-latency/source-first-production-input-01-factorization.png","docs/acceptance/photo-study-latency/source-first-production-input-02-geometry.png","docs/acceptance/photo-study-latency/source-first-production-input-03-three-questions.png","docs/acceptance/photo-study-latency/source-first-production-input-04-fraction-equation.png","docs/acceptance/photo-study-latency/source-first-production-input-05-percent-profit.png","docs/acceptance/photo-study-latency/source-first-production-input-06-probability.png","docs/acceptance/photo-study-latency/source-first-production-input-07-simultaneous-equations.png","docs/acceptance/photo-study-latency/source-first-production-input-08-linear-function.png","docs/acceptance/photo-study-latency/source-first-production-input-09-sector-geometry.png","docs/acceptance/photo-study-latency/source-first-production-input-10-multiple-choice.png","frontend/src/components/photo-study/PhotoBatchReview.vue","frontend/src/views/student/PhotoStudy.vue","frontend/test/photo-source-first.browser.integration.spec.mjs"]}
````
<!-- END RAW .runtime/source-first-4938b547-evidence/failed-final-ci/plan.json -->

</details>

<details>
<summary>.runtime/source-first-4938b547-evidence/failed-final-ci/summary.txt（257 bytes；RAW）</summary>

<!-- BEGIN RAW .runtime/source-first-4938b547-evidence/failed-final-ci/summary.txt -->
````text
PASS repository-safety
PASS install-backend
PASS install-frontend
PASS prisma
PASS photo-study-migration
PASS backend-student-learning
PASS backend-build
PASS install-frontend
PASS frontend-student-learning
PASS frontend-build
FAIL student-learning-browser
````
<!-- END RAW .runtime/source-first-4938b547-evidence/failed-final-ci/summary.txt -->

</details>

<details>
<summary>.runtime/source-first-4938b547-evidence/failed-final-ci/snapshot.json（1538 bytes；RAW）</summary>

<!-- BEGIN RAW .runtime/source-first-4938b547-evidence/failed-final-ci/snapshot.json -->
````json
[
  {
    "source": "artifacts/core-learning/browser.log",
    "snapshot": ".runtime/source-first-4938b547-evidence/failed-final-ci/browser.log",
    "sha256": "44973afc22e5727cc176d7b07324fd5a5ca4833d4dc09f7228a6b474448e985d",
    "bytes": 59410,
    "sourceMtimeNs": 1791386944865059179
  },
  {
    "source": "artifacts/core-learning/browser.json",
    "snapshot": ".runtime/source-first-4938b547-evidence/failed-final-ci/browser.json",
    "sha256": "ec8684e0f4b57a0cf7f3c6941a884697faf13ec1c67961b188f6e2b54edcddac",
    "bytes": 172,
    "sourceMtimeNs": 1791386944865380848
  },
  {
    "source": ".runtime/local-ci/20261007-232034-80666/plan.json",
    "snapshot": ".runtime/source-first-4938b547-evidence/failed-final-ci/plan.json",
    "sha256": "2241085d8df939deb0e45ebc44313e4a4b78bb361c03d5dc428777dd9bf66d1e",
    "bytes": 3833,
    "sourceMtimeNs": 1791386434784768629
  },
  {
    "source": ".runtime/local-ci/20261007-232034-80666/summary.txt",
    "snapshot": ".runtime/source-first-4938b547-evidence/failed-final-ci/summary.txt",
    "sha256": "85be3ceabaeef7274f67460c57087cee032d267e872f964653c0d2a1c1ee83d2",
    "bytes": 257,
    "sourceMtimeNs": 1791386944876373352
  },
  {
    "source": ".runtime/local-ci/20261007-232034-80666/student-learning-browser.log",
    "snapshot": ".runtime/source-first-4938b547-evidence/failed-final-ci/student-learning-browser.log",
    "sha256": "9515fa6cbd33abafe943621398144745ecb0c0dba5e7919edeb802bb51c466ef",
    "bytes": 59573,
    "sourceMtimeNs": 1791386944866097937
  }
]
````
<!-- END RAW .runtime/source-first-4938b547-evidence/failed-final-ci/snapshot.json -->

</details>

<details>
<summary>.runtime/source-first-4938b547-evidence/failed-case-repro.log（401 bytes；RAW）</summary>

<!-- BEGIN RAW .runtime/source-first-4938b547-evidence/failed-case-repro.log -->
````text
TAP version 13
# Subtest: one final collection action saves every dirty text before rechecking selected questions second-incomplete
ok 1 - one final collection action saves every dirty text before rechecking selected questions second-incomplete
  ---
  duration_ms: 1269.463
  type: 'test'
  ...
1..1
# tests 1
# suites 0
# pass 1
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 1375.206833
````
<!-- END RAW .runtime/source-first-4938b547-evidence/failed-case-repro.log -->

</details>

<details>
<summary>.runtime/source-first-4938b547-evidence/diagnostic-case.mjs（12574 bytes；RAW）</summary>

<!-- BEGIN RAW .runtime/source-first-4938b547-evidence/diagnostic-case.mjs -->
````text
import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
const base = process.env.TEST_BASE_URL, chrome = process.env.CHROME_EXECUTABLE_PATH
const fixture = new URL('file:///private/tmp/xiangyang-source-first-pr/frontend/public/acceptance/wrong-question-upload-fixture.png')
const image = readFileSync(fixture), png = image.toString('base64')
import { createRequire } from 'node:module'
const require = createRequire('file:///private/tmp/xiangyang-source-first-pr/frontend/test/photo-two-entry.browser.integration.spec.mjs')
for (const outcome of ['second-incomplete']) test(`one final collection action saves every dirty text before rechecking selected questions ${outcome}`, { skip: !base || !chrome, timeout: 30000 }, async () => {
 const { default: puppeteer } = await import(require.resolve('puppeteer-core'))
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 let releaseImage
 const calls = [], handlerErrors = [], editedTitles = ['人工修正第 1 题：解方程 x + 3 = 8', '人工修正第 2 题：解方程 2x = 10']
 const candidates = [1, 2].map(n => ({ id: `dirty-c${n}`, revision: 1, status: 'ready', selected: true, sessionId: null, wrongQuestionId: null, error: null, verification: null, regions: [{ pageId: 'dirty-p1', role: 'stem', rect: { x: 80, y: 200 + n * 350, width: 860, height: 300 } }], card: { title: `第 ${n} 题：解方程 x + 3 = 8`, type: 'short_answer', subject: '数学', options: [], userAnswer: '4' }, recognitionEvidence: { complete: true, missing: [], answerStatus: 'readable', source: 'image' } }))
 const batch = { id: 'dirty-batch', revision: 1, contractVersion: 2, acquisitionStatus: 'ended', decisionRevision: 1, mode: 'collect', collectionStyle: 'batch', targetNotebookId: 7, status: 'draft', pages: [{ id: 'dirty-p1', order: 0, width: 1024, height: 1536 }], candidates }
 try {
  const page = await browser.newPage(); page.setDefaultTimeout(8000); await page.setViewport({ width: 390, height: 844 })
  await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'photo-dirty-fixture'); localStorage.setItem('xy-role', 'student') })
  await page.setRequestInterception(true)
  page.on('request', request => { void (async () => {
   const path = new URL(request.url()).pathname, method = request.method()
   if (!path.startsWith('/api/')) return request.continue()
   const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
   if (path === '/api/auth/me') return reply({ activeRole: 'student', availableRoles: ['student'] })
   if (path.endsWith('/wrong-question-notebooks')) return reply([{ id: 7, name: '数学', count: 0 }])
   if (path.endsWith('/image')) { const send = () => request.respond({ status: 200, contentType: 'image/png', body: image }); if (process.env.DELAY_SOURCE_IMAGE) { releaseImage = send; return }; return send() }
   if (path.endsWith('/dirty-batch') && method === 'GET') return reply(batch)
   if (path.endsWith('/presentation')) { batch.viewState = JSON.parse(request.postData()).viewState; batch.revision++; return reply(batch) }
   const candidate = candidates.find(item => path.includes(`/candidates/${item.id}`))
   if (candidate && method === 'PATCH') {
    const body = JSON.parse(request.postData()); assert.equal(body.expectedRevision, candidate.revision)
    if (body.patch.card) {
     calls.push(`patch:${candidate.id}`); assert.equal(body.patch.card.title, editedTitles[candidates.indexOf(candidate)])
     Object.assign(candidate, { card: body.patch.card, status: 'located', recognitionEvidence: null, verification: null, referenceAnswer: null })
    } else { assert.deepEqual(body.patch, { selected: false }); calls.push(`select:${candidate.id}`); candidate.selected = false }
    candidate.revision++; batch.revision++; return reply(batch)
   }
   if (path.endsWith('/recognize')) {
    assert.ok(candidate?.selected, 'unselected edited cards are saved without invoking recognition')
    const body = JSON.parse(request.postData()); assert.equal(body.expectedRevision, candidate.revision); assert.equal(candidate.status, 'located')
    assert.deepEqual(candidates.map(item => item.card.title), editedTitles, 'both edits are saved before any model recheck begins')
    assert.equal(candidate.recognitionEvidence, null); assert.equal(candidate.verification, null); calls.push(`recognize:${candidate.id}`)
    const incomplete = outcome === 'second-incomplete' && candidate.id === 'dirty-c2'
    candidate.status = incomplete ? 'needs_review' : 'ready'; candidate.error = incomplete ? '测试：第二道修改题缺必要图表' : null
    candidate.recognitionEvidence = { complete: !incomplete, missing: incomplete ? ['必要图表'] : [], answerStatus: 'readable', source: 'user' }
    candidate.revision++; batch.revision++; return reply(candidate)
   }
   if (path.endsWith('/verify')) {
    assert.ok(candidates.filter(item => item.selected).every(item => item.status === 'ready' && item.recognitionEvidence?.complete), 'all selected edits must be rechecked before the first human verification is saved')
    const body = JSON.parse(request.postData()); assert.equal(body.expectedRevision, candidate.revision); assert.equal(body.expectedBatchRevision, batch.revision)
    assert.deepEqual(body.verification, { complete: true, structureConfirmed: true, missing: [], answerStatus: 'readable', source: 'user' })
    calls.push(`verify:${candidate.id}`); candidate.verification = body.verification; candidate.revision++; batch.revision++; return reply(batch)
   }
   if (path.endsWith('/collect')) {
    const selected = candidates.filter(item => item.selected), body = JSON.parse(request.postData())
    assert.equal(body.expectedBatchRevision, batch.revision); assert.equal(body.targetNotebookId, 7)
    assert.deepEqual(body.candidates, selected.map(item => ({ id: item.id, expectedRevision: item.revision })))
    assert.ok(selected.every(item => item.verification?.complete && item.verification.structureConfirmed))
    calls.push('collect'); selected.forEach((item, index) => { item.status = 'collected'; item.wrongQuestionId = 42 + index; item.revision++ }); batch.status = 'completed'; batch.revision++
    return reply(selected.map(item => ({ candidateId: item.id, wrongQuestionId: item.wrongQuestionId, error: null })))
   }
   if (path.endsWith('/teacher') || path.endsWith('/map/stream')) assert.fail('text edits and final collection cannot start learning')
   return reply([])
  })().catch(async error => { handlerErrors.push(error); if (!request.isInterceptResolutionHandled()) await request.respond({ status: 500, contentType: 'application/json', body: JSON.stringify({ code: 500, message: 'Fixture contract failed' }) }) }) })
  await page.goto(`${base}/student/photo-study?mode=collect&batch=dirty-batch&candidate=dirty-c1`)
  await page.waitForFunction(() => document.querySelectorAll('.candidate-summary').length === 2 && document.querySelectorAll('.candidate-detail').length === 1 && document.querySelector('.collection-primary')?.disabled === false)
  for (let index = 0; index < 2; index++) {
   const card = `.candidate-card:nth-child(${index + 1})`
   await page.click(`${card} .candidate-summary`); await page.waitForSelector(`${card}.active .correction-toggle`)
   await page.$eval(`${card} .correction-toggle`, button => button.scrollIntoView({ block: 'center', inline: 'nearest' }))
   const geometry = () => page.$eval(`${card} .correction-toggle`, button => { const rect=button.getBoundingClientRect(),footer=document.querySelector('.review-footer').getBoundingClientRect(),hit=document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2);return { top:rect.top,bottom:rect.bottom,footerTop:footer.top,innerHeight,disabled:button.disabled,hit:hit?.outerHTML,scroll:document.querySelector('.content-body').scrollTop,images:[...document.querySelectorAll('.original-panel img')].map(img=>({complete:img.complete,naturalHeight:img.naturalHeight})), text:button.textContent } })
   console.log('GEOMETRY_BEFORE', index, JSON.stringify(await geometry()))
   if (index === 0 && process.env.DELAY_SOURCE_IMAGE) { await releaseImage(); await page.waitForFunction(() => {const img=document.querySelector('.region-stage img');return img?.complete && img.naturalHeight>0}); await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))); console.log('GEOMETRY_AFTER_IMAGE', index, JSON.stringify(await geometry())) }

   try {
   await page.waitForFunction(selector => { const button = document.querySelector(selector), rect = button?.getBoundingClientRect(), footer = document.querySelector('.review-footer')?.getBoundingClientRect(); return button?.disabled === false && rect && footer && rect.top >= 0 && rect.bottom <= footer.top && rect.bottom <= innerHeight && button.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)) }, {}, `${card}.active .correction-toggle`)
   } catch (error) { console.log("FAILURE_STATE", index, JSON.stringify(await geometry()), JSON.stringify(calls)); await page.screenshot({path:"/private/tmp/xiangyang-source-first-pr/.runtime/source-first-4938b547-evidence/diagnostic-failure.png",fullPage:true}); throw error }
   await page.click(`${card} .correction-toggle`); await page.waitForSelector(`${card} .card-fields textarea`)
   await page.click(`${card} .card-fields textarea`); await page.$eval(`${card} .card-fields textarea`, textarea => textarea.select()); await page.keyboard.type(editedTitles[index])
   assert.equal(await page.$eval(`${card} .card-fields textarea`, textarea => textarea.value), editedTitles[index], 'each dirty draft contains the exact replacement before final confirmation')
   await page.waitForSelector('.save-status')
  }
  assert.deepEqual(calls, [], 'switching ordinary editors preserves both unsaved drafts without autosaving either')
  if (outcome === 'second-unselected') {
   const deselected = page.waitForResponse(response => response.request().method() === 'PATCH' && response.url().includes('/candidates/dirty-c2'))
   await page.click('.candidate-card:nth-child(2) .candidate-top input'); await deselected
   await page.waitForFunction(() => !document.querySelector('.candidate-card:nth-child(2) .candidate-top input')?.checked && document.querySelector('.review-footer button.primary')?.disabled === false)
  } else assert.equal(await page.$eval('.candidate-card:nth-child(2) .card-fields textarea', node => node === document.activeElement), true, 'one final action works while the second dirty editor still has focus')
  const prefix = outcome === 'second-unselected' ? ['select:dirty-c2'] : []
  assert.deepEqual(candidates.map(item => item.card.title), ['第 1 题：解方程 x + 3 = 8', '第 2 题：解方程 x + 3 = 8'], 'neither server card has been saved before the final action')
  await page.click('.review-footer button.primary')
  if (outcome === 'second-incomplete') {
   await page.waitForFunction(() => [...document.querySelectorAll('[role=alert]')].some(node => node.textContent.includes('第二道修改题缺必要图表')) && document.querySelector('.correction-toggle')?.disabled === false)
   assert.deepEqual(calls, ['patch:dirty-c1', 'patch:dirty-c2', 'recognize:dirty-c1', 'recognize:dirty-c2'], 'a failed second recheck prevents verification and collection of the first ready question')
   assert.ok(candidates.every(item => item.verification === null && item.wrongQuestionId === null))
  } else {
   const selectedIds = outcome === 'second-unselected' ? ['dirty-c1'] : ['dirty-c1', 'dirty-c2']
   await page.waitForFunction(count => document.querySelector('.collection-result')?.textContent.replace(/\s/g,'').includes(`已加入${count}题`), {}, selectedIds.length)
   assert.deepEqual(calls, [...prefix, 'patch:dirty-c1', 'patch:dirty-c2', ...selectedIds.map(id => `recognize:${id}`), ...selectedIds.map(id => `verify:${id}`), 'collect'], 'the single final click saves every draft serially, then rechecks and confirms only the original selection')
   if (outcome === 'second-unselected') { assert.equal(candidates[1].card.title, editedTitles[1]); assert.equal(candidates[1].status, 'located'); assert.equal(candidates[1].verification, null); assert.equal(candidates[1].wrongQuestionId, null) }
  }
  assert.deepEqual(handlerErrors, []); assert.equal(await page.$('.learning-map'), null)
 } finally { await browser.close() }
})


````
<!-- END RAW .runtime/source-first-4938b547-evidence/diagnostic-case.mjs -->

</details>

<details>
<summary>.runtime/source-first-4938b547-evidence/delayed-image-repro.log（2604 bytes；RAW）</summary>

<!-- BEGIN RAW .runtime/source-first-4938b547-evidence/delayed-image-repro.log -->
````text
TAP version 13
# GEOMETRY_BEFORE 0 {"top":553.765625,"bottom":597.765625,"footerTop":775,"innerHeight":844,"disabled":false,"hit":"<button data-v-fc3044af=\\"\\" type=\\"button\\" class=\\"correction-toggle\\" aria-expanded=\\"false\\">修改题目</button>","scroll":0,"images":[],"text":"修改题目"}
# GEOMETRY_AFTER_IMAGE 0 {"top":767.453125,"bottom":811.453125,"footerTop":775,"innerHeight":844,"disabled":false,"hit":"<button data-v-fc3044af=\\"\\" class=\\"primary collection-primary\\" type=\\"button\\">加入错题本（2道）</button>","scroll":0,"images":[{"complete":true,"naturalHeight":1536}],"text":"修改题目"}
# FAILURE_STATE 0 {"top":767.453125,"bottom":811.453125,"footerTop":775,"innerHeight":844,"disabled":false,"hit":"<button data-v-fc3044af=\\"\\" class=\\"primary collection-primary\\" type=\\"button\\">加入错题本（2道）</button>","scroll":0,"images":[{"complete":true,"naturalHeight":1536}],"text":"修改题目"} []
# Subtest: one final collection action saves every dirty text before rechecking selected questions second-incomplete
not ok 1 - one final collection action saves every dirty text before rechecking selected questions second-incomplete
  ---
  duration_ms: 9220.110666
  type: 'test'
  location: '/private/tmp/xiangyang-source-first-pr/.runtime/source-first-4938b547-evidence/diagnostic-case.mjs:10:46'
  failureType: 'testCodeFailure'
  error: 'Waiting failed: 8000ms exceeded'
  code: 'ERR_TEST_FAILURE'
  stack: |-
    new WaitTask (file:///private/tmp/xiangyang-source-first-pr/frontend/node_modules/puppeteer-core/lib/puppeteer/common/WaitTask.js:46:34)
    IsolatedWorld.waitForFunction (file:///private/tmp/xiangyang-source-first-pr/frontend/node_modules/puppeteer-core/lib/puppeteer/api/Realm.js:49:26)
    CdpFrame.waitForFunction (file:///private/tmp/xiangyang-source-first-pr/frontend/node_modules/puppeteer-core/lib/puppeteer/api/Frame.js:580:43)
    CdpFrame.<anonymous> (file:///private/tmp/xiangyang-source-first-pr/frontend/node_modules/puppeteer-core/lib/puppeteer/util/decorators.js:101:27)
    CdpPage.waitForFunction (file:///private/tmp/xiangyang-source-first-pr/frontend/node_modules/puppeteer-core/lib/puppeteer/api/Page.js:1447:37)
    TestContext.<anonymous> (file:///private/tmp/xiangyang-source-first-pr/.runtime/source-first-4938b547-evidence/diagnostic-case.mjs:77:15)
    async Test.run (node:internal/test_runner/test:1054:7)
    async startSubtestAfterBootstrap (node:internal/test_runner/harness:296:3)
  ...
1..1
# tests 1
# suites 0
# pass 0
# fail 1
# cancelled 0
# skipped 0
# todo 0
# duration_ms 9331.676958
````
<!-- END RAW .runtime/source-first-4938b547-evidence/delayed-image-repro.log -->

</details>

<details>
<summary>.runtime/source-first-4938b547-evidence/delayed-image-fixed.mjs（12435 bytes；RAW）</summary>

<!-- BEGIN RAW .runtime/source-first-4938b547-evidence/delayed-image-fixed.mjs -->
````text
import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
const base = process.env.TEST_BASE_URL, chrome = process.env.CHROME_EXECUTABLE_PATH
const fixture = new URL('file:///private/tmp/xiangyang-source-first-pr/frontend/public/acceptance/wrong-question-upload-fixture.png')
const image = readFileSync(fixture), png = image.toString('base64')
import { createRequire } from 'node:module'
const require = createRequire('file:///private/tmp/xiangyang-source-first-pr/frontend/test/photo-two-entry.browser.integration.spec.mjs')
for (const outcome of ['second-incomplete']) test(`one final collection action saves every dirty text before rechecking selected questions ${outcome}`, { skip: !base || !chrome, timeout: 30000 }, async () => {
 const { default: puppeteer } = await import(require.resolve('puppeteer-core'))
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 let releaseImage
 const calls = [], handlerErrors = [], editedTitles = ['人工修正第 1 题：解方程 x + 3 = 8', '人工修正第 2 题：解方程 2x = 10']
 const candidates = [1, 2].map(n => ({ id: `dirty-c${n}`, revision: 1, status: 'ready', selected: true, sessionId: null, wrongQuestionId: null, error: null, verification: null, regions: [{ pageId: 'dirty-p1', role: 'stem', rect: { x: 80, y: 200 + n * 350, width: 860, height: 300 } }], card: { title: `第 ${n} 题：解方程 x + 3 = 8`, type: 'short_answer', subject: '数学', options: [], userAnswer: '4' }, recognitionEvidence: { complete: true, missing: [], answerStatus: 'readable', source: 'image' } }))
 const batch = { id: 'dirty-batch', revision: 1, contractVersion: 2, acquisitionStatus: 'ended', decisionRevision: 1, mode: 'collect', collectionStyle: 'batch', targetNotebookId: 7, status: 'draft', pages: [{ id: 'dirty-p1', order: 0, width: 1024, height: 1536 }], candidates }
 try {
  const page = await browser.newPage(); page.setDefaultTimeout(8000); await page.setViewport({ width: 390, height: 844 })
  await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'photo-dirty-fixture'); localStorage.setItem('xy-role', 'student') })
  await page.setRequestInterception(true)
  page.on('request', request => { void (async () => {
   const path = new URL(request.url()).pathname, method = request.method()
   if (!path.startsWith('/api/')) return request.continue()
   const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
   if (path === '/api/auth/me') return reply({ activeRole: 'student', availableRoles: ['student'] })
   if (path.endsWith('/wrong-question-notebooks')) return reply([{ id: 7, name: '数学', count: 0 }])
   if (path.endsWith('/image')) { const send = () => request.respond({ status: 200, contentType: 'image/png', body: image }); if (process.env.DELAY_SOURCE_IMAGE) { releaseImage = send; return }; return send() }
   if (path.endsWith('/dirty-batch') && method === 'GET') return reply(batch)
   if (path.endsWith('/presentation')) { batch.viewState = JSON.parse(request.postData()).viewState; batch.revision++; return reply(batch) }
   const candidate = candidates.find(item => path.includes(`/candidates/${item.id}`))
   if (candidate && method === 'PATCH') {
    const body = JSON.parse(request.postData()); assert.equal(body.expectedRevision, candidate.revision)
    if (body.patch.card) {
     calls.push(`patch:${candidate.id}`); assert.equal(body.patch.card.title, editedTitles[candidates.indexOf(candidate)])
     Object.assign(candidate, { card: body.patch.card, status: 'located', recognitionEvidence: null, verification: null, referenceAnswer: null })
    } else { assert.deepEqual(body.patch, { selected: false }); calls.push(`select:${candidate.id}`); candidate.selected = false }
    candidate.revision++; batch.revision++; return reply(batch)
   }
   if (path.endsWith('/recognize')) {
    assert.ok(candidate?.selected, 'unselected edited cards are saved without invoking recognition')
    const body = JSON.parse(request.postData()); assert.equal(body.expectedRevision, candidate.revision); assert.equal(candidate.status, 'located')
    assert.deepEqual(candidates.map(item => item.card.title), editedTitles, 'both edits are saved before any model recheck begins')
    assert.equal(candidate.recognitionEvidence, null); assert.equal(candidate.verification, null); calls.push(`recognize:${candidate.id}`)
    const incomplete = outcome === 'second-incomplete' && candidate.id === 'dirty-c2'
    candidate.status = incomplete ? 'needs_review' : 'ready'; candidate.error = incomplete ? '测试：第二道修改题缺必要图表' : null
    candidate.recognitionEvidence = { complete: !incomplete, missing: incomplete ? ['必要图表'] : [], answerStatus: 'readable', source: 'user' }
    candidate.revision++; batch.revision++; return reply(candidate)
   }
   if (path.endsWith('/verify')) {
    assert.ok(candidates.filter(item => item.selected).every(item => item.status === 'ready' && item.recognitionEvidence?.complete), 'all selected edits must be rechecked before the first human verification is saved')
    const body = JSON.parse(request.postData()); assert.equal(body.expectedRevision, candidate.revision); assert.equal(body.expectedBatchRevision, batch.revision)
    assert.deepEqual(body.verification, { complete: true, structureConfirmed: true, missing: [], answerStatus: 'readable', source: 'user' })
    calls.push(`verify:${candidate.id}`); candidate.verification = body.verification; candidate.revision++; batch.revision++; return reply(batch)
   }
   if (path.endsWith('/collect')) {
    const selected = candidates.filter(item => item.selected), body = JSON.parse(request.postData())
    assert.equal(body.expectedBatchRevision, batch.revision); assert.equal(body.targetNotebookId, 7)
    assert.deepEqual(body.candidates, selected.map(item => ({ id: item.id, expectedRevision: item.revision })))
    assert.ok(selected.every(item => item.verification?.complete && item.verification.structureConfirmed))
    calls.push('collect'); selected.forEach((item, index) => { item.status = 'collected'; item.wrongQuestionId = 42 + index; item.revision++ }); batch.status = 'completed'; batch.revision++
    return reply(selected.map(item => ({ candidateId: item.id, wrongQuestionId: item.wrongQuestionId, error: null })))
   }
   if (path.endsWith('/teacher') || path.endsWith('/map/stream')) assert.fail('text edits and final collection cannot start learning')
   return reply([])
  })().catch(async error => { handlerErrors.push(error); if (!request.isInterceptResolutionHandled()) await request.respond({ status: 500, contentType: 'application/json', body: JSON.stringify({ code: 500, message: 'Fixture contract failed' }) }) }) })
  await page.goto(`${base}/student/photo-study?mode=collect&batch=dirty-batch&candidate=dirty-c1`)
  await page.waitForFunction(() => document.querySelectorAll('.candidate-summary').length === 2 && document.querySelectorAll('.candidate-detail').length === 1 && document.querySelector('.collection-primary')?.disabled === false)
  const decodedImage = page.waitForFunction(() => { const image = document.querySelector('.original-panel .region-stage img'); return image?.complete && image.naturalWidth > 0 })
  if (process.env.DELAY_SOURCE_IMAGE) await releaseImage()
  await decodedImage
  for (let index = 0; index < 2; index++) {
   const card = `.candidate-card:nth-child(${index + 1})`
   await page.click(`${card} .candidate-summary`); await page.waitForSelector(`${card}.active .correction-toggle`)
   await page.$eval(`${card} .correction-toggle`, button => button.scrollIntoView({ block: 'center', inline: 'nearest' }))
   const geometry = () => page.$eval(`${card} .correction-toggle`, button => { const rect=button.getBoundingClientRect(),footer=document.querySelector('.review-footer').getBoundingClientRect(),hit=document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2);return { top:rect.top,bottom:rect.bottom,footerTop:footer.top,innerHeight,disabled:button.disabled,hit:hit?.outerHTML,scroll:document.querySelector('.content-body').scrollTop,images:[...document.querySelectorAll('.original-panel img')].map(img=>({complete:img.complete,naturalHeight:img.naturalHeight})), text:button.textContent } })
   console.log('GEOMETRY_BEFORE', index, JSON.stringify(await geometry()))

   try {
   await page.waitForFunction(selector => { const button = document.querySelector(selector), rect = button?.getBoundingClientRect(), footer = document.querySelector('.review-footer')?.getBoundingClientRect(); return button?.disabled === false && rect && footer && rect.top >= 0 && rect.bottom <= footer.top && rect.bottom <= innerHeight && button.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)) }, {}, `${card}.active .correction-toggle`)
   } catch (error) { console.log("FAILURE_STATE", index, JSON.stringify(await geometry()), JSON.stringify(calls)); await page.screenshot({path:"/private/tmp/xiangyang-source-first-pr/.runtime/source-first-4938b547-evidence/diagnostic-failure.png",fullPage:true}); throw error }
   await page.click(`${card} .correction-toggle`); await page.waitForSelector(`${card} .card-fields textarea`)
   await page.click(`${card} .card-fields textarea`); await page.$eval(`${card} .card-fields textarea`, textarea => textarea.select()); await page.keyboard.type(editedTitles[index])
   assert.equal(await page.$eval(`${card} .card-fields textarea`, textarea => textarea.value), editedTitles[index], 'each dirty draft contains the exact replacement before final confirmation')
   await page.waitForSelector('.save-status')
  }
  assert.deepEqual(calls, [], 'switching ordinary editors preserves both unsaved drafts without autosaving either')
  if (outcome === 'second-unselected') {
   const deselected = page.waitForResponse(response => response.request().method() === 'PATCH' && response.url().includes('/candidates/dirty-c2'))
   await page.click('.candidate-card:nth-child(2) .candidate-top input'); await deselected
   await page.waitForFunction(() => !document.querySelector('.candidate-card:nth-child(2) .candidate-top input')?.checked && document.querySelector('.review-footer button.primary')?.disabled === false)
  } else assert.equal(await page.$eval('.candidate-card:nth-child(2) .card-fields textarea', node => node === document.activeElement), true, 'one final action works while the second dirty editor still has focus')
  const prefix = outcome === 'second-unselected' ? ['select:dirty-c2'] : []
  assert.deepEqual(candidates.map(item => item.card.title), ['第 1 题：解方程 x + 3 = 8', '第 2 题：解方程 x + 3 = 8'], 'neither server card has been saved before the final action')
  await page.click('.review-footer button.primary')
  if (outcome === 'second-incomplete') {
   await page.waitForFunction(() => [...document.querySelectorAll('[role=alert]')].some(node => node.textContent.includes('第二道修改题缺必要图表')) && document.querySelector('.correction-toggle')?.disabled === false)
   assert.deepEqual(calls, ['patch:dirty-c1', 'patch:dirty-c2', 'recognize:dirty-c1', 'recognize:dirty-c2'], 'a failed second recheck prevents verification and collection of the first ready question')
   assert.ok(candidates.every(item => item.verification === null && item.wrongQuestionId === null))
  } else {
   const selectedIds = outcome === 'second-unselected' ? ['dirty-c1'] : ['dirty-c1', 'dirty-c2']
   await page.waitForFunction(count => document.querySelector('.collection-result')?.textContent.replace(/\s/g,'').includes(`已加入${count}题`), {}, selectedIds.length)
   assert.deepEqual(calls, [...prefix, 'patch:dirty-c1', 'patch:dirty-c2', ...selectedIds.map(id => `recognize:${id}`), ...selectedIds.map(id => `verify:${id}`), 'collect'], 'the single final click saves every draft serially, then rechecks and confirms only the original selection')
   if (outcome === 'second-unselected') { assert.equal(candidates[1].card.title, editedTitles[1]); assert.equal(candidates[1].status, 'located'); assert.equal(candidates[1].verification, null); assert.equal(candidates[1].wrongQuestionId, null) }
  }
  assert.deepEqual(handlerErrors, []); assert.equal(await page.$('.learning-map'), null)
 } finally { await browser.close() }
})


````
<!-- END RAW .runtime/source-first-4938b547-evidence/delayed-image-fixed.mjs -->

</details>

<details>
<summary>.runtime/source-first-4938b547-evidence/delayed-image-green.log（1061 bytes；RAW）</summary>

<!-- BEGIN RAW .runtime/source-first-4938b547-evidence/delayed-image-green.log -->
````text
TAP version 13
# GEOMETRY_BEFORE 0 {"top":580.453125,"bottom":624.453125,"footerTop":775,"innerHeight":844,"disabled":false,"hit":"<button data-v-fc3044af=\\"\\" type=\\"button\\" class=\\"correction-toggle\\" aria-expanded=\\"false\\">修改题目</button>","scroll":187,"images":[{"complete":true,"naturalHeight":1536}],"text":"修改题目"}
# GEOMETRY_BEFORE 1 {"top":674.234375,"bottom":718.234375,"footerTop":775,"innerHeight":844,"disabled":false,"hit":"<button data-v-fc3044af=\\"\\" type=\\"button\\" class=\\"correction-toggle\\" aria-expanded=\\"false\\">修改题目</button>","scroll":224,"images":[{"complete":true,"naturalHeight":1536}],"text":"修改题目"}
# Subtest: one final collection action saves every dirty text before rechecking selected questions second-incomplete
ok 1 - one final collection action saves every dirty text before rechecking selected questions second-incomplete
  ---
  duration_ms: 1297.586375
  type: 'test'
  ...
1..1
# tests 1
# suites 0
# pass 1
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 1395.818
````
<!-- END RAW .runtime/source-first-4938b547-evidence/delayed-image-green.log -->

</details>

<details>
<summary>.runtime/source-first-4938b547-evidence/green-dirty-three-cases.log（952 bytes；RAW）</summary>

<!-- BEGIN RAW .runtime/source-first-4938b547-evidence/green-dirty-three-cases.log -->
````text
TAP version 13
# Subtest: one final collection action saves every dirty text before rechecking selected questions complete
ok 1 - one final collection action saves every dirty text before rechecking selected questions complete
  ---
  duration_ms: 1044.481666
  type: 'test'
  ...
# Subtest: one final collection action saves every dirty text before rechecking selected questions second-incomplete
ok 2 - one final collection action saves every dirty text before rechecking selected questions second-incomplete
  ---
  duration_ms: 810.860917
  type: 'test'
  ...
# Subtest: one final collection action saves every dirty text before rechecking selected questions second-unselected
ok 3 - one final collection action saves every dirty text before rechecking selected questions second-unselected
  ---
  duration_ms: 902.466292
  type: 'test'
  ...
1..3
# tests 3
# suites 0
# pass 3
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 2862.981083
````
<!-- END RAW .runtime/source-first-4938b547-evidence/green-dirty-three-cases.log -->

</details>

<details>
<summary>.runtime/source-first-4938b547-evidence/green-source-first-fourteen.log（3632 bytes；RAW）</summary>

<!-- BEGIN RAW .runtime/source-first-4938b547-evidence/green-source-first-fourteen.log -->
````text
TAP version 13
# Subtest: pending source can be checked immediately and keeps original loading while teacher waits
ok 1 - pending source can be checked immediately and keeps original loading while teacher waits
  ---
  duration_ms: 2234.080917
  type: 'test'
  ...
# Subtest: same revision reference refresh preserves checks and dirty text, a user save still clears checks
ok 2 - same revision reference refresh preserves checks and dirty text, a user save still clears checks
  ---
  duration_ms: 1615.312875
  type: 'test'
  ...
# Subtest: a same revision complete reference can be collected without a source edit
ok 3 - a same revision complete reference can be collected without a source edit
  ---
  duration_ms: 1585.004083
  type: 'test'
  ...
# Subtest: final learning after title edit accepts source-ready recheck and reuses answer-only work
ok 4 - final learning after title edit accepts source-ready recheck and reuses answer-only work
  ---
  duration_ms: 745.265084
  type: 'test'
  ...
# Subtest: final learning after userAnswer edit accepts source-ready recheck and reuses answer-only work
ok 5 - final learning after userAnswer edit accepts source-ready recheck and reuses answer-only work
  ---
  duration_ms: 728.062791
  type: 'test'
  ...
# Subtest: a delayed old batch poll is single-flight and cannot replace the newly selected batch
ok 6 - a delayed old batch poll is single-flight and cannot replace the newly selected batch
  ---
  duration_ms: 2908.751416
  type: 'test'
  ...
# Subtest: a final collection edit rechecks the complete source and lets the same collect action wait for its reference
ok 7 - a final collection edit rechecks the complete source and lets the same collect action wait for its reference
  ---
  duration_ms: 713.288667
  type: 'test'
  ...
# Subtest: a cancelled navigation resumes current reference polling
ok 8 - a cancelled navigation resumes current reference polling
  ---
  duration_ms: 1654.779084
  type: 'test'
  ...
# Subtest: phone camera stays open when a pending reference poll returns and later completes
ok 9 - phone camera stays open when a pending reference poll returns and later completes
  ---
  duration_ms: 2780.112
  type: 'test'
  ...
# Subtest: failed reference keeps unedited collection disabled but a source edit can use the original final action
ok 10 - failed reference keeps unedited collection disabled but a source edit can use the original final action
  ---
  duration_ms: 1727.806167
  type: 'test'
  ...
# Subtest: pending reference starts collection immediately and keeps original loading until it completes
ok 11 - pending reference starts collection immediately and keeps original loading until it completes
  ---
  duration_ms: 2845.901958
  type: 'test'
  ...
# Subtest: running reference starts collection immediately and keeps original loading until it completes
ok 12 - running reference starts collection immediately and keeps original loading until it completes
  ---
  duration_ms: 2928.488375
  type: 'test'
  ...
# Subtest: pending collection reference failure reports zero saved and keeps the original question available
ok 13 - pending collection reference failure reports zero saved and keeps the original question available
  ---
  duration_ms: 872.865208
  type: 'test'
  ...
# Subtest: cancelled, unsolvable and missing reference tasks keep unedited collection disabled
ok 14 - cancelled, unsolvable and missing reference tasks keep unedited collection disabled
  ---
  duration_ms: 4910.441167
  type: 'test'
  ...
1..14
# tests 14
# suites 0
# pass 14
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 28351.819834
````
<!-- END RAW .runtime/source-first-4938b547-evidence/green-source-first-fourteen.log -->

</details>

<details>
<summary>.runtime/source-first-4938b547-evidence/test-readiness-repair.json（2947 bytes；RAW）</summary>

<!-- BEGIN RAW .runtime/source-first-4938b547-evidence/test-readiness-repair.json -->
````json
{
  "productionCommit": "4938b5472148fbff19df2186b9b8cab8b910fc74",
  "productionTree": "6ec2fc7531e3918c75a21ca68747d4b79a8d3e62",
  "change": "Only one test readiness wait added before scrolling editor. Production Vue and source-first regression source unchanged. No rebuild, timeout change, full CI or commit.",
  "rootCause": "Old test scrolled before asynchronous source image loaded. Its correction button moved from [553.765625,597.765625] to [767.453125,811.453125], while fixed footer top=775; midpoint hit collection button. No save/recognize/collect calls had occurred. Controlled image response reproduced exact 8000ms timeout.",
  "originalCi": {
    "passed": 263,
    "failed": 1,
    "skipped": 0,
    "snapshot": "failed-final-ci/"
  },
  "unchangedSingleCaseRepro": {
    "passed": 1,
    "failed": 0,
    "skipped": 0,
    "log": "failed-case-repro.log",
    "note": "Uncontrolled timing passed; this does not dismiss original CI failure."
  },
  "controlledImageRepro": {
    "passed": 0,
    "failed": 1,
    "skipped": 0,
    "log": "delayed-image-repro.log",
    "script": "diagnostic-case.mjs"
  },
  "controlledImageAfterFix": {
    "passed": 1,
    "failed": 0,
    "skipped": 0,
    "log": "delayed-image-green.log",
    "script": "delayed-image-fixed.mjs"
  },
  "dirtySharedFixture": {
    "passed": 3,
    "failed": 0,
    "skipped": 0,
    "log": "green-dirty-three-cases.log"
  },
  "sourceSha256": {
    "frontend/src/components/photo-study/PhotoBatchReview.vue": "6b4e7961145e3c706490aeccce007762fa14bd77ca023076827ff5e1a1e75e71",
    "frontend/src/views/student/PhotoStudy.vue": "fcc0cb734068e83630d66e1531579836ef4bfe89faecbd38effe66ecb162b476",
    "frontend/test/photo-source-first.browser.integration.spec.mjs": "5777a2e7f0c5c318890a8291ebb580f90c383e847e242b75ebce06ff068aa7d2",
    "frontend/dist/index.html": "a6ff4aeafc3eebb39fd508998c072e1f5b27a950afbe8b6af396bb2b9e877c2c",
    "frontend/test/photo-two-entry.browser.integration.spec.mjs": "52c1b6800f90797d2c5f03f5f5f2555ab809300e8d7d02721139b05682a446d9"
  },
  "artifactSha256": {
    "failed-case-repro.log": "470ec6d738f32debb6c6b0bf402d0b05b8d41565036a0408158449e36075f0e5",
    "diagnostic-case.mjs": "d296d041c35fad3b7d895abe13c78caf30d9f383e3e9eec714d9c89a3041c08a",
    "delayed-image-repro.log": "d06233106b805775fd1d75b0d49a69f424bab35e24afb45761de1dff3b423b45",
    "delayed-image-fixed.mjs": "9823b654734631408ef931c01e909fdbba121e9e0fa5697074c732bca8638a15",
    "delayed-image-green.log": "6597a75efd767227781e48c7f8cef20a6d2c1fe7300d6e72e5707b71bf94ff66",
    "green-dirty-three-cases.log": "cc442b14cd6db5a19b3a8d4ba3c537ba7dba1d619228952d8b29afed8181dba9",
    "green-source-first-fourteen.log": "e84ae839d7538a070dcc7e3a6e515555ec74c4802b7ec3d8f49d82b7e20f98b4"
  },
  "sourceFirstRegression": {
    "passed": 14,
    "failed": 0,
    "skipped": 0,
    "durationMs": 28351.819834,
    "log": "green-source-first-fourteen.log"
  }
}
````
<!-- END RAW .runtime/source-first-4938b547-evidence/test-readiness-repair.json -->

</details>
